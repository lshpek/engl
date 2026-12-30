from __future__ import annotations

import json
import sqlite3
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path

import pytest

from app.services.content_pack import load_content_pack
from app.services.content_seed import auto_seed_content
from app.services.profile_settings import (
    ProfileSettingsPatch,
    get_profile_settings,
    update_profile_settings,
)
from scripts.pipeline import catalog_ranks


def test_reseed_prunes_stale_unreferenced_lexicon_rows(tmp_path: Path) -> None:
    db_path = tmp_path / "upgrade.db"
    auto_seed_content(db_path)
    with sqlite3.connect(db_path) as conn:
        columns = [
            row[1]
            for row in conn.execute("PRAGMA table_info(lexicon_items)").fetchall()
            if row[1] not in {"id", "content_key"}
        ]
        column_sql = ", ".join(columns)
        conn.execute(
            f"INSERT INTO lexicon_items ({column_sql}, content_key) "
            f"SELECT {column_sql}, 'retired-test-key' FROM lexicon_items WHERE id = 1"
        )
        conn.execute("UPDATE content_pack_state SET digest = 'forced-reapply' WHERE id = 1")
        conn.commit()
        assert conn.execute("SELECT COUNT(*) FROM lexicon_items").fetchone()[0] == 5251

    report = auto_seed_content(db_path)
    assert report.status == "applied"
    with sqlite3.connect(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM lexicon_items").fetchone()[0] == 5250
        assert conn.execute(
            "SELECT COUNT(*) FROM lexicon_items WHERE content_key = 'retired-test-key'"
        ).fetchone()[0] == 0


@pytest.mark.asyncio
async def test_legacy_c1_profile_is_migrated_to_b2_not_a1(tmp_path: Path) -> None:
    db_path = tmp_path / "legacy_settings.db"
    auto_seed_content(db_path)
    await get_profile_settings(db_path)
    with sqlite3.connect(db_path) as conn:
        conn.execute("UPDATE user_settings SET cefr_level = 'C1' WHERE id = 1")
        conn.commit()

    shown = await get_profile_settings(db_path)
    assert shown.cefr_level == "B2"

    with sqlite3.connect(db_path) as conn:
        conn.execute("UPDATE user_settings SET cefr_level = 'C1' WHERE id = 1")
        conn.commit()
    updated = await update_profile_settings(db_path, ProfileSettingsPatch(daily_new_limit=7))
    assert updated.cefr_level == "B2"
    assert updated.daily_new_limit == 7
    with sqlite3.connect(db_path) as conn:
        assert conn.execute("SELECT cefr_level FROM user_settings WHERE id = 1").fetchone()[0] == "B2"


@pytest.mark.asyncio
async def test_learning_settings_sync_to_real_fsrs_user(tmp_path: Path) -> None:
    db_path = tmp_path / "learning_settings.db"
    auto_seed_content(db_path)
    initial = await get_profile_settings(db_path)
    assert initial.daily_new_limit == 8
    assert initial.desired_retention == 0.90

    updated = await update_profile_settings(
        db_path,
        ProfileSettingsPatch(cefr_level="B2", daily_new_limit=23, desired_retention=0.85),
    )
    assert updated.cefr_level == "B2"
    assert updated.daily_new_limit == 23
    assert updated.desired_retention == 0.85
    with sqlite3.connect(db_path) as conn:
        assert conn.execute(
            "SELECT cefr_level, daily_new_limit, desired_retention FROM user_settings WHERE id = 1"
        ).fetchone() == ("B2", 23, 0.85)
        assert conn.execute(
            "SELECT cefr_level, daily_new_limit, desired_retention FROM users WHERE id = 1"
        ).fetchone() == ("B2", 23, 0.85)

    partial = await update_profile_settings(db_path, ProfileSettingsPatch(daily_new_limit=17))
    assert partial.cefr_level == "B2"
    assert partial.daily_new_limit == 17
    assert partial.desired_retention == 0.85
    with sqlite3.connect(db_path) as conn:
        assert conn.execute(
            "SELECT cefr_level, daily_new_limit, desired_retention FROM users WHERE id = 1"
        ).fetchone() == ("B2", 17, 0.85)


@pytest.mark.asyncio
async def test_partial_settings_patch_preserves_runtime_limits(tmp_path: Path) -> None:
    db_path = tmp_path / "partial_settings.db"
    auto_seed_content(db_path)
    updated = await update_profile_settings(db_path, ProfileSettingsPatch(cefr_level="A2"))
    assert updated.cefr_level == "A2"
    assert updated.daily_new_limit == 8
    assert updated.desired_retention == 0.90
    with sqlite3.connect(db_path) as conn:
        assert conn.execute(
            "SELECT cefr_level, daily_new_limit, desired_retention FROM users WHERE id = 1"
        ).fetchone() == ("A2", 8, 0.90)


@pytest.mark.asyncio
async def test_limit_change_uses_todays_unit_and_resets_completion(tmp_path: Path) -> None:
    db_path = tmp_path / "limit_change.db"
    auto_seed_content(db_path)
    today = datetime.now(timezone.utc).date().isoformat()
    with sqlite3.connect(db_path) as conn:
        unit = conn.execute(
            "SELECT id, slug FROM units WHERE slug = 'ngsl-a1-vol-021'"
        ).fetchone()
        assert unit is not None
        conn.execute(
            "INSERT INTO daily_quests (user_id, quest_date, unit_id, fsrs_done, input_done, shadowing_done, sparring_done, is_mini_mode, minutes_spent) "
            "VALUES (1, ?, ?, 1, 0, 0, 0, 0, 0)",
            (today, int(unit[0])),
        )
        conn.commit()

    updated = await update_profile_settings(db_path, ProfileSettingsPatch(daily_new_limit=23))
    assert updated.newly_activated == 23
    assert updated.daily_new_limit == 23
    assert updated.active_unit_slug == "ngsl-a1-vol-021"
    with sqlite3.connect(db_path) as conn:
        assert conn.execute(
            "SELECT fsrs_done FROM daily_quests WHERE user_id = 1 AND quest_date = ?", (today,)
        ).fetchone()[0] == 0
        assert conn.execute(
            "SELECT COUNT(*) FROM fsrs_cards c JOIN lexicon_items l ON l.id = c.lexicon_item_id "
            "WHERE l.unit_id = ?", (int(unit[0]),)
        ).fetchone()[0] == 23


@pytest.mark.asyncio
async def test_level_change_moves_todays_quest_to_new_level_unit(tmp_path: Path) -> None:
    db_path = tmp_path / "level_change.db"
    auto_seed_content(db_path)
    today = datetime.now(timezone.utc).date().isoformat()
    with sqlite3.connect(db_path) as conn:
        first = conn.execute("SELECT id FROM units ORDER BY order_idx LIMIT 1").fetchone()
        assert first is not None
        conn.execute(
            "INSERT INTO daily_quests (user_id, quest_date, unit_id, fsrs_done, input_done, shadowing_done, sparring_done, is_mini_mode, minutes_spent) "
            "VALUES (1, ?, ?, 1, 0, 0, 0, 0, 0)",
            (today, int(first[0])),
        )
        conn.commit()
    updated = await update_profile_settings(db_path, ProfileSettingsPatch(cefr_level="B2"))
    assert updated.cefr_level == "B2"
    assert updated.newly_activated > 0
    with sqlite3.connect(db_path) as conn:
        row = conn.execute(
            "SELECT u.cefr_level, u.slug, q.fsrs_done FROM daily_quests q "
            "JOIN units u ON u.id = q.unit_id WHERE q.user_id = 1 AND q.quest_date = ?", (today,)
        ).fetchone()
        assert row[0] == "B2"
        assert row[1] == updated.active_unit_slug
        assert row[2] == 0


def test_global_rank_is_idempotent_and_new_fallback_does_not_jump_legacy(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(catalog_ranks, "RANKS_PATH", tmp_path / "ranks.json")
    pack = load_content_pack()
    units = [unit.model_dump(by_alias=True) for unit in pack.units]
    payload = json.loads(Path("scripts/pipeline/content/frequency_ranks.json").read_text(encoding="utf-8"))

    catalog_ranks.recompute_global_ranks(units, payload)
    first = {h: v["rank"] for h, v in payload["ranks"].items()}
    fallback = next(h for h, v in payload["ranks"].items() if v["basis"] == "slang_list")

    catalog_ranks.recompute_global_ranks(units, payload)
    assert {h: v["rank"] for h, v in payload["ranks"].items()} == first

    extended = deepcopy(units)
    extended.append(
        {
            "lexicon_items": [
                {
                    "headword": "zzzznotaword",
                    "pos": "noun",
                    "cefr_level": "B1",
                    "freq_rank": 1,
                }
            ]
        }
    )
    catalog_ranks.recompute_global_ranks(extended, payload)
    assert payload["ranks"]["zzzznotaword"]["rank"] > payload["ranks"][fallback]["rank"]
    assert payload["ranks"][fallback]["rank"] == first[fallback]
