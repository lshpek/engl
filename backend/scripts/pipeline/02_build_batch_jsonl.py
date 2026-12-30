from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Any

import httpx

ROOT_BACKEND = Path(__file__).resolve().parents[2]
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))

from app.core.config import Settings, get_settings
from app.services.ai_router import reasoning_effort_for

SYSTEM_LEXICON_PROMPT = (
    "You are an English lexicon builder for Russian speakers. Return JSON: "
    '{"items": [{"word": "...", "pos": "...", "cefr_level": "A1..C2", "source": "...", '
    '"unit_slug": "...", "chunk_en": "...", "chunk_ru": "...", "ipa": "/.../", '
    '"cloze_sentence_en": "... ___ ...", "cloze_target": "...", '
    '"sentence_ru": "...", "usage_tip_ru": "..."}]}. '
    "Every cloze_sentence_en MUST contain '___'."
)

SYSTEM_UNIT_PROMPT = (
    "Create a short i+1 story and sparring prompt seed as JSON: "
    '{"slug": "...", "title": "...", "cefr_level": "...", "order_idx": 4, '
    '"source": "...", "story_text": "...", "sparring_prompt_seed": "..."}.'
)


def _chunk_items(items: list[dict[str, Any]], batch_size: int) -> list[list[dict[str, Any]]]:
    return [items[i : i + batch_size] for i in range(0, len(items), batch_size)]


def build_jsonl_files(
    normalized: dict[str, Any],
    out_dir: Path,
    *,
    batch_size: int = 10,
    limit: int | None = None,
    cfg: Settings | None = None,
) -> tuple[Path, Path]:
    s = cfg or get_settings()
    out_dir.mkdir(parents=True, exist_ok=True)
    items = list(normalized.get("items", []))
    if limit is not None and limit > 0:
        items = items[:limit]
    allowed_slugs = {str(i.get("unit_slug")) for i in items if i.get("unit_slug")}
    units = [u for u in normalized.get("units", []) if not limit or str(u.get("slug")) in allowed_slugs]

    lex_path = out_dir / "lexicon_requests.jsonl"
    unit_path = out_dir / "unit_requests.jsonl"

    with lex_path.open("w", encoding="utf-8") as fh:
        for idx, batch in enumerate(_chunk_items(items, batch_size)):
            rec = {
                "custom_id": f"lex_{idx:05d}",
                "model": s.model_batch_lexicon,
                "messages": [
                    {"role": "system", "content": SYSTEM_LEXICON_PROMPT},
                    {"role": "user", "content": json.dumps(batch, ensure_ascii=False)},
                ],
            }
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    with unit_path.open("w", encoding="utf-8") as fh:
        for unit in units:
            rec = {
                "custom_id": f"unit_{unit['slug']}",
                "model": s.model_batch_units,
                "messages": [
                    {"role": "system", "content": SYSTEM_UNIT_PROMPT},
                    {"role": "user", "content": json.dumps(unit, ensure_ascii=False)},
                ],
            }
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")

    return lex_path, unit_path


def _load_checkpoint_sync(ckpt_path: Path) -> set[str]:
    if not ckpt_path.exists():
        return set()
    return {line.strip() for line in ckpt_path.read_text(encoding="utf-8").splitlines() if line.strip()}


def _read_records_sync(requests_jsonl: Path) -> list[dict[str, Any]]:
    if not requests_jsonl.exists():
        return []
    return [json.loads(line) for line in requests_jsonl.read_text(encoding="utf-8").splitlines() if line.strip()]


def _append_line_sync(path: Path, line: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as fh:
        fh.write(line + "\n")


async def _call_anymodel(
    client: httpx.AsyncClient,
    cfg: Settings,
    record: dict[str, Any],
    max_retries: int,
    retry_base_sec: float,
) -> dict[str, Any]:
    url = f"{cfg.openai_compat_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {cfg.openai_compat_api_key}",
        "Content-Type": "application/json",
    }
    body = {
        "model": record["model"],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": record["messages"],
    }
    effort = reasoning_effort_for(record["model"], cfg)
    if effort:
        body["reasoning_effort"] = effort
    last_err = "unknown"
    for attempt in range(max_retries + 1):
        try:
            resp = await client.post(url, headers=headers, json=body)
            if resp.status_code == 429 or resp.status_code >= 500:
                last_err = f"HTTP {resp.status_code}"
                if retry_base_sec > 0:
                    await asyncio.sleep(retry_base_sec * (2**attempt))
                continue
            resp.raise_for_status()
            data = resp.json()
            content = str(data["choices"][0]["message"]["content"])
            return {"custom_id": record["custom_id"], "content": content, "ok": True}
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            last_err = f"{type(exc).__name__}: {exc}"
            if retry_base_sec > 0:
                await asyncio.sleep(retry_base_sec * (2**attempt))
    return {"custom_id": record["custom_id"], "error": last_err, "ok": False}


async def run_direct_anymodel(
    requests_jsonl: Path,
    out_jsonl: Path,
    ckpt_path: Path,
    *,
    concurrency: int = 6,
    max_retries: int = 2,
    retry_base_sec: float = 0.5,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
    sem: asyncio.Semaphore | None = None,
) -> tuple[int, int]:
    s = cfg or get_settings()
    if not s.openai_compat_api_key:
        raise RuntimeError("OPENAI_COMPAT_API_KEY is required for --direct-anymodel")

    done_ids = await asyncio.to_thread(_load_checkpoint_sync, ckpt_path)
    records = await asyncio.to_thread(_read_records_sync, requests_jsonl)
    pending = [r for r in records if r["custom_id"] not in done_ids]
    if not pending:
        return 0, 0

    shared_sem = sem or asyncio.Semaphore(max(1, min(concurrency, 10)))
    file_lock = asyncio.Lock()
    ok_count = 0
    err_count = 0

    async def execute_with(active_client: httpx.AsyncClient) -> None:
        nonlocal ok_count, err_count

        async def worker(rec: dict[str, Any]) -> None:
            nonlocal ok_count, err_count
            async with shared_sem:
                res = await _call_anymodel(active_client, s, rec, max_retries, retry_base_sec)
            async with file_lock:
                await asyncio.to_thread(_append_line_sync, out_jsonl, json.dumps(res, ensure_ascii=False))
                if res.get("ok"):
                    await asyncio.to_thread(_append_line_sync, ckpt_path, rec["custom_id"])
                    ok_count += 1
                else:
                    err_count += 1

        await asyncio.gather(*(worker(rec) for rec in pending))

    if client is not None:
        await execute_with(client)
    else:
        async with httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=5.0)) as owned:
            await execute_with(owned)
    return ok_count, err_count


async def run_direct_anymodel_bundle(
    lex_req: Path,
    unit_req: Path,
    out_dir: Path,
    *,
    concurrency: int = 6,
    max_retries: int = 2,
    retry_base_sec: float = 0.5,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> dict[str, tuple[int, int]]:
    shared_sem = asyncio.Semaphore(max(1, min(concurrency, 10)))
    common = dict(concurrency=concurrency, max_retries=max_retries, retry_base_sec=retry_base_sec, cfg=cfg, client=client, sem=shared_sem)
    lex_res, unit_res = await asyncio.gather(
        run_direct_anymodel(lex_req, out_dir / "lexicon_out.jsonl", out_dir / "lexicon.ckpt", **common),
        run_direct_anymodel(unit_req, out_dir / "unit_out.jsonl", out_dir / "units.ckpt", **common),
    )
    return {"lexicon": lex_res, "units": unit_res}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build batch JSONL or run direct AnyModel generation.")
    parser.add_argument("--normalized", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, required=True)
    parser.add_argument("--batch-size", type=int, default=10)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--direct-anymodel", action="store_true")
    parser.add_argument("--concurrency", type=int, default=6)
    parser.add_argument("--max-retries", type=int, default=2)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    normalized = json.loads(args.normalized.read_text(encoding="utf-8"))
    lex_req, unit_req = build_jsonl_files(
        normalized, args.out_dir, batch_size=args.batch_size, limit=args.limit
    )
    print(f"Prepared JSONL: {lex_req}, {unit_req}")
    if args.direct_anymodel:
        report = asyncio.run(run_direct_anymodel_bundle(
            lex_req, unit_req, args.out_dir, concurrency=args.concurrency, max_retries=args.max_retries
        ))
        print(f"Direct AnyModel done: lexicon={report['lexicon']}, units={report['units']}")


if __name__ == "__main__":
    main()
