from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


ErrorCategory = Literal["tense", "article", "preposition", "vocab", "word_order", "collocation", "register"]
FeedbackMode = Literal["explicit", "balanced", "recast_debrief"]


class TargetChunkChip(BaseModel):
    lexicon_item_id: int
    chunk_en: str
    chunk_ru: str
    used: bool


class CriticalErrorOut(BaseModel):
    gap_id: int | None = None
    original: str
    natural_recast: str
    rule_ru: str
    error_category: ErrorCategory = "vocab"
    promoted_to_card_id: int | None = None


class LLMSparringOutput(BaseModel):
    reply_en: str = Field(..., min_length=2)
    reply_ru: str = Field(..., min_length=2)
    used_target_ids: list[int] = Field(default_factory=list)
    critical_error: CriticalErrorOut | None = None
    nudge_hint_en: str | None = None
    mission_complete: bool = False


class SparringMessageOut(BaseModel):
    id: int
    role: Literal["user", "assistant"]
    content_text: str
    audio_path: str | None = None
    recast_text: str | None = None
    critical_error: CriticalErrorOut | None = None
    detected_target_ids: list[int] = Field(default_factory=list)
    created_at: datetime


class SparringStartRequest(BaseModel):
    unit_id: int = Field(..., ge=1)


class SparringSessionResponse(BaseModel):
    session_id: int
    unit_id: int
    scenario_title: str
    user_goal_ru: str
    cefr_level: str
    status: Literal["active", "completed"]
    turn_count: int
    max_turns: int
    targets: list[TargetChunkChip]
    messages: list[SparringMessageOut]
    feedback_mode: FeedbackMode = "explicit"
    debrief: list[CriticalErrorOut] = Field(default_factory=list)
    nudge_hint_en: str | None = None
    sparring_done_today: bool = False


class PromoteGapResponse(BaseModel):
    gap_id: int
    lexicon_item_id: int
    card_id: int
    chunk_en: str
