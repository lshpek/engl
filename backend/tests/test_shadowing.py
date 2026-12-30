import importlib
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import ShadowingAttempt
from app.services.azure_pronunciation import (
    AzurePronunciationUnavailable,
    PronunciationEvalResult,
    parse_azure_response,
)
from app.services.groq_pronunciation import align_transcript_with_jiwer

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


def test_jiwer_alignment_detects_omission_and_substitution() -> None:
    res = align_transcript_with_jiwer(
        reference_text="I would like a large coffee to go",
        transcript="I would like a coffee to go",
    )
    assert res.provider == "groq_jiwer"
    assert res.completeness_score < 100.0
    omitted = [w for w in res.words if w.error_type == "Omission"]
    assert len(omitted) == 1
    assert omitted[0].word == "large"


def test_parse_azure_pronunciation_json() -> None:
    sample_azure = {
        "RecognitionStatus": "Success",
        "NBest": [
            {
                "Display": "Pay by card.",
                "PronunciationAssessment": {
                    "AccuracyScore": 91.0,
                    "FluencyScore": 88.0,
                    "ProsodyScore": 85.0,
                    "CompletenessScore": 100.0,
                    "PronScore": 89.2,
                },
                "Words": [
                    {
                        "Word": "Pay",
                        "PronunciationAssessment": {"AccuracyScore": 95.0, "ErrorType": "None"},
                        "Phonemes": [
                            {"Phoneme": "p", "PronunciationAssessment": {"AccuracyScore": 96.0}},
                            {"Phoneme": "eɪ", "PronunciationAssessment": {"AccuracyScore": 94.0}},
                        ],
                    }
                ],
            }
        ],
    }
    parsed = parse_azure_response(sample_azure, "Pay by card")
    assert parsed.pron_score == 89.2
    assert parsed.prosody_score == 85.0
    assert parsed.words[0].phonemes[1].phoneme == "eɪ"


@pytest.mark.asyncio
async def test_shadowing_endpoint_fallback_and_persistence(monkeypatch: pytest.MonkeyPatch) -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as seed_session:
        await seed_bundle_into_db(seed_session, Path("data/pipeline/starter_a1.json"), None)

    async def fake_ffmpeg(audio_bytes: bytes) -> bytes:
        return b"RIFF" + audio_bytes

    async def fake_azure(_wav: bytes, _ref: str) -> PronunciationEvalResult:
        raise AzurePronunciationUnavailable("Simulated 429 quota exceeded")

    async def fake_groq(_wav: bytes, ref: str) -> PronunciationEvalResult:
        return align_transcript_with_jiwer(ref, "Pay by card")

    monkeypatch.setattr("app.services.shadowing_service.convert_to_wav_16k_mono", fake_ffmpeg)
    monkeypatch.setattr("app.services.shadowing_service.evaluate_with_azure", fake_azure)
    monkeypatch.setattr("app.services.shadowing_service.evaluate_with_groq_whisper", fake_groq)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.post(
                "/api/v1/shadowing/evaluate",
                files={"audio": ("clip.webm", b"fake-webm-bytes", "audio/webm")},
                data={
                    "reference_text": "Pay by card",
                    "unit_id": "1",
                    "sentence_idx": "0",
                    "mark_quest_done": "true",
                },
            )
            assert resp.status_code == 200
            body = resp.json()
            assert body["provider"] == "groq_jiwer"
            assert body["pron_score"] >= 90.0
            assert body["shadowing_done_today"] is True

            hist_resp = await client.get("/api/v1/shadowing/history/1")
            assert hist_resp.status_code == 200
            assert len(hist_resp.json()) == 1

        async with session_factory() as check_session:
            count = (
                await check_session.execute(select(func.count(ShadowingAttempt.id)))
            ).scalar_one()
            assert count == 1
    finally:
        app.dependency_overrides.clear()
        await engine.dispose()
