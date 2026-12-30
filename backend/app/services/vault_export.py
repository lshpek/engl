from __future__ import annotations

import asyncio
import csv
import io
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

UTF8_BOM = "\ufeff"


def _table_columns(conn: sqlite3.Connection, table: str) -> set[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return {str(r[1]) for r in rows}


def _safe_csv_cell(value: object) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


def _build_summary_sync(db_path: Path, days: int, now_utc: datetime | None) -> dict[str, Any]:
    ref_now = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    safe_days = max(1, min(days, 30))
    day_keys = [(ref_now - timedelta(days=offset)).date().isoformat() for offset in range(safe_days - 1, -1, -1)]
    counts_by_day: dict[str, int] = {k: 0 for k in day_keys}

    if not db_path.exists():
        return {
            "days": safe_days,
            "reviewed_count": 0,
            "mastered_count": 0,
            "streak_days": 0,
            "daily_counts": [{"date": k, "count": 0} for k in day_keys],
        }

    conn = sqlite3.connect(str(db_path))
    try:
        log_cols = _table_columns(conn, "fsrs_review_logs")
        ts_col = next((c for c in ("reviewed_at", "review_datetime", "created_at_utc", "created_at") if c in log_cols), None)
        if ts_col:
            since_iso = day_keys[0]
            rows = conn.execute(
                f"SELECT substr({ts_col}, 1, 10) AS d, COUNT(*) FROM fsrs_review_logs "
                f"WHERE substr({ts_col}, 1, 10) >= ? GROUP BY d",
                (since_iso,),
            ).fetchall()
            for day_str, cnt in rows:
                if day_str in counts_by_day:
                    counts_by_day[str(day_str)] = int(cnt)

        mastered_count = 0
        card_cols = _table_columns(conn, "fsrs_cards")
        if "stability" in card_cols:
            mastered_count = int(conn.execute("SELECT COUNT(*) FROM fsrs_cards WHERE stability >= 7").fetchone()[0])
        elif "reps" in card_cols:
            mastered_count = int(conn.execute("SELECT COUNT(*) FROM fsrs_cards WHERE reps >= 3").fetchone()[0])
        elif card_cols:
            mastered_count = int(conn.execute("SELECT COUNT(*) FROM fsrs_cards").fetchone()[0])

        streak = 0
        for day_key in reversed(day_keys):
            if counts_by_day[day_key] > 0:
                streak += 1
            else:
                break

        return {
            "days": safe_days,
            "reviewed_count": sum(counts_by_day.values()),
            "mastered_count": mastered_count,
            "streak_days": streak,
            "daily_counts": [{"date": k, "count": counts_by_day[k]} for k in day_keys],
        }
    finally:
        conn.close()


def _export_vault_sync(db_path: Path) -> dict[str, Any]:
    exported_at = datetime.now(timezone.utc).isoformat()
    if not db_path.exists():
        return {"exported_at_utc": exported_at, "lexicon_items": [], "notes": []}

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        lex_cols = _table_columns(conn, "lexicon_items")
        lex_rows: list[dict[str, Any]] = []
        if lex_cols:
            wanted = [c for c in ("id", "word", "pos", "cefr_level", "chunk_en", "chunk_ru", "cloze_sentence_en", "sentence_ru", "usage_tip_ru") if c in lex_cols]
            if wanted:
                sel = ", ".join(wanted)
                lex_rows = [dict(r) for r in conn.execute(f"SELECT {sel} FROM lexicon_items ORDER BY id ASC").fetchall()]

        notes_rows: list[dict[str, Any]] = []
        for table_name in ("notebook_entries", "notes"):
            n_cols = _table_columns(conn, table_name)
            if n_cols:
                notes_rows = [dict(r) for r in conn.execute(f"SELECT * FROM {table_name} ORDER BY id ASC").fetchall()]
                break

        return {"exported_at_utc": exported_at, "lexicon_items": lex_rows, "notes": notes_rows}
    finally:
        conn.close()


def format_vault_csv_bom(data: dict[str, Any]) -> str:
    """Serialize exported lexicon + notes to Excel-friendly UTF-8 CSV with BOM."""
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\r\n")
    writer.writerow(["type", "word_or_title", "pos", "cefr_level", "chunk_en", "chunk_ru", "example_en", "note_or_ru"])
    for item in data.get("lexicon_items", []):
        writer.writerow(
            [
                "lexicon",
                _safe_csv_cell(item.get("word")),
                _safe_csv_cell(item.get("pos")),
                _safe_csv_cell(item.get("cefr_level")),
                _safe_csv_cell(item.get("chunk_en")),
                _safe_csv_cell(item.get("chunk_ru")),
                _safe_csv_cell(item.get("cloze_sentence_en")),
                _safe_csv_cell(item.get("usage_tip_ru") or item.get("sentence_ru")),
            ]
        )
    for note in data.get("notes", []):
        writer.writerow(
            [
                "note",
                _safe_csv_cell(note.get("title") or note.get("word") or note.get("id")),
                "",
                "",
                "",
                "",
                "",
                _safe_csv_cell(note.get("content") or note.get("body") or note.get("text")),
            ]
        )
    return UTF8_BOM + buf.getvalue()


async def build_seven_day_summary(db_path: Path, days: int = 7, now_utc: datetime | None = None) -> dict[str, Any]:
    return await asyncio.to_thread(_build_summary_sync, db_path, days, now_utc)


async def export_vault_data(db_path: Path) -> dict[str, Any]:
    return await asyncio.to_thread(_export_vault_sync, db_path)
