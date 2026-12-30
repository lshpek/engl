from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.coverage import CoverageAnalyzeRequest, CoverageAnalyzeResponse
from app.services import coverage_service

router = APIRouter(prefix="/api/v1/coverage", tags=["coverage"], dependencies=[Depends(require_tma_auth)])


@router.post("/analyze", response_model=CoverageAnalyzeResponse)
async def post_analyze_coverage(
    payload: CoverageAnalyzeRequest,
    db: AsyncSession = Depends(get_db),
) -> CoverageAnalyzeResponse:
    return await coverage_service.analyze_text_coverage(db, payload.text)


@router.get("/unit/{unit_id}", response_model=CoverageAnalyzeResponse)
async def read_unit_coverage(
    unit_id: int,
    db: AsyncSession = Depends(get_db),
) -> CoverageAnalyzeResponse:
    return await coverage_service.analyze_unit_coverage(db, unit_id)
