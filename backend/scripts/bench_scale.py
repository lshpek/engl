from __future__ import annotations

import argparse
import json
import sqlite3
import tempfile
import time
from pathlib import Path
from typing import Any


def run_scale_benchmark(item_count: int = 4500, card_count: int = 600) -> dict[str, Any]:
    """Benchmark SQLite query latency on a realistic 4,500+ lexicon dataset."""
    levels = ("A0", "A1", "A2", "B1", "B2")
    with tempfile.TemporaryDirectory(prefix="grengl_bench_") as tmp_dir:
        db_path = Path(tmp_dir) / "bench.db"
        conn = sqlite3.connect(str(db_path))
        try:
            conn.execute("PRAGMA journal_mode = WAL")
            conn.execute("PRAGMA synchronous = NORMAL")
            conn.execute("PRAGMA foreign_keys = ON")
            conn.execute(
                """
                CREATE TABLE lexicon_items (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    headword TEXT NOT NULL,
                    cefr_level TEXT NOT NULL,
                    freq_rank INTEGER NOT NULL,
                    chunk_en TEXT NOT NULL,
                    chunk_ru TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE fsrs_cards (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    lexicon_item_id INTEGER NOT NULL,
                    is_suspended INTEGER NOT NULL DEFAULT 0,
                    due TEXT NOT NULL
                )
                """
            )

            lex_rows = [
                (f"word_{i}", levels[i % 5], i + 1, f"chunk for word_{i}", f"перевод {i}")
                for i in range(item_count)
            ]
            t0 = time.perf_counter()
            conn.executemany(
                "INSERT INTO lexicon_items (headword, cefr_level, freq_rank, chunk_en, chunk_ru) "
                "VALUES (?, ?, ?, ?, ?)",
                lex_rows,
            )
            card_rows = [
                (1, i + 1, 0, f"2026-12-{(i % 28) + 1:02d} 10:00:00")
                for i in range(min(card_count, item_count))
            ]
            conn.executemany(
                "INSERT INTO fsrs_cards (user_id, lexicon_item_id, is_suspended, due) "
                "VALUES (?, ?, ?, ?)",
                card_rows,
            )
            conn.execute(
                "CREATE INDEX ix_lexicon_items_cefr_freq ON lexicon_items(cefr_level, freq_rank, id)"
            )
            conn.execute(
                "CREATE INDEX ix_fsrs_cards_user_due ON fsrs_cards(user_id, is_suspended, due)"
            )
            conn.execute(
                "CREATE INDEX ix_fsrs_cards_lex_user ON fsrs_cards(lexicon_item_id, user_id)"
            )
            conn.commit()
            seed_ms = round((time.perf_counter() - t0) * 1000, 2)

            t1 = time.perf_counter()
            page = conn.execute(
                "SELECT l.id, l.headword, c.due FROM lexicon_items l "
                "LEFT JOIN fsrs_cards c ON c.lexicon_item_id = l.id AND c.user_id = 1 "
                "ORDER BY l.cefr_level ASC, l.freq_rank ASC, l.id ASC LIMIT 50 OFFSET 200"
            ).fetchall()
            page_ms = round((time.perf_counter() - t1) * 1000, 2)

            t2 = time.perf_counter()
            due = conn.execute(
                "SELECT id FROM fsrs_cards WHERE user_id = 1 AND is_suspended = 0 "
                "AND due <= '2026-12-20 23:59:59' ORDER BY due ASC LIMIT 25"
            ).fetchall()
            due_ms = round((time.perf_counter() - t2) * 1000, 2)

            t3 = time.perf_counter()
            hits = conn.execute(
                "SELECT id FROM lexicon_items WHERE headword LIKE '%word_42%' LIMIT 50"
            ).fetchall()
            search_ms = round((time.perf_counter() - t3) * 1000, 2)

            return {
                "items": item_count,
                "cards": len(card_rows),
                "seed_and_index_ms": seed_ms,
                "page_50_ms": page_ms,
                "due_queue_25_ms": due_ms,
                "search_like_ms": search_ms,
                "page_rows": len(page),
                "due_rows": len(due),
                "search_rows": len(hits),
                "ok": page_ms < 50.0 and due_ms < 25.0 and search_ms < 50.0,
            }
        finally:
            conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark SQLite scale for 4,500+ lexicon items.")
    parser.add_argument("--items", type=int, default=4500)
    parser.add_argument("--cards", type=int, default=600)
    args = parser.parse_args()
    result = run_scale_benchmark(item_count=args.items, card_count=args.cards)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not result["ok"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
