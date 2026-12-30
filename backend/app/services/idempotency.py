from __future__ import annotations

import asyncio
import json
import sqlite3
import time
from collections import OrderedDict
from pathlib import Path
from typing import Any

from fastapi import Request

MAX_CACHED_KEYS = 2048
DEFAULT_TTL_SEC = 86_400.0


def _sqlite_init(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS idempotency_keys (
                key TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL,
                expires_at REAL NOT NULL
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def _sqlite_get(db_path: Path, key: str, now_ts: float) -> dict[str, Any] | None:
    _sqlite_init(db_path)
    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute("DELETE FROM idempotency_keys WHERE expires_at <= ?", (now_ts,))
        row = conn.execute(
            "SELECT payload_json, expires_at FROM idempotency_keys WHERE key = ?", (key,)
        ).fetchone()
        conn.commit()
        if not row or float(row[1]) <= now_ts:
            return None
        loaded = json.loads(str(row[0]))
        return loaded if isinstance(loaded, dict) else None
    finally:
        conn.close()


def _sqlite_set(db_path: Path, key: str, payload: dict[str, Any], expires_at: float, now_ts: float) -> None:
    _sqlite_init(db_path)
    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute("DELETE FROM idempotency_keys WHERE expires_at <= ?", (now_ts,))
        conn.execute(
            "INSERT OR REPLACE INTO idempotency_keys (key, payload_json, expires_at) VALUES (?, ?, ?)",
            (key, json.dumps(payload, ensure_ascii=False), expires_at),
        )
        conn.commit()
    finally:
        conn.close()


def _sqlite_clear(db_path: Path) -> None:
    if not db_path.exists():
        return
    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute("DELETE FROM idempotency_keys")
        conn.commit()
    except sqlite3.OperationalError:
        pass
    finally:
        conn.close()


class IdempotencyStore:
    """Async-safe LRU store with TTL expiration and optional SQLite restart persistence."""

    def __init__(
        self,
        max_size: int = MAX_CACHED_KEYS,
        ttl_sec: float = DEFAULT_TTL_SEC,
        db_path: Path | None = None,
    ) -> None:
        self._max_size = max_size
        self._ttl_sec = ttl_sec
        self._db_path = db_path
        self._entries: OrderedDict[str, tuple[dict[str, Any], float]] = OrderedDict()
        self._lock = asyncio.Lock()

    def configure_sqlite_backing(self, db_path: Path) -> None:
        self._db_path = db_path

    def _prune_memory(self, now_ts: float) -> None:
        expired = [k for k, (_v, exp) in self._entries.items() if exp <= now_ts]
        for k in expired:
            del self._entries[k]

    async def get(self, key: str) -> dict[str, Any] | None:
        now_ts = time.time()
        async with self._lock:
            self._prune_memory(now_ts)
            entry = self._entries.get(key)
            if entry is not None:
                self._entries.move_to_end(key)
                return entry[0]
            db_path = self._db_path
        if db_path is not None:
            persisted = await asyncio.to_thread(_sqlite_get, db_path, key, now_ts)
            if persisted is not None:
                async with self._lock:
                    self._entries[key] = (persisted, now_ts + self._ttl_sec)
                    self._entries.move_to_end(key)
                    while len(self._entries) > self._max_size:
                        self._entries.popitem(last=False)
            return persisted
        return None

    async def set(self, key: str, payload: dict[str, Any]) -> None:
        now_ts = time.time()
        expires_at = now_ts + self._ttl_sec
        async with self._lock:
            self._prune_memory(now_ts)
            self._entries[key] = (payload, expires_at)
            self._entries.move_to_end(key)
            while len(self._entries) > self._max_size:
                self._entries.popitem(last=False)
            db_path = self._db_path
        if db_path is not None:
            await asyncio.to_thread(_sqlite_set, db_path, key, payload, expires_at, now_ts)

    async def clear(self) -> None:
        async with self._lock:
            self._entries.clear()
            db_path = self._db_path
        if db_path is not None:
            await asyncio.to_thread(_sqlite_clear, db_path)


fsrs_idempotency_store = IdempotencyStore()


def extract_idempotency_key(request: Request, body_key: str | None = None) -> str | None:
    """Read idempotency key from X-Idempotency-Key header or request body."""
    header_key = request.headers.get("X-Idempotency-Key", "").strip()
    if header_key:
        return header_key[:128]
    if body_key and body_key.strip():
        return body_key.strip()[:128]
    return None
