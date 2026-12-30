from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class IntervalPreview(BaseModel):
    again: str
    hard: str
    good: str
    easy: str


class FSRSQueueCard(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    card_id: int
    lexicon_item_id: int
    state: int
    stability: float | None = None
    due: datetime
    active_uses_count: int
    production_ready: bool = False
    is_leech: bool = False
    lapses_count: int = 0
    retention_target: float = 0.90
    headword: str
    pos: str
    cefr_level: str
    ipa: str
    chunk_en: str
    chunk_ru: str
    cloze_sentence_en: str
    cloze_target: str
    sentence_ru: str
    usage_tip_ru: str
    audio_path: str | None = None
    source: str = ""
    register_: str = Field(default="neutral", alias="register")
    slot_pattern: str = ""
    situation_tags: list[str] = Field(default_factory=list)
    contrasts: list[str] = Field(default_factory=list)
    source_layers: list[str] = Field(default_factory=list)
    intervals: IntervalPreview


class FSRSQueueResponse(BaseModel):
    total_due: int
    cards: list[FSRSQueueCard]


class FSRSReviewRequest(BaseModel):
    card_id: int = Field(..., ge=1)
    rating: Literal[1, 2, 3, 4]
    review_duration_ms: int = Field(default=0, ge=0, le=600_000)


class FSRSReviewResponse(BaseModel):
    card_id: int
    new_state: int
    new_due: datetime
    stability: float | None
    difficulty: float | None
    remaining_due: int
    fsrs_done_today: bool
    is_leech: bool = False
    auto_suspended: bool = False
    production_ready: bool = False


class FSRSEnrollResponse(BaseModel):
    card_id: int
    lexicon_item_id: int
    created: bool


class FSRSSuspendResponse(BaseModel):
    card_id: int
    is_suspended: bool
