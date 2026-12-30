from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from app.core.config import settings
from app.services.tts_cache import ALLOWED_VOICES
from app.services.tts_cache_compat import (
    get_cached_tts_timestamps,
    synthesize_cached_tts,
)

router = APIRouter(prefix="/api/v1/tts", tags=["tts"])


@router.get("/voices")
async def list_tts_voices() -> dict[str, str]:
    return ALLOWED_VOICES


@router.get("/timestamps")
async def get_tts_timestamps(
    text: str = Query(..., min_length=1, max_length=1200),
    voice: str = Query(default="ava", max_length=64),
) -> list[dict[str, Any]]:
    return await get_cached_tts_timestamps(text=text, subdir="tts", voice_key=voice)


@router.get("/speak")
async def speak_text(
    text: str = Query(..., min_length=1, max_length=1200),
    voice: str = Query(default="ava", max_length=64),
) -> FileResponse:
    media_url = await synthesize_cached_tts(text=text, subdir="tts", voice_key=voice)
    if not media_url:
        raise HTTPException(status_code=503, detail="Neural TTS unavailable")

    rel = media_url.removeprefix("/media/")
    abs_path = Path(settings.media_dir) / rel
    if not abs_path.is_file():
        raise HTTPException(status_code=404, detail="Audio file missing")

    return FileResponse(
        path=abs_path,
        media_type="audio/mpeg",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
