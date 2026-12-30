from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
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
from app.services import notebook_service

router = APIRouter(prefix="/api/v1/notebook", tags=["notebook"], dependencies=[Depends(require_tma_auth)])


@router.get("", response_model=NotebookStateOut)
async def read_notebook(db: AsyncSession = Depends(get_db)) -> NotebookStateOut:
    return await notebook_service.get_notebook_state(db)


@router.post("/reminders", response_model=ReminderOut)
async def post_reminder(payload: ReminderCreateIn, db: AsyncSession = Depends(get_db)) -> ReminderOut:
    return await notebook_service.add_reminder(db, payload)


@router.patch("/reminders/{reminder_id}", response_model=ReminderOut)
async def patch_reminder(
    reminder_id: int, payload: ReminderPatchIn, db: AsyncSession = Depends(get_db)
) -> ReminderOut:
    return await notebook_service.patch_reminder(db, reminder_id, payload)


@router.delete("/reminders/{reminder_id}")
async def delete_reminder(reminder_id: int, db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    return await notebook_service.remove_reminder(db, reminder_id)


@router.post("/notes", response_model=NoteOut)
async def post_note(payload: NoteCreateIn, db: AsyncSession = Depends(get_db)) -> NoteOut:
    return await notebook_service.add_note(db, payload)


@router.patch("/notes/{note_id}", response_model=NoteOut)
async def patch_note(
    note_id: int, payload: NotePatchIn, db: AsyncSession = Depends(get_db)
) -> NoteOut:
    return await notebook_service.patch_note(db, note_id, payload)


@router.delete("/notes/{note_id}")
async def delete_note(note_id: int, db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    return await notebook_service.remove_note(db, note_id)


@router.post("/notes/{note_id}/promote-fsrs", response_model=PromoteNoteToFSRSOut)
async def post_note_promote_fsrs(
    note_id: int, db: AsyncSession = Depends(get_db)
) -> PromoteNoteToFSRSOut:
    return await notebook_service.promote_note_to_fsrs(db, note_id)


@router.post("/reminders/reset-done")
async def post_reset_done_reminders(db: AsyncSession = Depends(get_db)) -> dict[str, int]:
    return await notebook_service.reset_done_reminders(db)
