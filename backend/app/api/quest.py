from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.push import (
    FluencyCompleteRequest,
    FluencyCompleteResponse,
    MiniModeResponse,
)
from app.schemas.quest import QuestTodayResponse
from app.schemas.unit import SelectUnitRequest
from app.services import quest_service

router = APIRouter(prefix="/api/v1/quest", tags=["quest"], dependencies=[Depends(require_tma_auth)])


@router.get("/today", response_model=QuestTodayResponse)
async def read_today_quest(db: AsyncSession = Depends(get_db)) -> QuestTodayResponse:
    return await quest_service.get_today_quest(db)


@router.post("/select-unit", response_model=QuestTodayResponse)
async def post_select_unit(
    payload: SelectUnitRequest,
    db: AsyncSession = Depends(get_db),
) -> QuestTodayResponse:
    return await quest_service.select_active_unit(db, payload.unit_id)


@router.post("/mini-mode", response_model=MiniModeResponse)
async def post_mini_mode(db: AsyncSession = Depends(get_db)) -> MiniModeResponse:
    return await quest_service.activate_mini_mode(db)


@router.post("/fluency-complete", response_model=FluencyCompleteResponse)
async def post_fluency_complete(
    payload: FluencyCompleteRequest,
    db: AsyncSession = Depends(get_db),
) -> FluencyCompleteResponse:
    return await quest_service.complete_fluency_drill(db, payload)
