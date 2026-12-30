import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import FSRSReviewLog

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


@pytest.mark.asyncio
async def test_quest_queue_and_fsrs_review_flow() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with session_factory() as seed_session:
        await seed_bundle_into_db(
            seed_session,
            Path("data/pipeline/starter_a1.json"),
            manifest_path=None,
        )

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            quest_res = await client.get("/api/v1/quest/today")
            assert quest_res.status_code == 200
            quest_data = quest_res.json()
            assert quest_data["due_cards_count"] == 6
            assert quest_data["unit_id"] is not None

            queue_res = await client.get("/api/v1/fsrs/queue")
            assert queue_res.status_code == 200
            queue_data = queue_res.json()
            assert queue_data["total_due"] == 6
            first_card = queue_data["cards"][0]
            assert "good" in first_card["intervals"]

            review_res = await client.post(
                "/api/v1/fsrs/review",
                json={
                    "card_id": first_card["card_id"],
                    "rating": 3,
                    "review_duration_ms": 2400,
                },
            )
            assert review_res.status_code == 200
            review_data = review_res.json()
            assert review_data["remaining_due"] == 5

            unit_res = await client.get(f"/api/v1/units/{quest_data['unit_id']}")
            assert unit_res.status_code == 200
            assert len(unit_res.json()["lexicon_items"]) == 6

        async with session_factory() as check_session:
            logs_count = (
                await check_session.execute(select(func.count(FSRSReviewLog.id)))
            ).scalar_one()
            assert logs_count == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
