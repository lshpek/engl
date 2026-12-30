import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import FSRSCard, LexiconItem, User
from app.services.fsrs_service import resolve_card_retention

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


def test_differentiated_retention_policy() -> None:
    user = User(id=1, cefr_level="B2", daily_new_limit=8, desired_retention=0.90)
    card = FSRSCard(id=1, user_id=1, lexicon_item_id=1, active_uses_count=0)

    b2_passive = LexiconItem(
        id=1, headword="nuance", pos="noun", cefr_level="B2",
        chunk_en="subtle nuance", chunk_ru="тонкий нюанс",
        cloze_sentence_en="A ___.", cloze_target="subtle nuance", sentence_ru="Нюанс.",
        source="ngsl",
    )
    assert resolve_card_retention(user, b2_passive, card) == 0.85

    gap_item = LexiconItem(
        id=2, headword="depend", pos="phrase", cefr_level="B2",
        chunk_en="depend on", chunk_ru="зависеть от",
        cloze_sentence_en="It ___.", cloze_target="depends on", sentence_ru="Зависит.",
        source="user_gap",
    )
    assert resolve_card_retention(user, gap_item, card) == 0.90


@pytest.mark.asyncio
async def test_leech_auto_suspend_and_rewrite_unsuspend() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as seed_session:
        await seed_bundle_into_db(seed_session, Path("data/pipeline/starter_a1.json"), None)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            last_res = None
            for _ in range(4):
                last_res = await client.post(
                    "/api/v1/fsrs/review",
                    json={"card_id": 1, "rating": 1, "review_duration_ms": 900},
                )
                assert last_res.status_code == 200

            assert last_res is not None
            body = last_res.json()
            assert body["is_leech"] is True
            assert body["auto_suspended"] is True

            # Rewriting the leech example unsuspends the card so it returns to practice
            rw = await client.post("/api/v1/vault/leeches/1/rewrite")
            assert rw.status_code == 200

            async with session_factory() as check_session:
                card = (await check_session.execute(select(FSRSCard).where(FSRSCard.id == 1))).scalar_one()
                assert card.is_suspended is False
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
