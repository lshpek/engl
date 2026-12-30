from __future__ import annotations

import sqlite3
from pathlib import Path

from app.services.content_seed_db import ensure_content_columns
from scripts.bench_scale import run_scale_benchmark


def test_ensure_content_columns_creates_composite_indexes(tmp_path: Path) -> None:
    db_path = tmp_path / "idx_check.db"
    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute(
            "CREATE TABLE lexicon_items (id INTEGER PRIMARY KEY, headword TEXT, "
            "cefr_level TEXT, freq_rank INTEGER)"
        )
        conn.execute(
            "CREATE TABLE fsrs_cards (id INTEGER PRIMARY KEY, user_id INTEGER, "
            "is_suspended INTEGER, due TEXT, lexicon_item_id INTEGER)"
        )
        ensure_content_columns(conn)
        lex_idx = {str(r[1]) for r in conn.execute("PRAGMA index_list(lexicon_items)")}
        card_idx = {str(r[1]) for r in conn.execute("PRAGMA index_list(fsrs_cards)")}
    finally:
        conn.close()

    assert "ix_lexicon_items_cefr_freq" in lex_idx
    assert "ix_fsrs_cards_user_due" in card_idx
    assert "ix_fsrs_cards_lex_user" in card_idx


def test_ensure_content_columns_skips_missing_optional_columns(tmp_path: Path) -> None:
    db_path = tmp_path / "minimal_legacy.db"
    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute("CREATE TABLE lexicon_items (id INTEGER PRIMARY KEY, headword TEXT)")
        conn.execute("CREATE TABLE fsrs_cards (id INTEGER PRIMARY KEY, user_id INTEGER)")
        ensure_content_columns(conn)
        lex_idx = {str(r[1]) for r in conn.execute("PRAGMA index_list(lexicon_items)")}
        card_idx = {str(r[1]) for r in conn.execute("PRAGMA index_list(fsrs_cards)")}
    finally:
        conn.close()

    assert "ix_lexicon_items_content_key" in lex_idx
    assert "ix_lexicon_items_cefr_freq" not in lex_idx
    assert "ix_fsrs_cards_user_due" not in card_idx
    assert "ix_fsrs_cards_lex_user" not in card_idx


def test_scale_benchmark_passes_for_4500_items() -> None:
    report = run_scale_benchmark(item_count=4500, card_count=600)
    assert report["items"] == 4500
    assert report["page_rows"] == 50
    assert report["ok"] is True


def test_pwa_offline_and_standalone_invariants() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    sw_text = (repo_root / "frontend" / "src" / "sw.ts").read_text(encoding="utf-8")
    vite_text = (repo_root / "frontend" / "vite.config.ts").read_text(encoding="utf-8")

    assert 'url.pathname.startsWith("/api/")' in sw_text
    assert "showNotification" in sw_text
    assert 'display: "standalone"' in vite_text
