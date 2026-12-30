import sqlite3
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import event, inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas
import app.models  # noqa: F401
from app.models import FSRSCard


EXPECTED_TABLES = {
    "users",
    "units",
    "lexicon_items",
    "fsrs_cards",
    "fsrs_review_logs",
    "shadowing_attempts",
    "sparring_sessions",
    "sparring_messages",
    "user_gaps",
    "daily_quests",
}


@pytest.mark.asyncio
async def test_all_ten_tables_and_foreign_keys() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        table_names = await conn.run_sync(
            lambda sync_conn: set(inspect(sync_conn).get_table_names())
        )

    assert EXPECTED_TABLES.issubset(table_names)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        session.add(FSRSCard(user_id=999, lexicon_item_id=999))
        with pytest.raises(IntegrityError):
            await session.commit()
        await session.rollback()

    await engine.dispose()


def test_alembic_upgrade_matches_models(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_file = tmp_path / "alembic_check.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    monkeypatch.setattr("app.core.config.settings.database_url", db_url)

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(alembic_cfg, "head")

    conn = sqlite3.connect(str(db_file))
    try:
        rows = conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        migrated_tables = {r[0] for r in rows}
    finally:
        conn.close()

    assert EXPECTED_TABLES.issubset(migrated_tables)
