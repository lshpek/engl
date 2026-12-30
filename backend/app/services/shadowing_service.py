from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import fsrs_repo, quest_repo, shadowing_repo, unit_repo
from app.schemas.shadowing import ShadowingAttemptSummary, ShadowingEvaluateResponse
from app.services.audio_ffmpeg import convert_to_wav_16k_mono
from app.services.azure_pronunciation import (
    AzurePronunciationUnavailable,
    evaluate_with_azure,
)
from app.services.groq_pronunciation import evaluate_with_groq_whisper


async def evaluate_shadowing_clip(
    db: AsyncSession,
    audio_bytes: bytes,
    reference_text: str,
    unit_id: int,
    sentence_idx: int = 0,
    mark_quest_done: bool = False,
    user_id: int = 1,
) -> ShadowingEvaluateResponse:
    clean_ref = reference_text.strip()
    if not clean_ref:
        raise HTTPException(status_code=400, detail="reference_text must not be empty")

    unit = await unit_repo.get_unit_with_lexicon(db, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")

    user = await fsrs_repo.get_user_or_default(db, user_id)
    wav_bytes = await convert_to_wav_16k_mono(audio_bytes)

    try:
        eval_res = await evaluate_with_azure(wav_bytes, clean_ref)
    except AzurePronunciationUnavailable:
        eval_res = await evaluate_with_groq_whisper(wav_bytes, clean_ref)

    attempt = await shadowing_repo.create_shadowing_attempt(
        db=db,
        user_id=user.id,
        unit_id=unit.id,
        sentence_idx=sentence_idx,
        result=eval_res,
    )

    today = datetime.now(timezone.utc).date()
    quest = await quest_repo.get_daily_quest(db, user.id, today)
    if quest is None:
        quest = await quest_repo.create_daily_quest(db, user.id, today, unit.id)

    if mark_quest_done and eval_res.pron_score >= 50.0:
        quest.shadowing_done = True

    await db.commit()

    return ShadowingEvaluateResponse(
        attempt_id=attempt.id,
        unit_id=unit.id,
        sentence_idx=sentence_idx,
        provider=eval_res.provider,  # type: ignore[arg-type]
        pron_score=eval_res.pron_score,
        accuracy_score=eval_res.accuracy_score,
        fluency_score=eval_res.fluency_score,
        prosody_score=eval_res.prosody_score,
        completeness_score=eval_res.completeness_score,
        transcript=eval_res.transcript,
        words=eval_res.words,
        shadowing_done_today=quest.shadowing_done,
    )


async def get_unit_shadowing_history(
    db: AsyncSession,
    unit_id: int,
    user_id: int = 1,
) -> list[ShadowingAttemptSummary]:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    rows = await shadowing_repo.list_unit_attempts(db, user.id, unit_id)
    return [
        ShadowingAttemptSummary(
            id=r.id,
            unit_id=r.unit_id,
            sentence_idx=r.sentence_idx,
            provider=r.provider,
            pron_score=r.pron_score,
            accuracy_score=r.accuracy_score,
            fluency_score=r.fluency_score,
            prosody_score=r.prosody_score,
            completeness_score=r.completeness_score,
            created_at=r.created_at,
        )
        for r in rows
    ]
