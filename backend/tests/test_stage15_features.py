import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import FSRSCard, FSRSReviewLog, UserGap
from app.prompts.sparring_prompt import build_sparring_system_prompt

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


def test_sparring_prompt_includes_recent_gaps() -> None:
    prompt = build_sparring_system_prompt(
        cefr_level="A1",
        scenario_title="Coffee Shop",
        ai_role="Barista",
        user_goal_ru="Order coffee",
        remaining_targets=[],
        all_targets=[],
        turn_count=0,
        max_turns=6,
        recent_gaps=[{"original": "I am want coffee", "natural_recast": "I'd like coffee"}],
    )
    assert "RECENT_USER_MISTAKES" in prompt
    assert "I'd like coffee" in prompt


@pytest.mark.asyncio
async def test_enroll_endpoint_and_leech_filter() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as seed_session:
        await seed_bundle_into_db(seed_session, Path("data/pipeline/starter_a1.json"), None)
        seed_session.add(
            UserGap(
                user_id=1,
                original_attempt="I go yesterday",
                corrected_chunk_en="I went yesterday",
                explanation_ru="Past Simple",
                error_category="tense",
            )
        )
        # Simulate 5 lapses on card_id=1 -> becomes leech
        for _ in range(5):
            seed_session.add(FSRSReviewLog(card_id=1, rating=1, review_duration_ms=500, state_before=1))
        await seed_session.commit()

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Item 7 belongs to Unit 2 (not enrolled yet)
            enr1 = await client.post("/api/v1/fsrs/enroll/7")
            assert enr1.status_code == 200
            assert enr1.json()["created"] is True

            # Idempotent second call
            enr2 = await client.post("/api/v1/fsrs/enroll/7")
            assert enr2.status_code == 200
            assert enr2.json()["created"] is False

            # Leech filter returns card_id=1 item
            leech_res = await client.get("/api/v1/vault/lexicon?status=leech")
            assert leech_res.status_code == 200
            leech_items = leech_res.json()["items"]
            assert len(leech_items) == 1
            assert leech_items[0]["is_leech"] is True
            assert leech_items[0]["lapses_count"] == 5
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
