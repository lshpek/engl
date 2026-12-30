from __future__ import annotations

import csv
import json
import re
import sys
from pathlib import Path
from typing import Any

PIPE_DIR = Path(__file__).resolve().parent
ROOT_BACKEND = PIPE_DIR.parents[1]
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))

RAW_DIR = ROOT_BACKEND / "data" / "pipeline" / "raw"
SEED_DIR = PIPE_DIR / "seed_sources"
PACK_PATH = ROOT_BACKEND / "app" / "data" / "content_pack.jsonl"
ALLOWED_CEFR = {"A0", "A1", "A2", "B1", "B2", "C1", "C2"}
_CONTRACTION_FRAGMENTS = {
    "s", "t", "m", "d", "re", "ve", "ll", "don", "didn", "isn", "wasn", "aren",
    "couldn", "wouldn", "shouldn", "hasn", "hadn", "doesn", "ain",
}
_VALID_SHORT = {
    "am", "an", "as", "at", "be", "by", "do", "go", "he", "hi", "if", "in", "is",
    "it", "me", "my", "no", "of", "oh", "ok", "on", "or", "so", "to", "up", "us",
    "we", "ya", "yo", "ha", "tv",
}


def is_valid_subtlex_word(word: str) -> bool:
    """Reject subtitle-corpus noise: contraction fragments, letters, typos."""
    if not re.fullmatch(r"[a-z][a-z'\-]*", word):
        return False
    if word in _CONTRACTION_FRAGMENTS:
        return False
    if len(word) == 1:
        return word in {"a", "i"}
    if len(word) == 2:
        return word in _VALID_SHORT
    if not re.search(r"[aeiouy]", word):
        return word in {"hmm", "mmm", "shh"}
    return True


def source_file(name: str) -> Path:
    """Prefer fetched data, fall back to the tracked open-dataset copies."""
    for directory in (RAW_DIR, SEED_DIR):
        path = directory / name
        if path.exists():
            return path
    raise SystemExit(f"missing source list: {RAW_DIR / name} (or {SEED_DIR / name})")

def norm_word(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip()).lower()


def read_pack_raw(path: Path = PACK_PATH) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    lines = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    return lines[0], lines[1:]


def pack_words(units: list[dict[str, Any]]) -> set[str]:
    return {
        norm_word(item.get("headword") or item.get("word"))
        for unit in units
        for item in unit.get("lexicon_items", [])
        if norm_word(item.get("headword") or item.get("word"))
    }


def load_candidates(subtlex_new: int = 1800) -> list[dict[str, Any]]:
    """Unique new headwords from NGSL -> NGSL-S -> SUBTLEX, word-level dedupe against the current pack."""
    _, units = read_pack_raw()
    seen = pack_words(units)
    out: list[dict[str, Any]] = []
    subtlex_added = 0
    for filename, source, is_subtlex in (
        ("ngsl_12.csv", "ngsl", False),
        ("ngsl_s_12.csv", "ngsl_s", False),
        ("subtlex_us_top5000.csv", "subtlex", True),
    ):
        csv_path = RAW_DIR / filename
        if not csv_path.exists():
            raise SystemExit(f"missing raw list: {csv_path}; run fetch_open_lists.py first")
        with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
            rows = list(csv.DictReader(fh))
        for row in rows:
            word = norm_word(row.get("word") or row.get("lemma"))
            if not word or word in seen:
                continue
            if is_subtlex and not is_valid_subtlex_word(word):
                continue
            if is_subtlex and subtlex_added >= subtlex_new:
                continue
            seen.add(word)
            if is_subtlex:
                subtlex_added += 1
            level = str(row.get("cefr_level") or row.get("cefr") or "").strip().upper()
            if level == "A0":
                level = "A1"
            if level not in ALLOWED_CEFR:
                level = "A2"
            try:
                rank = max(1, int(float(str(row.get("rank") or "1").strip() or "1")))
            except ValueError:
                rank = 1
            out.append(
                {
                    "word": word,
                    "pos": "word",
                    "cefr_level": level,
                    "source": source,
                    "freq_rank": rank,
                    "unit_slug": f"{source}-vol",
                }
            )
    return out


def load_phrase_candidates() -> list[dict[str, Any]]:
    """Open CC BY 4.0 EnglishCue phrase lists: phrasal verbs and collocations."""
    _, units = read_pack_raw()
    seen = pack_words(units)
    out: list[dict[str, Any]] = []
    for filename, source, phrase_key, pos_name in (
        ("english-phrasal-verbs.json", "phrasal", "phrasal_verb", "phrasal_verb"),
        ("english-collocations.json", "collocation", "collocation", "phrase"),
    ):
        path = source_file(filename)
        rows = json.loads(path.read_text(encoding="utf-8")).get("data", [])
        rank = 0
        for row in rows:
            phrase = norm_word(row.get(phrase_key) or row.get("phrase") or row.get("collocation"))
            if not phrase or len(phrase) > 120 or phrase in seen:
                continue
            seen.add(phrase)
            rank += 1
            level = str(row.get("level") or "B1").strip().upper()
            if level == "A0":
                level = "A1"
            elif level == "C1":
                level = "B2"
            if level not in ALLOWED_CEFR:
                level = "B1"
            out.append(
                {
                    "word": phrase,
                    "pos": pos_name,
                    "cefr_level": level,
                    "source": source,
                    "freq_rank": rank,
                    "unit_slug": f"{source}-vol",
                    "meaning_hint": str(row.get("meaning") or "")[:120],
                    "example_hint": str(row.get("example") or "")[:180],
                }
            )
    return out


def load_slang_candidates() -> list[dict[str, Any]]:
    """American slang / informal US English, kept in its own vault section (pos=slang)."""
    path = source_file("slang_candidates.json")
    _, units = read_pack_raw()
    # One headword lives in exactly one section: an existing word/phrase is not
    # duplicated into the slang section just because the informal list repeats it.
    seen = pack_words(units)
    out: list[dict[str, Any]] = []
    for idx, row in enumerate(json.loads(path.read_text(encoding="utf-8")).get("items", []), start=1):
        word = norm_word(row.get("word"))
        if not word or word in seen:
            continue
        seen.add(word)
        level = str(row.get("cefr_level") or "B1").strip().upper()
        if level == "A0":
            level = "A1"
        if level not in ALLOWED_CEFR:
            level = "B1"
        out.append(
            {
                "word": word,
                "pos": "slang",
                "cefr_level": level,
                "source": "subtlex",
                "freq_rank": idx,
                "unit_slug": "slang-vol",
                "bucket": "slang",
            }
        )
    return out
