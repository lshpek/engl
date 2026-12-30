from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

PlacementLevel = Literal["A0", "A1", "A2", "B1", "B2"]


class PlacementQuestionOut(BaseModel):
    id: str
    level: PlacementLevel
    skill: str
    prompt_ru: str
    prompt_en: str = ""
    options: list[str]


class PlacementQuestionsResponse(BaseModel):
    total: int
    questions: list[PlacementQuestionOut]


class PlacementAnswerIn(BaseModel):
    question_id: str = Field(..., min_length=1, max_length=64)
    selected_index: int = Field(..., ge=0, le=5)


class PlacementSubmitRequest(BaseModel):
    answers: list[PlacementAnswerIn] = Field(..., min_length=1, max_length=60)
    apply_level: bool = False


class PlacementLevelScore(BaseModel):
    level: PlacementLevel
    correct: int
    total: int


class PlacementResultResponse(BaseModel):
    recommended_level: PlacementLevel
    score: int
    total: int
    accuracy_pct: float
    summary_ru: str
    breakdown: list[PlacementLevelScore]
    applied: bool = False
