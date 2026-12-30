import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app

norm_mod = importlib.import_module("scripts.pipeline.01_normalize_lexicon")
seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


def test_normalize_open_ngsl_csv(tmp_path: Path) -> None:
    ngsl_csv = tmp_path / "ngsl.csv"
    ngsl_csv.write_text(
        "Lemma,Rank,POS\n"
        "coffee,120,noun\n"
        "morning,210,noun\n"
        "strategy,3200,noun\n",
        encoding="utf-8",
    )
    out_json = tmp_path / "out.json"
    res = norm_mod.normalize_open_lexicon_csv(
        lexicon_csv=ngsl_csv,
        source_name="ngsl",
        unit_size=2,
        output_path=out_json,
    )
    assert res["source"] == "ngsl"
    assert res["total_items"] == 3
    assert res["total_units"] == 2
    assert out_json.exists()


@pytest.mark.asyncio
async def test_coverage_analyze_and_i_plus_1_sentences() -> None:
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
            res = await client.post(
                "/api/v1/coverage/analyze",
                json={"text": "I would like a coffee to go. She has a telescope here."},
            )
            assert res.status_code == 200
            data = res.json()
            assert data["total_tokens"] > 10
            assert 0.0 <= data["coverage_pct"] <= 100.0
            assert any(s["unknown_word"] == "telescope" for s in data["i_plus_1_sentences"])

            unit_cov = await client.get("/api/v1/coverage/unit/1")
            assert unit_cov.status_code == 200
            assert unit_cov.json()["total_tokens"] > 20
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
