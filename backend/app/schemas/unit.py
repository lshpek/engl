from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class UnitSummaryOut(BaseModel):
    id: int
    order_idx: int
    cefr_level: str
    slug: str
    title: str
    grammar_topic: str


class SelectUnitRequest(BaseModel):
    unit_id: int = Field(..., ge=1)


class UnitLexiconOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: int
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


class UnitDetailResponse(BaseModel):
    id: int
    order_idx: int
    cefr_level: str
    slug: str
    title: str
    grammar_topic: str
    grammar_micro_note: str
    story_text: str
    story_translation: str
    story_audio_path: str | None = None
    story_timestamps_json: list[dict[str, Any]] | None = None
    lexicon_items: list[UnitLexiconOut]


class CompleteInputResponse(BaseModel):
    unit_id: int
    input_done: bool
