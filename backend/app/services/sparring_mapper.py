from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LexiconItem, SparringSession, Unit
from app.prompts.sparring_prompt import resolve_feedback_mode
from app.repositories import sparring_repo
from app.schemas.sparring import (
    CriticalErrorOut,
    SparringMessageOut,
    SparringSessionResponse,
    TargetChunkChip,
)

MAX_SPARRING_TURNS = 6


def detect_targets_by_text(user_text: str, targets: list[LexiconItem]) -> list[int]:
    lowered = user_text.lower()
    matched: list[int] = []
    for item in targets:
        chunk_clean = item.chunk_en.lower().replace("...", "").strip()
        if chunk_clean and chunk_clean in lowered:
            matched.append(item.id)
        elif item.cloze_target.lower() in lowered:
            matched.append(item.id)
    return matched


async def serialize_sparring_session(
    db: AsyncSession,
    session: SparringSession,
    unit: Unit,
    nudge_hint_en: str | None = None,
    sparring_done_today: bool = False,
) -> SparringSessionResponse:
    targets = await sparring_repo.get_lexicon_by_ids(db, session.target_lexicon_ids)
    used_set = set(session.used_lexicon_ids or [])
    seed: dict[str, Any] = unit.sparring_prompt_seed or {}

    chips = [
        TargetChunkChip(
            lexicon_item_id=t.id,
            chunk_en=t.chunk_en,
            chunk_ru=t.chunk_ru,
            used=(t.id in used_set),
        )
        for t in targets
    ]

    ordered_msgs = sorted(session.messages, key=lambda m: (m.created_at, m.id))
    msgs_out: list[SparringMessageOut] = []
    for m in ordered_msgs:
        crit: CriticalErrorOut | None = None
        if m.errors_json and len(m.errors_json) > 0:
            crit = CriticalErrorOut.model_validate(m.errors_json[0])
        msgs_out.append(
            SparringMessageOut(
                id=m.id,
                role=m.role,  # type: ignore[arg-type]
                content_text=m.content_text,
                audio_path=m.audio_path,
                recast_text=m.recast_text,
                critical_error=crit,
                detected_target_ids=list(m.detected_target_ids or []),
                created_at=m.created_at,
            )
        )

    debrief_items: list[CriticalErrorOut] = []
    if session.status == "completed":
        for msg_out in msgs_out:
            if msg_out.critical_error is not None:
                debrief_items.append(msg_out.critical_error)
            if len(debrief_items) >= 3:
                break

    return SparringSessionResponse(
        session_id=session.id,
        unit_id=session.unit_id,
        scenario_title=session.scenario_title,
        user_goal_ru=str(seed.get("user_goal_ru") or "Используй целевые фразы в диалоге."),
        cefr_level=session.cefr_level,
        status=session.status,  # type: ignore[arg-type]
        turn_count=session.turn_count,
        max_turns=MAX_SPARRING_TURNS,
        targets=chips,
        messages=msgs_out,
        feedback_mode=resolve_feedback_mode(session.cefr_level),  # type: ignore[arg-type]
        debrief=debrief_items,
        nudge_hint_en=nudge_hint_en,
        sparring_done_today=sparring_done_today,
    )
