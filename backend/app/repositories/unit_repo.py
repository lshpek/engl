from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import FSRSCard, LexiconItem, Unit


async def get_unit_with_lexicon(db: AsyncSession, unit_id: int) -> Unit | None:
    stmt = (
        select(Unit)
        .options(selectinload(Unit.lexicon_items))
        .where(Unit.id == unit_id)
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def get_first_unit(db: AsyncSession) -> Unit | None:
    stmt = select(Unit).order_by(Unit.order_idx.asc()).limit(1)
    return (await db.execute(stmt)).scalar_one_or_none()


async def get_first_unit_for_level(db: AsyncSession, level: str) -> Unit | None:
    stmt = (
        select(Unit)
        .where(Unit.cefr_level == level)
        .order_by(Unit.order_idx.asc())
        .limit(1)
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def list_all_units(db: AsyncSession) -> list[Unit]:
    stmt = select(Unit).order_by(Unit.order_idx.asc())
    return list((await db.execute(stmt)).scalars().all())


async def get_next_unit(db: AsyncSession, current_order_idx: int) -> Unit | None:
    stmt = (
        select(Unit)
        .where(Unit.order_idx > current_order_idx)
        .order_by(Unit.order_idx.asc())
        .limit(1)
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def enroll_unit_new_cards(
    db: AsyncSession,
    user_id: int,
    unit_id: int,
    limit: int,
) -> int:
    existing_ids_stmt = select(FSRSCard.lexicon_item_id).where(FSRSCard.user_id == user_id)
    existing_ids = set((await db.execute(existing_ids_stmt)).scalars().all())

    lex_stmt = (
        select(LexiconItem)
        .where(LexiconItem.unit_id == unit_id)
        .order_by(LexiconItem.freq_rank.asc(), LexiconItem.id.asc())
    )
    items = list((await db.execute(lex_stmt)).scalars().all())

    created = 0
    for item in items:
        if item.id in existing_ids:
            continue
        if created >= limit:
            break
        db.add(FSRSCard(user_id=user_id, lexicon_item_id=item.id))
        created += 1
    if created:
        await db.flush()
    return created
