"""Compatibility layer for the legacy URL-returning TTS contract.

The core ``tts_cache`` module exposes the modern ``synthesize_cached_tts``
(returns ``TTSResult``) used by tests. Services and the public API still work
with media URLs under ``/media/audio/<subdir>/<digest>.mp3`` and with word
timestamps shaped as ``{word, start, end}`` (seconds) for the karaoke player.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from pathlib import Path
from typing import Any

import httpx

from app.core.config import Settings, get_settings
from app.services import tts_cache

logger = logging.getLogger("bringl.tts")


def legacy_voice_key(voice_key: str | None) -> str:
    if voice_key:
        key = voice_key.strip().lower()
        if key in tts_cache.ALLOWED_VOICES:
            return key
    return "ava"


def legacy_cache_paths(
    base_dir: Path,
    subdir: str,
    voice_key: str | None,
    text: str,
) -> tuple[Path, Path]:
    key = legacy_voice_key(voice_key)
    voice_id = tts_cache.ALLOWED_VOICES[key]
    digest = hashlib.sha256(f"{voice_id}:{text.strip()}".encode("utf-8")).hexdigest()[:16]
    target_dir = Path(base_dir) / "audio" / subdir
    return target_dir / f"{digest}.mp3", target_dir / f"{digest}.timestamps.json"


def _media_url(subdir: str, audio_path: Path) -> str:
    return f"/media/audio/{subdir}/{audio_path.name}"


def _convert_timestamps(items: object) -> list[dict[str, Any]]:
    if not isinstance(items, list):
        return []
    out: list[dict[str, Any]] = []
    for it in items:
        if not isinstance(it, dict):
            continue
        if "start" in it and "end" in it and "word" in it:
            out.append(
                {
                    "word": str(it["word"]),
                    "start": float(it["start"]),
                    "end": float(it["end"]),
                }
            )
        elif "offset_ms" in it:
            start = float(it.get("offset_ms", 0)) / 1000.0
            dur = float(it.get("duration_ms", 0)) / 1000.0
            out.append(
                {
                    "word": str(it.get("text", "")),
                    "start": round(start, 3),
                    "end": round(start + dur, 3),
                }
            )
    return out


def _read_timestamps_sync(ts_path: Path) -> list[dict[str, Any]]:
    if not ts_path.exists():
        return []
    try:
        return _convert_timestamps(json.loads(ts_path.read_text(encoding="utf-8")))
    except (OSError, json.JSONDecodeError):
        return []


async def synthesize_cached_tts(
    text: str,
    subdir: str = "tts",
    voice_key: str | None = None,
    *,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> str | None:
    """Legacy contract: returns a ``/media/...`` URL or ``None`` on failure."""
    s = cfg or get_settings()
    clean_text = " ".join(text.split())[:1200]
    if not clean_text:
        return None

    audio_path, ts_path = legacy_cache_paths(s.media_dir, subdir, voice_key, clean_text)
    if audio_path.exists() and audio_path.stat().st_size > 0:
        return _media_url(subdir, audio_path)

    await asyncio.to_thread(audio_path.parent.mkdir, parents=True, exist_ok=True)
    key = legacy_voice_key(voice_key)
    voice_id = tts_cache.ALLOWED_VOICES[key]

    if s.tts_primary == "edge":
        try:
            await tts_cache._synthesize_edge(voice_id, clean_text, audio_path, ts_path)
            return _media_url(subdir, audio_path)
        except Exception as exc:  # noqa: BLE001
            logger.warning(
                json.dumps(
                    {
                        "event": "tts_edge_failed",
                        "voice": key,
                        "error_type": type(exc).__name__,
                        "error": str(exc)[:200],
                    },
                    ensure_ascii=False,
                )
            )

    try:
        await tts_cache._synthesize_openai_compat(
            s, clean_text, audio_path, ts_path, client=client
        )
        return _media_url(subdir, audio_path)
    except Exception as exc:  # noqa: BLE001
        logger.error(
            json.dumps(
                {
                    "event": "tts_fallback_failed",
                    "voice": key,
                    "error_type": type(exc).__name__,
                    "error": str(exc)[:200],
                },
                ensure_ascii=False,
            )
        )
        return None


async def get_cached_tts_timestamps(
    text: str,
    subdir: str = "tts",
    voice_key: str | None = None,
    *,
    cfg: Settings | None = None,
) -> list[dict[str, Any]]:
    """Return karaoke timestamps ``{word,start,end}`` (seconds) for a phrase."""
    s = cfg or get_settings()
    clean_text = " ".join(text.split())[:1200]
    if not clean_text:
        return []
    audio_path, ts_path = legacy_cache_paths(s.media_dir, subdir, voice_key, clean_text)
    if not ts_path.exists():
        await synthesize_cached_tts(
            clean_text, subdir=subdir, voice_key=voice_key, cfg=s
        )
    return await asyncio.to_thread(_read_timestamps_sync, ts_path)
