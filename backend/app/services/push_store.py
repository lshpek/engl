from __future__ import annotations

import asyncio
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from pydantic import BaseModel, Field


class PushKeys(BaseModel):
    p256dh: str = Field(min_length=1)
    auth: str = Field(min_length=1)


class PushSubscriptionPayload(BaseModel):
    endpoint: str = Field(min_length=1)
    keys: PushKeys


class PushUnsubscribePayload(BaseModel):
    endpoint: str | None = None


def _ensure_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS push_subscriptions (
            endpoint TEXT PRIMARY KEY,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL,
            created_at_utc TEXT NOT NULL
        )
        """
    )


def _save_sync(db_path: Path, sub: PushSubscriptionPayload) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    try:
        _ensure_table(conn)
        conn.execute(
            "INSERT OR REPLACE INTO push_subscriptions (endpoint, p256dh, auth, created_at_utc) VALUES (?, ?, ?, ?)",
            (sub.endpoint, sub.keys.p256dh, sub.keys.auth, datetime.now(timezone.utc).isoformat()),
        )
        conn.commit()
    finally:
        conn.close()


def _delete_sync(db_path: Path, endpoint: str | None) -> int:
    if not db_path.exists():
        return 0
    conn = sqlite3.connect(str(db_path))
    try:
        _ensure_table(conn)
        if endpoint and endpoint.strip():
            cur = conn.execute("DELETE FROM push_subscriptions WHERE endpoint = ?", (endpoint.strip(),))
        else:
            cur = conn.execute("DELETE FROM push_subscriptions")
        conn.commit()
        return int(cur.rowcount or 0)
    finally:
        conn.close()


def _count_sync(db_path: Path) -> int:
    if not db_path.exists():
        return 0
    conn = sqlite3.connect(str(db_path))
    try:
        _ensure_table(conn)
        return int(conn.execute("SELECT COUNT(*) FROM push_subscriptions").fetchone()[0])
    finally:
        conn.close()


async def save_push_subscription(db_path: Path, sub: PushSubscriptionPayload) -> None:
    await asyncio.to_thread(_save_sync, db_path, sub)


async def delete_push_subscription(db_path: Path, endpoint: str | None = None) -> int:
    return await asyncio.to_thread(_delete_sync, db_path, endpoint)


async def count_push_subscriptions(db_path: Path) -> int:
    return await asyncio.to_thread(_count_sync, db_path)
