from __future__ import annotations

from pathlib import Path

import pytest

from app.schemas.placement import PlacementAnswerIn
from app.services.content_seed import auto_seed_content
from app.services.course_recommender import effective_level
from app.services.course_service import _stage_state, get_course_overview
from app.services.placement_bank import QUESTIONS
from app.services.placement_service import evaluate_placement, list_placement_questions, submit_placement


def test_placement_questions_and_baseline_scoring() -> None:
    payload = list_placement_questions()
    assert payload.total == 40
    wrong = [PlacementAnswerIn(question_id=q.id, selected_index=(q.correct_index + 1) % 4) for q in QUESTIONS]
    res_a0 = evaluate_placement(wrong)
    assert res_a0.recommended_level == "A1"
    assert res_a0.score == 0

    right = [PlacementAnswerIn(question_id=q.id, selected_index=q.correct_index) for q in QUESTIONS]
    res_b2 = evaluate_placement(right)
    assert res_b2.recommended_level == "B2"
    assert res_b2.accuracy_pct == 100.0


def test_placement_stops_at_first_missing_foundation() -> None:
    answers = [
        PlacementAnswerIn(
            question_id=q.id,
            selected_index=(q.correct_index + 1) % 4 if q.level == "A2" else q.correct_index,
        )
        for q in QUESTIONS
    ]
    res = evaluate_placement(answers)
    assert res.recommended_level == "A1"


@pytest.mark.asyncio
async def test_a0_course_overview_and_placement_apply(tmp_path: Path) -> None:
    db_path = tmp_path / "a0_course.db"
    auto_seed_content(db_path)

    wrong = [PlacementAnswerIn(question_id=q.id, selected_index=(q.correct_index + 1) % 4) for q in QUESTIONS]
    res = await submit_placement(wrong, apply_level=True, db_path=db_path)
    assert res.applied is True
    assert res.recommended_level == "A1"

    assert _stage_state("A1", "A0") == "next"
    assert effective_level("A0") == "A1"

    overview = await get_course_overview(db_path)
    assert overview.current_level == "A1"
    assert overview.stages[0].state == "current"
