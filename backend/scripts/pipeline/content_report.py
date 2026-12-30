from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT_BACKEND = Path(__file__).resolve().parents[2]
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))

from app.services.content_pack import DEFAULT_PACK_PATH, load_content_pack  # noqa: E402

REQUIRED_GROUPS: dict[str, set[str]] = {
    "phrasal": {
        "figure out", "set up", "pick up", "sort out", "kick off", "wrap up",
        "end up", "turn out", "get used to", "fall behind", "catch up on",
        "break down", "run out of", "rule out", "narrow down",
        "double down on", "put off", "call off",
    },
    "reductions": {
        "gonna", "wanna", "gotta", "kinda", "sorta", "dunno", "lemme", "gimme",
        "i'd rather", "you might as well", "i used to", "we're supposed to",
        "it's bound to",
    },
    "chunks": {
        "what i mean is", "to be fair", "fair enough", "sounds good",
        "that makes sense", "that said", "on the flip side", "having said that",
        "could you run that by me again?", "let me rephrase that",
    },
    "causative": {
        "stem from", "account for", "boil down to", "trigger",
        "pave the way for", "backfire", "marginal", "substantial",
        "negligible", "far-fetched", "counterintuitive", "viable", "sound",
    },
    "collocation": {
        "make a decision", "take responsibility", "raise a concern",
        "meet a deadline", "draw a conclusion", "strike a balance",
        "raise the bar", "buy time", "cut corners", "bridge the gap",
    },
    "false_friends": {
        "actually", "eventually", "sensible", "sensitive", "consistent",
        "pretend", "fabric", "accurate", "resume",
    },
    "contrasts": {
        "do", "make", "say", "tell", "remind", "remember",
        "rob", "steal", "affect", "effect", "raise", "rise",
    },
    "modals": {
        "can", "may", "must", "should", "will", "shall",
        "need", "dare", "be able to", "be allowed to", "used to",
    },
}

TARGET_TOTAL_ITEMS = 4500


def build_coverage_report(pack_path: Path = DEFAULT_PACK_PATH) -> dict[str, Any]:
    """Generate a structured coverage report for the bundled content pack."""
    pack = load_content_pack(pack_path)
    items = [item for unit in pack.units for item in unit.lexicon_items]
    headwords = {item.headword.strip().lower() for item in items}

    missing_groups: dict[str, list[str]] = {}
    for group_name, expected in REQUIRED_GROUPS.items():
        missing = sorted(expected - headwords)
        if missing:
            missing_groups[group_name] = missing

    tag_counts = Counter(tag for item in items for tag in item.situation_tags)
    return {
        "version": pack.meta.content_pack_version,
        "units_total": len(pack.units),
        "items_total": len(items),
        "target_total_items": TARGET_TOTAL_ITEMS,
        "remaining_to_target": max(0, TARGET_TOTAL_ITEMS - len(items)),
        "by_cefr": dict(sorted(Counter(item.cefr_level for item in items).items())),
        "units_by_cefr": dict(sorted(Counter(unit.cefr_level for unit in pack.units).items())),
        "by_source": dict(sorted(Counter(item.source for item in items).items())),
        "by_register": dict(sorted(Counter(item.register_ for item in items).items())),
        "top_situation_tags": dict(tag_counts.most_common(15)),
        "missing_required_groups": missing_groups,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Report content pack coverage vs B2 goal.")
    parser.add_argument("--pack", type=Path, default=DEFAULT_PACK_PATH)
    parser.add_argument("--strict", action="store_true", help="Exit 1 if any required group is incomplete.")
    parser.add_argument("--require-volume", action="store_true", help="Exit 1 if items_total < 4500.")
    args = parser.parse_args()
    report = build_coverage_report(args.pack)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if args.strict and report["missing_required_groups"]:
        raise SystemExit(1)
    if args.require_volume and report["items_total"] < TARGET_TOTAL_ITEMS:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
