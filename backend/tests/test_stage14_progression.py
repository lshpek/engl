import importlib
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import DailyQuest

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


@pytest.mark.asyncio
async def test_unit_list_manual_select_and_auto_progression() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as seed_session:
        await seed_bundle_into_db(seed_session, Path("data/pipeline/starter_a1.json"), None)
        yesterday = datetime.now(timezone.utc).date() - timedelta(days=1)
        seed_session.add(
            DailyQuest(
                user_id=1,
                quest_date=yesterday,
                unit_id=1,
                fsrs_done=True,
                input_done=True,
                shadowing_done=True,
                sparring_done=True,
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
            units_res = await client.get("/api/v1/units")
            assert units_res.status_code == 200
            assert len(units_res.json()) == 3

            # Because yesterday's Unit 1 was completed, today auto-advances to Unit 2
            quest_res = await client.get("/api/v1/quest/today")
            assert quest_res.status_code == 200
            assert quest_res.json()["unit_id"] == 2

            # Manual switch to Unit 3
            switch_res = await client.post("/api/v1/quest/select-unit", json={"unit_id": 3})
            assert switch_res.status_code == 200
            assert switch_res.json()["unit_id"] == 3
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
