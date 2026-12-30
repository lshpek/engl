from __future__ import annotations

import argparse
import asyncio
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PIPE_DIR = Path(__file__).resolve().parent
ROOT_BACKEND = PIPE_DIR.parents[1]
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))

from app.services.content_pack import PackMeta, PackUnit, dump_content_pack, validate_pack  # noqa: E402
from app.services.content_seed import auto_seed_content  # noqa: E402
from scripts.pipeline.catalog_ranks import recompute_global_ranks  # noqa: E402
from scripts.pipeline.volume_enrichment import collect_results, make_unit, run_source  # noqa: E402
from scripts.pipeline.volume_sources import (  # noqa: E402
    load_candidates,
    load_phrase_candidates,
    load_slang_candidates,
    pack_words,
    read_pack_raw,
)

CONTENT_DIR = PIPE_DIR / "content"
UNITS_DIR = CONTENT_DIR / "units"
RANKS_PATH = CONTENT_DIR / "frequency_ranks.json"
META_PATH = CONTENT_DIR / "meta.json"
PACK_PATH = ROOT_BACKEND / "app" / "data" / "content_pack.jsonl"
DB_PATH = ROOT_BACKEND / "data" / "app.db"
WORK_DIR = ROOT_BACKEND / "data" / "pipeline" / "volume_out"


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _next_version() -> str:
    meta_raw, _ = read_pack_raw()
    version = str(meta_raw.get("content_pack_version") or "2026.12.30.0")
    parts = version.split(".")
    try:
        parts[-1] = str(int(parts[-1]) + 1)
    except ValueError:
        return version + ".1"
    return ".".join(parts)


def merge_into_pack(
    candidates: list[dict[str, Any]],
    work_dir: Path,
    per_unit: int = 200,
    sources: tuple[str, ...] = ("ngsl", "ngsl_s", "subtlex"),
    version: str = "2026.12.30.3",
    allow_existing_words: bool = False,
) -> dict[str, Any]:
    meta_raw, existing_units = read_pack_raw()
    existing_words = pack_words(existing_units)
    existing_slang_words = {
        str(item.get("headword") or "").strip().lower()
        for unit in existing_units
        for item in unit.get("lexicon_items", [])
        if item.get("pos") == "slang"
    }
    max_order = max(int(u.get("order_idx", 0)) for u in existing_units)
    next_order = max_order + 1

    added: dict[str, dict[str, Any]] = {}
    for source in sources:
        src_cands = [c for c in candidates if c.get("bucket", c["source"]) == source]
        got = collect_results(source, src_cands, work_dir)
        for w, item in got.items():
            if w in added:
                continue
            if w in existing_words and not (allow_existing_words and w not in existing_slang_words):
                continue
            if w in existing_slang_words:
                continue
            added[w] = item
    print(f"new valid items to merge: {len(added)}", flush=True)

    ranks_payload = json.loads(RANKS_PATH.read_text(encoding="utf-8"))

    # Group new items by source+level, keeping original candidate order.
    groups: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for c in candidates:
        it = added.get(c["word"])
        if it is None:
            continue
        groups.setdefault((c["source"], c["cefr_level"]), []).append(it)

    new_units_raw: list[dict[str, Any]] = []
    for (source, level) in sorted(groups.keys(), key=lambda x: (sources.index(x[0]) if x[0] in sources else 99, x[1])):
        items = groups[(source, level)]
        for idx in range(0, len(items), per_unit):
            chunk = items[idx : idx + per_unit]
            unit = make_unit(next_order, source, level, chunk)
            PackUnit.model_validate(unit)  # validate early; raises on schema problems
            new_units_raw.append(unit)
            next_order += 1

    all_units = existing_units + new_units_raw
    recompute_global_ranks(all_units, ranks_payload)
    units_obj = [PackUnit.model_validate(u) for u in all_units]
    meta = dict(meta_raw)
    total_items = sum(len(u["lexicon_items"]) for u in all_units)
    meta["counts"] = {"units": len(all_units), "items": total_items}
    meta["content_pack_version"] = version
    meta["generated_at_utc"] = _now()
    meta_obj = PackMeta.model_validate(meta)
    counts = validate_pack(meta_obj, units_obj)
    dump_content_pack(meta_obj, units_obj, PACK_PATH)

    # Write generated unit source files for reproducibility; update ranks and meta.json.
    for unit in new_units_raw:
        fname = f"vol_{unit['order_idx']:03d}_{unit['slug']}.json"
        (UNITS_DIR / fname).write_text(json.dumps(unit, ensure_ascii=False, indent=2), encoding="utf-8")
    meta_src = json.loads(META_PATH.read_text(encoding="utf-8"))
    meta_src["content_pack_version"] = version
    meta_src["counts"] = {"units": len(all_units), "items": total_items}
    META_PATH.write_text(json.dumps(meta_src, ensure_ascii=False, indent=2), encoding="utf-8")

    report = auto_seed_content(db_path=DB_PATH, pack_path=PACK_PATH)
    return {"counts": counts, "added_items": len(added), "new_units": len(new_units_raw), "seed": report.as_dict() if hasattr(report, "as_dict") else str(report)}


def main() -> None:
    parser = argparse.ArgumentParser(description="Volume import: NGSL + NGSL-S + SUBTLEX -> LLM enrichment -> content_pack + SQLite")
    parser.add_argument("--work-dir", type=Path, default=WORK_DIR)
    parser.add_argument("--batch-size", type=int, default=10)
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--subtlex-new", type=int, default=1800)
    parser.add_argument("--per-unit", type=int, default=200)
    parser.add_argument("--merge-only", action="store_true")
    parser.add_argument("--dry", action="store_true")
    parser.add_argument("--phrases-only", action="store_true")
    parser.add_argument("--slang-only", action="store_true")
    parser.add_argument("--version", default="")
    args = parser.parse_args()

    if args.slang_only:
        sources = ("slang",)
        candidates = load_slang_candidates()
    elif args.phrases_only:
        sources = ("phrasal", "collocation")
        candidates = load_phrase_candidates()
    else:
        sources = ("ngsl", "ngsl_s", "subtlex")
        candidates = load_candidates(subtlex_new=args.subtlex_new)
    counts = {}
    for src in sources:
        counts[src] = sum(1 for c in candidates if c.get("bucket", c["source"]) == src)
    print("candidates:", counts, "total:", len(candidates), flush=True)
    if args.dry:
        return
    if not args.merge_only:
        results: list[dict[str, Any]] = []

        async def runner() -> None:
            for src in sources:
                src_cands = [c for c in candidates if c.get("bucket", c["source"]) == src]
                res = await run_source(src, src_cands, args.work_dir, args.batch_size, args.concurrency)
                results.append(res)
                print(json.dumps(res, ensure_ascii=False), flush=True)
        asyncio.run(runner())
        failed = [r for r in results if int(r.get("errors", 0)) > 0]
        if failed:
            print("Enrichment incomplete; merge skipped. Re-run to resume pending batches.", file=sys.stderr)
            raise SystemExit(1)
    if args.merge_only:
        gc = {src: sum(1 for c in candidates if c.get("bucket", c["source"]) == src) for src in sources}
        print("merge-only candidates:", gc, flush=True)
    version = args.version or _next_version()
    report = merge_into_pack(
        candidates,
        args.work_dir,
        per_unit=args.per_unit,
        sources=sources,
        version=version,
        allow_existing_words=False,
    )
    print(json.dumps(report, ensure_ascii=False, indent=1), flush=True)


if __name__ == "__main__":
    main()
