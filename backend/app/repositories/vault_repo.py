from datetime import datetime

from sqlalchemy import false, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FSRSCard, FSRSReviewLog, LexiconItem, ShadowingAttempt, SparringMessage, SparringSession, UserGap


def _apply_lexicon_filters(stmt, search: str = "", cefr: str | None = None, unit_type: str = "all"):
    if unit_type == "slang":
        stmt = stmt.where(LexiconItem.pos == "slang")
    elif unit_type == "phrase":
        stmt = stmt.where(
            LexiconItem.pos != "slang",
            or_(
                LexiconItem.pos.in_(("phrase", "phrasal_verb", "collocation", "idiom")),
                LexiconItem.headword.contains(" "),
            )
        )
    elif unit_type == "word":
        stmt = stmt.where(
            LexiconItem.pos.notin_(("slang", "phrase", "phrasal_verb", "collocation", "idiom")),
            ~LexiconItem.headword.contains(" "),
        )
    if cefr and cefr != "ALL":
        stmt = stmt.where(LexiconItem.cefr_level == cefr)
    if search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                LexiconItem.headword.ilike(pattern),
                LexiconItem.chunk_en.ilike(pattern),
                LexiconItem.chunk_ru.ilike(pattern),
            )
        )
    return stmt


def _apply_status_filter(stmt, status: str = "all"):
    """Push vault status filters into SQL so pagination covers the whole catalog."""
    if status == "all":
        return stmt
    if status == "new":
        return stmt.where(FSRSCard.id.is_(None))
    if status == "active":
        return stmt.where(FSRSCard.id.is_not(None), FSRSCard.active_uses_count >= 2)
    if status == "passive":
        return stmt.where(
            FSRSCard.id.is_not(None),
            FSRSCard.active_uses_count < 2,
            FSRSCard.stability >= 21.0,
        )
    if status == "learning":
        return stmt.where(
            FSRSCard.id.is_not(None),
            FSRSCard.active_uses_count < 2,
            or_(FSRSCard.stability.is_(None), FSRSCard.stability < 21.0),
        )
    if status == "leech":
        leech_cards = (
            select(FSRSReviewLog.card_id)
            .where(FSRSReviewLog.rating == 1)
            .group_by(FSRSReviewLog.card_id)
            .having(func.count(FSRSReviewLog.id) >= 4)
            .subquery()
        )
        return stmt.where(FSRSCard.id.in_(select(leech_cards.c.card_id)))
    return stmt.where(false())


async def count_lexicon_filtered(
    db: AsyncSession,
    search: str = "",
    cefr: str | None = None,
    unit_type: str = "all",
    status: str = "all",
    user_id: int = 1,
) -> int:
    stmt = select(func.count(LexiconItem.id)).outerjoin(
        FSRSCard,
        (FSRSCard.lexicon_item_id == LexiconItem.id) & (FSRSCard.user_id == user_id),
    )
    stmt = _apply_lexicon_filters(stmt, search=search, cefr=cefr, unit_type=unit_type)
    stmt = _apply_status_filter(stmt, status)
    return int((await db.execute(stmt)).scalar_one())


async def list_lexicon_with_cards(
    db: AsyncSession,
    user_id: int,
    search: str = "",
    cefr: str | None = None,
    unit_type: str = "all",
    status: str = "all",
    limit: int = 100,
    offset: int = 0,
) -> list[tuple[LexiconItem, FSRSCard | None]]:
    stmt = (
        select(LexiconItem, FSRSCard)
        .outerjoin(
            FSRSCard,
            (FSRSCard.lexicon_item_id == LexiconItem.id) & (FSRSCard.user_id == user_id),
        )
        .order_by(LexiconItem.cefr_level.asc(), LexiconItem.freq_rank.asc(), LexiconItem.id.asc())
    )
    stmt = _apply_lexicon_filters(stmt, search=search, cefr=cefr, unit_type=unit_type)
    stmt = _apply_status_filter(stmt, status)
    stmt = stmt.offset(max(0, offset)).limit(limit)
    res = await db.execute(stmt)
    return list(res.all())


async def count_lapses_by_card(
    db: AsyncSession,
    user_id: int,
) -> dict[int, int]:
    stmt = (
        select(FSRSReviewLog.card_id, func.count(FSRSReviewLog.id))
        .join(FSRSCard, FSRSReviewLog.card_id == FSRSCard.id)
        .where(FSRSCard.user_id == user_id, FSRSReviewLog.rating == 1)
        .group_by(FSRSReviewLog.card_id)
    )
    return {int(row[0]): int(row[1]) for row in (await db.execute(stmt)).all()}


async def count_total_lexicon(db: AsyncSession) -> int:
    return int((await db.execute(select(func.count(LexiconItem.id)))).scalar_one())


async def list_recent_gaps(
    db: AsyncSession,
    user_id: int,
    limit: int = 15,
) -> list[UserGap]:
    stmt = (
        select(UserGap)
        .where(UserGap.user_id == user_id)
        .order_by(UserGap.created_at.desc(), UserGap.id.desc())
        .limit(limit)
    )
    return list((await db.execute(stmt)).scalars().all())


async def count_gap_categories(
    db: AsyncSession,
    user_id: int,
) -> list[tuple[str, int]]:
    stmt = (
        select(UserGap.error_category, func.count(UserGap.id))
        .where(UserGap.user_id == user_id)
        .group_by(UserGap.error_category)
        .order_by(func.count(UserGap.id).desc())
        .limit(5)
    )
    return [(str(row[0]), int(row[1])) for row in (await db.execute(stmt)).all()]


async def count_due_between(
    db: AsyncSession,
    user_id: int,
    start_dt: datetime,
    end_dt: datetime,
) -> int:
    stmt = select(func.count(FSRSCard.id)).where(
        FSRSCard.user_id == user_id,
        FSRSCard.is_suspended.is_(False),
        FSRSCard.due >= start_dt,
        FSRSCard.due < end_dt,
    )
    return int((await db.execute(stmt)).scalar_one())


async def list_user_review_logs(
    db: AsyncSession,
    user_id: int,
) -> list[FSRSReviewLog]:
    stmt = (
        select(FSRSReviewLog)
        .join(FSRSCard, FSRSReviewLog.card_id == FSRSCard.id)
        .where(FSRSCard.user_id == user_id)
        .order_by(FSRSReviewLog.card_id.asc(), FSRSReviewLog.review_datetime.asc())
    )
    return list((await db.execute(stmt)).scalars().all())


async def list_user_cards(db: AsyncSession, user_id: int) -> list[FSRSCard]:
    stmt = select(FSRSCard).where(FSRSCard.user_id == user_id)
    return list((await db.execute(stmt)).scalars().all())


def count_interday_reviews(logs: list[FSRSReviewLog]) -> int:
    by_card_dates: dict[int, set[str]] = {}
    for log in logs:
        day_str = log.review_datetime.date().isoformat()
        by_card_dates.setdefault(log.card_id, set()).add(day_str)
    return sum(max(0, len(days) - 1) for days in by_card_dates.values())


async def count_stability_milestones(db: AsyncSession, user_id: int) -> tuple[int, int]:
    s21 = select(func.count(FSRSCard.id)).where(
        FSRSCard.user_id == user_id,
        FSRSCard.stability.is_not(None),
        FSRSCard.stability >= 21.0,
    )
    s90 = select(func.count(FSRSCard.id)).where(
        FSRSCard.user_id == user_id,
        FSRSCard.stability.is_not(None),
        FSRSCard.stability >= 90.0,
    )
    return (
        int((await db.execute(s21)).scalar_one()),
        int((await db.execute(s90)).scalar_one()),
    )


async def get_shadowing_averages(db: AsyncSession, user_id: int) -> tuple[float | None, float | None]:
    stmt = select(
        func.avg(ShadowingAttempt.pron_score),
        func.avg(ShadowingAttempt.fluency_score),
    ).where(ShadowingAttempt.user_id == user_id)
    row = (await db.execute(stmt)).one()
    avg_pron = round(float(row[0]), 1) if row[0] is not None else None
    avg_fluency = round(float(row[1]), 1) if row[1] is not None else None
    return avg_pron, avg_fluency


async def count_user_sparring_words_and_gaps(db: AsyncSession, user_id: int) -> tuple[int, int]:
    msg_stmt = (
        select(SparringMessage.content_text)
        .join(SparringSession, SparringMessage.session_id == SparringSession.id)
        .where(SparringSession.user_id == user_id, SparringMessage.role == "user")
    )
    texts = list((await db.execute(msg_stmt)).scalars().all())
    total_words = sum(len(t.split()) for t in texts if t)
    gap_stmt = select(func.count(UserGap.id)).where(UserGap.user_id == user_id)
    total_gaps = int((await db.execute(gap_stmt)).scalar_one())
    return total_words, total_gaps
