from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.unit import CompleteInputResponse, UnitDetailResponse, UnitSummaryOut
from app.services import quest_service

router = APIRouter(prefix="/api/v1/units", tags=["units"], dependencies=[Depends(require_tma_auth)])


@router.get("", response_model=list[UnitSummaryOut])
async def read_units(db: AsyncSession = Depends(get_db)) -> list[UnitSummaryOut]:
    return await quest_service.list_units(db)


@router.get("/{unit_id}", response_model=UnitDetailResponse)
async def read_unit(
    unit_id: int,
    db: AsyncSession = Depends(get_db),
) -> UnitDetailResponse:
    return await quest_service.get_unit_detail(db, unit_id)


@router.post("/{unit_id}/complete-input", response_model=CompleteInputResponse)
async def complete_unit_input(
    unit_id: int,
    db: AsyncSession = Depends(get_db),
) -> CompleteInputResponse:
    return await quest_service.mark_unit_input_done(db, unit_id)
