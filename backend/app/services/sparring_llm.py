from __future__ import annotations

import httpx
from fastapi import HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import Settings, get_settings
from app.schemas.sparring import LLMSparringOutput
from app.services.ai_router import AIRouterError, complete_json, get_http_client


async def generate_sparring_turn(
    system_prompt: str,
    messages: list[dict[str, str]],
    *,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> LLMSparringOutput:
    """Run a single sparring turn through the unified AI router."""
    try:
        parsed, _meta = await complete_json(
            task="sparring",
            system_prompt=system_prompt,
            messages=messages,
            schema_cls=LLMSparringOutput,
            temperature=0.4,
            max_tokens=450,
            cfg=cfg,
            client=client,
        )
        return parsed
    except AIRouterError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": "ИИ временно недоступен, попробуй ещё раз",
                "retryable": exc.retryable,
            },
        ) from exc


# Backward-compatible alias for sparring_service.py
async def generate_sparring_reply(
    system_prompt: str,
    messages: list[dict[str, str]],
    *,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> LLMSparringOutput:
    """Alias for generate_sparring_turn kept for backward compatibility."""
    return await generate_sparring_turn(
        system_prompt=system_prompt,
        messages=messages,
        cfg=cfg,
        client=client,
    )


async def _post_transcription(
    http: httpx.AsyncClient,
    url: str,
    api_key: str,
    model: str,
    audio_bytes: bytes,
    filename: str,
    language: str,
) -> str:
    headers = {"Authorization": f"Bearer {api_key}"}
    files = {"file": (filename, audio_bytes, "audio/wav")}
    data = {"model": model, "language": language, "response_format": "json"}
    resp = await http.post(url, headers=headers, files=files, data=data)
    resp.raise_for_status()
    payload = resp.json()
    return str(payload.get("text", "")).strip()


async def transcribe_user_audio(
    audio_bytes: bytes,
    filename: str = "speech.wav",
    language: str = "en",
    *,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> str:
    """Transcribe audio via PlusVibeAPI Whisper with optional Groq fallback."""
    s = cfg or get_settings()
    http = client or get_http_client(s)
    providers: list[tuple[str, str, str]] = []

    if s.stt_provider == "openai_compat" and s.openai_compat_api_key:
        providers.append(
            (
                f"{s.openai_compat_base_url.rstrip('/')}/audio/transcriptions",
                s.openai_compat_api_key,
                s.stt_model,
            )
        )
    if s.groq_api_key:
        providers.append(
            (
                f"{s.groq_stt_base_url.rstrip('/')}/audio/transcriptions",
                s.groq_api_key,
                "whisper-large-v3-turbo",
            )
        )

    if not providers:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"detail": "STT провайдер не настроен", "retryable": False},
        )

    last_err: Exception | None = None
    for url, key, model in providers:
        try:
            text = await _post_transcription(http, url, key, model, audio_bytes, filename, language)
            if text:
                return text
        except (httpx.HTTPError, ValueError) as exc:
            last_err = exc
            continue

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={
            "detail": f"Не удалось распознать речь: {last_err or 'пустой ответ'}",
            "retryable": True,
        },
    )


# Backward-compatible alias for sparring_service.py
transcribe_user_audio_groq = transcribe_user_audio
