from __future__ import annotations

from pathlib import Path

from app.schemas.placement import (
    PlacementAnswerIn,
    PlacementLevel,
    PlacementLevelScore,
    PlacementQuestionOut,
    PlacementQuestionsResponse,
    PlacementResultResponse,
)
from app.services.placement_bank import QUESTIONS
from app.services.profile_settings import ProfileSettingsPatch, update_profile_settings

LEVEL_ORDER: tuple[PlacementLevel, ...] = ("A0", "A1", "A2", "B1", "B2")

LEVEL_SUMMARIES: dict[PlacementLevel, str] = {
    "A0": "Лучше стартовать с A0 (Pre-A1): алфавит, базовые звуки, первые фразы и простые диалоги.",
    "A1": "Уровень A1: можно сразу идти с базовых тем, закрепляя present simple, предлоги и выживание.",
    "A2": "Уровень A2: база уже есть — фокус на разговорные редукции, чанки и модальные глаголы.",
    "B1": "Уровень B1: уверенная база — переходи к фразовым глаголам, коллокациям и связной речи.",
    "B2": "Уровень B2: высокий результат — бери нюансы оценки, академические связки и свободный спарринг.",
}


def list_placement_questions() -> PlacementQuestionsResponse:
    return PlacementQuestionsResponse(
        total=len(QUESTIONS),
        questions=[
            PlacementQuestionOut(
                id=q.id,
                level=q.level,
                skill=q.skill,
                prompt_ru=q.prompt_ru,
                prompt_en=q.prompt_en,
                options=list(q.options),
            )
            for q in QUESTIONS
        ],
    )


def evaluate_placement(answers: list[PlacementAnswerIn]) -> PlacementResultResponse:
    by_id = {q.id: q for q in QUESTIONS}
    seen: dict[str, int] = {}
    for ans in answers:
        if ans.question_id in by_id:
            seen[ans.question_id] = ans.selected_index

    level_correct: dict[PlacementLevel, int] = {lvl: 0 for lvl in LEVEL_ORDER}
    level_total: dict[PlacementLevel, int] = {lvl: 0 for lvl in LEVEL_ORDER}
    total_correct = 0

    for q in QUESTIONS:
        level_total[q.level] += 1
        if seen.get(q.id) == q.correct_index:
            level_correct[q.level] += 1
            total_correct += 1

    recommended: PlacementLevel = "A0"
    for lvl in LEVEL_ORDER:
        tot = level_total[lvl]
        cor = level_correct[lvl]
        ratio = (cor / tot) if tot > 0 else 0.0
        if ratio >= 0.65:
            recommended = lvl
        else:
            break

    total_q = len(QUESTIONS)
    accuracy = round((total_correct / total_q) * 100.0, 1) if total_q else 0.0
    if recommended == "A0":
        # A0 is only a diagnostic baseline; the course starts at A1.
        recommended = "A1"
    breakdown = [
        PlacementLevelScore(level=lvl, correct=level_correct[lvl], total=level_total[lvl])
        for lvl in LEVEL_ORDER
    ]
    return PlacementResultResponse(
        recommended_level=recommended,
        score=total_correct,
        total=total_q,
        accuracy_pct=accuracy,
        summary_ru=LEVEL_SUMMARIES[recommended],
        breakdown=breakdown,
        applied=False,
    )


async def submit_placement(
    answers: list[PlacementAnswerIn],
    *,
    apply_level: bool,
    db_path: Path,
) -> PlacementResultResponse:
    result = evaluate_placement(answers)
    if apply_level:
        await update_profile_settings(
            db_path,
            ProfileSettingsPatch(cefr_level=result.recommended_level),
        )
        return result.model_copy(update={"applied": True})
    return result
