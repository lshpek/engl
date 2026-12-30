from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.prompts.sparring_prompt import build_sparring_system_prompt
from app.repositories import fsrs_repo, quest_repo, sparring_repo, unit_repo
from app.schemas.sparring import SparringSessionResponse
from app.services import gap_service
from app.services.audio_ffmpeg import convert_to_wav_16k_mono
from app.services.sparring_llm import generate_sparring_reply, transcribe_user_audio_groq
from app.services.sparring_mapper import (
    MAX_SPARRING_TURNS,
    detect_targets_by_text,
    serialize_sparring_session,
)
from app.services.tts_cache_compat import synthesize_cached_tts


async def start_sparring_session(
    db: AsyncSession,
    unit_id: int,
    user_id: int = 1,
) -> SparringSessionResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    unit = await unit_repo.get_unit_with_lexicon(db, unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")

    sorted_items = sorted(unit.lexicon_items, key=lambda x: x.freq_rank)
    spiral_id = await sparring_repo.get_spiral_review_lexicon_id(db, user.id, unit.id)
    if spiral_id is not None:
        target_ids = [item.id for item in sorted_items[:3]] + [spiral_id]
    else:
        target_ids = [item.id for item in sorted_items[:4]]
    seed: dict[str, Any] = unit.sparring_prompt_seed or {}
    scenario_title = str(seed.get("scenario_title") or unit.title)
    opening_en = str(seed.get("opening_line_en") or "Hi! How can I help you today?")

    session = await sparring_repo.create_session(
        db=db,
        user_id=user.id,
        unit_id=unit.id,
        scenario_title=scenario_title,
        cefr_level=unit.cefr_level,
        target_lexicon_ids=target_ids,
    )
    audio_path = await synthesize_cached_tts(opening_en, subdir="sparring")
    await sparring_repo.add_message(
        db=db,
        session_id=session.id,
        role="assistant",
        content_text=opening_en,
        audio_path=audio_path,
    )
    await db.commit()

    loaded = await sparring_repo.get_session_with_messages(db, user.id, session.id)
    assert loaded is not None
    return await serialize_sparring_session(db, loaded, unit)


async def process_sparring_turn(
    db: AsyncSession,
    session_id: int,
    user_text: str | None = None,
    audio_bytes: bytes | None = None,
    user_id: int = 1,
) -> SparringSessionResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    session = await sparring_repo.get_session_with_messages(db, user.id, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Sparring session not found")
    if session.status == "completed":
        raise HTTPException(status_code=409, detail="Sparring session is already completed")

    unit = await unit_repo.get_unit_with_lexicon(db, session.unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")

    final_text = (user_text or "").strip()
    if not final_text and audio_bytes:
        wav_bytes = await convert_to_wav_16k_mono(audio_bytes)
        final_text = await transcribe_user_audio_groq(wav_bytes)
    if not final_text:
        raise HTTPException(status_code=400, detail="Provide either text or audio")

    targets = await sparring_repo.get_lexicon_by_ids(db, session.target_lexicon_ids)
    used_set = set(session.used_lexicon_ids or [])
    local_hits = detect_targets_by_text(final_text, targets)

    all_targets_payload = [
        {"lexicon_item_id": t.id, "chunk_en": t.chunk_en, "chunk_ru": t.chunk_ru}
        for t in targets
    ]
    remaining_payload = [
        item for item in all_targets_payload if item["lexicon_item_id"] not in used_set
    ]
    recent_gap_rows = await sparring_repo.list_recent_user_gaps(db, user.id, limit=5)
    recent_gaps_payload = [
        {"original": g.original_attempt, "natural_recast": g.corrected_chunk_en}
        for g in recent_gap_rows
    ]

    seed: dict[str, Any] = unit.sparring_prompt_seed or {}
    system_prompt = build_sparring_system_prompt(
        cefr_level=session.cefr_level,
        scenario_title=session.scenario_title,
        ai_role=str(seed.get("ai_role") or "Friendly local English speaker"),
        user_goal_ru=str(seed.get("user_goal_ru") or "Use the target chunks naturally."),
        remaining_targets=remaining_payload,
        all_targets=all_targets_payload,
        turn_count=session.turn_count,
        max_turns=MAX_SPARRING_TURNS,
        seed_forbidden=seed.get("forbidden_grammar"),
        seed_max_words=seed.get("max_words_per_sentence"),
        recent_gaps=recent_gaps_payload,
    )

    ordered_msgs = sorted(session.messages, key=lambda m: (m.created_at, m.id))
    history = [{"role": m.role, "content": m.content_text} for m in ordered_msgs]
    history.append({"role": "user", "content": final_text})

    llm_out = await generate_sparring_reply(system_prompt, history)

    valid_ids = {t.id for t in targets}
    turn_hits = sorted((set(local_hits) | set(llm_out.used_target_ids)) & valid_ids)
    newly_used = [i for i in turn_hits if i not in used_set]
    if newly_used:
        await sparring_repo.increment_active_uses(db, user.id, newly_used)
        session.used_lexicon_ids = sorted(used_set | set(newly_used))

    errors_payload: list[dict[str, Any]] | None = None
    recast_text: str | None = None
    if llm_out.critical_error is not None:
        gap = await sparring_repo.create_user_gap(
            db=db,
            user_id=user.id,
            session_id=session.id,
            original_attempt=llm_out.critical_error.original,
            corrected_chunk_en=llm_out.critical_error.natural_recast,
            explanation_ru=llm_out.critical_error.rule_ru,
            error_category=llm_out.critical_error.error_category,
        )
        is_repeating = any(
            g.error_category == llm_out.critical_error.error_category
            or g.corrected_chunk_en.lower() == llm_out.critical_error.natural_recast.lower()
            for g in recent_gap_rows
        )
        promoted_card_id: int | None = None
        if is_repeating:
            promoted = await gap_service.promote_gap_to_fsrs(db, gap.id, user_id=user.id)
            promoted_card_id = promoted.card_id
        err_with_id = llm_out.critical_error.model_copy(
            update={"gap_id": gap.id, "promoted_to_card_id": promoted_card_id}
        )
        errors_payload = [err_with_id.model_dump()]
        recast_text = err_with_id.natural_recast

    await sparring_repo.add_message(
        db=db,
        session_id=session.id,
        role="user",
        content_text=final_text,
        recast_text=recast_text,
        errors_json=errors_payload,
        detected_target_ids=turn_hits,
    )

    reply_audio = await synthesize_cached_tts(llm_out.reply_en, subdir="sparring")
    await sparring_repo.add_message(
        db=db,
        session_id=session.id,
        role="assistant",
        content_text=llm_out.reply_en,
        audio_path=reply_audio,
    )

    session.turn_count += 1
    all_used = set(session.used_lexicon_ids or []) >= valid_ids
    is_done = llm_out.mission_complete or all_used or session.turn_count >= MAX_SPARRING_TURNS

    sparring_done_today = False
    if is_done:
        session.status = "completed"
        session.completed_at = datetime.now(timezone.utc)
        today = datetime.now(timezone.utc).date()
        quest = await quest_repo.get_daily_quest(db, user.id, today)
        if quest is None:
            quest = await quest_repo.create_daily_quest(db, user.id, today, unit.id)
        quest.sparring_done = True
        sparring_done_today = True

    await db.commit()
    reloaded = await sparring_repo.get_session_with_messages(db, user.id, session.id)
    assert reloaded is not None
    return await serialize_sparring_session(
        db,
        reloaded,
        unit,
        nudge_hint_en=llm_out.nudge_hint_en,
        sparring_done_today=sparring_done_today,
    )


async def get_sparring_session(
    db: AsyncSession,
    session_id: int,
    user_id: int = 1,
) -> SparringSessionResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    session = await sparring_repo.get_session_with_messages(db, user.id, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Sparring session not found")
    unit = await unit_repo.get_unit_with_lexicon(db, session.unit_id)
    if unit is None:
        raise HTTPException(status_code=404, detail="Unit not found")
    return await serialize_sparring_session(db, session, unit)
