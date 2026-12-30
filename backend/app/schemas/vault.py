from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


VocabStatus = Literal["new", "learning", "passive", "active"]


class VaultLexiconRow(BaseModel):
    lexicon_item_id: int
    headword: str
    pos: str
    cefr_level: str
    ipa: str
    chunk_en: str
    chunk_ru: str
    audio_path: str | None = None
    source: str
    status: VocabStatus
    stability: float | None = None
    active_uses_count: int = 0
    lapses_count: int = 0
    is_leech: bool = False


class VaultLexiconResponse(BaseModel):
    total: int
    items: list[VaultLexiconRow]


class VaultGapRow(BaseModel):
    id: int
    original_attempt: str
    corrected_chunk_en: str
    explanation_ru: str
    error_category: str
    promoted_to_card_id: int | None = None
    created_at: datetime


class CategoryCount(BaseModel):
    category: str
    count: int


class ForecastDay(BaseModel):
    date: str
    due_count: int


class VaultOverviewResponse(BaseModel):
    cefr_level: str
    total_lexicon: int
    passive_count: int
    active_count: int
    stable_21d_count: int = 0
    stable_90d_count: int = 0
    passive_to_active_pct: float = 0.0
    estimated_wpm: int | None = None
    avg_pron_score: float | None = None
    error_density_per_100_words: float = 0.0
    interday_reviews_count: int
    optimizer_required_reviews: int = 512
    optimizer_ready: bool
    has_custom_weights: bool
    top_error_categories: list[CategoryCount]
    recent_gaps: list[VaultGapRow]
    forecast_7d: list[ForecastDay]


class FSRSOptimizeResponse(BaseModel):
    optimized: bool
    interday_reviews_count: int
    required_reviews: int = 512
    cards_rescheduled: int = 0
    detail: str
    weights: list[float] = Field(default_factory=list)
