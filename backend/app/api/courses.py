from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.core.config import get_settings
from app.schemas.course import CourseOverviewResponse, MarkWatchedResponse
from app.schemas.roadmap import Roadmap365Response
from app.services import course_service
from app.services.roadmap_service import build_roadmap_365
from app.services.course_catalog import video_exists
from app.services.db_path import resolve_sqlite_path

router = APIRouter(prefix="/api/v1/courses", tags=["courses"])


def _db_path() -> Path:
    return resolve_sqlite_path(get_settings().database_url)


@router.get("/overview", response_model=CourseOverviewResponse)
async def read_course_overview() -> CourseOverviewResponse:
    return await course_service.get_course_overview(_db_path())


@router.post("/videos/{video_id}/watched", response_model=MarkWatchedResponse)
async def mark_video_watched(video_id: str) -> MarkWatchedResponse:
    if not video_exists(video_id):
        raise HTTPException(status_code=404, detail="Unknown video")
    return await course_service.mark_video_watched(_db_path(), video_id)


@router.get("/roadmap-365", response_model=Roadmap365Response)
async def read_roadmap_365() -> Roadmap365Response:
    return build_roadmap_365()
