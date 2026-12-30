import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import UserGap
from app.prompts.sparring_prompt import build_sparring_system_prompt, resolve_feedback_mode
from app.schemas.sparring import CriticalErrorOut, LLMSparringOutput

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


def test_cefr_feedback_modes_in_prompt() -> None:
    assert resolve_feedback_mode("A1") == "explicit"
    assert resolve_feedback_mode("B2") == "recast_debrief"
    assert resolve_feedback_mode("C2") == "recast_debrief"

    p_a1 = build_sparring_system_prompt(
        cefr_level="A1", scenario_title="Cafe", ai_role="Barista", user_goal_ru="Order",
        remaining_targets=[], all_targets=[], turn_count=0, max_turns=6,
    )
    assert "A1-A2 EXPLICIT" in p_a1

    p_c1 = build_sparring_system_prompt(
        cefr_level="C1", scenario_title="Pitch", ai_role="VC", user_goal_ru="Negotiate",
        remaining_targets=[], all_targets=[], turn_count=0, max_turns=6,
    )
    assert "DELAYED DEBRIEFING" in p_c1


@pytest.mark.asyncio
async def test_repeating_gap_auto_promotes_and_debrief_returned(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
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
                original_attempt="I am want tea",
                corrected_chunk_en="I'd like tea",
                explanation_ru="Не ставь am перед want",
                error_category="tense",
            )
        )
        await seed_session.commit()

    async def fake_tts(_text: str, subdir: str = "sparring") -> str | None:
        return None

    async def fake_llm(_sys: str, _hist: list[dict[str, str]]) -> LLMSparringOutput:
        return LLMSparringOutput(
            reply_en="Sure, here is your coffee!",
            reply_ru="Конечно, вот ваш кофе!",
            used_target_ids=[],
            critical_error=CriticalErrorOut(
                original="I am want coffee",
                natural_recast="I'd like coffee",
                rule_ru="Используй I'd like вместо I am want.",
                error_category="tense",
            ),
            mission_complete=True,
        )

    monkeypatch.setattr("app.services.sparring_service.synthesize_cached_tts", fake_tts)
    monkeypatch.setattr("app.services.gap_service.synthesize_cached_tts", fake_tts)
    monkeypatch.setattr("app.services.sparring_service.generate_sparring_reply", fake_llm)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            start_res = await client.post("/api/v1/sparring/start", json={"unit_id": 1})
            sid = start_res.json()["session_id"]

            turn_res = await client.post(
                "/api/v1/sparring/turn",
                data={"session_id": str(sid), "text": "I am want coffee"},
            )
            assert turn_res.status_code == 200
            data = turn_res.json()
            assert data["status"] == "completed"
            assert len(data["debrief"]) == 1
            assert data["debrief"][0]["promoted_to_card_id"] is not None
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
