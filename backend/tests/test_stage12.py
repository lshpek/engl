import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


@pytest.mark.asyncio
async def test_vault_overview_lexicon_and_optimizer_threshold() -> None:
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
            ov_res = await client.get("/api/v1/vault/overview")
            assert ov_res.status_code == 200
            ov = ov_res.json()
            assert ov["total_lexicon"] == 18
            assert ov["optimizer_ready"] is False
            assert len(ov["forecast_7d"]) == 7

            lex_res = await client.get("/api/v1/vault/lexicon?search=coffee&cefr=A1")
            assert lex_res.status_code == 200
            assert lex_res.json()["total"] >= 1

            opt_res = await client.post("/api/v1/fsrs/optimize")
            assert opt_res.status_code == 200
            assert opt_res.json()["optimized"] is False
            assert opt_res.json()["required_reviews"] == 512
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
