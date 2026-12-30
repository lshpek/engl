from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import fsrs_repo, quest_repo, unit_repo
from app.schemas.push import (
    FluencyCompleteRequest,
    FluencyCompleteResponse,
    MiniModeResponse,
)
from app.schemas.quest import QuestTodayResponse
from app.schemas.unit import (
    CompleteInputResponse,
    UnitDetailResponse,
    UnitLexiconOut,
    UnitSummaryOut,
)


async def _pick_unit_for_new_day(db: AsyncSession, user_id: int, today) -> object | None:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    prev_quest = await quest_repo.get_latest_daily_quest(db, user_id, before_date=today)
    if prev_quest is not None and prev_quest.unit_id is not None:
        prev_unit = await unit_repo.get_unit_with_lexicon(db, prev_quest.unit_id)
        if prev_unit is not None and prev_unit.cefr_level == user.cefr_level:
            if prev_quest.input_done and prev_quest.sparring_done:
                next_unit = await unit_repo.get_next_unit(db, prev_unit.order_idx)
                return next_unit or prev_unit
            return prev_unit
    level_unit = await unit_repo.get_first_unit_for_level(db, user.cefr_level)
    return level_unit or await unit_repo.get_first_unit(db)


async def get_today_quest(db: AsyncSession, user_id: int = 1) -> QuestTodayResponse:
    now_utc = datetime.now(timezone.utc)
    today = now_utc.date()
    user = await fsrs_repo.get_user_or_default(db, user_id)

    quest = await quest_repo.get_daily_quest(db, user.id, today)
    unit = None
    if quest is None:
        unit = await _pick_unit_for_new_day(db, user.id, today)
        quest = await quest_repo.create_daily_quest(
            db, user.id, today, unit.id if unit else None
        )
        existing_due = await fsrs_repo.count_due_cards(db, user.id, now_utc)
        if unit is not None and existing_due <= 30:
            await unit_repo.enroll_unit_new_cards(
                db, user.id, unit.id, limit=user.daily_new_limit
            )
        await db.commit()
    elif quest.unit_id is not None:
        unit = await unit_repo.get_unit_with_lexicon(db, quest.unit_id)

    due_count = await fsrs_repo.count_due_cards(db, user.id, now_utc)
    passive_count, active_count = await fsrs_repo.count_vocab_stats(db, user.id)

    return QuestTodayResponse(
        quest_date=quest.quest_date,
        unit_id=quest.unit_id,
        unit_title=unit.title if unit else None,
        cefr_level=user.cefr_level,
        fsrs_done=quest.fsrs_done,
        input_done=quest.input_done,
        shadowing_done=quest.shadowing_done,
        sparring_done=quest.sparring_done,
        is_mini_mode=quest.is_mini_mode,
        due_cards_count=due_count,
        streak_days=user.streak_days,
        passive_vocab_count=passive_count,
        active_vocab_count=active_count,
    )


async def list_units(db: AsyncSession) -> list[UnitSummaryOut]:
    units = await unit_repo.list_all_units(db)
    return [
        UnitSummaryOut(
            id=u.id,
            order_idx=u.order_idx,
            cefr_level=u.cefr_level,
            slug=u.slug,
            title=u.title,
            grammar_topic=u.grammar_topic,
        )
        for u in units
    ]


async def select_active_unit(
    db: AsyncSession,
    unit_id: int,
    user_id: int = 1,
) -> QuestTodayResponse:
    unit = await unit_repo.get_unit_with_lexicon(db, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")

    today = datetime.now(timezone.utc).date()
    user = await fsrs_repo.get_user_or_default(db, user_id)
    quest = await quest_repo.get_daily_quest(db, user.id, today)
    if quest is None:
        quest = await quest_repo.create_daily_quest(db, user.id, today, unit.id)
    else:
        quest.unit_id = unit.id

    await db.commit()
    return await get_today_quest(db, user_id=user.id)


async def get_unit_detail(db: AsyncSession, unit_id: int) -> UnitDetailResponse:
    unit = await unit_repo.get_unit_with_lexicon(db, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")

    items = [
        UnitLexiconOut(
            id=item.id,
            headword=item.headword,
            pos=item.pos,
            cefr_level=item.cefr_level,
            ipa=item.ipa,
            chunk_en=item.chunk_en,
            chunk_ru=item.chunk_ru,
            cloze_sentence_en=item.cloze_sentence_en,
            cloze_target=item.cloze_target,
            sentence_ru=item.sentence_ru,
            usage_tip_ru=item.usage_tip_ru,
            audio_path=item.audio_path,
            source=item.source,
            register_=item.register or "neutral",
            slot_pattern=item.slot_pattern or "",
            situation_tags=item.situation_tags or [],
            contrasts=item.contrasts or [],
            source_layers=item.source_layers or [],
        )
        for item in unit.lexicon_items
    ]
    return UnitDetailResponse(
        id=unit.id,
        order_idx=unit.order_idx,
        cefr_level=unit.cefr_level,
        slug=unit.slug,
        title=unit.title,
        grammar_topic=unit.grammar_topic,
        grammar_micro_note=unit.grammar_micro_note,
        story_text=unit.story_text,
        story_translation=unit.story_translation,
        story_audio_path=unit.story_audio_path,
        story_timestamps_json=unit.story_timestamps_json,
        lexicon_items=items,
    )


async def mark_unit_input_done(
    db: AsyncSession,
    unit_id: int,
    user_id: int = 1,
) -> CompleteInputResponse:
    today = datetime.now(timezone.utc).date()
    user = await fsrs_repo.get_user_or_default(db, user_id)
    quest = await quest_repo.get_daily_quest(db, user.id, today)
    if quest is None:
        quest = await quest_repo.create_daily_quest(db, user.id, today, unit_id)
    quest.input_done = True
    quest.minutes_spent += 4
    existing_due = await fsrs_repo.count_due_cards(db, user.id, datetime.now(timezone.utc))
    if existing_due <= 30:
        await unit_repo.enroll_unit_new_cards(db, user.id, unit_id, limit=user.daily_new_limit)
    await db.commit()
    return CompleteInputResponse(unit_id=unit_id, input_done=True)


async def activate_mini_mode(
    db: AsyncSession,
    user_id: int = 1,
) -> MiniModeResponse:
    today = datetime.now(timezone.utc).date()
    user = await fsrs_repo.get_user_or_default(db, user_id)
    quest = await quest_repo.get_daily_quest(db, user.id, today)
    if quest is None:
        unit = await unit_repo.get_first_unit(db)
        quest = await quest_repo.create_daily_quest(
            db, user.id, today, unit.id if unit else None
        )
    quest.is_mini_mode = True
    await db.commit()
    return MiniModeResponse(
        is_mini_mode=True,
        due_limit=5,
        streak_days=user.streak_days,
    )


async def complete_fluency_drill(
    db: AsyncSession,
    payload: FluencyCompleteRequest,
    user_id: int = 1,
) -> FluencyCompleteResponse:
    today = datetime.now(timezone.utc).date()
    user = await fsrs_repo.get_user_or_default(db, user_id)
    quest = await quest_repo.get_daily_quest(db, user.id, today)
    if quest is None:
        quest = await quest_repo.create_daily_quest(db, user.id, today, payload.unit_id)

    added_min = max(1, round(payload.duration_sec / 60))
    quest.minutes_spent += added_min

    if user.last_active_date != today:
        if user.last_active_date == today - timedelta(days=1):
            user.streak_days += 1
        else:
            user.streak_days = 1
        user.last_active_date = today

    await db.commit()
    return FluencyCompleteResponse(
        completed=True,
        minutes_spent_today=quest.minutes_spent,
        streak_days=user.streak_days,
        raw_meta={"rounds_completed": payload.rounds_completed},
    )
