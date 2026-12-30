import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import FSRSCard
from app.schemas.sparring import CriticalErrorOut, LLMSparringOutput

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


@pytest.mark.asyncio
async def test_sparring_turn_active_vocab_and_gap_promote(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as seed_session:
        await seed_bundle_into_db(seed_session, Path("data/pipeline/starter_a1.json"), None)

    async def fake_tts(_text: str, subdir: str = "sparring") -> str | None:
        return None

    async def fake_llm(_sys: str, _hist: list[dict[str, str]]) -> LLMSparringOutput:
        return LLMSparringOutput(
            reply_en="Sure! Anything else for you?",
            reply_ru="Конечно! Что-нибудь ещё?",
            used_target_ids=[],
            critical_error=CriticalErrorOut(
                original="I am want coffee to go",
                natural_recast="I'd like a coffee to go",
                rule_ru="Не ставь 'am' перед обычным глаголом, используй I'd like.",
                error_category="tense",
            ),
            nudge_hint_en="Ask: How much is it?",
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
            assert start_res.status_code == 200
            session_data = start_res.json()
            sid = session_data["session_id"]
            assert len(session_data["targets"]) == 4

            turn_res = await client.post(
                "/api/v1/sparring/turn",
                data={"session_id": str(sid), "text": "I am want a coffee to go, please."},
            )
            assert turn_res.status_code == 200
            turn_data = turn_res.json()
            assert turn_data["status"] == "completed"
            assert turn_data["sparring_done_today"] is True

            user_msg = [m for m in turn_data["messages"] if m["role"] == "user"][0]
            gap_id = user_msg["critical_error"]["gap_id"]
            assert gap_id is not None

            promote_res = await client.post(f"/api/v1/gaps/{gap_id}/promote")
            assert promote_res.status_code == 200
            assert promote_res.json()["card_id"] >= 1

        async with session_factory() as check_session:
            active_cards = (
                await check_session.execute(
                    select(FSRSCard).where(FSRSCard.active_uses_count >= 1)
                )
            ).scalars().all()
            assert len(active_cards) >= 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
