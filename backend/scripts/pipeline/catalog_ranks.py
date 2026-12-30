from __future__ import annotations

import csv
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PIPE_DIR = Path(__file__).resolve().parent
ROOT_BACKEND = PIPE_DIR.parents[1]
RAW_DIR = ROOT_BACKEND / "data" / "pipeline" / "raw"
RANKS_PATH = PIPE_DIR / "content" / "frequency_ranks.json"
SEED_DIR = PIPE_DIR / "seed_sources"

_TOKEN_RE = re.compile(r"[a-z']+")


def _read_rank_csv(name: str) -> dict[str, int]:
    path = RAW_DIR / name
    if not path.exists():
        return {}
    out: dict[str, int] = {}
    with path.open(encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            word = str(row.get("word") or "").strip().lower()
            try:
                rank = int(str(row.get("rank") or "").strip())
            except ValueError:
                continue
            if word and rank > 0 and word not in out:
                out[word] = rank
    return out


def _tokens(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


def recompute_global_ranks(units: list[dict[str, Any]], ranks_payload: dict[str, Any]) -> dict[str, int]:
    """Give every headword one cross-source popularity rank (1 = most frequent).

    SUBTLEX-US top-5000 is the single frequency scale for words.  Phrases are
    scored by their rarest SUBTLEX content word (a phrase cannot be more
    frequent than its rarest word).  Words missing from SUBTLEX fall back to
    NGSL/NGSL-S list order, them to curated/legacy ranks.
    """
    subtlex = _read_rank_csv("subtlex_us_top5000.csv")
    ngsl = _read_rank_csv("ngsl_12.csv")
    ngsl_s = _read_rank_csv("ngsl_s_12.csv")
    old_ranks: dict[str, Any] = dict(ranks_payload.get("ranks") or {})

    slang_order: dict[str, int] = {}
    slang_path = RAW_DIR / "slang_candidates.json"
    if not slang_path.exists():
        slang_path = SEED_DIR / "slang_candidates.json"
    if slang_path.exists():
        for idx, row in enumerate(json.loads(slang_path.read_text(encoding="utf-8")).get("items", []), start=1):
            word = str(row.get("word") or "").strip().lower()
            if word and word not in slang_order:
                slang_order[word] = idx

    def score(headword: str) -> tuple[float, str]:
        h = headword.strip().lower()
        if h in subtlex:
            return float(subtlex[h]), "subtlex"
        toks = _tokens(h)
        if len(toks) > 1:
            known = [subtlex[t] for t in toks if t in subtlex]
            if len(known) == len(toks):
                return max(known) + 0.001 * (sum(known) / len(known)) + 0.01 * len(toks), "phrase:subtlex"
            if known:
                return 9000.0 + 0.001 * min(known) + 10.0 * len(toks), "phrase:subtlex-partial"
            return 9500.0 + 10.0 * len(toks), "phrase:proxy"
        if h in ngsl:
            return 6000.0 + ngsl[h], "ngsl"
        if h in ngsl_s:
            return 10000.0 + ngsl_s[h], "ngsl_s"
        old = old_ranks.get(h)
        if isinstance(old, dict) and isinstance(old.get("score"), (int, float)):
            return float(old["score"]), str(old.get("basis") or "legacy")
        if h in slang_order:
            return 11000.0 + slang_order[h], "slang_list"
        stable = int(hashlib.sha1(h.encode("utf-8")).hexdigest()[:8], 16) / 1_000_000_000
        return 13000.0 + stable, "unknown"

    heads = sorted({it["headword"].strip().lower() for u in units for it in u["lexicon_items"]})
    scored = sorted(((score(h), h) for h in heads), key=lambda pair: (pair[0][0], pair[1]))
    global_rank: dict[str, int] = {}
    basis: dict[str, str] = {}
    score_by_head: dict[str, float] = {}
    for idx, ((value, why), h) in enumerate(scored, start=1):
        global_rank[h] = idx
        basis[h] = why
        score_by_head[h] = round(value, 6)

    for unit in units:
        for item in unit["lexicon_items"]:
            item["freq_rank"] = global_rank[item["headword"].strip().lower()]

    ranks_payload["ranks"] = {
        h: {"rank": global_rank[h], "basis": basis[h], "score": score_by_head[h]}
        for h in sorted(global_rank, key=global_rank.get)
    }
    ranks_payload["note"] = (
        "Global cross-source popularity order (1 = most frequent): SUBTLEX-US rank for single words; "
        "rarest SUBTLEX content-word rank for phrases; NGSL/NGSL-S order as fallback. "
        "The vault sorts by cefr_level, then freq_rank ascending."
    )
    ranks_payload["generated_at_utc"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    if RANKS_PATH.exists():
        RANKS_PATH.write_text(json.dumps(ranks_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return global_rank
