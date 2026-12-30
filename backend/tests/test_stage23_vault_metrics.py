import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import FSRSCard, ShadowingAttempt, SparringMessage, SparringSession, UserGap

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


@pytest.mark.asyncio
async def test_vault_overview_real_metrics() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as seed_session:
        await seed_bundle_into_db(seed_session, Path("data/pipeline/starter_a1.json"), None)
        cards = list((await seed_session.execute(select(FSRSCard))).scalars().all())
        cards[0].stability = 25.0
        cards[0].active_uses_count = 2
        cards[1].stability = 95.0
        cards[1].active_uses_count = 0

        seed_session.add(
            ShadowingAttempt(
                user_id=1,
                unit_id=1,
                sentence_idx=0,
                provider="groq_jiwer",
                pron_score=88.0,
                accuracy_score=90.0,
                fluency_score=80.0,
                completeness_score=95.0,
                word_breakdown_json=[],
            )
        )
        sess = SparringSession(
            user_id=1,
            unit_id=1,
            scenario_title="Cafe",
            cefr_level="A1",
            target_lexicon_ids=[1],
            used_lexicon_ids=[1],
            status="completed",
            turn_count=1,
        )
        seed_session.add(sess)
        await seed_session.flush()
        seed_session.add(
            SparringMessage(
                session_id=sess.id,
                role="user",
                content_text="I would like a large coffee to go please thank you very much",
                detected_target_ids=[1],
            )
        )
        seed_session.add(
            UserGap(
                user_id=1,
                source_session_id=sess.id,
                original_attempt="I am want coffee",
                corrected_chunk_en="I'd like coffee",
                explanation_ru="Не ставь am перед want",
                error_category="tense",
            )
        )
        await seed_session.commit()

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.get("/api/v1/vault/overview")
            assert res.status_code == 200
            ov = res.json()
            assert ov["stable_21d_count"] == 2
            assert ov["stable_90d_count"] == 1
            assert ov["passive_to_active_pct"] == 50.0
            assert ov["avg_pron_score"] == 88.0
            assert ov["estimated_wpm"] == 145
            assert ov["error_density_per_100_words"] > 0.0
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
