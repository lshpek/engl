from __future__ import annotations

import asyncio
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.schemas.course import MarkWatchedResponse

VALID_LEVELS: tuple[str, ...] = ("A0", "A1", "A2", "B1", "B2", "C1")
PROGRESS_DDL = """
CREATE TABLE IF NOT EXISTS course_video_progress (
    user_id INTEGER NOT NULL DEFAULT 1,
    video_id TEXT NOT NULL,
    watched_at_utc TEXT NOT NULL,
    PRIMARY KEY (user_id, video_id)
)
"""


@dataclass(frozen=True)
class CourseContext:
    current_level: str
    active_slug: str
    units: list[dict[str, Any]]
    watched_ids: set[str]
    lexicon_total: int


def _connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def _table_exists(conn: sqlite3.Connection, table: str) -> bool:
    row = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)
    ).fetchone()
    return row is not None


def _ensure_progress_table(conn: sqlite3.Connection) -> None:
    conn.execute(PROGRESS_DDL)


def _read_watched(conn: sqlite3.Connection) -> set[str]:
    _ensure_progress_table(conn)
    rows = conn.execute(
        "SELECT video_id FROM course_video_progress WHERE user_id = 1"
    ).fetchall()
    return {str(row[0]) for row in rows}


def _read_settings(conn: sqlite3.Connection) -> tuple[str, str]:
    level = "A1"
    slug = ""
    if _table_exists(conn, "user_settings"):
        row = conn.execute(
            "SELECT cefr_level, active_unit_slug FROM user_settings WHERE id = 1"
        ).fetchone()
        if row is not None:
            raw_level = str(row[0] or "A1")
            level = raw_level if raw_level in VALID_LEVELS else "A1"
            slug = str(row[1] or "")
    return level, slug


def _read_units(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    if not _table_exists(conn, "units"):
        return []
    rows = conn.execute(
        "SELECT id, order_idx, cefr_level, slug, title, grammar_topic "
        "FROM units ORDER BY order_idx ASC"
    ).fetchall()
    return [dict(row) for row in rows]


def _read_lexicon_total(conn: sqlite3.Connection) -> int:
    if not _table_exists(conn, "lexicon_items"):
        return 0
    row = conn.execute("SELECT COUNT(*) FROM lexicon_items").fetchone()
    return int(row[0]) if row else 0


def _load_context_sync(db_path: Path) -> CourseContext:
    if not db_path.exists():
        db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = _connect(db_path)
    try:
        _ensure_progress_table(conn)
        level, slug = _read_settings(conn)
        context = CourseContext(
            current_level=level,
            active_slug=slug,
            units=_read_units(conn),
            watched_ids=_read_watched(conn),
            lexicon_total=_read_lexicon_total(conn),
        )
        conn.commit()
        return context
    finally:
        conn.close()


async def get_course_context(db_path: Path) -> CourseContext:
    return await asyncio.to_thread(_load_context_sync, db_path)


def _mark_watched_sync(db_path: Path, video_id: str) -> int:
    if not db_path.exists():
        db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = _connect(db_path)
    try:
        _ensure_progress_table(conn)
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT OR IGNORE INTO course_video_progress "
            "(user_id, video_id, watched_at_utc) VALUES (1, ?, ?)",
            (video_id, now),
        )
        conn.commit()
        row = conn.execute(
            "SELECT COUNT(*) FROM course_video_progress WHERE user_id = 1"
        ).fetchone()
        return int(row[0]) if row else 0
    finally:
        conn.close()


async def mark_video_watched(db_path: Path, video_id: str) -> MarkWatchedResponse:
    watched_count = await asyncio.to_thread(_mark_watched_sync, db_path, video_id)
    return MarkWatchedResponse(
        video_id=video_id, watched=True, watched_count=watched_count
    )
