import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import Settings
from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


def test_app_rebranded_to_bringl() -> None:
    assert Settings(_env_file=None).app_name == "Bringl"


@pytest.mark.asyncio
async def test_sparring_spiral_interleaving_includes_previous_unit_card(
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

    monkeypatch.setattr("app.services.sparring_service.synthesize_cached_tts", fake_tts)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Start sparring on Unit 2; Unit 1 cards are already enrolled -> 1 spiral card should be included
            res = await client.post("/api/v1/sparring/start", json={"unit_id": 2})
            assert res.status_code == 200
            targets = res.json()["targets"]
            assert len(targets) == 4
            target_ids = {t["lexicon_item_id"] for t in targets}
            # Unit 1 lexicon_item_ids are 1..6; at least one should be interleaved into Unit 2 sparring
            assert any(tid <= 6 for tid in target_ids)
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
