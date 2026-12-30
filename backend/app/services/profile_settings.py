from __future__ import annotations

import asyncio
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

CefrLevel = Literal["A1", "A2", "B1", "B2"]
ALLOWED_CEFR: tuple[CefrLevel, ...] = ("A1", "A2", "B1", "B2")


def _coerce_cefr(value: str) -> CefrLevel:
    if value == "A0":
        return "A1"
    if value == "A2":
        return "A2"
    if value == "B1":
        return "B1"
    if value in {"B2", "C1"}:
        return "B2"
    return "A1"


class ProfileSettingsResponse(BaseModel):
    cefr_level: CefrLevel = "A1"
    daily_new_limit: int = Field(default=15, ge=1, le=50)
    active_unit_slug: str = ""
    active_fsrs_cards: int = 0
    newly_activated: int = 0
    updated_at_utc: str = ""


class ProfileSettingsPatch(BaseModel):
    cefr_level: CefrLevel | None = None
    daily_new_limit: int | None = Field(default=None, ge=1, le=50)


def _table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return {str(r[1]) for r in rows}


def _ensure_settings_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS user_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            cefr_level TEXT NOT NULL DEFAULT 'A1',
            daily_new_limit INTEGER NOT NULL DEFAULT 15,
            active_unit_slug TEXT NOT NULL DEFAULT '',
            updated_at_utc TEXT NOT NULL
        )
        """
    )


def _read_or_init_row(conn: sqlite3.Connection) -> tuple[str, int, str, str]:
    _ensure_settings_table(conn)
    row = conn.execute(
        "SELECT cefr_level, daily_new_limit, active_unit_slug, updated_at_utc FROM user_settings WHERE id = 1"
    ).fetchone()
    if row is None:
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO user_settings (id, cefr_level, daily_new_limit, active_unit_slug, updated_at_utc) "
            "VALUES (1, 'A1', 15, '', ?)",
            (now,),
        )
        conn.commit()
        return "A1", 15, "", now
    return str(row[0]), int(row[1]), str(row[2]), str(row[3])


def _count_fsrs_cards(conn: sqlite3.Connection) -> int:
    if not _table_columns(conn, "fsrs_cards"):
        return 0
    return int(conn.execute("SELECT COUNT(*) FROM fsrs_cards").fetchone()[0])


def _activate_active_unit_cards(conn: sqlite3.Connection, cefr: str, limit: int) -> tuple[str, int]:
    unit_cols = _table_columns(conn, "units")
    lex_cols = _table_columns(conn, "lexicon_items")
    card_cols = _table_columns(conn, "fsrs_cards")
    if not unit_cols or not lex_cols:
        return "", 0

    order_col = "order_idx" if "order_idx" in unit_cols else "id"
    slug_row = None
    if "cefr_level" in unit_cols and "slug" in unit_cols:
        slug_row = conn.execute(
            f"SELECT slug FROM units WHERE cefr_level = ? ORDER BY {order_col} ASC LIMIT 1",
            (cefr,),
        ).fetchone()
    active_slug = str(slug_row[0]) if slug_row else ""

    if not active_slug or "lexicon_item_id" not in card_cols or "id" not in lex_cols:
        return active_slug, 0

    if "unit_slug" in lex_cols:
        unit_filter_sql = "unit_slug = ?"
        filter_val: object = active_slug
    elif "unit_id" in lex_cols and "id" in unit_cols:
        uid_row = conn.execute("SELECT id FROM units WHERE slug = ?", (active_slug,)).fetchone()
        if uid_row is None:
            return active_slug, 0
        unit_filter_sql = "unit_id = ?"
        filter_val = int(uid_row[0])
    else:
        return active_slug, 0

    user_filter_sql = " AND user_id = 1" if "user_id" in card_cols else ""
    existing_active = int(
        conn.execute(
            f"SELECT COUNT(*) FROM fsrs_cards WHERE lexicon_item_id IN "
            f"(SELECT id FROM lexicon_items WHERE {unit_filter_sql}){user_filter_sql}",
            (filter_val,),
        ).fetchone()[0]
    )
    remaining_budget = max(0, limit - existing_active)
    if remaining_budget <= 0:
        return active_slug, 0

    order_by = "freq_rank ASC, id ASC" if "freq_rank" in lex_cols else "id ASC"
    candidates = conn.execute(
        f"SELECT id FROM lexicon_items WHERE {unit_filter_sql} "
        f"AND id NOT IN (SELECT lexicon_item_id FROM fsrs_cards WHERE 1 = 1{user_filter_sql}) "
        f"ORDER BY {order_by} LIMIT ?",
        (filter_val, remaining_budget),
    ).fetchall()
    if not candidates:
        return active_slug, 0

    now = datetime.now(timezone.utc)
    now_text = now.strftime("%Y-%m-%d %H:%M:%S.%f")
    optional_values = (
        ("user_id", 1),
        ("state", 1),
        ("step", 0),
        ("due", now_text),
        ("due_at", now.isoformat()),
        ("active_uses_count", 0),
        ("is_suspended", 0),
    )
    inserted = 0
    for (lex_id,) in candidates:
        cols = ["lexicon_item_id"]
        vals: list[object] = [int(lex_id)]
        for column, value in optional_values:
            if column in card_cols:
                cols.append(column)
                vals.append(value)
        placeholders = ", ".join("?" for _ in cols)
        col_sql = ", ".join(cols)
        cursor = conn.execute(
            f"INSERT OR IGNORE INTO fsrs_cards ({col_sql}) VALUES ({placeholders})", vals
        )
        inserted += cursor.rowcount
    return active_slug, inserted


def _get_settings_sync(db_path: Path) -> ProfileSettingsResponse:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    try:
        cefr, daily_limit, slug, updated = _read_or_init_row(conn)
        safe_cefr: CefrLevel = _coerce_cefr(cefr)
        if safe_cefr != cefr:
            conn.execute("UPDATE user_settings SET cefr_level = ? WHERE id = 1", (safe_cefr,))
            conn.commit()
        return ProfileSettingsResponse(
            cefr_level=safe_cefr,
            daily_new_limit=daily_limit,
            active_unit_slug=slug,
            active_fsrs_cards=_count_fsrs_cards(conn),
            newly_activated=0,
            updated_at_utc=updated,
        )
    finally:
        conn.close()


def _update_settings_sync(db_path: Path, patch: ProfileSettingsPatch) -> ProfileSettingsResponse:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    try:
        cur_cefr, cur_limit, cur_slug, _cur_upd = _read_or_init_row(conn)
        new_cefr: CefrLevel = patch.cefr_level or _coerce_cefr(cur_cefr)
        new_limit = patch.daily_new_limit if patch.daily_new_limit is not None else cur_limit
        active_slug, newly_added = _activate_active_unit_cards(conn, str(new_cefr), new_limit)
        final_slug = active_slug or cur_slug
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "UPDATE user_settings SET cefr_level = ?, daily_new_limit = ?, active_unit_slug = ?, updated_at_utc = ? WHERE id = 1",
            (str(new_cefr), int(new_limit), final_slug, now),
        )
        conn.commit()
        return ProfileSettingsResponse(
            cefr_level=new_cefr,
            daily_new_limit=new_limit,
            active_unit_slug=final_slug,
            active_fsrs_cards=_count_fsrs_cards(conn),
            newly_activated=newly_added,
            updated_at_utc=now,
        )
    finally:
        conn.close()


async def get_profile_settings(db_path: Path) -> ProfileSettingsResponse:
    return await asyncio.to_thread(_get_settings_sync, db_path)


async def update_profile_settings(db_path: Path, patch: ProfileSettingsPatch) -> ProfileSettingsResponse:
    return await asyncio.to_thread(_update_settings_sync, db_path, patch)
