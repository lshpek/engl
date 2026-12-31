from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from fsrs import Card, Rating, Scheduler, State
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FSRSCard, LexiconItem, User
from app.repositories import fsrs_repo, quest_repo, vault_repo
from app.schemas.fsrs import (
    FSRSEnrollResponse,
    FSRSQueueCard,
    FSRSQueueResponse,
    FSRSReviewRequest,
    FSRSReviewResponse,
    FSRSSuspendResponse,
    IntervalPreview,
)

PASSIVE_TO_ACTIVE_STABILITY_DAYS = 21.0
LEECH_LAPSES_THRESHOLD = 4
HIGH_CEFR_PASSIVE_LEVELS = {"B2", "C1", "C2"}
CORE_RETENTION = 0.90
PASSIVE_HIGH_CEFR_RETENTION = 0.85


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def resolve_card_retention(user: User, lex: LexiconItem | None, db_card: FSRSCard) -> float:
    if lex is None:
        return user.desired_retention
    if lex.source in {"user_gap", "user_note"}:
        return max(user.desired_retention, CORE_RETENTION)
    if lex.cefr_level in HIGH_CEFR_PASSIVE_LEVELS and db_card.active_uses_count < 2:
        return min(user.desired_retention, PASSIVE_HIGH_CEFR_RETENTION)
    return user.desired_retention


def build_scheduler(user: User, desired_retention: float | None = None) -> Scheduler:
    kwargs: dict[str, object] = {
        "desired_retention": desired_retention if desired_retention is not None else user.desired_retention
    }
    if user.fsrs_weights_json and len(user.fsrs_weights_json) == 21:
        kwargs["parameters"] = tuple(user.fsrs_weights_json)
    return Scheduler(**kwargs)  # type: ignore[arg-type]


def db_card_to_fsrs(db_card: FSRSCard) -> Card:
    due_utc = _ensure_utc(db_card.due) or datetime.now(timezone.utc)
    last_review_utc = _ensure_utc(db_card.last_review)
    return Card(
        card_id=db_card.id,
        state=State(db_card.state),
        step=db_card.step,
        stability=db_card.stability,
        difficulty=db_card.difficulty,
        due=due_utc,
        last_review=last_review_utc,
    )


def format_interval(delta: timedelta) -> str:
    total_minutes = max(1, int(delta.total_seconds() // 60))
    if total_minutes < 60:
        return f"{total_minutes}м"
    hours = total_minutes // 60
    if hours < 24:
        return f"{hours}ч"
    days = round(delta.total_seconds() / 86400)
    if days < 30:
        return f"{days}д"
    months = round(days / 30)
    return f"{months}мес"


def compute_interval_preview(
    scheduler: Scheduler,
    db_card: FSRSCard,
    now_utc: datetime,
) -> IntervalPreview:
    previews: dict[str, str] = {}
    mapping = [
        ("again", Rating.Again),
        ("hard", Rating.Hard),
        ("good", Rating.Good),
        ("easy", Rating.Easy),
    ]
    for key, rating in mapping:
        fsrs_card = db_card_to_fsrs(db_card)
        updated, _ = scheduler.review_card(fsrs_card, rating, now_utc)
        previews[key] = format_interval(updated.due - now_utc)
    return IntervalPreview(**previews)


async def get_review_queue(
    db: AsyncSession,
    user_id: int = 1,
    limit: int = 20,
    cefr: str | None = None,
    unit_type: str = "all",
) -> FSRSQueueResponse:
    now_utc = datetime.now(timezone.utc)
    user = await fsrs_repo.get_user_or_default(db, user_id)
    rows = await fsrs_repo.get_due_cards_with_lexicon(
        db, user.id, now_utc, limit=limit, cefr=cefr, unit_type=unit_type
    )
    total_due = await fsrs_repo.count_due_cards(
        db, user.id, now_utc, cefr=cefr, unit_type=unit_type
    )
    lapses_map = await vault_repo.count_lapses_by_card(db, user.id)

    cards: list[FSRSQueueCard] = []
    for db_card, lex in rows:
        retention = resolve_card_retention(user, lex, db_card)
        scheduler = build_scheduler(user, desired_retention=retention)
        lapses = lapses_map.get(db_card.id, 0)
        is_leech = lapses >= LEECH_LAPSES_THRESHOLD
        production_ready = bool(
            db_card.stability is not None
            and db_card.stability >= PASSIVE_TO_ACTIVE_STABILITY_DAYS
            and db_card.active_uses_count < 2
        )
        cards.append(
            FSRSQueueCard(
                card_id=db_card.id,
                lexicon_item_id=lex.id,
                state=db_card.state,
                stability=db_card.stability,
                due=_ensure_utc(db_card.due) or now_utc,
                active_uses_count=db_card.active_uses_count,
                production_ready=production_ready,
                is_leech=is_leech,
                lapses_count=lapses,
                retention_target=retention,
                headword=lex.headword,
                pos=lex.pos,
                cefr_level=lex.cefr_level,
                ipa=lex.ipa,
                chunk_en=lex.chunk_en,
                chunk_ru=lex.chunk_ru,
                cloze_sentence_en=lex.cloze_sentence_en,
                cloze_target=lex.cloze_target,
                sentence_ru=lex.sentence_ru,
                usage_tip_ru=lex.usage_tip_ru,
                audio_path=lex.audio_path,
                source=lex.source,
                register_=lex.register or "neutral",
                slot_pattern=lex.slot_pattern or "",
                situation_tags=lex.situation_tags or [],
                contrasts=lex.contrasts or [],
                source_layers=lex.source_layers or [],
                intervals=compute_interval_preview(scheduler, db_card, now_utc),
            )
        )
    return FSRSQueueResponse(total_due=total_due, cards=cards)


async def enroll_lexicon_item(
    db: AsyncSession,
    lexicon_item_id: int,
    user_id: int = 1,
) -> FSRSEnrollResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    enrolled = await fsrs_repo.enroll_lexicon_card(db, user.id, lexicon_item_id)
    if enrolled is None:
        raise HTTPException(status_code=404, detail="Lexicon item not found")
    card, created = enrolled
    await db.commit()
    return FSRSEnrollResponse(
        card_id=card.id,
        lexicon_item_id=lexicon_item_id,
        created=created,
    )


async def set_card_suspended(
    db: AsyncSession,
    card_id: int,
    suspended: bool,
    user_id: int = 1,
) -> FSRSSuspendResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    db_card = await fsrs_repo.get_card_by_id(db, user.id, card_id)
    if db_card is None:
        raise HTTPException(status_code=404, detail="FSRS card not found")
    db_card.is_suspended = suspended
    await db.commit()
    return FSRSSuspendResponse(card_id=db_card.id, is_suspended=db_card.is_suspended)


async def submit_review(
    db: AsyncSession,
    payload: FSRSReviewRequest,
    user_id: int = 1,
) -> FSRSReviewResponse:
    now_utc = datetime.now(timezone.utc)
    user = await fsrs_repo.get_user_or_default(db, user_id)
    db_card = await fsrs_repo.get_card_by_id(db, user.id, payload.card_id)
    if db_card is None:
        raise HTTPException(status_code=404, detail="FSRS card not found")

    lex = (
        await db.execute(select(LexiconItem).where(LexiconItem.id == db_card.lexicon_item_id))
    ).scalar_one_or_none()
    retention = resolve_card_retention(user, lex, db_card)

    state_before = db_card.state
    scheduler = build_scheduler(user, desired_retention=retention)
    fsrs_card = db_card_to_fsrs(db_card)
    updated_card, _log = scheduler.review_card(fsrs_card, Rating(payload.rating), now_utc)

    db_card.state = int(updated_card.state)
    db_card.step = updated_card.step
    db_card.stability = updated_card.stability
    db_card.difficulty = updated_card.difficulty
    db_card.due = _ensure_utc(updated_card.due) or now_utc
    db_card.last_review = now_utc

    await fsrs_repo.add_review_log(
        db=db,
        card_id=db_card.id,
        rating=payload.rating,
        review_datetime=now_utc,
        review_duration_ms=payload.review_duration_ms,
        state_before=state_before,
    )

    lapses_map = await vault_repo.count_lapses_by_card(db, user.id)
    lapses = lapses_map.get(db_card.id, 0)
    is_leech = lapses >= LEECH_LAPSES_THRESHOLD
    auto_suspended = False
    if payload.rating == 1 and lapses >= LEECH_LAPSES_THRESHOLD:
        db_card.is_suspended = True
        auto_suspended = True

    production_ready = bool(
        db_card.stability is not None
        and db_card.stability >= PASSIVE_TO_ACTIVE_STABILITY_DAYS
        and db_card.active_uses_count < 2
    )

    today = now_utc.date()
    remaining_due = await fsrs_repo.count_due_cards(db, user.id, now_utc)
    fsrs_done = remaining_due == 0

    quest = await quest_repo.get_daily_quest(db, user.id, today)
    if quest is not None and fsrs_done:
        quest.fsrs_done = True

    if user.last_active_date != today:
        if user.last_active_date == today - timedelta(days=1):
            user.streak_days += 1
        else:
            user.streak_days = 1
        user.last_active_date = today

    await db.commit()

    return FSRSReviewResponse(
        card_id=db_card.id,
        new_state=db_card.state,
        new_due=db_card.due,
        stability=db_card.stability,
        difficulty=db_card.difficulty,
        remaining_due=remaining_due,
        fsrs_done_today=fsrs_done,
        is_leech=is_leech,
        auto_suspended=auto_suspended,
        production_ready=production_ready,
    )
