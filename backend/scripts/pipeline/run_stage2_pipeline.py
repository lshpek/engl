from __future__ import annotations

import argparse
import asyncio
import csv
import importlib.util
import json
import sys
from pathlib import Path
from typing import Any

ROOT_BACKEND = Path(__file__).resolve().parents[2]
PIPE_DIR = Path(__file__).resolve().parent
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))


def _load_step(filename: str, module_name: str):
    spec = importlib.util.spec_from_file_location(module_name, PIPE_DIR / filename)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load pipeline module: {filename}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def load_existing_pack_headwords(pack_path: Path) -> set[tuple[str, str]]:
    """Read already-embedded (headword, pos) pairs from content_pack.jsonl."""
    seen: set[tuple[str, str]] = set()
    if not pack_path.exists():
        return seen
    with pack_path.open("r", encoding="utf-8") as fh:
        for idx, line in enumerate(fh):
            if idx == 0 or not line.strip():
                continue
            unit = json.loads(line)
            for item in unit.get("lexicon_items", []):
                hw = str(item.get("headword", "")).strip().lower()
                pos = str(item.get("pos", "word")).strip().lower() or "word"
                if hw:
                    seen.add((hw, pos))
    return seen


def filter_new_rows(
    rows: list[dict[str, Any]], existing_keys: set[tuple[str, str]] | set[str]
) -> list[dict[str, Any]]:
    """Keep rows whose headword is not yet in existing_keys (word-level dedupe).

    Raw frequency lists carry a placeholder pos ("word"), so comparing (word, pos)
    would let existing pack items with real pos slip through as duplicates.
    """
    seen: set[str] = set()
    for entry in existing_keys:
        if isinstance(entry, tuple):
            seen.add(str(entry[0]).strip().lower())
        else:
            seen.add(str(entry).strip().lower())
    out: list[dict[str, Any]] = []
    for row in rows:
        word = str(row.get("word") or row.get("lemma") or row.get("headword") or "").strip().lower()
        if not word or word in seen:
            continue
        seen.add(word)
        out.append(row)
    return out


def _read_csv_rows(csv_path: Path) -> list[dict[str, Any]]:
    with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def run_pipeline(
    raw_csv: Path,
    source: str,
    work_dir: Path,
    *,
    pack_path: Path,
    batch_size: int = 10,
    limit: int | None = None,
    start_order_idx: int = 19,
    run_llm: bool = False,
    seed_db: bool = False,
    db_path: Path = ROOT_BACKEND / "data" / "app.db",
    concurrency: int = 6,
) -> dict[str, Any]:
    mod_01 = _load_step("01_normalize_lexicon.py", "pipe_01_stage2")
    mod_02 = _load_step("02_build_batch_jsonl.py", "pipe_02_stage2")
    mod_03 = _load_step("03_parse_batch_results.py", "pipe_03_stage2")
    mod_05 = _load_step("05_seed_db.py", "pipe_05_stage2")

    existing = load_existing_pack_headwords(pack_path)
    raw_rows = filter_new_rows(_read_csv_rows(raw_csv), existing)
    if limit is not None and limit > 0:
        raw_rows = raw_rows[:limit]

    items, units, skipped = mod_01.normalize_lexicon_rows(
        raw_rows,
        source=source,
        default_level="A2",
        unit_size=25,
        start_order_idx=start_order_idx,
    )
    work_dir.mkdir(parents=True, exist_ok=True)
    normalized = {"source": source, "units": units, "items": items, "skipped_duplicates": skipped}
    norm_path = work_dir / f"normalized_{source}.json"
    norm_path.write_text(json.dumps(normalized, ensure_ascii=False, indent=2), encoding="utf-8")

    lex_req, unit_req = mod_02.build_jsonl_files(normalized, work_dir, batch_size=batch_size, limit=limit)
    summary: dict[str, Any] = {
        "source": source,
        "existing_skipped": len(existing),
        "new_items": len(items),
        "new_units": len(units),
        "lex_requests": str(lex_req),
        "unit_requests": str(unit_req),
    }

    if run_llm:
        llm_report = asyncio.run(
            mod_02.run_direct_anymodel_bundle(lex_req, unit_req, work_dir, concurrency=concurrency)
        )
        bundle, rejected = mod_03.parse_batch_results(
            work_dir / "lexicon_out.jsonl",
            work_dir / "unit_out.jsonl",
            work_dir / "rejected.jsonl",
        )
        bundle_path = work_dir / f"bundle_{source}.json"
        bundle_path.write_text(bundle.model_dump_json(indent=2), encoding="utf-8")
        summary.update(
            {
                "llm_report": llm_report,
                "validated_items": len(bundle.items),
                "validated_units": len(bundle.units),
                "rejected": rejected,
                "bundle_path": str(bundle_path),
            }
        )
        if seed_db:
            seed_report = mod_05.seed_bundle_into_sqlite(
                db_path, json.loads(bundle_path.read_text(encoding="utf-8"))
            )
            summary["seed_report"] = seed_report

    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Orchestrate Stage 2 lexicon expansion pipeline.")
    parser.add_argument("--csv", type=Path, required=True)
    parser.add_argument("--source", choices=["ngsl", "ngsl_s", "subtlex", "phrasal", "collocation"], required=True)
    parser.add_argument("--work-dir", type=Path, default=Path("data/pipeline/stage2_out"))
    parser.add_argument("--pack", type=Path, default=ROOT_BACKEND / "app" / "data" / "content_pack.jsonl")
    parser.add_argument("--batch-size", type=int, default=10)
    parser.add_argument("--limit", type=int, default=None, help="Limit new items (e.g. 50 for smoke run).")
    parser.add_argument("--start-order-idx", type=int, default=19)
    parser.add_argument("--concurrency", type=int, default=6)
    parser.add_argument("--run-llm", action="store_true")
    parser.add_argument("--seed-db", action="store_true")
    parser.add_argument("--db", type=Path, default=ROOT_BACKEND / "data" / "app.db")
    args = parser.parse_args()
    res = run_pipeline(
        args.csv,
        args.source,
        args.work_dir,
        pack_path=args.pack,
        batch_size=args.batch_size,
        limit=args.limit,
        start_order_idx=args.start_order_idx,
        run_llm=args.run_llm,
        seed_db=args.seed_db,
        db_path=args.db,
        concurrency=args.concurrency,
    )
    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
