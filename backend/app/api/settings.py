from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings
from app.services.db_path import resolve_sqlite_path
from app.services.profile_settings import (
    ProfileSettingsPatch,
    ProfileSettingsResponse,
    get_profile_settings,
    update_profile_settings,
)

router = APIRouter(prefix="/api/v1/settings", tags=["settings"])


@router.get("", response_model=ProfileSettingsResponse)
async def read_settings() -> ProfileSettingsResponse:
    db_path = resolve_sqlite_path(get_settings().database_url)
    return await get_profile_settings(db_path)


@router.patch("", response_model=ProfileSettingsResponse)
async def patch_settings(payload: ProfileSettingsPatch) -> ProfileSettingsResponse:
    db_path = resolve_sqlite_path(get_settings().database_url)
    return await update_profile_settings(db_path, payload)
