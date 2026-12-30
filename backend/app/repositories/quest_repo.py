from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import DailyQuest


async def get_daily_quest(
    db: AsyncSession,
    user_id: int,
    quest_date: date,
) -> DailyQuest | None:
    stmt = select(DailyQuest).where(
        DailyQuest.user_id == user_id,
        DailyQuest.quest_date == quest_date,
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def get_latest_daily_quest(
    db: AsyncSession,
    user_id: int,
    before_date: date,
) -> DailyQuest | None:
    stmt = (
        select(DailyQuest)
        .where(
            DailyQuest.user_id == user_id,
            DailyQuest.quest_date < before_date,
        )
        .order_by(DailyQuest.quest_date.desc())
        .limit(1)
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def create_daily_quest(
    db: AsyncSession,
    user_id: int,
    quest_date: date,
    unit_id: int | None,
) -> DailyQuest:
    quest = DailyQuest(
        user_id=user_id,
        quest_date=quest_date,
        unit_id=unit_id,
    )
    db.add(quest)
    await db.flush()
    return quest
