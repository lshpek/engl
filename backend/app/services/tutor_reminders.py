"""Tutor reminders: CRUD and occurrence handling for the frontend poller."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import TutorReminder
from app.repositories import fsrs_repo, tutor_repo
from app.schemas.tutor import (
    TutorReminderCreateIn,
    TutorReminderListOut,
    TutorReminderOut,
    TutorReminderPatchIn,
)


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _reminder_out(row: TutorReminder) -> TutorReminderOut:
    return TutorReminderOut(
        id=row.id, text=row.text, remind_at=_utc(row.remind_at), repeat_rule=row.repeat_rule,
        active=row.active,
        last_notified_at=_utc(row.last_notified_at) if row.last_notified_at else None,
    )


async def list_reminders(db: AsyncSession, user_id: int = 1) -> TutorReminderListOut:
    rows = await tutor_repo.list_reminders(db, user_id)
    return TutorReminderListOut(reminders=[_reminder_out(row) for row in rows])


async def create_reminder(
    db: AsyncSession, payload: TutorReminderCreateIn, user_id: int = 1
) -> TutorReminderOut:
    await fsrs_repo.get_user_or_default(db, user_id)
    row = await tutor_repo.create_reminder(
        db, user_id, text=payload.text.strip(), remind_at=_utc(payload.remind_at),
        repeat_rule=payload.repeat_rule,
    )
    await db.commit()
    return _reminder_out(row)


async def update_reminder(
    db: AsyncSession, reminder_id: int, payload: TutorReminderPatchIn, user_id: int = 1
) -> TutorReminderOut:
    row = await tutor_repo.get_reminder(db, user_id, reminder_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    if payload.text is not None:
        row.text = payload.text.strip()
    if payload.remind_at is not None:
        row.remind_at = _utc(payload.remind_at)
    if payload.active is not None:
        row.active = payload.active
    if payload.notified:
        row.last_notified_at = datetime.now(timezone.utc)
        if row.repeat_rule == "daily":
            row.remind_at = _utc(row.remind_at) + timedelta(days=1)
        else:
            row.active = False
    await db.commit()
    return _reminder_out(row)


async def delete_reminder(db: AsyncSession, reminder_id: int, user_id: int = 1) -> dict[str, bool]:
    row = await tutor_repo.get_reminder(db, user_id, reminder_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    await db.delete(row)
    await db.commit()
    return {"ok": True}
