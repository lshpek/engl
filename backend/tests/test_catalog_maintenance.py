from __future__ import annotations

import json
import sqlite3
from copy import deepcopy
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
        assert conn.execute("SELECT COUNT(*) FROM lexicon_items").fetchone()[0] == 5326

    report = auto_seed_content(db_path)
    assert report.status == "applied"
    with sqlite3.connect(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM lexicon_items").fetchone()[0] == 5325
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
