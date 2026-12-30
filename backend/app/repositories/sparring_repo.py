from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import FSRSCard, LexiconItem, SparringMessage, SparringSession, UserGap


async def create_session(
    db: AsyncSession,
    user_id: int,
    unit_id: int,
    scenario_title: str,
    cefr_level: str,
    target_lexicon_ids: list[int],
) -> SparringSession:
    session = SparringSession(
        user_id=user_id,
        unit_id=unit_id,
        scenario_title=scenario_title,
        cefr_level=cefr_level,
        target_lexicon_ids=target_lexicon_ids,
        used_lexicon_ids=[],
        status="active",
        turn_count=0,
    )
    db.add(session)
    await db.flush()
    return session


async def get_session_with_messages(
    db: AsyncSession,
    user_id: int,
    session_id: int,
) -> SparringSession | None:
    stmt = (
        select(SparringSession)
        .options(selectinload(SparringSession.messages))
        .where(SparringSession.id == session_id, SparringSession.user_id == user_id)
        .execution_options(populate_existing=True)
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def add_message(
    db: AsyncSession,
    session_id: int,
    role: str,
    content_text: str,
    audio_path: str | None = None,
    recast_text: str | None = None,
    errors_json: list[dict[str, Any]] | None = None,
    detected_target_ids: list[int] | None = None,
) -> SparringMessage:
    msg = SparringMessage(
        session_id=session_id,
        role=role,
        content_text=content_text,
        audio_path=audio_path,
        recast_text=recast_text,
        errors_json=errors_json,
        detected_target_ids=detected_target_ids or [],
    )
    db.add(msg)
    await db.flush()
    return msg


async def get_lexicon_by_ids(
    db: AsyncSession,
    ids: list[int],
) -> list[LexiconItem]:
    if not ids:
        return []
    stmt = select(LexiconItem).where(LexiconItem.id.in_(ids))
    rows = list((await db.execute(stmt)).scalars().all())
    by_id = {r.id: r for r in rows}
    return [by_id[i] for i in ids if i in by_id]


async def increment_active_uses(
    db: AsyncSession,
    user_id: int,
    lexicon_ids: list[int],
) -> None:
    if not lexicon_ids:
        return
    stmt = select(FSRSCard).where(
        FSRSCard.user_id == user_id,
        FSRSCard.lexicon_item_id.in_(lexicon_ids),
    )
    cards = list((await db.execute(stmt)).scalars().all())
    for card in cards:
        card.active_uses_count += 1


async def create_user_gap(
    db: AsyncSession,
    user_id: int,
    session_id: int,
    original_attempt: str,
    corrected_chunk_en: str,
    explanation_ru: str,
    error_category: str,
) -> UserGap:
    gap = UserGap(
        user_id=user_id,
        source_session_id=session_id,
        original_attempt=original_attempt,
        corrected_chunk_en=corrected_chunk_en,
        explanation_ru=explanation_ru,
        error_category=error_category,
    )
    db.add(gap)
    await db.flush()
    return gap


async def get_gap_by_id(
    db: AsyncSession,
    user_id: int,
    gap_id: int,
) -> UserGap | None:
    stmt = select(UserGap).where(UserGap.id == gap_id, UserGap.user_id == user_id)
    return (await db.execute(stmt)).scalar_one_or_none()


async def list_recent_user_gaps(
    db: AsyncSession,
    user_id: int,
    limit: int = 5,
) -> list[UserGap]:
    stmt = (
        select(UserGap)
        .where(UserGap.user_id == user_id)
        .order_by(UserGap.created_at.desc(), UserGap.id.desc())
        .limit(limit)
    )
    return list((await db.execute(stmt)).scalars().all())


async def get_spiral_review_lexicon_id(
    db: AsyncSession,
    user_id: int,
    exclude_unit_id: int,
) -> int | None:
    stmt = (
        select(FSRSCard.lexicon_item_id)
        .join(LexiconItem, FSRSCard.lexicon_item_id == LexiconItem.id)
        .where(
            FSRSCard.user_id == user_id,
            FSRSCard.is_suspended.is_(False),
            (LexiconItem.unit_id.is_(None)) | (LexiconItem.unit_id != exclude_unit_id),
        )
        .order_by(FSRSCard.active_uses_count.asc(), FSRSCard.due.asc())
        .limit(1)
    )
    return (await db.execute(stmt)).scalar_one_or_none()
