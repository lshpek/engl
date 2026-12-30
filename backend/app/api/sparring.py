from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.sparring import (
    PromoteGapResponse,
    SparringSessionResponse,
    SparringStartRequest,
)
from app.services import gap_service, sparring_service

router = APIRouter(prefix="/api/v1", tags=["sparring"], dependencies=[Depends(require_tma_auth)])


@router.post("/sparring/start", response_model=SparringSessionResponse)
async def post_sparring_start(
    payload: SparringStartRequest,
    db: AsyncSession = Depends(get_db),
) -> SparringSessionResponse:
    return await sparring_service.start_sparring_session(db, payload.unit_id)


@router.get("/sparring/sessions/{session_id}", response_model=SparringSessionResponse)
async def read_sparring_session(
    session_id: int,
    db: AsyncSession = Depends(get_db),
) -> SparringSessionResponse:
    return await sparring_service.get_sparring_session(db, session_id)


@router.post("/sparring/turn", response_model=SparringSessionResponse)
async def post_sparring_turn(
    session_id: int = Form(...),
    text: str | None = Form(default=None),
    audio: UploadFile | None = File(default=None),
    db: AsyncSession = Depends(get_db),
) -> SparringSessionResponse:
    audio_bytes = await audio.read() if audio is not None else None
    return await sparring_service.process_sparring_turn(
        db=db,
        session_id=session_id,
        user_text=text,
        audio_bytes=audio_bytes,
    )


@router.post("/gaps/{gap_id}/promote", response_model=PromoteGapResponse)
async def post_promote_gap(
    gap_id: int,
    db: AsyncSession = Depends(get_db),
) -> PromoteGapResponse:
    return await gap_service.promote_gap_to_fsrs(db, gap_id)
