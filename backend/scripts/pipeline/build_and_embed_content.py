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

from app.services.content_pack import (  # noqa: E402
    PackItem,
    PackMeta,
    PackUnit,
    dump_content_pack,
    validate_pack,
)
from app.services.content_seed import auto_seed_content  # noqa: E402
from scripts.pipeline.refresh_frequency_ranks import (  # noqa: E402
    CONTENT_DIR,
    RANKS_PATH,
    UNITS_DIR,
    refresh_frequency_ranks,
)

SOURCE_META_PATH = CONTENT_DIR / "meta.json"
OUTPUT_PACK_PATH = ROOT_BACKEND / "app" / "data" / "content_pack.jsonl"


def load_source(meta_path: Path, units_dir: Path, ranks_path: Path) -> tuple[PackMeta, list[PackUnit]]:
    meta = PackMeta.model_validate(json.loads(meta_path.read_text(encoding="utf-8")))
    rank_payload: dict[str, Any] = json.loads(ranks_path.read_text(encoding="utf-8"))
    ranks: dict[str, dict[str, Any]] = rank_payload.get("ranks", {})
    units: list[PackUnit] = []
    for path in sorted(units_dir.glob("*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        for raw_item in raw.get("lexicon_items", []):
            key = str(raw_item.get("headword", "")).strip().lower()
            rank = ranks.get(key)
            if rank is None:
                raise ValueError(f"no frequency rank for '{key}' in {path.name}")
            raw_item["freq_rank"] = int(rank["rank"])
        units.append(PackUnit.model_validate(raw))
    if not units:
        raise ValueError(f"no curated units found in {units_dir}")
    units.sort(key=lambda unit: unit.order_idx)
    validate_pack(meta, units)
    return meta, units


def build_content_pack(
    meta_path: Path = SOURCE_META_PATH,
    units_dir: Path = UNITS_DIR,
    ranks_path: Path = RANKS_PATH,
    output_path: Path = OUTPUT_PACK_PATH,
    *,
    write: bool = True,
) -> dict[str, Any]:
    meta, units = load_source(meta_path, units_dir, ranks_path)
    counts = validate_pack(meta, units)
    if write:
        dump_content_pack(meta, units, output_path)
    items: list[PackItem] = [item for unit in units for item in unit.lexicon_items]
    return {
        "version": meta.content_pack_version,
        "units": counts["units"],
        "items": counts["items"],
        "sources": dict(sorted(Counter(item.source for item in items).items())),
        "registers": dict(sorted(Counter(item.register_ for item in items).items())),
        "levels": dict(sorted(Counter(unit.cefr_level for unit in units).items())),
        "output": str(output_path) if write else None,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Validate curated sources and build backend/app/data/content_pack.jsonl."
    )
    parser.add_argument("--meta", type=Path, default=SOURCE_META_PATH)
    parser.add_argument("--units-dir", type=Path, default=UNITS_DIR)
    parser.add_argument("--ranks", type=Path, default=RANKS_PATH)
    parser.add_argument("--output", type=Path, default=OUTPUT_PACK_PATH)
    parser.add_argument("--refresh-ranks", action="store_true",
                        help="re-download NGSL/NGSL-S/SUBTLEX and rebuild the rank snapshot")
    parser.add_argument("--check", action="store_true", help="validate without writing the pack")
    parser.add_argument("--embed-now", action="store_true",
                        help="apply the freshly built pack to SQLite immediately")
    parser.add_argument("--db", type=Path, default=ROOT_BACKEND / "data" / "app.db")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if args.refresh_ranks:
        refresh_frequency_ranks(args.units_dir, args.ranks)
    summary = build_content_pack(
        args.meta,
        args.units_dir,
        args.ranks,
        args.output,
        write=not args.check,
    )
    print(json.dumps(summary, ensure_ascii=False))
    if args.embed_now and not args.check:
        report = auto_seed_content(db_path=args.db, pack_path=args.output)
        print(json.dumps(report.as_dict(), ensure_ascii=False))


if __name__ == "__main__":
    main()
