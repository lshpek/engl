from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.fsrs import FSRSReviewResponse

QuizKind = Literal["choice_meaning", "choice_context", "choice_translation", "typing_context"]


class QuizQuestion(BaseModel):
    card_id: int
    lexicon_item_id: int
    kind: QuizKind
    prompt: str
    prompt_ru: str = ""
    options: list[str] = Field(default_factory=list)
    hint: str = ""
    cefr_level: str
    pos: str
    audio_path: str | None = None
    audio_text: str = ""
    is_retry: bool = False


class QuizSessionResponse(BaseModel):
    total_due: int
    questions: list[QuizQuestion]


class QuizAnswerRequest(BaseModel):
    card_id: int = Field(..., ge=1)
    kind: QuizKind
    answer: str = Field(default="", max_length=255)
    review_duration_ms: int = Field(default=0, ge=0, le=600_000)
    is_retry: bool = False


class QuizAnswerResponse(BaseModel):
    correct: bool
    correct_answer: str
    headword: str
    chunk_en: str
    chunk_ru: str
    sentence_ru: str
    usage_tip_ru: str
    ipa: str
    audio_path: str | None = None
    review: FSRSReviewResponse
    retry_question: QuizQuestion | None = None
