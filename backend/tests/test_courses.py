from __future__ import annotations

import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient

from app.api import courses as courses_api
from app.main import app
from app.services.content_seed import auto_seed_content
from app.services.course_catalog import load_catalog
from app.services.course_recommender import rank_videos
from app.services.course_service import get_course_overview, mark_video_watched
from app.services.profile_settings import ProfileSettingsPatch, update_profile_settings

FOCUSES = {"pronunciation", "listening", "vocabulary", "grammar", "speaking", "writing"}


def test_catalog_is_curated_and_internally_consistent() -> None:
    catalog = load_catalog()
    assert catalog["version"] == "2026.12.31.1"
    assert catalog["verified_on"] == "2026-12-31"
    assert [stage["level"] for stage in catalog["stages"]] == ["A1", "A2", "B1", "B2"]
    assert catalog["goal"]["target_level"] == "B2"
    assert len(catalog["strands"]) == 4

    providers = {provider["id"]: provider for provider in catalog["providers"]}
    assert {"usalearns", "bbc", "britishcouncil", "voa", "elllo", "cambridge", "ted"} <= set(providers)
    bbc = providers["bbc"]
    assert any("Pronunciation" in module["title"] for module in bbc["modules"])
    assert bbc["url"].startswith("https://www.bbc.co.uk/learningenglish")

    modules = {
        module["id"]: provider
        for provider in catalog["providers"]
        for module in provider["modules"]
    }
    for stage in catalog["stages"]:
        assert stage["can_do"] and stage["checkpoint"] and stage["plan"]
        for reference in stage["courses"]:
            assert reference["module_id"] in modules
            assert modules[reference["module_id"]]["id"] == reference["provider_id"]

    ids: list[str] = []
    for video in catalog["videos"]:
        ids.append(video["id"])
        assert re.fullmatch(r"[A-Za-z0-9_-]{11}", video["youtube_id"])
        assert video["focus"] in FOCUSES
        assert video["levels"] and set(video["levels"]) <= {"A1", "A2", "B1", "B2"}
        assert video["provider_id"] in providers
        assert video["title"] and video["description"] and video["task"] and video["duration"]
        assert all(slug in catalog["unit_focus"] for slug in video["unit_slugs"])
        assert ".mp4" not in video["title"].lower()
    assert len(ids) == len(set(ids)) == 205
    assert {video["focus"] for video in catalog["videos"]} == FOCUSES
    coverage = {
        level
        for video in catalog["videos"]
        for level in video["levels"]
    }
    assert coverage == {"A1", "A2", "B1", "B2"}
    for level, minimum in {"A1": 40, "A2": 60, "B1": 150, "B2": 130}.items():
        assert sum(level in video["levels"] for video in catalog["videos"]) >= minimum


def test_ranker_prefers_current_unit_then_rotates_watched_videos() -> None:
    videos = load_catalog()["videos"]
    first = rank_videos(
        videos,
        level="B1",
        unit_slug="b1-phrasal-verbs-core",
        unit_title="Core Phrasal Verbs",
        focuses=["grammar", "vocabulary"],
    )
    assert len(first) == 3
    by_id = {video["id"]: video for video in videos}
    for item in first[:2]:
        assert "b1-phrasal-verbs-core" in by_id[item["video_id"]]["unit_slugs"]
        assert "К юниту" in item["reason"]
    assert "К юниту" in first[0]["reason"]
    assert by_id[first[2]["video_id"]]["focus"] in {"grammar", "vocabulary"}

    watched = {item["video_id"] for item in first}
    second = rank_videos(
        videos,
        level="B1",
        unit_slug="b1-phrasal-verbs-core",
        unit_title="Core Phrasal Verbs",
        focuses=["grammar", "vocabulary"],
        watched_ids=watched,
    )
    assert second
    assert not watched & {item["video_id"] for item in second}


def test_rank_falls_back_to_watched_when_catalog_is_exhausted() -> None:
    videos = load_catalog()["videos"]
    watched = {video["id"] for video in videos}
    ranked = rank_videos(
        videos,
        level="B1",
        unit_slug="b1-cause-effect",
        unit_title="Cause and Effect",
        focuses=["grammar", "speaking"],
        watched_ids=watched,
    )
    assert len(ranked) == 3
    assert all(item["video_id"] in watched for item in ranked)


@pytest.mark.asyncio
async def test_overview_is_personalized_and_progress_is_idempotent(tmp_path: Path) -> None:
    db_path = tmp_path / "courses.db"
    auto_seed_content(db_path)

    overview = await get_course_overview(db_path)
    assert overview.current_level == "A1"
    assert overview.active_unit is not None
    assert overview.active_unit.slug == "a1-unit-01-morning-coffee"
    assert [stage.level for stage in overview.stages] == ["A1", "A2", "B1", "B2"]
    assert [stage.state for stage in overview.stages] == ["current", "next", "next", "next"]
    assert [len(stage.units) for stage in overview.stages] == [17, 14, 20, 11]
    assert overview.stats.videos_total == len(overview.videos) == 205
    assert overview.stats.videos_watched == 0
    assert overview.recommendations
    assert overview.recommendations[0].video.embed_url.startswith(
        "https://www.youtube-nocookie.com/embed/"
    )
    assert "/media/" not in overview.recommendations[0].video.embed_url

    first_id = overview.recommendations[0].video.id
    marked = await mark_video_watched(db_path, first_id)
    assert marked.watched is True and marked.watched_count == 1
    marked_again = await mark_video_watched(db_path, first_id)
    assert marked_again.watched_count == 1

    refreshed = await get_course_overview(db_path)
    assert refreshed.stats.videos_watched == 1
    assert next(video for video in refreshed.videos if video.id == first_id).watched is True
    assert first_id not in {item.video.id for item in refreshed.recommendations}


@pytest.mark.asyncio
async def test_overview_follows_cefr_setting_and_marks_passed_stages(tmp_path: Path) -> None:
    db_path = tmp_path / "courses-b2.db"
    auto_seed_content(db_path)
    updated = await update_profile_settings(db_path, ProfileSettingsPatch(cefr_level="B2"))
    assert updated.cefr_level == "B2"

    overview = await get_course_overview(db_path)
    assert overview.current_level == "B2"
    assert overview.active_unit is not None and overview.active_unit.cefr_level == "B2"
    assert [stage.state for stage in overview.stages] == ["passed", "passed", "passed", "current"]
    b2 = overview.stages[-1]
    assert b2.level == "B2" and b2.courses and b2.units
    assert overview.recommendations[0].video.id


@pytest.mark.asyncio
async def test_courses_api_reads_overview_and_rejects_unknown_video(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_path = tmp_path / "courses-api.db"
    auto_seed_content(db_path)
    fake_settings = SimpleNamespace(database_url=f"sqlite+aiosqlite:///{db_path}")
    monkeypatch.setattr(courses_api, "get_settings", lambda: fake_settings)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/api/v1/courses/overview")
        assert response.status_code == 200
        data = response.json()
        assert data["goal"]["target_level"] == "B2"
        assert len(data["videos"]) == 205
        assert data["stages"][0]["plan"]

        video_id = data["recommendations"][0]["video"]["id"]
        response = await client.post(f"/api/v1/courses/videos/{video_id}/watched")
        assert response.status_code == 200
        assert response.json() == {"video_id": video_id, "watched": True, "watched_count": 1}

        response = await client.post("/api/v1/courses/videos/not-a-real-video/watched")
        assert response.status_code == 404
