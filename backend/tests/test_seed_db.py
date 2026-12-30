import importlib
from pathlib import Path

import pytest
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas
from app.models import FSRSCard, LexiconItem, Unit, User

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


@pytest.mark.asyncio
async def test_seed_starter_a1_is_idempotent() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    bundle_path = Path("data/pipeline/starter_a1.json")

    async with session_factory() as session:
        first = await seed_bundle_into_db(session, bundle_path, manifest_path=None)
        second = await seed_bundle_into_db(session, bundle_path, manifest_path=None)

        user_count = (await session.execute(select(func.count(User.id)))).scalar_one()
        unit_count = (await session.execute(select(func.count(Unit.id)))).scalar_one()
        lex_count = (await session.execute(select(func.count(LexiconItem.id)))).scalar_one()
        card_count = (await session.execute(select(func.count(FSRSCard.id)))).scalar_one()

    assert first["units"] == 3
    assert first["lexicon_items"] == 18
    assert first["initial_cards"] == 6
    assert second["initial_cards"] == 0
    assert user_count == 1
    assert unit_count == 3
    assert lex_count == 18
    assert card_count == 6

    await engine.dispose()
