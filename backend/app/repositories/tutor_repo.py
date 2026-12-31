from __future__ import annotations

import json
from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    DailyLearningStat,
    DailyQuest,
    FSRSCard,
    FSRSReviewLog,
    TutorAttachment,
    TutorMessage,
    TutorReminder,
    TutorSession,
    UserNote,
)

MAX_ACTIVE_MS = 600_000
_EMPTY_DAY: dict[str, Any] = {
    "reviews": 0, "quiz_correct": 0, "new_words": 0, "review_ms": 0, "quest_minutes": 0,
    "input_done": False, "shadowing_done": False, "sparring_done": False,
    "chat_messages": 0, "notes": 0, "tutor_ms": 0,
}


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


async def create_session(db: AsyncSession, user_id: int, title: str) -> TutorSession:
    row = TutorSession(user_id=user_id, title=title)
    db.add(row)
    await db.flush()
    return row


async def list_sessions(db: AsyncSession, user_id: int) -> list[tuple[TutorSession, int, str | None]]:
    count_sq = select(func.count(TutorMessage.id)).where(
        TutorMessage.session_id == TutorSession.id
    ).scalar_subquery()
    preview_sq = select(TutorMessage.content).where(
        TutorMessage.session_id == TutorSession.id
    ).order_by(TutorMessage.created_at.desc(), TutorMessage.id.desc()).limit(1).scalar_subquery()
    stmt = select(TutorSession, count_sq.label("message_count"), preview_sq.label("preview")).where(
        TutorSession.user_id == user_id
    ).order_by(TutorSession.updated_at.desc(), TutorSession.id.desc())
    rows = (await db.execute(stmt)).all()
    return [(row[0], int(row[1] or 0), row[2]) for row in rows]


async def get_session(db: AsyncSession, user_id: int, session_id: int) -> TutorSession | None:
    stmt = select(TutorSession).where(TutorSession.id == session_id, TutorSession.user_id == user_id)
    return (await db.execute(stmt)).scalar_one_or_none()


async def count_messages(db: AsyncSession, session_id: int, user_id: int) -> int:
    stmt = select(func.count(TutorMessage.id)).where(
        TutorMessage.session_id == session_id, TutorMessage.user_id == user_id
    )
    return int((await db.execute(stmt)).scalar_one() or 0)


async def list_messages(db: AsyncSession, user_id: int, session_id: int) -> list[TutorMessage]:
    stmt = select(TutorMessage).where(
        TutorMessage.user_id == user_id, TutorMessage.session_id == session_id
    ).order_by(TutorMessage.created_at.asc(), TutorMessage.id.asc())
    return list((await db.execute(stmt)).scalars().all())


async def create_message(
    db: AsyncSession, *, session_id: int, user_id: int, role: str, content: str,
    created_at: datetime, active_ms: int = 0, attachments_json: str = "[]",
    tokens_in: int = 0, tokens_out: int = 0,
) -> TutorMessage:
    row = TutorMessage(
        session_id=session_id, user_id=user_id, role=role, content=content,
        created_at=created_at, active_ms=active_ms, attachments_json=attachments_json,
        tokens_in=tokens_in, tokens_out=tokens_out,
    )
    db.add(row)
    await db.flush()
    return row


async def get_message(db: AsyncSession, user_id: int, message_id: int) -> TutorMessage | None:
    stmt = select(TutorMessage).where(TutorMessage.id == message_id, TutorMessage.user_id == user_id)
    return (await db.execute(stmt)).scalar_one_or_none()


async def get_unbound_attachments(
    db: AsyncSession, user_id: int, attachment_ids: list[int]
) -> list[TutorAttachment]:
    if not attachment_ids:
        return []
    stmt = select(TutorAttachment).where(
        TutorAttachment.user_id == user_id,
        TutorAttachment.id.in_(attachment_ids),
        TutorAttachment.message_id.is_(None),
    )
    return list((await db.execute(stmt)).scalars().all())


async def list_session_attachments(
    db: AsyncSession, user_id: int, session_id: int
) -> list[TutorAttachment]:
    message_ids = select(TutorMessage.id).where(
        TutorMessage.session_id == session_id, TutorMessage.user_id == user_id
    )
    stmt = select(TutorAttachment).where(
        TutorAttachment.user_id == user_id, TutorAttachment.message_id.in_(message_ids)
    ).order_by(TutorAttachment.id.asc())
    return list((await db.execute(stmt)).scalars().all())


async def create_attachment(
    db: AsyncSession, *, user_id: int, filename: str, kind: str, mime: str,
    size_bytes: int, url: str, text_excerpt: str | None,
) -> TutorAttachment:
    row = TutorAttachment(
        user_id=user_id, filename=filename, kind=kind, mime=mime,
        size_bytes=size_bytes, url=url, text_excerpt=text_excerpt,
    )
    db.add(row)
    await db.flush()
    return row


async def list_reminders(db: AsyncSession, user_id: int) -> list[TutorReminder]:
    stmt = select(TutorReminder).where(TutorReminder.user_id == user_id).order_by(
        TutorReminder.active.desc(), TutorReminder.remind_at.asc(), TutorReminder.id.asc()
    )
    return list((await db.execute(stmt)).scalars().all())


async def get_reminder(db: AsyncSession, user_id: int, reminder_id: int) -> TutorReminder | None:
    stmt = select(TutorReminder).where(
        TutorReminder.id == reminder_id, TutorReminder.user_id == user_id
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def create_reminder(
    db: AsyncSession, user_id: int, *, text: str, remind_at: datetime, repeat_rule: str
) -> TutorReminder:
    row = TutorReminder(user_id=user_id, text=text, remind_at=remind_at, repeat_rule=repeat_rule)
    db.add(row)
    await db.flush()
    return row


async def compute_daily_stats(
    db: AsyncSession, user_id: int, start_date: date, end_date: date
) -> list[dict[str, Any]]:
    """Recompute the canonical daily folder from source tables (UTC days)."""
    start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
    end_dt = datetime.combine(end_date + timedelta(days=1), time.min, tzinfo=timezone.utc)
    days = (end_date - start_date).days + 1
    buckets = {start_date + timedelta(days=i): dict(_EMPTY_DAY) for i in range(days)}

    reviews = (await db.execute(
        select(
            FSRSReviewLog.review_datetime, FSRSReviewLog.rating,
            FSRSReviewLog.review_duration_ms, FSRSReviewLog.state_before,
        ).join(FSRSCard, FSRSCard.id == FSRSReviewLog.card_id).where(
            FSRSCard.user_id == user_id,
            FSRSReviewLog.review_datetime >= start_dt,
            FSRSReviewLog.review_datetime < end_dt,
        )
    )).all()
    for when, rating, duration_ms, state_before in reviews:
        bucket = buckets.get(_utc(when).date())
        if bucket is None:
            continue
        bucket["reviews"] += 1
        bucket["review_ms"] += int(duration_ms or 0)
        if int(rating or 0) >= 3:
            bucket["quiz_correct"] += 1
        if state_before is None or int(state_before) == 0:
            bucket["new_words"] += 1

    quests = (await db.execute(
        select(
            DailyQuest.quest_date, DailyQuest.input_done, DailyQuest.shadowing_done,
            DailyQuest.sparring_done, DailyQuest.minutes_spent,
        ).where(
            DailyQuest.user_id == user_id,
            DailyQuest.quest_date >= start_date,
            DailyQuest.quest_date <= end_date,
        )
    )).all()
    for quest_date, input_done, shadowing_done, sparring_done, quest_minutes in quests:
        bucket = buckets.get(quest_date)
        if bucket is not None:
            bucket["input_done"] = bool(input_done)
            bucket["shadowing_done"] = bool(shadowing_done)
            bucket["sparring_done"] = bool(sparring_done)
            bucket["quest_minutes"] += int(quest_minutes or 0)

    messages = (await db.execute(
        select(TutorMessage.role, TutorMessage.created_at, TutorMessage.active_ms).where(
            TutorMessage.user_id == user_id,
            TutorMessage.created_at >= start_dt,
            TutorMessage.created_at < end_dt,
        )
    )).all()
    for role, created_at, active_ms in messages:
        bucket = buckets.get(_utc(created_at).date())
        if bucket is not None and role == "user":
            bucket["chat_messages"] += 1
            bucket["tutor_ms"] += max(0, min(int(active_ms or 0), MAX_ACTIVE_MS))

    note_dates = (await db.execute(
        select(UserNote.created_at).where(
            UserNote.user_id == user_id,
            UserNote.created_at >= start_dt,
            UserNote.created_at < end_dt,
        )
    )).scalars().all()
    for created_at in note_dates:
        bucket = buckets.get(_utc(created_at).date())
        if bucket is not None:
            bucket["notes"] += 1

    items: list[dict[str, Any]] = []
    for day, bucket in buckets.items():
        review_minutes = round(bucket["review_ms"] / 60000, 2)
        tutor_minutes = round(bucket["tutor_ms"] / 60000, 2)
        minutes = round((bucket["review_ms"] + bucket["tutor_ms"]) / 60000 + bucket["quest_minutes"], 1)
        items.append({
            "stat_date": day.isoformat(),
            "reviews": bucket["reviews"], "quiz_correct": bucket["quiz_correct"],
            "new_words": bucket["new_words"], "minutes": minutes,
            "input_done": bucket["input_done"], "shadowing_done": bucket["shadowing_done"],
            "sparring_done": bucket["sparring_done"],
            "chat_messages": bucket["chat_messages"], "notes": bucket["notes"],
            "details_json": json.dumps({
                "minutes_sources": {
                    "fsrs_review_minutes": review_minutes,
                    "quest_minutes": bucket["quest_minutes"],
                    "tutor_active_minutes": tutor_minutes,
                },
                "chat_messages_counted": "user",
            }, ensure_ascii=False),
        })
    return items


async def upsert_daily_stats(
    db: AsyncSession, user_id: int, items: list[dict[str, Any]]
) -> None:
    dates = [item["stat_date"] for item in items]
    existing = {
        row.stat_date: row
        for row in (await db.execute(
            select(DailyLearningStat).where(
                DailyLearningStat.user_id == user_id, DailyLearningStat.stat_date.in_(dates)
            )
        )).scalars().all()
    }
    fields = (
        "reviews", "quiz_correct", "new_words", "minutes", "input_done", "shadowing_done",
        "sparring_done", "chat_messages", "notes", "details_json",
    )
    now = datetime.now(timezone.utc)
    for item in items:
        row = existing.get(item["stat_date"])
        if row is None:
            row = DailyLearningStat(user_id=user_id, stat_date=item["stat_date"])
            db.add(row)
        for field in fields:
            setattr(row, field, item[field])
        row.updated_at = now
    await db.flush()
