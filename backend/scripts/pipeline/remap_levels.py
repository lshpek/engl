from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

PIPE_DIR = Path(__file__).resolve().parent
ROOT_BACKEND = PIPE_DIR.parents[1]
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))

from app.services.content_pack import PackMeta, PackUnit, dump_content_pack, validate_pack  # noqa: E402
from app.services.content_seed import auto_seed_content  # noqa: E402

CONTENT_DIR = PIPE_DIR / "content"
UNITS_DIR = CONTENT_DIR / "units"
PACK_PATH = ROOT_BACKEND / "app" / "data" / "content_pack.jsonl"
DB_PATH = ROOT_BACKEND / "data" / "app.db"


def remap_unit(raw: dict) -> dict:
    if raw.get("cefr_level") == "A0":
        raw["cefr_level"] = "A1"
    for it in raw.get("lexicon_items", []):
        if it.get("cefr_level") == "A0":
            it["cefr_level"] = "A1"
    return raw


def main() -> None:
    lines = [json.loads(line) for line in PACK_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    meta_raw, units_raw = lines[0], lines[1:]
    # Generated unit files (vol_*.json) are the source of truth for newly added units.
    for unit in units_raw:
        remap_unit(unit)
        fname = f"vol_{unit['order_idx']:03d}_{unit['slug']}.json"
        gen = UNITS_DIR / fname
        if gen.exists():
            raw = json.loads(gen.read_text(encoding="utf-8"))
            gen.write_text(json.dumps(remap_unit(raw), ensure_ascii=False, indent=2), encoding="utf-8")
    # Curated legacy A0 unit files: remap to A1 too.
    for path in UNITS_DIR.glob("00_a0_*.json"):
        raw = json.loads(path.read_text(encoding="utf-8"))
        path.write_text(json.dumps(remap_unit(raw), ensure_ascii=False, indent=2), encoding="utf-8")
    meta = PackMeta.model_validate(meta_raw)
    units = [PackUnit.model_validate(u) for u in units_raw]
    counts = validate_pack(meta, units)
    dump_content_pack(meta, units, PACK_PATH)
    all_items = [it for u in units for it in u.lexicon_items]
    print("counts:", counts)
    print("levels:", dict(Counter(it.cefr_level for it in all_items)))
    print("sources:", dict(Counter(it.source for it in all_items)))
    print("phrase-like (phrasal/collocation/contains space):", sum(1 for it in all_items if it.pos in ("phrase", "phrasal_verb", "collocation", "idiom") or " " in it.headword))
    print("slang:", sum(1 for it in all_items if it.pos == "slang"))
    report = auto_seed_content(db_path=DB_PATH, pack_path=PACK_PATH)
    print("seed:", json.dumps(report.as_dict() if hasattr(report, "as_dict") else str(report), ensure_ascii=False))


if __name__ == "__main__":
    main()
