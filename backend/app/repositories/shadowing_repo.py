from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ShadowingAttempt
from app.services.azure_pronunciation import PronunciationEvalResult


async def create_shadowing_attempt(
    db: AsyncSession,
    user_id: int,
    unit_id: int,
    sentence_idx: int,
    result: PronunciationEvalResult,
) -> ShadowingAttempt:
    attempt = ShadowingAttempt(
        user_id=user_id,
        unit_id=unit_id,
        sentence_idx=sentence_idx,
        provider=result.provider,
        pron_score=result.pron_score,
        accuracy_score=result.accuracy_score,
        fluency_score=result.fluency_score,
        prosody_score=result.prosody_score,
        completeness_score=result.completeness_score,
        word_breakdown_json=[w.model_dump() for w in result.words],
    )
    db.add(attempt)
    await db.flush()
    return attempt


async def list_unit_attempts(
    db: AsyncSession,
    user_id: int,
    unit_id: int,
    limit: int = 30,
) -> list[ShadowingAttempt]:
    stmt = (
        select(ShadowingAttempt)
        .where(
            ShadowingAttempt.user_id == user_id,
            ShadowingAttempt.unit_id == unit_id,
        )
        .order_by(ShadowingAttempt.created_at.desc(), ShadowingAttempt.id.desc())
        .limit(limit)
    )
    return list((await db.execute(stmt)).scalars().all())
