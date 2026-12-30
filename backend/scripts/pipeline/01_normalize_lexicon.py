from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from pathlib import Path
from typing import Any

ALLOWED_SOURCES: frozenset[str] = frozenset(
    {"ngsl", "ngsl_s", "phrasal", "collocation", "subtlex"}
)
ALLOWED_CEFR: frozenset[str] = frozenset({"A0", "A1", "A2", "B1", "B2", "C1", "C2"})

_SPACE_RE = re.compile(r"\s+")


def _clean_text(value: str | None) -> str:
    if not value:
        return ""
    return _SPACE_RE.sub(" ", value.strip())


def _normalize_word(value: str) -> str:
    return _clean_text(value).lower()


def _normalize_pos(value: str) -> str:
    pos = _clean_text(value).lower()
    mapping = {
        "n": "noun",
        "v": "verb",
        "adj": "adjective",
        "adv": "adverb",
        "prep": "preposition",
        "conj": "conjunction",
        "pron": "pronoun",
        "phr": "phrase",
        "phrase": "phrase",
        "pv": "phrasal_verb",
        "phrasal": "phrasal_verb",
        "colloc": "collocation",
    }
    return mapping.get(pos, pos or "other")


def _normalize_cefr(value: str | None, fallback: str) -> str:
    cand = _clean_text(value).upper()
    return cand if cand in ALLOWED_CEFR else fallback


def _slugify(source: str, level: str, order_idx: int) -> str:
    return f"{source}_{level.lower()}_unit_{order_idx:03d}"


def load_phrase_hints(phrase_csv: Path | None) -> dict[str, str]:
    if phrase_csv is None or not phrase_csv.exists():
        return {}
    hints: dict[str, str] = {}
    with phrase_csv.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            phrase = _clean_text(row.get("phrase") or row.get("chunk") or row.get("chunk_en"))
            if not phrase:
                continue
            head = _normalize_word(phrase.split(" ")[0])
            if head and head not in hints:
                hints[head] = phrase
    return hints


def normalize_lexicon_rows(
    rows: list[dict[str, Any]],
    *,
    source: str,
    default_level: str = "A1",
    phrase_hints: dict[str, str] | None = None,
    seen_keys: set[tuple[str, str]] | None = None,
    unit_size: int = 25,
    start_order_idx: int = 4,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], int]:
    """Normalize, deduplicate by (word, pos), and group into units starting at start_order_idx."""
    if source not in ALLOWED_SOURCES:
        raise ValueError(f"Unsupported source '{source}'. Allowed: {sorted(ALLOWED_SOURCES)}")
    if start_order_idx < 1:
        raise ValueError("start_order_idx must be >= 1")
    if unit_size < 1:
        raise ValueError("unit_size must be >= 1")

    seen = seen_keys if seen_keys is not None else set()
    hints = phrase_hints or {}
    items: list[dict[str, Any]] = []
    skipped = 0

    for row in rows:
        raw_word = (
            row.get("word")
            or row.get("lemma")
            or row.get("Word")
            or row.get("phrase")
            or row.get("chunk")
            or ""
        )
        word = _normalize_word(str(raw_word))
        if not word:
            continue
        pos = _normalize_pos(str(row.get("pos") or row.get("POS") or row.get("type") or ""))
        dedup_key = (word, pos)
        if dedup_key in seen:
            skipped += 1
            continue
        seen.add(dedup_key)

        cefr = _normalize_cefr(str(row.get("cefr_level") or row.get("cefr") or ""), default_level)
        phrase_hint = _clean_text(str(row.get("phrase_hint") or row.get("chunk_en") or hints.get(word, "")))
        items.append(
            {
                "word": word,
                "pos": pos,
                "cefr_level": cefr,
                "source": source,
                "phrase_hint": phrase_hint or word,
            }
        )

    units: list[dict[str, Any]] = []
    order_idx = start_order_idx
    for offset in range(0, len(items), unit_size):
        chunk = items[offset : offset + unit_size]
        level = chunk[0]["cefr_level"]
        slug = _slugify(source, level, order_idx)
        for entry in chunk:
            entry["unit_slug"] = slug
        units.append(
            {
                "order_idx": order_idx,
                "slug": slug,
                "title": f"{source.upper()} {level} · Unit {order_idx}",
                "cefr_level": level,
                "source": source,
                "item_count": len(chunk),
            }
        )
        order_idx += 1

    return items, units, skipped


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Normalize and deduplicate lexicon CSV into units.")
    parser.add_argument("--lexicon-csv", type=Path, required=True)
    parser.add_argument("--source", type=str, required=True, choices=sorted(ALLOWED_SOURCES))
    parser.add_argument("--phrase-csv", type=Path, default=None)
    parser.add_argument("--dedup-against", type=Path, action="append", default=[])
    parser.add_argument("--level", type=str, default="A1", choices=sorted(ALLOWED_CEFR))
    parser.add_argument("--unit-size", type=int, default=25)
    parser.add_argument("--start-order-idx", type=int, default=4)
    parser.add_argument("--out", type=Path, required=True)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    seen_keys: set[tuple[str, str]] = set()
    for prev_path in args.dedup_against:
        if prev_path.exists():
            prev_data = json.loads(prev_path.read_text(encoding="utf-8"))
            for item in prev_data.get("items", []):
                seen_keys.add((_normalize_word(item["word"]), _normalize_pos(item["pos"])))

    hints = load_phrase_hints(args.phrase_csv)
    with args.lexicon_csv.open("r", encoding="utf-8-sig", newline="") as fh:
        raw_rows = list(csv.DictReader(fh))

    items, units, skipped = normalize_lexicon_rows(
        raw_rows,
        source=args.source,
        default_level=args.level,
        phrase_hints=hints,
        seen_keys=seen_keys,
        unit_size=args.unit_size,
        start_order_idx=args.start_order_idx,
    )

    payload = {
        "source": args.source,
        "start_order_idx": args.start_order_idx,
        "skipped_duplicates": skipped,
        "units": units,
        "items": items,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Normalized {len(items)} items into {len(units)} units (skipped duplicates: {skipped}) -> {args.out}")


_BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from scripts.pipeline.normalize_open_lexicon import normalize_open_lexicon_csv  # noqa: E402,F401


if __name__ == "__main__":
    main()
