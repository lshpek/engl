import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import FSRSCard

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


@pytest.mark.asyncio
async def test_select_unit_does_not_flood_fsrs_and_leech_rewrite() -> None:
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
            # Initially 6 cards from Unit 1
            await client.post("/api/v1/quest/select-unit", json={"unit_id": 2})
            await client.post("/api/v1/quest/select-unit", json={"unit_id": 3})

            async with session_factory() as check_session:
                total_cards = (
                    await check_session.execute(select(func.count(FSRSCard.id)))
                ).scalar_one()
                assert total_cards == 6  # No flooding from browsing units

            # Rewrite leech endpoint works cleanly even without external LLM key
            rw = await client.post("/api/v1/vault/leeches/1/rewrite")
            assert rw.status_code == 200
            assert rw.json()["lexicon_item_id"] == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
