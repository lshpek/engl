from pydantic import BaseModel, Field


class RawLexiconEntry(BaseModel):
    headword: str
    pos: str
    cefr_level: str
    freq_rank: int
    source: str = "oxford3k"
    phrase_hint: str | None = None


class EnrichedLexiconItem(BaseModel):
    headword: str = Field(..., min_length=1, max_length=120)
    pos: str = Field(..., min_length=1, max_length=32)
    cefr_level: str = Field(..., pattern="^(A1|A2|B1|B2|C1)$")
    freq_rank: int = Field(default=9999, ge=1)
    ipa: str = Field(..., min_length=1, max_length=120)
    chunk_en: str = Field(..., min_length=2, max_length=255)
    chunk_ru: str = Field(..., min_length=2, max_length=255)
    cloze_sentence_en: str = Field(..., min_length=5)
    cloze_target: str = Field(..., min_length=1, max_length=120)
    sentence_ru: str = Field(..., min_length=5)
    usage_tip_ru: str = Field(default="")
    source: str = Field(default="oxford3k")


class SparringPromptSeed(BaseModel):
    scenario_title: str
    ai_role: str
    user_goal_ru: str
    opening_line_en: str
    opening_line_ru: str
    forbidden_grammar: list[str] = Field(default_factory=list)
    max_words_per_sentence: int = Field(default=8, ge=4, le=25)


class EnrichedUnit(BaseModel):
    order_idx: int = Field(..., ge=1)
    cefr_level: str = Field(..., pattern="^(A1|A2|B1|B2|C1)$")
    slug: str = Field(..., min_length=2, max_length=120)
    title: str = Field(..., min_length=2, max_length=200)
    grammar_topic: str = Field(..., min_length=2, max_length=200)
    grammar_micro_note: str = Field(..., min_length=10)
    story_text: str = Field(..., min_length=30)
    story_translation: str = Field(..., min_length=30)
    sparring_prompt_seed: SparringPromptSeed
    lexicon_items: list[EnrichedLexiconItem] = Field(..., min_length=1)


class ContentBundle(BaseModel):
    version: str = "1.0"
    units: list[EnrichedUnit] = Field(..., min_length=1)
