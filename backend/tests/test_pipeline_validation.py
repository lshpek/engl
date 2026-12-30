from __future__ import annotations

import importlib.util
import json
import sqlite3
from pathlib import Path
import httpx
import pytest

from app.core.config import Settings

PIPE_DIR = Path(__file__).resolve().parents[1] / "scripts" / "pipeline"


def _load_mod(filename: str, module_name: str):
    spec = importlib.util.spec_from_file_location(module_name, PIPE_DIR / filename)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_normalize_dedup_and_start_order_idx() -> None:
    mod = _load_mod("01_normalize_lexicon.py", "pipe_01")
    rows = [
        {"word": "Take", "pos": "v", "cefr_level": "A1"},
        {"word": "take", "pos": "verb", "cefr_level": "A1"},
        {"word": "make", "pos": "verb", "cefr_level": "A1"},
    ]
    items, units, skipped = mod.normalize_lexicon_rows(rows, source="ngsl", unit_size=2, start_order_idx=4)
    assert len(items) == 2 and skipped == 1 and units[0]["order_idx"] == 4


def test_parse_batch_results_routes_invalid_to_rejected(tmp_path: Path) -> None:
    mod = _load_mod("03_parse_batch_results.py", "pipe_03")
    lex_out = tmp_path / "lexicon_out.jsonl"
    rej_out = tmp_path / "rejected.jsonl"
    valid_rec = {
        "items": [
            {
                "word": "take", "pos": "verb", "cefr_level": "A1", "source": "ngsl",
                "unit_slug": "ngsl_a1_unit_004", "chunk_en": "take a break",
                "chunk_ru": "сделать перерыв", "cloze_sentence_en": "Let us ___ now.",
                "cloze_target": "take a break", "sentence_ru": "Давай сделаем перерыв сейчас.",
            },
            {
                "word": "bad", "pos": "adj", "cefr_level": "A1", "source": "ngsl",
                "unit_slug": "ngsl_a1_unit_004", "chunk_en": "bad idea",
                "chunk_ru": "плохая идея", "cloze_sentence_en": "No blank here.",
                "cloze_target": "bad idea", "sentence_ru": "Здесь нет пропуска.",
            },
        ]
    }
    lex_out.write_text(json.dumps({"content": json.dumps(valid_rec)}) + "\n", encoding="utf-8")
    bundle, rejected_count = mod.parse_batch_results(lex_out, None, rej_out)
    assert len(bundle.items) == 1 and rejected_count == 1


@pytest.mark.asyncio
async def test_direct_anymodel_runs_units_ckpt_and_retries_429(tmp_path: Path) -> None:
    mod = _load_mod("02_build_batch_jsonl.py", "pipe_02")
    normalized = {
        "units": [{"order_idx": 4, "slug": "ngsl_a1_unit_004", "title": "Unit 4", "cefr_level": "A1", "source": "ngsl"}],
        "items": [{"word": "take", "pos": "verb", "cefr_level": "A1", "source": "ngsl", "unit_slug": "ngsl_a1_unit_004"}],
    }
    attempts: dict[str, int] = {}

    def handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content)
        model = body["model"]
        attempts[model] = attempts.get(model, 0) + 1
        if model == "gpt-6-luna" and attempts[model] == 1:
            return httpx.Response(429, json={"error": "rate limit"})
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    cfg = Settings(
        openai_compat_base_url="https://anymodel.test/v1",
        openai_compat_api_key="test-key",
        model_batch_lexicon="gpt-6-luna",
        model_batch_units="gemini-3.1-flash-lite",
    )
    lex_req, unit_req = mod.build_jsonl_files(normalized, tmp_path, batch_size=5, cfg=cfg)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        report = await mod.run_direct_anymodel_bundle(
            lex_req, unit_req, tmp_path, concurrency=4, max_retries=2, retry_base_sec=0.0, cfg=cfg, client=client
        )
        rerun = await mod.run_direct_anymodel_bundle(
            lex_req, unit_req, tmp_path, concurrency=4, max_retries=2, retry_base_sec=0.0, cfg=cfg, client=client
        )

    assert report == {"lexicon": (1, 0), "units": (1, 0)}
    assert rerun == {"lexicon": (0, 0), "units": (0, 0)}
    assert attempts["gpt-6-luna"] == 2
    assert (tmp_path / "units.ckpt").exists()


def test_seed_db_checks_schema_and_supports_unit_id_fk(tmp_path: Path) -> None:
    mod = _load_mod("05_seed_db.py", "pipe_05")

    bad_db = tmp_path / "bad.db"
    conn = sqlite3.connect(str(bad_db))
    conn.execute("CREATE TABLE units (id INTEGER PRIMARY KEY, order_idx INTEGER, slug TEXT)")
    conn.commit()
    conn.close()
    with pytest.raises(ValueError, match="Schema mismatch"):
        mod.seed_bundle_into_sqlite(bad_db, {"units": [], "items": []})

    fk_db = tmp_path / "fk.db"
    conn = sqlite3.connect(str(fk_db))
    conn.execute("CREATE TABLE units (id INTEGER PRIMARY KEY, order_idx INTEGER UNIQUE, slug TEXT UNIQUE, title TEXT, cefr_level TEXT)")
    conn.execute(
        "CREATE TABLE lexicon_items (id INTEGER PRIMARY KEY, unit_id INTEGER REFERENCES units(id), word TEXT, pos TEXT, "
        "cefr_level TEXT, chunk_en TEXT, chunk_ru TEXT, cloze_sentence_en TEXT, cloze_target TEXT, sentence_ru TEXT)"
    )
    conn.commit()
    conn.close()

    bundle = {
        "units": [{"order_idx": 4, "slug": "u4", "title": "U4", "cefr_level": "A1"}],
        "items": [{
            "unit_slug": "u4", "word": "take", "pos": "verb", "cefr_level": "A1",
            "chunk_en": "take a break", "chunk_ru": "перерыв",
            "cloze_sentence_en": "Let us ___.", "cloze_target": "take a break", "sentence_ru": "Сделаем перерыв.",
        }],
    }
    r1 = mod.seed_bundle_into_sqlite(fk_db, bundle)
    r2 = mod.seed_bundle_into_sqlite(fk_db, bundle)
    assert r1["link_mode"] == "unit_id" and r1["items_inserted"] == 1
    assert r2["items_inserted"] == 0
