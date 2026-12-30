from __future__ import annotations

from pathlib import Path

import pytest

from app.services.content_pack import load_content_pack
from app.services.content_seed import auto_seed_content
from app.services.profile_settings import ProfileSettingsPatch, update_profile_settings
from scripts.pipeline.content_report import build_coverage_report


def test_coverage_report_has_no_missing_required_groups() -> None:
    report = build_coverage_report()
    assert report["version"] == "2026.12.30.11"
    assert report["missing_required_groups"] == {}
    assert report["by_cefr"] == {"A1": 1081, "A2": 1367, "B1": 2253, "B2": 624}
    assert report["units_by_cefr"] == {"A1": 17, "A2": 14, "B1": 20, "B2": 11}
    assert report["items_total"] == 5325


@pytest.mark.asyncio
async def test_profile_settings_switches_to_b2_and_activates_first_unit(tmp_path: Path) -> None:
    db_path = tmp_path / "b2_settings.db"
    auto_seed_content(db_path)

    updated = await update_profile_settings(
        db_path, ProfileSettingsPatch(cefr_level="B2", daily_new_limit=6)
    )
    assert updated.cefr_level == "B2"
    assert updated.active_unit_slug == "b2-evaluative-nuance"
    assert updated.newly_activated == 6


def test_modals_unit_covers_all_core_modals_and_equivalents() -> None:
    pack = load_content_pack()
    modal_units = [u for u in pack.units if u.slug == "a2-modals-and-equivalents"]
    assert len(modal_units) == 1
    headwords = {item.headword.lower() for item in modal_units[0].lexicon_items}
    expected = {
        "can", "may", "must", "should", "will", "shall",
        "need", "dare", "be able to", "be allowed to", "used to",
    }
    assert expected <= headwords
