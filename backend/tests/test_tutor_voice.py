from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.schemas.tutor import TutorLLMReply
from app.services import tutor_service, tutor_voice
from tests.test_tutor_flow import _client


def _install_voice_fakes(monkeypatch: pytest.MonkeyPatch, calls: list, transcript: str = "I goed to school yesterday.") -> None:
    async def fake_tts(text: str, role: str, voice: str, mood: str = "angry") -> str:
        calls.append(("tts", text, role, voice, mood))
        return "/media/audio/tutor/test.mp3"

    async def fake_stt(audio_bytes: bytes, filename: str = "speech.wav", language: str = "en"):
        calls.append(("stt", len(audio_bytes), filename, language))
        return transcript

    async def fake_llm(system_prompt: str, messages: list[dict[str, str]], **kwargs):
        calls.append(("llm", system_prompt, messages))
        return TutorLLMReply(reply="Wrong. You went to school. Say it again — properly.", mood="angry", gesture="point", anger=4, sfx="buzzer"), SimpleNamespace(input_tokens=50, output_tokens=20)

    monkeypatch.setattr(tutor_voice, "synthesize_tutor_tts", fake_tts)
    monkeypatch.setattr(tutor_voice, "transcribe_user_audio", fake_stt)
    monkeypatch.setattr(tutor_voice, "convert_to_wav_16k_mono", lambda data, ext="webm": data)
    monkeypatch.setattr(tutor_service, "generate_tutor_reply", fake_llm)


@pytest.mark.asyncio
async def test_voice_options_are_angry_only() -> None:
    async with _client() as (client, _factory):
        response = await client.get("/api/v1/tutor/voice/options")
        assert response.status_code == 200
        data = response.json()
        assert [role["id"] for role in data["roles"]] == ["angry"]
        assert [voice["id"] for voice in data["voices"]] == ["onyx"]
        assert data["roles"][0]["default_voice"] == "onyx"
        assert "tough-love" in data["roles"][0]["description"].lower()


@pytest.mark.asyncio
async def test_voice_preview_uses_angry_voice_and_sample(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list = []
    _install_voice_fakes(monkeypatch, calls)
    async with _client() as (client, _factory):
        response = await client.post("/api/v1/tutor/voice/preview", json={})
        assert response.status_code == 200
        data = response.json()
        assert data["role"] == "angry" and data["voice"] == "onyx"
        assert data["audio_url"] == "/media/audio/tutor/test.mp3"
        assert "weak" in data["text"].lower()
        assert calls[0][0] == "tts" and calls[0][2] == "angry"


@pytest.mark.asyncio
async def test_voice_start_creates_call_session_with_greeting(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list = []
    _install_voice_fakes(monkeypatch, calls)
    async with _client() as (client, _factory):
        response = await client.post("/api/v1/tutor/voice/start", json={})
        assert response.status_code == 200
        data = response.json()
        assert data["role"] == "angry" and data["voice"] == "onyx"
        assert "Introduce yourself" in data["greeting_text"]
        assert data["assistant_message"]["role"] == "assistant"
        assert data["mood"] == "angry" and data["gesture"] == "flare"
        detail = (await client.get(f"/api/v1/tutor/sessions/{data['session_id']}")).json()
        assert [message["role"] for message in detail["messages"]] == ["assistant"]
        assert detail["session"]["title"].startswith("Голосовой урок")


@pytest.mark.asyncio
async def test_voice_turn_chain_stt_llm_tts_and_persists(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list = []
    _install_voice_fakes(monkeypatch, calls)
    async with _client(cefr="B1") as (client, factory):
        started = (await client.post("/api/v1/tutor/voice/start", json={})).json()
        session_id = started["session_id"]
        response = await client.post(
            "/api/v1/tutor/voice/turn",
            data={"session_id": str(session_id), "role": "angry", "voice": "onyx", "active_ms": "4200"},
            files={"audio": ("turn.webm", b"fake-opus-audio", "audio/webm")},
        )
        assert response.status_code == 200
        data = response.json()
        assert data["user_text"] == "I goed to school yesterday."
        assert data["assistant_message"]["content"].startswith("Wrong.")
        assert data["audio_url"] == "/media/audio/tutor/test.mp3"
        assert data["mood"] == "angry" and data["gesture"] == "point"
        assert data["anger"] == 4 and data["sfx"] == "buzzer"

        stt_calls = [call for call in calls if call[0] == "stt"]
        llm_calls = [call for call in calls if call[0] == "llm"]
        tts_calls = [call for call in calls if call[0] == "tts"]
        assert len(stt_calls) == 1 and stt_calls[0][1] == len(b"fake-opus-audio")
        assert len(llm_calls) == 1
        prompt = llm_calls[0][1]
        assert "tough-love" in prompt and "голосовой урок" in prompt.lower() and "B1" in prompt
        assert "I goed to school yesterday." in llm_calls[0][2][-1]["content"]
        assert len(tts_calls) == 2 and tts_calls[-1][2] == "angry"

        detail = (await client.get(f"/api/v1/tutor/sessions/{session_id}")).json()
        assert [m["role"] for m in detail["messages"]] == ["assistant", "user", "assistant"]
        assert detail["messages"][1]["content"] == "I goed to school yesterday."
        assert detail["messages"][1]["active_ms"] == 4200
        from sqlalchemy import select
        from app.models import TutorMessage
        async with factory() as session:
            users = (await session.execute(select(TutorMessage).where(TutorMessage.role == "user"))).scalars().all()
            assert len(users) == 1 and users[0].active_ms == 4200


@pytest.mark.asyncio
async def test_voice_turn_rejects_empty_audio(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list = []
    _install_voice_fakes(monkeypatch, calls)
    async with _client() as (client, _factory):
        started = (await client.post("/api/v1/tutor/voice/start", json={})).json()
        response = await client.post(
            "/api/v1/tutor/voice/turn",
            data={"session_id": str(started["session_id"]), "role": "angry"},
            files={"audio": ("turn.webm", b"", "audio/webm")},
        )
        assert response.status_code == 400
        assert not [call for call in calls if call[0] == "stt"]
