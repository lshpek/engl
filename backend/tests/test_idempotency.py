from __future__ import annotations

import asyncio
from pathlib import Path
import pytest
from starlette.requests import Request

from app.services.idempotency import IdempotencyStore, extract_idempotency_key


def _req(headers: dict[str, str]) -> Request:
    raw = [(k.lower().encode("latin-1"), v.encode("latin-1")) for k, v in headers.items()]
    return Request({"type": "http", "headers": raw})


@pytest.mark.asyncio
async def test_idempotency_store_deduplicates_evicts_and_expires() -> None:
    store = IdempotencyStore(max_size=2, ttl_sec=0.05)
    await store.set("k1", {"ok": True, "card_id": 1})
    await store.set("k2", {"ok": True, "card_id": 2})
    assert await store.get("k1") == {"ok": True, "card_id": 1}
    await store.set("k3", {"ok": True, "card_id": 3})
    assert await store.get("k2") is None
    await asyncio.sleep(0.08)
    assert await store.get("k3") is None


@pytest.mark.asyncio
async def test_idempotency_store_persists_across_restart(tmp_path: Path) -> None:
    db_file = tmp_path / "idem.db"
    first = IdempotencyStore(max_size=10, ttl_sec=60.0, db_path=db_file)
    await first.set("uuid-abc", {"ok": True, "review_id": 42})

    restarted = IdempotencyStore(max_size=10, ttl_sec=60.0, db_path=db_file)
    assert await restarted.get("uuid-abc") == {"ok": True, "review_id": 42}
    await restarted.clear()
    assert await restarted.get("uuid-abc") is None


def test_extract_idempotency_key_prefers_header() -> None:
    assert extract_idempotency_key(_req({"X-Idempotency-Key": "hdr-123"}), "body-456") == "hdr-123"
    assert extract_idempotency_key(_req({}), "body-456") == "body-456"
    assert extract_idempotency_key(_req({}), None) is None
