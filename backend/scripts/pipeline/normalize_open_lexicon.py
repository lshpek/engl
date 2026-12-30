"""Legacy CSV-wide lexicon normalizer kept for pipeline/back-compat callers.

The current pipeline builds on ``normalize_lexicon_rows``; this module preserves
the older ``normalize_open_lexicon_csv`` entrypoint (CSV -> JSON units grouped
by frequency rank and inferred CEFR level).
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

VALID_LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}


def _infer_level_from_rank(rank: int) -> str:
    if rank <= 720:
        return "A1"
    if rank <= 1500:
        return "A2"
    if rank <= 2809:
        return "B1"
    if rank <= 5000:
        return "B2"
    if rank <= 8000:
        return "C1"
    return "C2"


def _load_cefr_map(cefr_csv: Path | None) -> dict[str, str]:
    if not cefr_csv or not cefr_csv.exists():
        return {}
    mapping: dict[str, str] = {}
    with cefr_csv.open("r", encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            word = (row.get("headword") or row.get("word") or row.get("Lemma") or "").strip().lower()
            lvl = (row.get("CEFR") or row.get("cefr") or row.get("level") or "").strip().upper()
            if word and lvl in VALID_LEVELS:
                mapping.setdefault(word, lvl)
    return mapping


def _load_phrase_hints(phrase_csv: Path | None) -> dict[str, str]:
    if not phrase_csv or not phrase_csv.exists():
        return {}
    hints: dict[str, str] = {}
    with phrase_csv.open("r", encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            phrase = (row.get("phrase") or row.get("chunk") or row.get("word") or "").strip()
            if phrase:
                hints.setdefault(phrase.split()[0].lower(), phrase)
    return hints


def normalize_open_lexicon_csv(
    lexicon_csv: Path,
    source_name: str = "ngsl",
    cefr_csv: Path | None = None,
    phrase_csv: Path | None = None,
    target_level: str = "ALL",
    unit_size: int = 25,
    output_path: Path = Path("data/pipeline/normalized_ngsl.json"),
) -> dict[str, Any]:
    cefr_map = _load_cefr_map(cefr_csv)
    hints = _load_phrase_hints(phrase_csv)
    seen: set[tuple[str, str]] = set()
    entries: list[dict[str, Any]] = []

    with lexicon_csv.open("r", encoding="utf-8-sig", newline="") as fh:
        for idx, row in enumerate(csv.DictReader(fh), start=1):
            word = (
                row.get("Lemma")
                or row.get("lemma")
                or row.get("headword")
                or row.get("word")
                or row.get("Word")
                or ""
            ).strip()
            if not word:
                continue
            pos = (row.get("pos") or row.get("POS") or row.get("type") or "noun").strip().lower()
            raw_rank = (row.get("Rank") or row.get("rank") or row.get("SFI Rank") or "").strip()
            freq_rank = int(raw_rank) if raw_rank.isdigit() else idx
            raw_lvl = (row.get("CEFR") or row.get("cefr") or row.get("level") or "").strip().upper()
            level = raw_lvl if raw_lvl in VALID_LEVELS else cefr_map.get(
                word.lower(), _infer_level_from_rank(freq_rank)
            )

            if target_level != "ALL" and level != target_level:
                continue
            key = (word.lower(), pos)
            if key in seen:
                continue
            seen.add(key)

            entries.append(
                {
                    "headword": word,
                    "pos": pos,
                    "cefr_level": level,
                    "freq_rank": freq_rank,
                    "source": source_name,
                    "phrase_hint": hints.get(word.lower()),
                }
            )

    entries.sort(key=lambda e: e["freq_rank"])
    units_plan: list[dict[str, Any]] = []
    for i in range(0, len(entries), unit_size):
        chunk = entries[i : i + unit_size]
        units_plan.append(
            {
                "order_idx": (i // unit_size) + 1,
                "cefr_level": chunk[0]["cefr_level"],
                "items": chunk,
            }
        )

    payload: dict[str, Any] = {
        "source": source_name,
        "target_level": target_level,
        "total_items": len(entries),
        "total_units": len(units_plan),
        "units": units_plan,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload
