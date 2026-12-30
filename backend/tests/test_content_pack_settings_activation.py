from __future__ import annotations

from pathlib import Path

import pytest

from app.services.content_seed import auto_seed_content
from app.services.content_seed_db import connect
from app.services.profile_settings import ProfileSettingsPatch, update_profile_settings


@pytest.mark.asyncio
async def test_cefr_switch_activates_only_active_unit_within_daily_limit(tmp_path: Path) -> None:
    db_path = tmp_path / "cefr.db"
    auto_seed_content(db_path)

    a2 = await update_profile_settings(
        db_path, ProfileSettingsPatch(cefr_level="A2", daily_new_limit=5)
    )
    assert a2.cefr_level == "A2"
    assert a2.active_unit_slug == "a2-spoken-reductions"
    assert a2.newly_activated == 5
    assert a2.active_fsrs_cards == 11

    with connect(db_path) as conn:
        a2_cards = conn.execute(
            "SELECT COUNT(*) FROM fsrs_cards c "
            "JOIN lexicon_items l ON l.id = c.lexicon_item_id "
            "JOIN units u ON u.id = l.unit_id WHERE u.slug = 'a2-spoken-reductions'"
        ).fetchone()[0]
        total_after_a2 = conn.execute("SELECT COUNT(*) FROM fsrs_cards").fetchone()[0]
    assert a2_cards == 5
    assert total_after_a2 == 11

    b1 = await update_profile_settings(
        db_path, ProfileSettingsPatch(cefr_level="B1", daily_new_limit=10)
    )
    assert b1.active_unit_slug == "b1-phrasal-verbs-core"
    assert b1.newly_activated == 10
    with connect(db_path) as conn:
        b1_cards = conn.execute(
            "SELECT COUNT(*) FROM fsrs_cards c "
            "JOIN lexicon_items l ON l.id = c.lexicon_item_id "
            "JOIN units u ON u.id = l.unit_id WHERE u.slug = 'b1-phrasal-verbs-core'"
        ).fetchone()[0]
        higher_cards = conn.execute(
            "SELECT COUNT(*) FROM fsrs_cards c "
            "JOIN lexicon_items l ON l.id = c.lexicon_item_id "
            "JOIN units u ON u.id = l.unit_id WHERE u.cefr_level IN ('B2', 'C1')"
        ).fetchone()[0]
        total = conn.execute("SELECT COUNT(*) FROM fsrs_cards").fetchone()[0]
    assert b1_cards == 10
    assert higher_cards == 0
    assert total == 21
