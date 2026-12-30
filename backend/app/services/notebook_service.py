from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LexiconItem, UserReminder
from app.repositories import fsrs_repo, notebook_repo
from app.schemas.notebook import (
    NotebookStateOut,
    NoteCreateIn,
    NoteOut,
    NotePatchIn,
    PromoteNoteToFSRSOut,
    ReminderCreateIn,
    ReminderOut,
    ReminderPatchIn,
)
from app.services.tts_cache_compat import synthesize_cached_tts

STRICT_MEMO_RULES: list[str] = [
    "Начни со слов и короткого текста, а ленту и соцсети оставь на потом.",
    "Короткие видео с субтитрами полезнее долгого листания: выписывай из них живые фразы в блокнот.",
    "Во время пересказа говори без остановок и не исправляй себя на ходу — разбор после.",
    "Если слово забывается 4–5 раз подряд, не зубри его снова: возьми новый пример или собери с ним живую фразу.",
]

DEFAULT_STARTER_REMINDERS: list[tuple[str, str]] = [
    ("Посмотреть 3–5 коротких видео на английском и выписать 2 живые фразы", "media"),
    ("Повторить 3 фразы за диктором без опоры на текст", "habit"),
    ("Добавить удачные фразы из заметок в слова", "rule"),
]

STARTER_REMINDER_UPGRADES: dict[str, str] = {
    "Посмотреть 3–5 видео в TikTok на английском и выписать 2 живые фразы": (
        "Посмотреть 3–5 коротких видео на английском и выписать 2 живые фразы"
    ),
    "Сделать 1 заход Shadowing без опоры на текст": (
        "Повторить 3 фразы за диктором без опоры на текст"
    ),
    "Перенести удачные фразы из заметок в карточки": (
        "Добавить удачные фразы из заметок в слова"
    ),
}


async def _ensure_starter_reminders(db: AsyncSession, user_id: int) -> list[UserReminder]:
    existing = await notebook_repo.list_reminders(db, user_id)
    if existing:
        upgraded = False
        for reminder in existing:
            new_text = STARTER_REMINDER_UPGRADES.get(reminder.text)
            if new_text is not None:
                reminder.text = new_text
                upgraded = True
        if upgraded:
            await db.commit()
        return existing
    for text, category in DEFAULT_STARTER_REMINDERS:
        await notebook_repo.create_reminder(db, user_id, text=text, category=category)
    await db.commit()
    return await notebook_repo.list_reminders(db, user_id)


def _to_note_out(row: object) -> NoteOut:
    return NoteOut(
        id=getattr(row, "id"),
        title=getattr(row, "title"),
        body=getattr(row, "body"),
        phrase_en=getattr(row, "phrase_en"),
        pinned=bool(getattr(row, "pinned")),
        created_at=getattr(row, "created_at"),
        updated_at=getattr(row, "updated_at"),
    )


def _to_reminder_out(row: UserReminder) -> ReminderOut:
    return ReminderOut(
        id=row.id,
        text=row.text,
        category=row.category,  # type: ignore[arg-type]
        done=bool(row.done),
        created_at=row.created_at,
    )


async def get_notebook_state(db: AsyncSession, user_id: int = 1) -> NotebookStateOut:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    reminders = await _ensure_starter_reminders(db, user.id)
    notes = await notebook_repo.list_notes(db, user.id)
    return NotebookStateOut(
        strict_rules=STRICT_MEMO_RULES,
        reminders=[_to_reminder_out(r) for r in reminders],
        notes=[_to_note_out(n) for n in notes],
    )


async def add_reminder(db: AsyncSession, payload: ReminderCreateIn, user_id: int = 1) -> ReminderOut:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    await _ensure_starter_reminders(db, user.id)
    row = await notebook_repo.create_reminder(db, user.id, payload.text.strip(), payload.category)
    await db.commit()
    return _to_reminder_out(row)


async def patch_reminder(
    db: AsyncSession, reminder_id: int, payload: ReminderPatchIn, user_id: int = 1
) -> ReminderOut:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    row = await notebook_repo.get_reminder(db, user.id, reminder_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    if payload.text is not None:
        row.text = payload.text.strip()
    if payload.category is not None:
        row.category = payload.category
    if payload.done is not None:
        row.done = payload.done
    await db.commit()
    return _to_reminder_out(row)


async def remove_reminder(db: AsyncSession, reminder_id: int, user_id: int = 1) -> dict[str, bool]:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    row = await notebook_repo.get_reminder(db, user.id, reminder_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    await notebook_repo.delete_reminder(db, row)
    await db.commit()
    return {"deleted": True}


async def add_note(db: AsyncSession, payload: NoteCreateIn, user_id: int = 1) -> NoteOut:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    row = await notebook_repo.create_note(
        db, user.id, payload.title, payload.body, payload.phrase_en, payload.pinned
    )
    await db.commit()
    return _to_note_out(row)


async def patch_note(
    db: AsyncSession, note_id: int, payload: NotePatchIn, user_id: int = 1
) -> NoteOut:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    row = await notebook_repo.get_note(db, user.id, note_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Note not found")
    if payload.title is not None:
        row.title = payload.title.strip()
    if payload.body is not None:
        row.body = payload.body.strip()
    if payload.phrase_en is not None:
        cleaned = payload.phrase_en.strip()
        row.phrase_en = cleaned if cleaned else None
    if payload.pinned is not None:
        row.pinned = payload.pinned
    await db.commit()
    return _to_note_out(row)


async def remove_note(db: AsyncSession, note_id: int, user_id: int = 1) -> dict[str, bool]:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    row = await notebook_repo.get_note(db, user.id, note_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Note not found")
    await notebook_repo.delete_note(db, row)
    await db.commit()
    return {"deleted": True}


async def promote_note_to_fsrs(db: AsyncSession, note_id: int, user_id: int = 1) -> PromoteNoteToFSRSOut:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    note = await notebook_repo.get_note(db, user.id, note_id)
    if note is None:
        raise HTTPException(status_code=404, detail="Note not found")
    chunk_en = (note.phrase_en or note.title or note.body.splitlines()[0]).strip()[:255]
    if not chunk_en:
        raise HTTPException(status_code=400, detail="Note has no phrase to enroll")

    lex = (await db.execute(select(LexiconItem).where(LexiconItem.chunk_en == chunk_en).limit(1))).scalar_one_or_none()
    if lex is None:
        audio_path = await synthesize_cached_tts(chunk_en, subdir="notes")
        lex = LexiconItem(
            unit_id=None,
            headword=chunk_en.split()[0][:120],
            pos="phrase",
            cefr_level=user.cefr_level,
            freq_rank=500,
            ipa="",
            chunk_en=chunk_en,
            chunk_ru=(note.body.strip() or chunk_en)[:255],
            cloze_sentence_en=f"___ ({note.body.strip()[:120] or 'из блокнота'})",
            cloze_target=chunk_en[:120],
            sentence_ru=note.body.strip() or chunk_en,
            usage_tip_ru="Добавлено из личного блокнота Bringl.",
            audio_path=audio_path,
            source="user_note",
        )
        db.add(lex)
        await db.flush()

    enrolled = await fsrs_repo.enroll_lexicon_card(db, user.id, lex.id)
    assert enrolled is not None
    card, _created = enrolled
    if not note.phrase_en:
        note.phrase_en = chunk_en
    await db.commit()
    return PromoteNoteToFSRSOut(note_id=note.id, lexicon_item_id=lex.id, card_id=card.id, chunk_en=lex.chunk_en)


async def reset_done_reminders(db: AsyncSession, user_id: int = 1) -> dict[str, int]:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    reminders = await notebook_repo.list_reminders(db, user.id)
    reset_count = 0
    for rem in reminders:
        if rem.done:
            rem.done = False
            reset_count += 1
    await db.commit()
    return {"reset_count": reset_count}
