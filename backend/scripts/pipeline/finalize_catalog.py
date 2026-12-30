from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

PIPE_DIR = Path(__file__).resolve().parent
ROOT_BACKEND = PIPE_DIR.parents[1]
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))

from app.services.content_pack import PackMeta, PackUnit, dump_content_pack, validate_pack  # noqa: E402
from app.services.content_seed import auto_seed_content  # noqa: E402
from scripts.pipeline.catalog_ranks import recompute_global_ranks  # noqa: E402

CONTENT_DIR = PIPE_DIR / "content"
UNITS_DIR = CONTENT_DIR / "units"
RANKS_PATH = CONTENT_DIR / "frequency_ranks.json"
META_PATH = CONTENT_DIR / "meta.json"
PACK_PATH = ROOT_BACKEND / "app" / "data" / "content_pack.jsonl"
DB_PATH = ROOT_BACKEND / "data" / "app.db"
RAW_DIR = ROOT_BACKEND / "data" / "pipeline" / "raw"

SLANG_UNIT_SLUGS = {"subtlex-a2-vol-056", "subtlex-b1-vol-057", "subtlex-b2-vol-058"}
SPOKEN_ONLY = {
    "gonna", "wanna", "gotta", "kinda", "sorta", "dunno", "lemme", "gimme",
    "i'd rather", "you might as well", "i used to", "we're supposed to", "it's bound to",
}


def _next_version(meta_raw: dict[str, Any]) -> str:
    version = str(meta_raw.get("content_pack_version") or "2026.12.30.0")
    parts = version.split(".")
    try:
        parts[-1] = str(int(parts[-1]) + 1)
    except ValueError:
        return version + ".1"
    return ".".join(parts)


def main() -> None:
    slang_words = {
        str(row.get("word") or "").strip().lower()
        for row in json.loads((RAW_DIR / "slang_candidates.json").read_text(encoding="utf-8")).get("items", [])
    }
    lines = [json.loads(line) for line in PACK_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    meta_raw, units_raw = lines[0], lines[1:]

    slang_marked = 0
    for unit in units_raw:
        if unit["slug"] in SLANG_UNIT_SLUGS:
            headwords = {it["headword"].strip().lower() for it in unit["lexicon_items"]}
            assert headwords <= slang_words, unit["slug"]
            for it in unit["lexicon_items"]:
                it["pos"] = "slang"
                it["register"] = "slang"
                slang_marked += 1
        for it in unit["lexicon_items"]:
            if it.get("cefr_level") == "A0":
                it["cefr_level"] = "A1"
            elif it.get("cefr_level") == "C1":
                it["cefr_level"] = "B2"
            if it["headword"].strip().lower() in SPOKEN_ONLY and "spoken only" not in it["situation_tags"]:
                it["situation_tags"].append("spoken only")
        if unit.get("cefr_level") == "A0":
            unit["cefr_level"] = "A1"
        elif unit.get("cefr_level") == "C1":
            unit["cefr_level"] = "B2"
        for field in ("title", "grammar_topic"):
            if isinstance(unit.get(field), str):
                unit[field] = unit[field].replace("A0", "A1").replace("C1", "B2")
    # Legacy slang units need re-marking; resumed slang units are already pos=slang.
    # Count all slang rows across the pack instead of a fixed historical threshold.
    slang_total = sum(
        1 for unit in units_raw for it in unit["lexicon_items"] if it.get("pos") == "slang"
    )
    assert slang_marked > 0 and slang_total >= slang_marked

    non_slang_heads = {
        it["headword"].strip().lower()
        for unit in units_raw
        for it in unit["lexicon_items"]
        if it.get("pos") != "slang"
    }
    for unit in units_raw:
        unit["lexicon_items"] = [
            it
            for it in unit["lexicon_items"]
            if not (it.get("pos") == "slang" and it["headword"].strip().lower() in non_slang_heads)
        ]

    ranks_payload = json.loads(RANKS_PATH.read_text(encoding="utf-8"))
    recompute_global_ranks(units_raw, ranks_payload)

    total_items = sum(len(u["lexicon_items"]) for u in units_raw)
    new_version = _next_version(meta_raw)
    meta_raw["content_pack_version"] = new_version
    meta_raw["counts"] = {"units": len(units_raw), "items": total_items}
    meta_raw["frequency_note"] = ranks_payload["note"]
    meta = PackMeta.model_validate(meta_raw)
    units = [PackUnit.model_validate(u) for u in units_raw]
    counts = validate_pack(meta, units)
    dump_content_pack(meta, units, PACK_PATH)

    for unit in units_raw:
        fname = f"vol_{unit['order_idx']:03d}_{unit['slug']}.json"
        gen = UNITS_DIR / fname
        if gen.exists():
            gen.write_text(json.dumps(unit, ensure_ascii=False, indent=2), encoding="utf-8")
    meta_src = json.loads(META_PATH.read_text(encoding="utf-8"))
    meta_src["content_pack_version"] = new_version
    meta_src["counts"] = {"units": len(units_raw), "items": total_items}
    meta_src["frequency_note"] = ranks_payload["note"]
    META_PATH.write_text(json.dumps(meta_src, ensure_ascii=False, indent=2), encoding="utf-8")

    all_items = [it for u in units for it in u.lexicon_items]
    print("counts:", counts)
    print("levels:", dict(Counter(it.cefr_level for it in all_items)))
    print("sources:", dict(Counter(it.source for it in all_items)))
    print("pos:", dict(Counter(it.pos for it in all_items).most_common(12)))
    print("slang:", sum(1 for it in all_items if it.pos == "slang"))
    print(
        "phrase-like:",
        sum(
            1
            for it in all_items
            if it.pos != "slang"
            and (it.pos in ("phrase", "phrasal_verb", "collocation", "idiom") or " " in it.headword)
        ),
    )
    for lv in ("A1", "A2", "B1", "B2"):
        top = sorted((it for it in all_items if it.cefr_level == lv), key=lambda x: int(x.freq_rank))[:5]
        print(lv, "top:", [(it.headword, it.freq_rank) for it in top])
    report = auto_seed_content(db_path=DB_PATH, pack_path=PACK_PATH)
    print("seed:", json.dumps(report.as_dict() if hasattr(report, "as_dict") else str(report), ensure_ascii=False))


if __name__ == "__main__":
    main()
