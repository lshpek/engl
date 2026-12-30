from __future__ import annotations

import logging
from pathlib import Path
import httpx
import pytest
from fastapi import HTTPException

from app.core.config import Settings
from app.services import tts_cache


def _cfg(tmp_path: Path, **overrides: object) -> Settings:
    defaults: dict[str, object] = {
        "media_dir": tmp_path,
        "openai_compat_base_url": "https://anymodel.test/v1",
        "openai_compat_api_key": "test-key",
        "tts_primary": "edge",
        "tts_fallback_model": "tts-1",
        "tts_fallback_voice": "alloy",
    }
    defaults.update(overrides)
    return Settings(**defaults)


@pytest.mark.asyncio
async def test_tts_cache_hit_skips_synthesis(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    cfg = _cfg(tmp_path)
    audio_path, ts_path = tts_cache._prepare_cache_paths(tmp_path, "ava", "hello world")
    audio_path.write_bytes(b"FAKE_MP3")
    ts_path.write_text('[{"text":"hello","offset_ms":0,"duration_ms":100}]', encoding="utf-8")

    async def fail_edge(*_args: object, **_kwargs: object) -> list[dict[str, object]]:
        raise AssertionError("Should not invoke Edge TTS on cache hit")

    monkeypatch.setattr(tts_cache, "_synthesize_edge", fail_edge)
    res = await tts_cache.synthesize_cached_tts("hello world", "ava", cfg=cfg)
    assert res.provider == "cache"
    assert res.audio_path == audio_path
    assert len(res.timestamps) == 1


@pytest.mark.asyncio
async def test_tts_logs_edge_error_and_falls_back_to_anymodel(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    cfg = _cfg(tmp_path)

    async def broken_edge(*_args: object, **_kwargs: object) -> list[dict[str, object]]:
        raise RuntimeError("edge websocket timeout")

    def handler(req: httpx.Request) -> httpx.Response:
        assert str(req.url).endswith("/audio/speech")
        return httpx.Response(200, content=b"FALLBACK_MP3_BYTES")

    monkeypatch.setattr(tts_cache, "_synthesize_edge", broken_edge)
    caplog.set_level(logging.WARNING, logger="bringl.tts")
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        res = await tts_cache.synthesize_cached_tts("good morning", "ava", cfg=cfg, client=client)

    assert res.provider == "openai_compat"
    assert res.timestamps == []
    assert res.audio_path.read_bytes() == b"FALLBACK_MP3_BYTES"
    assert any("tts_edge_failed" in rec.message for rec in caplog.records)


@pytest.mark.asyncio
async def test_tts_returns_503_when_both_providers_fail(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    cfg = _cfg(tmp_path)

    async def broken_edge(*_args: object, **_kwargs: object) -> list[dict[str, object]]:
        raise RuntimeError("edge down")

    def handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": "speech down"})

    monkeypatch.setattr(tts_cache, "_synthesize_edge", broken_edge)
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(HTTPException) as exc:
            await tts_cache.synthesize_cached_tts("try again", "emma", cfg=cfg, client=client)
    assert exc.value.status_code == 503
    assert exc.value.detail["retryable"] is True
