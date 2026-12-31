from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import fsrs_repo
from app.schemas.study import StudyCefr, StudyStartRequest, StudyStartResponse


async def start_study(db: AsyncSession, payload: StudyStartRequest, user_id: int = 1) -> StudyStartResponse:
    """Enroll selected material only after all due cards in that scope are cleared."""
    user = await fsrs_repo.get_user_or_default(db, user_id)
    cefr_raw = payload.cefr_level or user.cefr_level or "A1"
    cefr: StudyCefr = cefr_raw if cefr_raw in {"A1", "A2", "B1", "B2"} else "A1"
    now_utc = datetime.now(timezone.utc)
    due_in_scope = await fsrs_repo.count_due_cards(
        db, user.id, now_utc, cefr=cefr, unit_type=payload.unit_type
    )
    if due_in_scope > 0:
        return StudyStartResponse(
            unit_type=payload.unit_type,
            cefr_level=cefr,
            mode="review",
            due_in_scope=due_in_scope,
            enrolled_new=0,
            available_new=await fsrs_repo.count_new_candidates(db, user.id, cefr, payload.unit_type),
            daily_new_limit=user.daily_new_limit,
            detail=f"Сначала повторение: {due_in_scope} уже изученных единиц ждут ответа. Новые пока не добавляем.",
        )

    reserve_today = await fsrs_repo.count_due_cards(db, user.id, now_utc)
    if reserve_today > 0:
        return StudyStartResponse(
            unit_type=payload.unit_type,
            cefr_level=cefr,
            mode="review",
            due_in_scope=reserve_today,
            enrolled_new=0,
            available_new=await fsrs_repo.count_new_candidates(db, user.id, cefr, payload.unit_type),
            daily_new_limit=user.daily_new_limit,
            detail=f"В словаре есть {reserve_today} должных карточек. Сначала закрой повторения — потом добавим новые из выбранного раздела.",
        )

    limit = min(payload.limit, max(1, user.daily_new_limit), 30)
    available_new = await fsrs_repo.count_new_candidates(db, user.id, cefr, payload.unit_type)
    enrolled = await fsrs_repo.enroll_new_cards_for_study(
        db, user.id, cefr, payload.unit_type, limit
    )
    await db.commit()
    section_label = {"word": "слов", "phrase": "фраз", "slang": "сленга"}[payload.unit_type]
    if enrolled == 0:
        return StudyStartResponse(
            unit_type=payload.unit_type,
            cefr_level=cefr,
            mode="empty",
            due_in_scope=0,
            enrolled_new=0,
            available_new=0,
            daily_new_limit=user.daily_new_limit,
            detail=f"В разделе {section_label} на уровне {cefr} больше нет новых единиц для изучения.",
        )
    return StudyStartResponse(
        unit_type=payload.unit_type,
        cefr_level=cefr,
        mode="new",
        due_in_scope=0,
        enrolled_new=enrolled,
        available_new=available_new,
        daily_new_limit=user.daily_new_limit,
        detail=f"Добавлено {enrolled} новых единиц из раздела {section_label} ({cefr}). Долгов пока нет — можно учить.",
    )
