from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


WordErrorType = Literal["None", "Mispronunciation", "Omission", "Insertion", "Monotone"]


class PhonemeScore(BaseModel):
    phoneme: str
    accuracy_score: float


class WordPronunciationDetail(BaseModel):
    word: str
    spoken_word: str | None = None
    accuracy_score: float
    error_type: WordErrorType = "None"
    phonemes: list[PhonemeScore] = Field(default_factory=list)


class ShadowingEvaluateResponse(BaseModel):
    attempt_id: int
    unit_id: int
    sentence_idx: int
    provider: Literal["azure_f0", "groq_jiwer"]
    pron_score: float
    accuracy_score: float
    fluency_score: float
    prosody_score: float | None = None
    completeness_score: float
    transcript: str
    words: list[WordPronunciationDetail]
    shadowing_done_today: bool


class ShadowingAttemptSummary(BaseModel):
    id: int
    unit_id: int
    sentence_idx: int
    provider: str
    pron_score: float
    accuracy_score: float
    fluency_score: float
    prosody_score: float | None = None
    completeness_score: float
    created_at: datetime
