from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.services.roadmap_service import build_roadmap_365


def test_roadmap_365_invariants() -> None:
    rm = build_roadmap_365()
    assert rm.total_days == 365
    assert [p.level for p in rm.phases] == ["A0", "A1", "A2", "B1", "B2"]
    assert sum(s.share_pct for s in rm.strands) == 100
    assert len(rm.strands) == 4
    assert len(rm.daily_template) == 4
    assert len(rm.weeks) == 52
    assert rm.weeks[0].day_start == 1
    assert rm.weeks[-1].day_end == 365

    expected_start = 1
    for phase in rm.phases:
        assert phase.day_start == expected_start
        assert phase.day_end - phase.day_start + 1 == phase.days_count
        assert len(phase.grammar_syllabus) >= 4
        assert phase.free_anchors
        for anchor in phase.free_anchors:
            assert anchor.url.startswith("https://")
        expected_start = phase.day_end + 1
    assert expected_start == 366


@pytest.mark.asyncio
async def test_roadmap_365_endpoint() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/v1/courses/roadmap-365")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_days"] == 365
    assert len(data["phases"]) == 5
    assert len(data["weeks"]) == 52
