from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import create_engine

from app.core.database import Base

LEXICON_EXTRA_COLUMNS: dict[str, str] = {
    "register": "TEXT NOT NULL DEFAULT 'neutral'",
    "slot_pattern": "TEXT NOT NULL DEFAULT ''",
    "situation_tags": "TEXT NOT NULL DEFAULT '[]'",
    "contrasts": "TEXT NOT NULL DEFAULT '[]'",
    "source_layers": "TEXT NOT NULL DEFAULT '[]'",
    "content_key": "TEXT",
}
STATE_DDL = """
CREATE TABLE IF NOT EXISTS content_pack_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version TEXT NOT NULL,
    digest TEXT NOT NULL DEFAULT '',
    applied_at_utc TEXT NOT NULL,
    units_count INTEGER NOT NULL DEFAULT 0,
    items_count INTEGER NOT NULL DEFAULT 0
)
"""
def utc_stamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")


def ensure_database_schema(db_path: Path) -> None:
    """Create missing ORM tables (fresh install) without touching existing data."""
    import app.models  # noqa: F401  (registers every model on Base.metadata)

    db_path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{db_path.as_posix()}", future=True)
    try:
        Base.metadata.create_all(engine, checkfirst=True)
    finally:
        engine.dispose()


def connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


def table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    return {str(row[1]) for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}


def _create_index_if_columns_exist(
    conn: sqlite3.Connection,
    table: str,
    index_name: str,
    required_cols: tuple[str, ...],
    *,
    unique: bool = False,
) -> bool:
    """Create an index only when every referenced column exists in the table."""
    existing = table_columns(conn, table)
    if not all(col in existing for col in required_cols):
        return False
    uniq_sql = "UNIQUE " if unique else ""
    cols_sql = ", ".join(required_cols)
    conn.execute(f"CREATE {uniq_sql}INDEX IF NOT EXISTS {index_name} ON {table}({cols_sql})")
    return True


def ensure_content_columns(conn: sqlite3.Connection) -> None:
    """Additive, PRAGMA-verified migration for existing app.db files."""
    columns = table_columns(conn, "lexicon_items")
    if not columns:
        raise RuntimeError("lexicon_items table is missing; content pack cannot be applied")
    for name, ddl in LEXICON_EXTRA_COLUMNS.items():
        if name not in columns:
            conn.execute(f"ALTER TABLE lexicon_items ADD COLUMN {name} {ddl}")
    _create_index_if_columns_exist(
        conn, "lexicon_items", "ix_lexicon_items_content_key", ("content_key",), unique=True
    )
    _create_index_if_columns_exist(
        conn, "lexicon_items", "ix_lexicon_items_cefr_freq", ("cefr_level", "freq_rank", "id")
    )
    if table_columns(conn, "fsrs_cards"):
        _create_index_if_columns_exist(
            conn, "fsrs_cards", "ix_fsrs_cards_user_due", ("user_id", "is_suspended", "due")
        )
        _create_index_if_columns_exist(
            conn, "fsrs_cards", "ix_fsrs_cards_lex_user", ("lexicon_item_id", "user_id")
        )
    conn.execute(STATE_DDL)


def read_pack_state(conn: sqlite3.Connection) -> sqlite3.Row | None:
    return conn.execute("SELECT * FROM content_pack_state WHERE id = 1").fetchone()


def count_missing_keys(conn: sqlite3.Connection, keys: list[str]) -> int:
    conn.execute("CREATE TEMP TABLE IF NOT EXISTS _pack_keys (key TEXT PRIMARY KEY)")
    conn.execute("DELETE FROM _pack_keys")
    conn.executemany(
        "INSERT OR IGNORE INTO _pack_keys(key) VALUES (?)", [(key,) for key in keys]
    )
    row = conn.execute(
        "SELECT COUNT(*) AS missing FROM _pack_keys k "
        "LEFT JOIN lexicon_items l ON l.content_key = k.key WHERE l.id IS NULL"
    ).fetchone()
    return int(row["missing"])


def write_pack_state(
    conn: sqlite3.Connection, version: str, digest: str, units_count: int, items_count: int
) -> None:
    conn.execute(
        """
        INSERT INTO content_pack_state (id, version, digest, applied_at_utc, units_count, items_count)
        VALUES (1, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            version = excluded.version,
            digest = excluded.digest,
            applied_at_utc = excluded.applied_at_utc,
            units_count = excluded.units_count,
            items_count = excluded.items_count
        """,
        (version, digest, datetime.now(timezone.utc).isoformat(), units_count, items_count),
    )


def adopt_legacy_items(conn: sqlite3.Connection, rows: list[tuple[object, ...]]) -> int:
    """Link pre-pack rows (content_key NULL) to their stable pack key.

    This keeps existing lexicon ids, FSRS cards and review history intact when
    an installation already has the A1 starter bundle.
    """
    adopted = 0
    for row in rows:
        unit_id, headword, chunk_en, content_key = row[0], row[1], row[6], row[18]
        existing = conn.execute(
            "SELECT id FROM lexicon_items WHERE unit_id = ? AND headword = ? "
            "AND chunk_en = ? AND content_key IS NULL ORDER BY id ASC LIMIT 1",
            (unit_id, headword, chunk_en),
        ).fetchone()
        if existing is not None:
            conn.execute(
                "UPDATE lexicon_items SET content_key = ? WHERE id = ?",
                (content_key, int(existing["id"])),
            )
            adopted += 1
    return adopted


def _ensure_default_user(conn: sqlite3.Connection) -> None:
    user_columns = table_columns(conn, "users")
    if not user_columns or "id" not in user_columns:
        return
    row = conn.execute("SELECT id FROM users WHERE id = 1").fetchone()
    if row is not None:
        return
    conn.execute(
        "INSERT INTO users (id, cefr_level, daily_new_limit, desired_retention, "
        "streak_days, freeze_available, created_at) VALUES (1, 'A1', 8, 0.90, 0, 1, ?)",
        (utc_stamp(),),
    )


def _preferences(conn: sqlite3.Connection) -> tuple[str, int, str]:
    cefr, limit, slug = "A1", 8, ""
    user_columns = table_columns(conn, "users")
    if "cefr_level" in user_columns:
        row = conn.execute(
            "SELECT cefr_level, daily_new_limit FROM users WHERE id = 1"
        ).fetchone()
        if row is not None:
            cefr = str(row["cefr_level"] or cefr)
            limit = int(row["daily_new_limit"] or limit)
    if table_columns(conn, "user_settings"):
        row = conn.execute(
            "SELECT cefr_level, daily_new_limit, active_unit_slug "
            "FROM user_settings WHERE id = 1"
        ).fetchone()
        if row is not None:
            cefr = str(row["cefr_level"] or cefr)
            limit = int(row["daily_new_limit"] or limit)
            slug = str(row["active_unit_slug"] or "")
    return cefr, max(1, min(limit, 50)), slug


def _select_active_unit(conn: sqlite3.Connection, cefr: str, slug: str) -> str:
    if slug:
        exists = conn.execute("SELECT 1 FROM units WHERE slug = ?", (slug,)).fetchone()
        if exists is not None:
            return slug
    row = conn.execute(
        "SELECT slug FROM units WHERE cefr_level = ? ORDER BY order_idx ASC LIMIT 1",
        (cefr,),
    ).fetchone()
    if row is None:
        row = conn.execute("SELECT slug FROM units ORDER BY order_idx ASC LIMIT 1").fetchone()
    return str(row["slug"]) if row is not None else ""


def activate_initial_cards(conn: sqlite3.Connection) -> tuple[str, int]:
    """Create a small first batch only when the user has no FSRS cards at all."""
    if not table_columns(conn, "fsrs_cards") or not table_columns(conn, "lexicon_items"):
        return "", 0
    _ensure_default_user(conn)
    existing = conn.execute(
        "SELECT COUNT(*) AS total FROM fsrs_cards WHERE user_id = 1"
    ).fetchone()
    if int(existing["total"]) > 0:
        return "", 0
    cefr, limit, preferred_slug = _preferences(conn)
    slug = _select_active_unit(conn, cefr, preferred_slug)
    if not slug:
        return "", 0
    unit_row = conn.execute("SELECT id FROM units WHERE slug = ?", (slug,)).fetchone()
    if unit_row is None:
        return "", 0
    candidates = conn.execute(
        "SELECT id FROM lexicon_items WHERE unit_id = ? "
        "ORDER BY freq_rank ASC, id ASC LIMIT ?",
        (int(unit_row["id"]), limit),
    ).fetchall()
    if not candidates:
        return slug, 0
    now = utc_stamp()
    inserted = 0
    for row in candidates:
        cursor = conn.execute(
            "INSERT OR IGNORE INTO fsrs_cards (user_id, lexicon_item_id, state, step, due, "
            "active_uses_count, is_suspended) VALUES (1, ?, 1, 0, ?, 0, 0)",
            (int(row["id"]), now),
        )
        inserted += cursor.rowcount
    conn.commit()
    return slug, inserted
