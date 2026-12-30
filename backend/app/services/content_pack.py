from __future__ import annotations

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

SourceId = Literal["ngsl", "ngsl_s", "subtlex", "phrasal", "collocation"]
Register = Literal["neutral", "spoken", "formal", "slang"]
CefrLevel = Literal["A0", "A1", "A2", "B1", "B2", "C1", "C2"]

DEFAULT_PACK_PATH = Path(__file__).resolve().parents[1] / "data" / "content_pack.jsonl"
REQUIRED_SOURCES: tuple[SourceId, ...] = (
    "ngsl",
    "ngsl_s",
    "subtlex",
    "phrasal",
    "collocation",
)
PACK_FORMAT = "bringl.content_pack/1"


class PackSource(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: SourceId
    title: str = Field(min_length=1)
    url: str = Field(min_length=1)
    note: str = ""


class PackMeta(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["meta"] = "meta"
    format: str = PACK_FORMAT
    content_pack_version: str = Field(min_length=1)
    name: str = Field(min_length=1)
    language: str = "en"
    translation_language: str = "ru"
    description: str = ""
    selection_note: str = ""
    frequency_note: str = ""
    sources: list[PackSource] = Field(min_length=1)
    source_priority: list[SourceId] = Field(min_length=1)
    frequency_priority: list[SourceId] = Field(min_length=1)
    counts: dict[str, int] = Field(default_factory=dict)
    generated_at_utc: str | None = None

    @model_validator(mode="after")
    def _check_sources(self) -> "PackMeta":
        ids = {source.id for source in self.sources}
        missing = [source for source in REQUIRED_SOURCES if source not in ids]
        if missing:
            raise ValueError(f"pack meta must describe all five source layers; missing {missing}")
        known = set(ids)
        unknown = set(self.source_priority) - known
        if unknown:
            raise ValueError(f"source_priority references unknown sources: {sorted(unknown)}")
        unknown = set(self.frequency_priority) - known
        if unknown:
            raise ValueError(f"frequency_priority references unknown sources: {sorted(unknown)}")
        return self


class PackSparringPrompt(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scenario_title: str = Field(min_length=2)
    ai_role: str = Field(min_length=3)
    user_goal_ru: str = Field(min_length=5)
    opening_line_en: str = Field(min_length=2)
    opening_line_ru: str = Field(min_length=2)
    forbidden_grammar: list[str] = Field(default_factory=list)
    max_words_per_sentence: int = Field(default=10, ge=4, le=30)


class PackItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    headword: str = Field(min_length=1, max_length=120)
    pos: str = Field(min_length=1, max_length=32)
    cefr_level: CefrLevel
    freq_rank: int = Field(ge=1)
    ipa: str = Field(min_length=1, max_length=120)
    chunk_en: str = Field(min_length=1, max_length=255)
    chunk_ru: str = Field(min_length=1, max_length=255)
    cloze_sentence_en: str = Field(min_length=5)
    cloze_target: str = Field(min_length=1, max_length=120)
    sentence_ru: str = Field(min_length=3)
    usage_tip_ru: str = Field(min_length=3)
    source: SourceId
    register_: Register = Field(alias="register")
    slot_pattern: str = Field(min_length=1, max_length=255)
    situation_tags: list[str] = Field(min_length=1)
    contrasts: list[str] = Field(min_length=1)
    source_layers: list[SourceId] = Field(min_length=1)

    @field_validator("cloze_sentence_en")
    @classmethod
    def _must_have_blank(cls, value: str) -> str:
        if "___" not in value:
            raise ValueError("cloze_sentence_en must contain '___'")
        if value.count("___") != 1:
            raise ValueError("cloze_sentence_en must contain exactly one '___'")
        return value

    @field_validator("situation_tags", "contrasts")
    @classmethod
    def _clean_tags(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values if value.strip()]
        if not cleaned:
            raise ValueError("at least one non-empty value is required")
        return cleaned

    @model_validator(mode="after")
    def _check_layers(self) -> "PackItem":
        if self.source not in self.source_layers:
            raise ValueError(f"source_layers must include primary source '{self.source}'")
        return self


class PackUnit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: Literal["unit"] = "unit"
    order_idx: int = Field(ge=1)
    cefr_level: CefrLevel
    slug: str = Field(min_length=2, max_length=120, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: str = Field(min_length=2, max_length=200)
    grammar_topic: str = Field(min_length=2, max_length=200)
    grammar_micro_note: str = Field(min_length=10)
    story_text: str = Field(min_length=30)
    story_translation: str = Field(min_length=30)
    sparring_prompt_seed: PackSparringPrompt
    lexicon_items: list[PackItem] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_headwords(self) -> "PackUnit":
        keys = [item.headword.strip().lower() for item in self.lexicon_items]
        if len(keys) != len(set(keys)):
            duplicates = sorted({key for key in keys if keys.count(key) > 1})
            raise ValueError(f"duplicate headwords in unit '{self.slug}': {duplicates}")
        return self


class LoadedPack(BaseModel):
    meta: PackMeta
    units: list[PackUnit]

    @property
    def item_count(self) -> int:
        return sum(len(unit.lexicon_items) for unit in self.units)


def pack_item_key(unit_slug: str, item: PackItem) -> str:
    """Stable natural key used by startup upserts; never depends on row id."""
    return f"pack:{unit_slug}:{item.headword.strip().lower()}"


def validate_pack(meta: PackMeta, units: list[PackUnit]) -> dict[str, int]:
    orders = [unit.order_idx for unit in units]
    if len(orders) != len(set(orders)):
        raise ValueError("duplicate order_idx values in content pack")
    slugs = [unit.slug for unit in units]
    if len(slugs) != len(set(slugs)):
        raise ValueError("duplicate unit slugs in content pack")
    keys = [pack_item_key(unit.slug, item) for unit in units for item in unit.lexicon_items]
    if len(keys) != len(set(keys)):
        raise ValueError("duplicate content keys in content pack")
    counts = {"units": len(units), "items": len(keys)}
    if meta.counts and meta.counts != counts:
        raise ValueError(f"pack counts {meta.counts} do not match actual counts {counts}")
    return counts


def load_content_pack(path: Path | None = None) -> LoadedPack:
    pack_path = path or DEFAULT_PACK_PATH
    with pack_path.open("r", encoding="utf-8") as handle:
        meta_line = handle.readline()
        if not meta_line.strip():
            raise ValueError(f"content pack is empty: {pack_path}")
        meta = PackMeta.model_validate(json.loads(meta_line))
        units: list[PackUnit] = []
        for line_no, raw in enumerate(handle, start=2):
            if not raw.strip():
                continue
            record = json.loads(raw)
            if record.get("type") != "unit":
                raise ValueError(f"expected unit record on line {line_no}")
            units.append(PackUnit.model_validate(record))
    if not units:
        raise ValueError(f"content pack contains no units: {pack_path}")
    counts = validate_pack(meta, units)
    meta = meta.model_copy(update={"counts": counts, "format": PACK_FORMAT})
    return LoadedPack(meta=meta, units=units)


def dump_content_pack(meta: PackMeta, units: list[PackUnit], path: Path) -> dict[str, int]:
    counts = validate_pack(meta, units)
    final_meta = meta.model_copy(update={"counts": counts, "format": PACK_FORMAT})
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_path = path.with_suffix(path.suffix + ".tmp")
    with temp_path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(final_meta.model_dump_json(by_alias=True, exclude_none=True) + "\n")
        for unit in units:
            handle.write(unit.model_dump_json(by_alias=True, exclude_none=True) + "\n")
    temp_path.replace(path)
    return counts
