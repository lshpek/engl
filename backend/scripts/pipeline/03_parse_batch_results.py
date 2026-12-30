from __future__ import annotations

import argparse
import json
import re
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, Field, ValidationError, field_validator

ALLOWED_CEFR = Literal["A0", "A1", "A2", "B1", "B2", "C1", "C2"]
_FENCE_RE = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL | re.IGNORECASE)


class EnrichedLexiconItem(BaseModel):
    word: str = Field(min_length=1)
    pos: str = Field(min_length=1)
    cefr_level: ALLOWED_CEFR
    source: str = Field(default="ngsl", min_length=1)
    unit_slug: str = Field(min_length=1)
    chunk_en: str = Field(min_length=1)
    chunk_ru: str = Field(min_length=1)
    ipa: str = ""
    cloze_sentence_en: str = Field(min_length=3)
    cloze_target: str = Field(min_length=1)
    sentence_ru: str = Field(min_length=1)
    usage_tip_ru: str = ""

    @field_validator("cloze_sentence_en")
    @classmethod
    def require_blank(cls, value: str) -> str:
        if "___" not in value:
            raise ValueError("cloze_sentence_en must contain '___'")
        return value.strip()

    @field_validator("chunk_ru", "sentence_ru", "chunk_en", "word")
    @classmethod
    def require_non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("value must not be blank")
        return cleaned


class EnrichedUnit(BaseModel):
    order_idx: int = Field(ge=1)
    slug: str = Field(min_length=1)
    title: str = Field(min_length=1)
    cefr_level: ALLOWED_CEFR
    source: str = "ngsl"
    story_text: str = ""
    sparring_prompt_seed: str = ""


class ContentBundle(BaseModel):
    units: list[EnrichedUnit] = Field(default_factory=list)
    items: list[EnrichedLexiconItem] = Field(default_factory=list)


# The module is also loaded dynamically by tests (spec_from_file_location),
# so resolve postponed annotations explicitly for Pydantic.
EnrichedLexiconItem.model_rebuild(_types_namespace=globals())
EnrichedUnit.model_rebuild(_types_namespace=globals())
ContentBundle.model_rebuild(_types_namespace=globals())


def _strip_fences(raw: str) -> str:
    text = raw.strip()
    match = _FENCE_RE.match(text)
    return match.group(1).strip() if match else text


def _extract_payload(line: str) -> dict[str, Any]:
    record = json.loads(line)
    if "content" in record and isinstance(record["content"], str):
        return json.loads(_strip_fences(record["content"]))
    if "items" in record or "word" in record or "slug" in record:
        return record
    raise ValueError("Unrecognized JSONL record shape")


def parse_batch_results(
    lexicon_out: Path,
    units_out: Path | None,
    rejected_out: Path,
) -> tuple[ContentBundle, int]:
    """Validate batch JSONL outputs into a ContentBundle; write invalid rows to rejected.jsonl."""
    valid_items: list[EnrichedLexiconItem] = []
    valid_units: list[EnrichedUnit] = []
    rejected_records: list[dict[str, Any]] = []

    if lexicon_out.exists():
        for line_no, raw_line in enumerate(lexicon_out.read_text(encoding="utf-8").splitlines(), start=1):
            if not raw_line.strip():
                continue
            try:
                payload = _extract_payload(raw_line)
                candidates = payload.get("items") if isinstance(payload.get("items"), list) else [payload]
                for cand in candidates:
                    try:
                        valid_items.append(EnrichedLexiconItem.model_validate(cand))
                    except ValidationError as exc:
                        rejected_records.append(
                            {"kind": "item", "line": line_no, "reason": str(exc.errors()[0]["msg"]), "raw": cand}
                        )
            except (json.JSONDecodeError, ValueError, KeyError) as exc:
                rejected_records.append(
                    {"kind": "item_batch", "line": line_no, "reason": str(exc), "raw": raw_line[:300]}
                )

    if units_out is not None and units_out.exists():
        for line_no, raw_line in enumerate(units_out.read_text(encoding="utf-8").splitlines(), start=1):
            if not raw_line.strip():
                continue
            try:
                payload = _extract_payload(raw_line)
                valid_units.append(EnrichedUnit.model_validate(payload))
            except (ValidationError, json.JSONDecodeError, ValueError) as exc:
                rejected_records.append(
                    {"kind": "unit", "line": line_no, "reason": str(exc)[:240], "raw": raw_line[:300]}
                )

    rejected_out.parent.mkdir(parents=True, exist_ok=True)
    with rejected_out.open("w", encoding="utf-8") as fh:
        for rec in rejected_records:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    bundle = ContentBundle(units=valid_units, items=valid_items)
    return bundle, len(rejected_records)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate batch outputs into ContentBundle.")
    parser.add_argument("--lexicon-out", type=Path, required=True)
    parser.add_argument("--units-out", type=Path, default=None)
    parser.add_argument("--rejected-out", type=Path, default=Path("data/pipeline/rejected.jsonl"))
    parser.add_argument("--out", type=Path, required=True)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    bundle, rejected_count = parse_batch_results(args.lexicon_out, args.units_out, args.rejected_out)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(bundle.model_dump_json(indent=2), encoding="utf-8")
    print(
        f"Validated bundle: units={len(bundle.units)}, items={len(bundle.items)}, "
        f"rejected={rejected_count} -> {args.out}"
    )


if __name__ == "__main__":
    main()
