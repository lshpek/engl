import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app


@pytest.mark.asyncio
async def test_notebook_reminders_notes_edit_reset_and_promote_fsrs() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            init_res = await client.get("/api/v1/notebook")
            assert init_res.status_code == 200
            init_data = init_res.json()
            assert len(init_data["strict_rules"]) >= 4
            assert len(init_data["reminders"]) >= 3

            rem_res = await client.post(
                "/api/v1/notebook/reminders",
                json={"text": "Посмотреть видео в TikTok на английском", "category": "media"},
            )
            assert rem_res.status_code == 200
            rem_id = rem_res.json()["id"]

            toggle_res = await client.patch(f"/api/v1/notebook/reminders/{rem_id}", json={"done": True})
            assert toggle_res.status_code == 200
            assert toggle_res.json()["done"] is True

            reset_res = await client.post("/api/v1/notebook/reminders/reset-done")
            assert reset_res.status_code == 200
            assert reset_res.json()["reset_count"] >= 1

            note_res = await client.post(
                "/api/v1/notebook/notes",
                json={
                    "title": "Кофейня",
                    "body": "Взять большой кофе с собой",
                    "phrase_en": "a large coffee to go",
                    "pinned": True,
                },
            )
            assert note_res.status_code == 200
            note_id = note_res.json()["id"]

            edit_res = await client.patch(
                f"/api/v1/notebook/notes/{note_id}",
                json={"body": "Взять большой кофе с собой и спросить цену"},
            )
            assert edit_res.status_code == 200
            assert "спросить цену" in edit_res.json()["body"]

            prom_res = await client.post(f"/api/v1/notebook/notes/{note_id}/promote-fsrs")
            assert prom_res.status_code == 200
            assert prom_res.json()["chunk_en"] == "a large coffee to go"
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
