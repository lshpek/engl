"""Voice-call tutor: roles, expressive TTS, STT and turn orchestration."""

from __future__ import annotations

import asyncio
import hashlib
import logging
from datetime import datetime, timezone
from pathlib import Path

import httpx
from fastapi import HTTPException

from app.core.config import get_settings
from app.models import TutorMessage, TutorSession
from app.repositories import fsrs_repo, tutor_repo
from app.schemas.tutor import (
    TutorMessageOut,
    TutorSendMessageIn,
    TutorVoiceOptionsOut,
    TutorVoicePreviewIn,
    TutorVoicePreviewOut,
    TutorVoiceRoleOut,
    TutorVoiceStartIn,
    TutorVoiceStartOut,
    TutorVoiceToneOut,
    TutorVoiceTurnOut,
)
from app.services import tutor_service
from app.services.audio_ffmpeg import convert_to_wav_16k_mono
from app.services.sparring_llm import transcribe_user_audio

logger = logging.getLogger("bringl.tutor.voice")

VOICE_ROLES: list[dict[str, str | None]] = [
    {
        "id": "angry", "label": "Злой", "default_voice": "onyx",
        "description": "Tough-love тренер: жёстко, резко и без сахара. Честно указывает на ошибки и требует повторить.",
        "sample": "That was weak. Try again — properly this time.",
        "warning": "Строгий режим: подкалывает ошибки и лень, но не унижает и не оскорбляет. Это учебная жёсткая подача.",
    },
]

VOICE_TONES: list[dict[str, str]] = [
    {"id": "onyx", "label": "Оникс · глубокий", "description": "Низкий американский мужской голос — основа злого режима", "gender": "мужской"},
]

_ROLE_IDS = {str(r["id"]) for r in VOICE_ROLES}
_VOICE_IDS = {str(v["id"]) for v in VOICE_TONES}
_DEFAULT_VOICE = {str(r["id"]): str(r["default_voice"]) for r in VOICE_ROLES}

_ROLE_DIRECTIONS = {
    "angry": (
        "You are a furious, impatient, sarcastic male English teacher in full tough-love mode, "
        "like a drill sergeant who is completely done with weak excuses. Speak with a low, chesty, "
        "aggressive male voice, clipped consonants, hard falling intonation and biting sarcasm. "
        "Bark the correction, stress the key mistake, pause sharply before the final demand. "
        "No cheerful warmth, no sing-song softness, no polite customer-service tone. "
        "Do not scream continuously and never say slurs, threats or degrading personal insults."
    ),
    "classic": "You are a friendly, clear, natural English tutor. Warm, calm, encouraging and easy to follow.",
    "kind": "You are a very kind, gentle English teacher. Soft pace, warm smile, patient and encouraging.",
    "sarcastic": "You are a dry, witty, sarcastic English teacher: raised-eyebrow energy, sharp playful delivery, still clear.",
}
_VOICE_COLORS = {
    "onyx": "Deep resonant American male timbre.",
    "echo": "Crisp, sharp, forceful American male timbre.",
    "fable": "Expressive British male timbre.",
    "alloy": "Balanced neutral timbre.",
    "nova": "Warm natural female timbre.",
    "shimmer": "Soft gentle female timbre.",
}
_MOOD_DIRECTIONS = {
    "angry": "Delivery: explosive, clipped, aggressive; hard consonants, bark the key words, sharp pauses.",
    "stern": "Delivery: cold, stern, low and intimidating; slow down on the mistake.",
    "sarcastic": "Delivery: dry, mocking, stretched vowels, a tiny unimpressed laugh in the voice.",
    "pleased": "Delivery: grudgingly satisfied, still sharp; a brief smirk, never warm and fluffy.",
    "encouraging": "Delivery: slightly warmer but still tough; push them to try again.",
    "thinking": "Delivery: skeptical, unimpressed, with a short trailing pause.",
    "neutral": "Delivery: controlled, direct, hard edge.",
}
_EDGE_FALLBACK = {
    "onyx": "en-US-ChristopherNeural", "echo": "en-US-GuyNeural", "fable": "en-GB-RyanNeural",
    "alloy": "en-US-AndrewMultilingualNeural", "nova": "en-US-AvaMultilingualNeural",
    "shimmer": "en-US-EmmaMultilingualNeural",
}
_GREETINGS = {
    "angry": "Alright, let's see what you've actually got. Introduce yourself in English — one proper sentence, and make it count.",
}
_ROLE_MOOD = {"angry": "angry"}
_ROLE_GESTURE = {"angry": "flare"}
_MOODS = {"neutral", "stern", "angry", "pleased", "sarcastic", "thinking", "encouraging"}
_GESTURES = {"idle", "nod", "point", "flare", "laugh", "wave", "shrug", "lean"}
_SFX = {"none", "buzzer", "glitch", "beep", "alarm"}


def normalize_role(value: str | None) -> str:
    candidate = (value or "").strip().lower()
    return candidate if candidate in _ROLE_IDS else "angry"


def normalize_voice(role: str, value: str | None) -> str:
    candidate = (value or "").strip().lower()
    return candidate if candidate in _VOICE_IDS else _DEFAULT_VOICE.get(role, "onyx")


def normalize_mood(value: str | None, role: str) -> str:
    candidate = (value or "").strip().lower()
    return candidate if candidate in _MOODS else _ROLE_MOOD.get(role, "neutral")


def normalize_gesture(value: str | None) -> str:
    candidate = (value or "").strip().lower()
    return candidate if candidate in _GESTURES else "idle"


def normalize_anger(value: object) -> int:
    try:
        return max(1, min(5, int(value or 2)))
    except (TypeError, ValueError):
        return 2


def normalize_sfx(value: str | None) -> str:
    candidate = (value or "").strip().lower()
    return candidate if candidate in _SFX else "none"


def _cache_path(role: str, voice: str, text: str, mood: str) -> Path:
    digest = hashlib.sha256(f"tutor-voice-v2:{role}:{voice}:{mood}:{text}".encode("utf-8")).hexdigest()[:24]
    return Path(get_settings().media_dir) / "audio" / "tutor" / f"{digest}.mp3"


async def _synth_openai_compat(text: str, role: str, voice: str, target: Path, mood: str) -> bool:
    s = get_settings()
    if not s.openai_compat_api_key.strip():
        return False
    instructions = (
        f"{_ROLE_DIRECTIONS[role]} {_MOOD_DIRECTIONS.get(mood, _MOOD_DIRECTIONS['angry'])} "
        f"{_VOICE_COLORS[voice]} Keep it natural and conversational."
    )
    body = {
        "model": s.tts_fallback_model or "gpt-4o-mini-tts",
        "voice": voice,
        "input": text,
        "instructions": instructions,
        "response_format": "mp3",
    }
    headers = {"Authorization": f"Bearer {s.openai_compat_api_key.strip()}", "Content-Type": "application/json"}
    url = f"{s.openai_compat_base_url.rstrip('/')}/audio/speech"
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(40.0, connect=8.0)) as client:
            resp = await client.post(url, headers=headers, json=body)
            resp.raise_for_status()
            if not resp.content:
                return False
            await asyncio.to_thread(target.parent.mkdir, parents=True, exist_ok=True)
            tmp = target.with_suffix(".mp3.tmp")
            await asyncio.to_thread(tmp.write_bytes, resp.content)
            await asyncio.to_thread(tmp.replace, target)
            return True
    except (httpx.HTTPError, OSError) as exc:
        logger.warning("tutor TTS openai_compat failed: %s", type(exc).__name__)
        return False


async def _synth_edge(text: str, role: str, voice: str, target: Path, mood: str) -> bool:
    import edge_tts

    edge_voice = _EDGE_FALLBACK.get(voice, "en-US-ChristopherNeural")
    rate = "+9%" if role == "angry" or mood == "angry" else "+5%" if mood == "sarcastic" else "+0%"
    pitch = "-6Hz" if role == "angry" or mood == "angry" else "-3Hz" if mood in {"stern", "thinking"} else "+0Hz"
    try:
        communicate = edge_tts.Communicate(text=text, voice=edge_voice, rate=rate, pitch=pitch)
        chunks = bytearray()
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio":
                chunks.extend(chunk.get("data", b""))
        if not chunks:
            return False
        await asyncio.to_thread(target.parent.mkdir, parents=True, exist_ok=True)
        tmp = target.with_suffix(".mp3.tmp")
        await asyncio.to_thread(tmp.write_bytes, bytes(chunks))
        await asyncio.to_thread(tmp.replace, target)
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("tutor TTS edge failed: %s", type(exc).__name__)
        return False


async def synthesize_tutor_tts(text: str, role: str, voice: str, mood: str = "angry") -> str | None:
    clean = " ".join(text.split())[:1200]
    if not clean:
        return None
    target = _cache_path(role, voice, clean, mood)
    if await asyncio.to_thread(target.exists) and target.stat().st_size > 0:
        return f"/media/audio/tutor/{target.name}"
    if await _synth_openai_compat(clean, role, voice, target, mood):
        return f"/media/audio/tutor/{target.name}"
    if await _synth_edge(clean, role, voice, target, mood):
        return f"/media/audio/tutor/{target.name}"
    return None


def voice_options() -> TutorVoiceOptionsOut:
    return TutorVoiceOptionsOut(
        roles=[TutorVoiceRoleOut(**role) for role in VOICE_ROLES],  # type: ignore[arg-type]
        voices=[TutorVoiceToneOut(**tone) for tone in VOICE_TONES],  # type: ignore[arg-type]
    )


async def preview(payload: TutorVoicePreviewIn) -> TutorVoicePreviewOut:
    role = normalize_role(payload.role)
    voice = normalize_voice(role, payload.voice)
    line = next(str(r["sample"]) for r in VOICE_ROLES if r["id"] == role)
    audio_url = await synthesize_tutor_tts(line, role, voice)
    if not audio_url:
        raise HTTPException(status_code=503, detail="Не удалось озвучить пример голоса")
    return TutorVoicePreviewOut(role=role, voice=voice, audio_url=audio_url, text=line)  # type: ignore[arg-type]


async def start_call(db, payload: TutorVoiceStartIn, user_id: int = 1) -> TutorVoiceStartOut:
    role = normalize_role(payload.role)
    voice = normalize_voice(role, payload.voice)
    await fsrs_repo.get_user_or_default(db, user_id)
    label = next(str(r["label"]) for r in VOICE_ROLES if r["id"] == role)
    now = datetime.now(timezone.utc)
    session: TutorSession = await tutor_repo.create_session(db, user_id, f"Голосовой урок · {label}")
    greeting = _GREETINGS[role]
    message: TutorMessage = await tutor_repo.create_message(
        db, session_id=session.id, user_id=user_id, role="assistant", content=greeting, created_at=now
    )
    session.updated_at = now
    await db.commit()
    audio_url = await synthesize_tutor_tts(greeting, role, voice, _ROLE_MOOD[role])
    return TutorVoiceStartOut(
        session_id=session.id, role=role, voice=voice, greeting_text=greeting, audio_url=audio_url,
        assistant_message=tutor_service._message_out(message),  # noqa: SLF001
        mood=_ROLE_MOOD[role], gesture=_ROLE_GESTURE[role], anger=3, sfx="none",
    )  # type: ignore[arg-type]


async def voice_turn(
    db,
    *,
    session_id: int,
    audio_bytes: bytes,
    filename: str,
    role: str,
    voice: str,
    active_ms: int,
    user_id: int = 1,
) -> TutorVoiceTurnOut:
    role = normalize_role(role)
    voice = normalize_voice(role, voice)
    session = await tutor_repo.get_session(db, user_id, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Пустая аудиозапись")
    if len(audio_bytes) > 12 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Аудио слишком длинное")
    extension = filename.rsplit(".", 1)[-1].lower()[:8] if filename and "." in filename else "webm"
    wav_bytes = await asyncio.to_thread(convert_to_wav_16k_mono, audio_bytes, extension)
    text = (await transcribe_user_audio(wav_bytes, filename="speech.wav", language="en")).strip()
    if not text:
        raise HTTPException(status_code=422, detail="Не расслышал фразу — попробуй ещё раз поближе к микрофону")
    result = await tutor_service.send_message(
        db,
        session_id,
        TutorSendMessageIn(text=text, active_ms=max(0, min(active_ms, 600_000)), role=role, mode="voice"),
        user_id=user_id,
    )
    mood = normalize_mood(result.assistant_mood, role)
    gesture = normalize_gesture(result.assistant_gesture)
    audio_url = await synthesize_tutor_tts(result.assistant_message.content, role, voice, mood)
    return TutorVoiceTurnOut(
        session_id=session_id, role=role, voice=voice, user_text=text,
        user_message=result.user_message, assistant_message=result.assistant_message,
        audio_url=audio_url, mood=mood, gesture=gesture,
        anger=normalize_anger(result.assistant_anger), sfx=normalize_sfx(result.assistant_sfx),
    )  # type: ignore[arg-type]
