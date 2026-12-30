from __future__ import annotations

import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
import pytest

from app.services.profile_settings import ProfileSettingsPatch, update_profile_settings
from app.services.push_store import (
    PushKeys,
    PushSubscriptionPayload,
    count_push_subscriptions,
    delete_push_subscription,
    save_push_subscription,
)
from app.services.vault_export import (
    UTF8_BOM,
    build_seven_day_summary,
    export_vault_data,
    format_vault_csv_bom,
)


def _init_demo_db(db_path: Path) -> None:
    conn = sqlite3.connect(str(db_path))
    conn.execute("CREATE TABLE units (id INTEGER PRIMARY KEY, order_idx INTEGER UNIQUE, slug TEXT UNIQUE, title TEXT, cefr_level TEXT)")
    conn.execute(
        "CREATE TABLE lexicon_items (id INTEGER PRIMARY KEY, unit_slug TEXT, word TEXT, pos TEXT, "
        "cefr_level TEXT, chunk_en TEXT, chunk_ru TEXT, cloze_sentence_en TEXT, sentence_ru TEXT, usage_tip_ru TEXT)"
    )
    conn.execute("CREATE TABLE fsrs_cards (id INTEGER PRIMARY KEY, lexicon_item_id INTEGER UNIQUE, stability REAL, is_suspended INTEGER)")
    conn.execute("CREATE TABLE fsrs_review_logs (id INTEGER PRIMARY KEY, reviewed_at TEXT)")
    conn.execute("CREATE TABLE notebook_entries (id INTEGER PRIMARY KEY, title TEXT, body TEXT)")
    conn.execute("INSERT INTO units (order_idx, slug, title, cefr_level) VALUES (1, 'a2_u1', 'A2 Unit 1', 'A2')")
    for i in range(40):
        conn.execute(
            "INSERT INTO lexicon_items (unit_slug, word, pos, cefr_level, chunk_en, chunk_ru, cloze_sentence_en, sentence_ru, usage_tip_ru) "
            "VALUES ('a2_u1', ?, 'verb', 'A2', ?, ?, 'Try ___ now', 'Попробуй', ?)",
            (f"word{i}", f"chunk {i}", f"чанк {i}", '=HYPERLINK("x")'),
        )
    now = datetime(2026, 12, 27, 10, 0, tzinfo=timezone.utc)
    conn.execute("INSERT INTO fsrs_review_logs (reviewed_at) VALUES (?)", (now.isoformat(),))
    conn.execute("INSERT INTO fsrs_review_logs (reviewed_at) VALUES (?)", ((now - timedelta(days=1)).isoformat(),))
    conn.execute("INSERT INTO notebook_entries (title, body) VALUES ('Заметка', 'Помнить про предлоги')")
    conn.commit()
    conn.close()


@pytest.mark.asyncio
async def test_cefr_switch_caps_fsrs_cards(tmp_path: Path) -> None:
    db_path = tmp_path / "app.db"
    _init_demo_db(db_path)
    res = await update_profile_settings(db_path, ProfileSettingsPatch(cefr_level="A2", daily_new_limit=10))
    assert res.cefr_level == "A2"
    assert res.active_unit_slug == "a2_u1"
    assert res.active_fsrs_cards == 10
    assert res.newly_activated == 10


@pytest.mark.asyncio
async def test_push_delete_is_idempotent(tmp_path: Path) -> None:
    db_path = tmp_path / "app.db"
    assert await delete_push_subscription(db_path, "https://push.test/missing") == 0
    sub = PushSubscriptionPayload(endpoint="https://push.test/1", keys=PushKeys(p256dh="pk", auth="ak"))
    await save_push_subscription(db_path, sub)
    assert await count_push_subscriptions(db_path) == 1
    assert await delete_push_subscription(db_path, "https://push.test/1") == 1
    assert await delete_push_subscription(db_path, "https://push.test/1") == 0


@pytest.mark.asyncio
async def test_summary_and_csv_bom_export(tmp_path: Path) -> None:
    db_path = tmp_path / "app.db"
    _init_demo_db(db_path)
    now = datetime(2026, 12, 27, 10, 0, tzinfo=timezone.utc)
    summary = await build_seven_day_summary(db_path, days=7, now_utc=now)
    assert summary["reviewed_count"] == 2
    assert summary["streak_days"] == 2

    exported = await export_vault_data(db_path)
    assert len(exported["lexicon_items"]) == 40
    assert len(exported["notes"]) == 1
    csv_text = format_vault_csv_bom(exported)
    assert csv_text.startswith(UTF8_BOM)
    assert "'=HYPERLINK" in csv_text
