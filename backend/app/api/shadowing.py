from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.shadowing import ShadowingAttemptSummary, ShadowingEvaluateResponse
from app.services import shadowing_service

router = APIRouter(prefix="/api/v1/shadowing", tags=["shadowing"], dependencies=[Depends(require_tma_auth)])


@router.post("/evaluate", response_model=ShadowingEvaluateResponse)
async def post_shadowing_evaluate(
    audio: UploadFile = File(...),
    reference_text: str = Form(...),
    unit_id: int = Form(...),
    sentence_idx: int = Form(default=0),
    mark_quest_done: bool = Form(default=False),
    db: AsyncSession = Depends(get_db),
) -> ShadowingEvaluateResponse:
    raw_bytes = await audio.read()
    return await shadowing_service.evaluate_shadowing_clip(
        db=db,
        audio_bytes=raw_bytes,
        reference_text=reference_text,
        unit_id=unit_id,
        sentence_idx=sentence_idx,
        mark_quest_done=mark_quest_done,
    )


@router.get("/history/{unit_id}", response_model=list[ShadowingAttemptSummary])
async def read_shadowing_history(
    unit_id: int,
    db: AsyncSession = Depends(get_db),
) -> list[ShadowingAttemptSummary]:
    return await shadowing_service.get_unit_shadowing_history(db, unit_id)
