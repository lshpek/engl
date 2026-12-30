from __future__ import annotations

import asyncio
import hashlib
import json
import re
import sys
import time
from pathlib import Path
from typing import Any

import httpx

PIPE_DIR = Path(__file__).resolve().parent
ROOT_BACKEND = PIPE_DIR.parents[1]
if str(ROOT_BACKEND) not in sys.path:
    sys.path.insert(0, str(ROOT_BACKEND))

from app.core.config import get_settings  # noqa: E402
from scripts.pipeline.volume_sources import norm_word  # noqa: E402

SYSTEM_PROMPT = (
    "You are an English lexicon builder for Russian speakers. Enrich EACH input item and return ONLY JSON: "
    '{"items": [{"word": "...", "pos": "noun|verb|adjective|adverb|phrase|preposition|pronoun|conjunction|determiner|article|numeral|modal|other", '
    '"cefr_level": "A0..C2", "source": "...", "unit_slug": "...", "chunk_en": "...", "chunk_ru": "...", '
    '"ipa": "/.../", "cloze_sentence_en": "... ___ ...", "cloze_target": "...", "sentence_ru": "...", "usage_tip_ru": "..."}]}. '
    "Rules: exactly one output item per input item, in the same order, keep the given lowercase word unchanged; "
    "use the CEFR level from the input; chunk_en is a natural short collocation/phrase with the word; chunk_ru is its Russian translation; "
    "ipa is the IPA transcription in slashes; cloze_sentence_en is a natural 5-12 word English sentence containing EXACTLY ONE ___ replacing the target word/chunk; "
    "cloze_target is the word/chunk that fills the blank; sentence_ru is the Russian translation of the cloze sentence; "
    "usage_tip_ru is one short Russian tip about usage. No markdown, no extra text."
)


def _norm_blank(text: str) -> str:
    return re.sub(r"_{2,}", "___", str(text or "").strip())


def _valid_cloze(sentence: str) -> bool:
    return sentence.count("___") == 1


def sanitize_item(raw: dict[str, Any], cand: dict[str, Any]) -> dict[str, Any] | None:
    word = cand["word"]
    src = cand["source"]
    level = cand["cefr_level"]
    chunk_en = re.sub(r"\s+", " ", str(raw.get("chunk_en") or "").strip())[:255]
    chunk_ru = re.sub(r"\s+", " ", str(raw.get("chunk_ru") or "").strip())[:255]
    ipa = re.sub(r"\s+", " ", str(raw.get("ipa") or "").strip())[:120]
    sentence_ru = re.sub(r"\s+", " ", str(raw.get("sentence_ru") or "").strip())
    usage = re.sub(r"\s+", " ", str(raw.get("usage_tip_ru") or "").strip())
    if not chunk_en or not chunk_ru or not sentence_ru:
        return None
    if not ipa:
        ipa = f"/{word}/"
    if not usage:
        usage = f"Частотное слово ({src.upper()}, уровень {level})."
    cloze = _norm_blank(raw.get("cloze_sentence_en") or "")
    if not cloze:
        return None
    if cloze.count("___") != 1:
        if "___" not in cloze and re.search(r"(?i)\b" + re.escape(word) + r"\b", cloze):
            cloze = re.sub(r"(?i)\b" + re.escape(word) + r"\b", "___", cloze, count=1)
        if not _valid_cloze(cloze):
            return None
    target = re.sub(r"\s+", " ", str(raw.get("cloze_target") or word).strip())[:120] or word
    pos = str(raw.get("pos") or raw.get("POS") or "word").strip().lower()
    if not pos or len(pos) > 32 or not re.fullmatch(r"[a-z_ -]+", pos):
        pos = "word"
    if src == "phrasal":
        pos = "phrasal_verb"
    elif src == "collocation":
        pos = "phrase"
    if cand.get("bucket") == "slang" or src == "slang":
        pos = "slang"
    slot = chunk_en[:255] if chunk_en else word
    return {
        "headword": word,
        "pos": pos,
        "cefr_level": level,
        "freq_rank": int(cand["freq_rank"]),
        "ipa": ipa,
        "chunk_en": chunk_en,
        "chunk_ru": chunk_ru,
        "cloze_sentence_en": cloze,
        "cloze_target": target,
        "sentence_ru": sentence_ru,
        "usage_tip_ru": usage,
        "source": src,
        "register": "slang" if pos == "slang" else ("spoken" if src == "ngsl_s" else "neutral"),
        "slot_pattern": slot,
        "situation_tags": [src],
        "contrasts": [chunk_en[:120] or word],
        "source_layers": [src],
    }


async def _request_batch(
    client: httpx.AsyncClient,
    cfg: Any,
    model: str,
    batch: list[dict[str, Any]],
    cid: str,
    max_retries: int = 5,
) -> list[dict[str, Any]]:
    payload_items = [
        {
            "word": c["word"],
            "pos": c["pos"],
            "cefr_level": c["cefr_level"],
            "source": c["source"],
            "unit_slug": c["unit_slug"],
            **({"meaning_hint": c["meaning_hint"]} if c.get("meaning_hint") else {}),
            **({"example_hint": c["example_hint"]} if c.get("example_hint") else {}),
        }
        for c in batch
    ]
    body: dict[str, Any] = {
        "model": model,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps({"items": payload_items}, ensure_ascii=False)},
        ],
    }
    effort = getattr(cfg, "ai_reasoning_effort", "") or ""
    if effort:
        body["reasoning_effort"] = effort
    url = cfg.openai_compat_base_url.rstrip("/") + "/chat/completions"
    headers = {"Authorization": f"Bearer {cfg.openai_compat_api_key}", "Content-Type": "application/json"}
    last_err = "unknown"
    for attempt in range(max_retries + 1):
        try:
            resp = await client.post(url, headers=headers, json=body)
            if resp.status_code == 429 or resp.status_code >= 500:
                last_err = f"HTTP {resp.status_code}"
                await asyncio.sleep(min(30.0, 2.0 * (2**attempt)))
                continue
            resp.raise_for_status()
            data = resp.json()
            choice = data["choices"][0]
            content = str(choice["message"].get("content") or "")
            obj = json.loads(content)
            items = obj.get("items")
            if not isinstance(items, list) or not items:
                raise ValueError("empty items")
            return items
        except Exception as exc:  # noqa: BLE001
            last_err = f"{type(exc).__name__}: {str(exc)[:160]}"
            await asyncio.sleep(min(30.0, 1.5 * (2**attempt)))
    raise RuntimeError(f"{cid}: {last_err}")


async def run_source(source: str, candidates: list[dict[str, Any]], work_dir: Path, batch_size: int, concurrency: int) -> dict[str, Any]:
    work_dir.mkdir(parents=True, exist_ok=True)
    sdir = work_dir / source
    sdir.mkdir(parents=True, exist_ok=True)
    out_path = sdir / "out.jsonl"
    done_path = sdir / "done.txt"
    batches: list[tuple[str, list[dict[str, Any]]]] = []
    for idx in range(0, len(candidates), batch_size):
        chunk = candidates[idx : idx + batch_size]
        fingerprint = "|".join(str(c["word"]) for c in chunk).encode("utf-8")
        content_hash = hashlib.sha1(fingerprint).hexdigest()[:10]
        batches.append((f"{source}_{idx // batch_size:05d}_{content_hash}", chunk))
    done: set[str] = set()
    if done_path.exists():
        done = {line.strip() for line in done_path.read_text(encoding="utf-8").splitlines() if line.strip()}
    pending = [(cid, b) for cid, b in batches if cid not in done]
    print(f"[{source}] candidates={len(candidates)} batches={len(batches)} pending={len(pending)}", flush=True)
    if not pending:
        return {"source": source, "done": len(done), "errors": 0}
    cfg = get_settings()
    model = cfg.model_batch_lexicon
    sem = asyncio.Semaphore(max(1, min(concurrency, 24)))
    lock = asyncio.Lock()
    ok = 0
    err = 0
    started = time.time()
    timeout = httpx.Timeout(180.0, connect=15.0)

    async with httpx.AsyncClient(timeout=timeout) as client:
        async def worker(cid: str, batch: list[dict[str, Any]]) -> None:
            nonlocal ok, err
            async with sem:
                try:
                    items = await _request_batch(client, cfg, model, batch, cid)
                    async with lock:
                        with out_path.open("a", encoding="utf-8") as fh:
                            fh.write(json.dumps({"id": cid, "items": items}, ensure_ascii=False) + "\n")
                        with done_path.open("a", encoding="utf-8") as fh:
                            fh.write(cid + "\n")
                        ok += 1
                        if ok % 10 == 0:
                            rate = ok / max(0.001, time.time() - started)
                            print(f"[{source}] ok={ok}/{len(pending)} errors={err} rate={rate:.2f} batch/s elapsed={int(time.time()-started)}s", flush=True)
                except Exception as exc:  # noqa: BLE001
                    async with lock:
                        err += 1
                        print(f"[{source}] FAIL {cid}: {str(exc)[:160]}", flush=True)

        await asyncio.gather(*(worker(cid, batch) for cid, batch in pending))
    return {"source": source, "ok": ok, "errors": err, "pending": len(pending), "elapsed_s": round(time.time() - started, 1)}


def collect_results(source: str, candidates: list[dict[str, Any]], work_dir: Path) -> dict[str, dict[str, Any]]:
    by_word = {c["word"]: c for c in candidates}
    out_path = work_dir / source / "out.jsonl"
    got: dict[str, dict[str, Any]] = {}
    if not out_path.exists():
        return got
    seen_batches: set[str] = set()
    for line in out_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        try:
            rec = json.loads(line)
        except json.JSONDecodeError:
            continue
        if rec.get("id") in seen_batches:
            continue
        seen_batches.add(rec.get("id"))
        for raw in rec.get("items", []):
            if not isinstance(raw, dict):
                continue
            w = norm_word(raw.get("word"))
            cand = by_word.get(w)
            if cand is None or w in got:
                continue
            item = sanitize_item(raw, cand)
            if item is not None:
                got[w] = item
    return got


def make_unit(order_idx: int, source: str, level: str, items: list[dict[str, Any]]) -> dict[str, Any]:
    is_slang = all(it.get("pos") == "slang" for it in items)
    prefix = "slang" if is_slang else source.replace("_", "-")
    label = "Slang US" if is_slang else source.upper()
    slug = f"{prefix}-{level.lower()}-vol-{order_idx:03d}"
    return {
        "type": "unit",
        "order_idx": order_idx,
        "cefr_level": level,
        "slug": slug,
        "title": f"{label} {level} · Volume {order_idx}",
        "grammar_topic": f"{label} vocabulary · {level}",
        "grammar_micro_note": "Отработка высокочастотной лексики в коротких контекстах и повторение по FSRS.",
        "story_text": "Practice these high-frequency English words in short, clear everyday sentences. Read each example aloud and notice how the target word works in context.",
        "story_translation": "Отработайте эти частотные английские слова в коротких и понятных предложениях. Читайте примеры вслух и обращайте внимание на употребление целевого слова в контексте.",
        "sparring_prompt_seed": {
            "scenario_title": "Vocabulary in everyday speech",
            "ai_role": "friendly English coach",
            "user_goal_ru": "Составь короткие предложения с новыми словами и обсуди их.",
            "opening_line_en": "Let's practice a few new words together.",
            "opening_line_ru": "Давай потренируем несколько новых слов вместе.",
            "forbidden_grammar": [],
            "max_words_per_sentence": 12,
        },
        "lexicon_items": items,
    }
