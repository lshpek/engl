import sqlite3
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from scripts.backup_db import backup_sqlite_db


@pytest.mark.asyncio
async def test_push_subscribe_mini_mode_and_fluency(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.api import push as push_api

    monkeypatch.setattr(push_api, "resolve_sqlite_path", lambda _url: tmp_path / "push.db")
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
            sub_res = await client.post(
                "/api/v1/push/subscribe",
                json={
                    "endpoint": "https://fcm.googleapis.com/fcm/send/test-token",
                    "keys": {"p256dh": "abc", "auth": "xyz"},
                },
            )
            assert sub_res.status_code == 200
            assert sub_res.json()["subscribed"] is True

            pk_res = await client.get("/api/v1/push/public-key")
            assert pk_res.status_code == 200
            assert pk_res.json()["subscribed"] is True

            mini_res = await client.post("/api/v1/quest/mini-mode")
            assert mini_res.status_code == 200
            assert mini_res.json()["is_mini_mode"] is True
            assert mini_res.json()["due_limit"] == 5

            flu_res = await client.post(
                "/api/v1/quest/fluency-complete",
                json={"unit_id": None, "rounds_completed": 3, "duration_sec": 65},
            )
            assert flu_res.status_code == 200
            assert flu_res.json()["completed"] is True
            assert flu_res.json()["streak_days"] >= 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()


def test_sqlite_online_backup(tmp_path: Path) -> None:
    src = tmp_path / "app.db"
    conn = sqlite3.connect(str(src))
    conn.execute("CREATE TABLE demo (id INTEGER PRIMARY KEY, val TEXT)")
    conn.execute("INSERT INTO demo (val) VALUES ('grengl')")
    conn.commit()
    conn.close()

    backup_file = backup_sqlite_db(src, tmp_path / "backups", keep_last=5)
    assert backup_file.exists()

    check = sqlite3.connect(str(backup_file))
    row = check.execute("SELECT val FROM demo").fetchone()
    check.close()
    assert row == ("grengl",)
