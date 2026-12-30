from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FSRSCard, FSRSReviewLog, LexiconItem, User


async def get_user_or_default(db: AsyncSession, user_id: int = 1) -> User:
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if user is None:
        user = User(id=user_id, cefr_level="A1", daily_new_limit=8, desired_retention=0.90)
        db.add(user)
        await db.flush()
    return user


async def get_due_cards_with_lexicon(
    db: AsyncSession,
    user_id: int,
    now_utc: datetime,
    limit: int = 30,
) -> list[tuple[FSRSCard, LexiconItem]]:
    stmt = (
        select(FSRSCard, LexiconItem)
        .join(LexiconItem, FSRSCard.lexicon_item_id == LexiconItem.id)
        .where(
            FSRSCard.user_id == user_id,
            FSRSCard.is_suspended.is_(False),
            FSRSCard.due <= now_utc,
        )
        .order_by(FSRSCard.due.asc(), FSRSCard.id.asc())
        .limit(limit)
    )
    res = await db.execute(stmt)
    return list(res.all())


async def count_due_cards(db: AsyncSession, user_id: int, now_utc: datetime) -> int:
    stmt = select(func.count(FSRSCard.id)).where(
        FSRSCard.user_id == user_id,
        FSRSCard.is_suspended.is_(False),
        FSRSCard.due <= now_utc,
    )
    return int((await db.execute(stmt)).scalar_one())


async def get_card_by_id(db: AsyncSession, user_id: int, card_id: int) -> FSRSCard | None:
    stmt = select(FSRSCard).where(FSRSCard.id == card_id, FSRSCard.user_id == user_id)
    return (await db.execute(stmt)).scalar_one_or_none()


async def enroll_lexicon_card(
    db: AsyncSession,
    user_id: int,
    lexicon_item_id: int,
) -> tuple[FSRSCard, bool] | None:
    lex_res = await db.execute(select(LexiconItem).where(LexiconItem.id == lexicon_item_id))
    if lex_res.scalar_one_or_none() is None:
        return None

    card_res = await db.execute(
        select(FSRSCard).where(
            FSRSCard.user_id == user_id,
            FSRSCard.lexicon_item_id == lexicon_item_id,
        )
    )
    existing = card_res.scalar_one_or_none()
    if existing is not None:
        return existing, False

    card = FSRSCard(user_id=user_id, lexicon_item_id=lexicon_item_id)
    db.add(card)
    await db.flush()
    return card, True


async def add_review_log(
    db: AsyncSession,
    card_id: int,
    rating: int,
    review_datetime: datetime,
    review_duration_ms: int,
    state_before: int,
) -> FSRSReviewLog:
    log = FSRSReviewLog(
        card_id=card_id,
        rating=rating,
        review_datetime=review_datetime,
        review_duration_ms=review_duration_ms,
        state_before=state_before,
    )
    db.add(log)
    await db.flush()
    return log


async def count_vocab_stats(db: AsyncSession, user_id: int) -> tuple[int, int]:
    passive_stmt = select(func.count(FSRSCard.id)).where(
        FSRSCard.user_id == user_id,
        FSRSCard.stability.is_not(None),
        FSRSCard.stability >= 7.0,
    )
    active_stmt = select(func.count(FSRSCard.id)).where(
        FSRSCard.user_id == user_id,
        FSRSCard.active_uses_count >= 2,
    )
    passive = int((await db.execute(passive_stmt)).scalar_one())
    active = int((await db.execute(active_stmt)).scalar_one())
    return passive, active
