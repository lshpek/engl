from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import UserNote, UserReminder


async def list_reminders(db: AsyncSession, user_id: int) -> list[UserReminder]:
    stmt = (
        select(UserReminder)
        .where(UserReminder.user_id == user_id)
        .order_by(UserReminder.done.asc(), UserReminder.id.asc())
    )
    return list((await db.execute(stmt)).scalars().all())


async def get_reminder(
    db: AsyncSession,
    user_id: int,
    reminder_id: int,
) -> UserReminder | None:
    stmt = select(UserReminder).where(
        UserReminder.id == reminder_id,
        UserReminder.user_id == user_id,
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def create_reminder(
    db: AsyncSession,
    user_id: int,
    text: str,
    category: str,
) -> UserReminder:
    row = UserReminder(user_id=user_id, text=text, category=category, done=False)
    db.add(row)
    await db.flush()
    return row


async def delete_reminder(db: AsyncSession, reminder: UserReminder) -> None:
    await db.delete(reminder)
    await db.flush()


async def list_notes(db: AsyncSession, user_id: int) -> list[UserNote]:
    stmt = (
        select(UserNote)
        .where(UserNote.user_id == user_id)
        .order_by(UserNote.pinned.desc(), UserNote.updated_at.desc(), UserNote.id.desc())
    )
    return list((await db.execute(stmt)).scalars().all())


async def get_note(
    db: AsyncSession,
    user_id: int,
    note_id: int,
) -> UserNote | None:
    stmt = select(UserNote).where(
        UserNote.id == note_id,
        UserNote.user_id == user_id,
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def create_note(
    db: AsyncSession,
    user_id: int,
    title: str,
    body: str,
    phrase_en: str | None,
    pinned: bool,
) -> UserNote:
    clean_phrase = phrase_en.strip() if phrase_en and phrase_en.strip() else None
    row = UserNote(
        user_id=user_id,
        title=title.strip(),
        body=body.strip(),
        phrase_en=clean_phrase,
        pinned=pinned,
    )
    db.add(row)
    await db.flush()
    return row


async def delete_note(db: AsyncSession, note: UserNote) -> None:
    await db.delete(note)
    await db.flush()
