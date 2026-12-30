from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx
from fastapi import HTTPException, status

from app.core.config import Settings, get_settings
from app.services.ai_router import get_http_client

logger = logging.getLogger("bringl.tts")

ALLOWED_VOICES: dict[str, str] = {
    "ava": "en-US-AvaMultilingualNeural",
    "andrew": "en-US-AndrewMultilingualNeural",
    "emma": "en-US-EmmaMultilingualNeural",
    "brian": "en-US-BrianMultilingualNeural",
}


@dataclass(frozen=True)
class TTSResult:
    audio_path: Path
    timestamps: list[dict[str, Any]]
    provider: str


def _prepare_cache_paths(base_dir: Path, voice_key: str, text: str) -> tuple[Path, Path]:
    digest = hashlib.sha256(f"{voice_key}:{text.strip()}".encode("utf-8")).hexdigest()[:16]
    target_dir = base_dir / "tts"
    target_dir.mkdir(parents=True, exist_ok=True)
    return target_dir / f"{digest}.mp3", target_dir / f"{digest}.timestamps.json"


def _read_cache_sync(audio_path: Path, ts_path: Path) -> list[dict[str, Any]] | None:
    if not audio_path.exists() or audio_path.stat().st_size <= 0:
        return None
    if not ts_path.exists():
        return []
    try:
        loaded = json.loads(ts_path.read_text(encoding="utf-8"))
        return loaded if isinstance(loaded, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def _write_cache_sync(audio_path: Path, ts_path: Path, audio_bytes: bytes, timestamps: list[dict[str, Any]]) -> None:
    tmp_audio = audio_path.with_suffix(".mp3.tmp")
    tmp_ts = ts_path.with_suffix(".json.tmp")
    tmp_audio.write_bytes(audio_bytes)
    tmp_ts.write_text(json.dumps(timestamps, ensure_ascii=False), encoding="utf-8")
    tmp_audio.replace(audio_path)
    tmp_ts.replace(ts_path)


async def _synthesize_edge(voice_id: str, text: str, audio_path: Path, ts_path: Path) -> list[dict[str, Any]]:
    import edge_tts

    communicate = edge_tts.Communicate(text=text, voice=voice_id)
    boundaries: list[dict[str, Any]] = []
    audio_chunks = bytearray()

    async for chunk in communicate.stream():
        ctype = chunk.get("type")
        if ctype == "audio":
            audio_chunks.extend(chunk.get("data", b""))
        elif ctype == "WordBoundary":
            boundaries.append(
                {
                    "text": chunk.get("text", ""),
                    "offset_ms": int(chunk.get("offset", 0) / 10_000),
                    "duration_ms": int(chunk.get("duration", 0) / 10_000),
                }
            )

    if not audio_chunks:
        raise RuntimeError("Edge TTS returned empty audio")
    await asyncio.to_thread(_write_cache_sync, audio_path, ts_path, bytes(audio_chunks), boundaries)
    return boundaries


async def _synthesize_openai_compat(
    cfg: Settings,
    text: str,
    audio_path: Path,
    ts_path: Path,
    client: httpx.AsyncClient | None = None,
) -> None:
    if not cfg.openai_compat_api_key:
        raise RuntimeError("OPENAI_COMPAT_API_KEY missing for TTS fallback")
    http = client or get_http_client(cfg)
    url = f"{cfg.openai_compat_base_url.rstrip('/')}/audio/speech"
    headers = {
        "Authorization": f"Bearer {cfg.openai_compat_api_key}",
        "Content-Type": "application/json",
    }
    body = {
        "model": cfg.tts_fallback_model,
        "voice": cfg.tts_fallback_voice,
        "input": text,
        "response_format": "mp3",
    }
    resp = await http.post(url, headers=headers, json=body)
    resp.raise_for_status()
    if not resp.content:
        raise RuntimeError("Fallback TTS returned empty audio")
    await asyncio.to_thread(_write_cache_sync, audio_path, ts_path, resp.content, [])


async def synthesize_cached_tts(
    text: str,
    voice: str = "ava",
    *,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> TTSResult:
    """Synthesize speech asynchronously with Edge TTS primary and PlusVibeAPI TTS fallback."""
    s = cfg or get_settings()
    clean_text = " ".join(text.split())[:1200]
    voice_key = voice.lower() if voice.lower() in ALLOWED_VOICES else "ava"
    voice_id = ALLOWED_VOICES[voice_key]
    audio_path, ts_path = await asyncio.to_thread(_prepare_cache_paths, s.media_dir, voice_key, clean_text)

    cached_ts = await asyncio.to_thread(_read_cache_sync, audio_path, ts_path)
    if cached_ts is not None:
        return TTSResult(audio_path=audio_path, timestamps=cached_ts, provider="cache")

    if s.tts_primary == "edge":
        try:
            ts = await _synthesize_edge(voice_id, clean_text, audio_path, ts_path)
            return TTSResult(audio_path=audio_path, timestamps=ts, provider="edge")
        except Exception as exc:
            logger.warning(
                json.dumps(
                    {
                        "event": "tts_edge_failed",
                        "voice": voice_key,
                        "error_type": type(exc).__name__,
                        "error": str(exc)[:200],
                    },
                    ensure_ascii=False,
                )
            )

    try:
        await _synthesize_openai_compat(s, clean_text, audio_path, ts_path, client=client)
        return TTSResult(audio_path=audio_path, timestamps=[], provider="openai_compat")
    except Exception as exc:
        logger.error(
            json.dumps(
                {
                    "event": "tts_fallback_failed",
                    "voice": voice_key,
                    "error_type": type(exc).__name__,
                    "error": str(exc)[:200],
                },
                ensure_ascii=False,
            )
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"detail": f"TTS временно недоступен: {exc}", "retryable": True},
        ) from exc


async def get_cached_tts_timestamps(
    text: str,
    voice: str = "ava",
    *,
    cfg: Settings | None = None,
) -> list[dict[str, Any]]:
    """Return cached WordBoundary timestamps for a TTS phrase without triggering synthesis."""
    s = cfg or get_settings()
    clean_text = " ".join(text.split())[:1200]
    voice_key = voice.lower() if voice.lower() in ALLOWED_VOICES else "ava"
    audio_path, ts_path = await asyncio.to_thread(_prepare_cache_paths, s.media_dir, voice_key, clean_text)
    cached = await asyncio.to_thread(_read_cache_sync, audio_path, ts_path)
    return cached if cached is not None else []
