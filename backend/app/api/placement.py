from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings
from app.schemas.placement import (
    PlacementQuestionsResponse,
    PlacementResultResponse,
    PlacementSubmitRequest,
)
from app.services.db_path import resolve_sqlite_path
from app.services.placement_service import list_placement_questions, submit_placement

router = APIRouter(prefix="/api/v1/placement", tags=["placement"])


@router.get("/questions", response_model=PlacementQuestionsResponse)
async def read_placement_questions() -> PlacementQuestionsResponse:
    return list_placement_questions()


@router.post("/submit", response_model=PlacementResultResponse)
async def post_placement_submit(payload: PlacementSubmitRequest) -> PlacementResultResponse:
    db_path = resolve_sqlite_path(get_settings().database_url)
    return await submit_placement(
        payload.answers,
        apply_level=payload.apply_level,
        db_path=db_path,
    )
