from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.tutor import (
    TutorAnalyticsOut,
    TutorAttachmentOut,
    TutorExplainIn,
    TutorMessageOut,
    TutorReminderCreateIn,
    TutorReminderListOut,
    TutorReminderOut,
    TutorReminderPatchIn,
    TutorSendMessageIn,
    TutorSendMessageOut,
    TutorSessionCreateIn,
    TutorSessionDetailOut,
    TutorSessionListOut,
    TutorSessionOut,
    TutorSessionPatchIn,
)
from app.services import tutor_analytics, tutor_reminders, tutor_service

router = APIRouter(
    prefix="/api/v1/tutor", tags=["tutor"], dependencies=[Depends(require_tma_auth)]
)


@router.get("/sessions", response_model=TutorSessionListOut)
async def read_sessions(db: AsyncSession = Depends(get_db)) -> TutorSessionListOut:
    return await tutor_service.list_sessions(db)


@router.post("/sessions", response_model=TutorSessionOut)
async def post_session(
    payload: TutorSessionCreateIn, db: AsyncSession = Depends(get_db)
) -> TutorSessionOut:
    return await tutor_service.create_session(db, payload)


@router.get("/sessions/{session_id}", response_model=TutorSessionDetailOut)
async def read_session(
    session_id: int, db: AsyncSession = Depends(get_db)
) -> TutorSessionDetailOut:
    return await tutor_service.get_session_detail(db, session_id)


@router.patch("/sessions/{session_id}", response_model=TutorSessionOut)
async def patch_session(
    session_id: int, payload: TutorSessionPatchIn, db: AsyncSession = Depends(get_db)
) -> TutorSessionOut:
    return await tutor_service.rename_session(db, session_id, payload)


@router.delete("/sessions/{session_id}")
async def remove_session(
    session_id: int, db: AsyncSession = Depends(get_db)
) -> dict[str, bool]:
    return await tutor_service.delete_session(db, session_id)


@router.post("/attachments", response_model=TutorAttachmentOut)
async def post_attachment(
    file: UploadFile = File(...), db: AsyncSession = Depends(get_db)
) -> TutorAttachmentOut:
    return await tutor_service.upload_attachment(db, file)


@router.post("/sessions/{session_id}/messages", response_model=TutorSendMessageOut)
async def post_session_message(
    session_id: int, payload: TutorSendMessageIn, db: AsyncSession = Depends(get_db)
) -> TutorSendMessageOut:
    return await tutor_service.send_message(db, session_id, payload)


@router.post("/messages/{message_id}/explain", response_model=TutorMessageOut)
async def post_message_explain(
    message_id: int, payload: TutorExplainIn, db: AsyncSession = Depends(get_db)
) -> TutorMessageOut:
    return await tutor_service.explain_message(db, message_id, payload)


@router.get("/analytics", response_model=TutorAnalyticsOut)
async def read_analytics(
    days: int = Query(default=14, ge=1, le=90), db: AsyncSession = Depends(get_db)
) -> TutorAnalyticsOut:
    return await tutor_analytics.get_analytics(db, days=days)


@router.get("/reminders", response_model=TutorReminderListOut)
async def read_reminders(db: AsyncSession = Depends(get_db)) -> TutorReminderListOut:
    return await tutor_reminders.list_reminders(db)


@router.post("/reminders", response_model=TutorReminderOut)
async def post_reminder(
    payload: TutorReminderCreateIn, db: AsyncSession = Depends(get_db)
) -> TutorReminderOut:
    return await tutor_reminders.create_reminder(db, payload)


@router.patch("/reminders/{reminder_id}", response_model=TutorReminderOut)
async def patch_reminder(
    reminder_id: int, payload: TutorReminderPatchIn, db: AsyncSession = Depends(get_db)
) -> TutorReminderOut:
    return await tutor_reminders.update_reminder(db, reminder_id, payload)


@router.delete("/reminders/{reminder_id}")
async def remove_reminder(
    reminder_id: int, db: AsyncSession = Depends(get_db)
) -> dict[str, bool]:
    return await tutor_reminders.delete_reminder(db, reminder_id)
