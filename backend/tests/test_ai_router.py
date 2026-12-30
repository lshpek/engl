from __future__ import annotations

import json
import logging
import httpx
import pytest
from pydantic import BaseModel

from app.core.config import Settings
from app.services.ai_router import (
    AIRouterError,
    _resolve_models,
    close_http_client,
    complete_json,
    get_http_client,
    reasoning_effort_for,
)


class SampleOut(BaseModel):
    reply_en: str
    score: int


def _make_cfg(**overrides: object) -> Settings:
    defaults: dict[str, object] = {
        "openai_compat_base_url": "https://anymodel.test/v1",
        "openai_compat_api_key": "test-key",
        "model_sparring": "gemini-3.8-flash",
        "model_sparring_fallback": "claude-haiku-5.5",
        "model_leech": "claude-haiku-5.5",
    }
    defaults.update(overrides)
    return Settings(**defaults)


def _ok_resp(content: str, in_tok: int = 10, out_tok: int = 5) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "choices": [{"message": {"content": content}}],
            "usage": {"prompt_tokens": in_tok, "completion_tokens": out_tok},
        },
    )


@pytest.mark.asyncio
async def test_complete_json_clean_and_log(caplog: pytest.LogCaptureFixture) -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        return _ok_resp('{"reply_en": "Hi there", "score": 9}')

    caplog.set_level(logging.INFO, logger="bringl.ai")
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        parsed, meta = await complete_json(
            "sparring", "sys", [{"role": "user", "content": "hi"}], SampleOut, cfg=_make_cfg(), client=client
        )
    assert parsed.reply_en == "Hi there"
    assert meta.fallback_used is False
    assert meta.ok is True
    log_obj = json.loads(caplog.records[-1].message)
    assert log_obj["task"] == "sparring"
    assert log_obj["model"] == "gemini-3.8-flash"


@pytest.mark.asyncio
async def test_complete_json_strips_markdown_fences() -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        return _ok_resp('```json\n{"reply_en": "Good", "score": 7}\n```')

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        parsed, _meta = await complete_json(
            "sparring", "sys", [{"role": "user", "content": "hi"}], SampleOut, cfg=_make_cfg(), client=client
        )
    assert parsed.score == 7


@pytest.mark.asyncio
async def test_complete_json_retries_once_on_validation_error() -> None:
    calls = 0

    def handler(req: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        body = json.loads(req.content)
        if calls == 1:
            return _ok_resp('{"reply_en": "Bad", "score": "not-an-int"}')
        assert body["temperature"] == 0.1
        return _ok_resp('{"reply_en": "Fixed", "score": 8}')

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        parsed, meta = await complete_json(
            "sparring", "sys", [{"role": "user", "content": "hi"}], SampleOut, cfg=_make_cfg(), client=client
        )
    assert calls == 2
    assert parsed.reply_en == "Fixed"
    assert meta.fallback_used is False


@pytest.mark.asyncio
async def test_complete_json_backoff_recovers_on_single_429() -> None:
    calls = 0

    def handler(req: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        if calls == 1:
            return httpx.Response(429, json={"error": "rate limit"})
        return _ok_resp('{"reply_en": "Recovered", "score": 9}')

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        parsed, meta = await complete_json(
            "sparring",
            "sys",
            [{"role": "user", "content": "hi"}],
            SampleOut,
            rate_limit_backoff_sec=0.0,
            cfg=_make_cfg(),
            client=client,
        )
    assert calls == 2
    assert parsed.reply_en == "Recovered"
    assert meta.fallback_used is False


@pytest.mark.asyncio
async def test_complete_json_falls_back_after_repeated_429() -> None:
    seen_models: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content)
        seen_models.append(body["model"])
        if body["model"] == "gemini-3.8-flash":
            return httpx.Response(429, json={"error": "rate limit"})
        return _ok_resp('{"reply_en": "Fallback ok", "score": 10}')

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        parsed, meta = await complete_json(
            "sparring",
            "sys",
            [{"role": "user", "content": "hi"}],
            SampleOut,
            rate_limit_backoff_sec=0.0,
            cfg=_make_cfg(),
            client=client,
        )
    assert seen_models == ["gemini-3.8-flash", "gemini-3.8-flash", "claude-haiku-5.5"]
    assert parsed.reply_en == "Fallback ok"
    assert meta.fallback_used is True


@pytest.mark.asyncio
async def test_complete_json_raises_when_all_fail() -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": "down"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AIRouterError):
            await complete_json(
                "sparring", "sys", [{"role": "user", "content": "hi"}], SampleOut, cfg=_make_cfg(), client=client
            )


@pytest.mark.asyncio
async def test_close_http_client_closes_shared_instance() -> None:
    client = get_http_client(_make_cfg())
    assert not client.is_closed
    await close_http_client()
    assert client.is_closed


def test_default_ai_routes_target_plusvibe_models() -> None:
    cfg = Settings(_env_file=None, openai_compat_api_key="test-key")
    assert cfg.openai_compat_base_url == "https://plusvibeapi.ru/v1"
    expected = ["deepseek-v4-flash-0731:free", "gpt-6-luna"]
    assert _resolve_models("sparring", cfg) == expected
    assert _resolve_models("leech", cfg) == expected
    assert _resolve_models("batch_lexicon", cfg) == expected
    assert _resolve_models("batch_units", cfg) == expected
    assert cfg.stt_model == "whisper-large-v3-turbo"
    assert cfg.tts_fallback_model == "gpt-4o-mini-tts"
    assert reasoning_effort_for("deepseek-v4-flash-0731:free", cfg) == "none"
    assert reasoning_effort_for("gpt-6-luna", cfg) is None


@pytest.mark.asyncio
async def test_complete_json_disables_reasoning_for_free_deepseek() -> None:
    seen: dict[str, object] = {}

    def handler(req: httpx.Request) -> httpx.Response:
        seen.update(json.loads(req.content))
        return _ok_resp('{"reply_en": "Hi teacher", "score": 9}')

    cfg = Settings(_env_file=None, openai_compat_api_key="test-key")
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        await complete_json(
            "sparring",
            "sys",
            [{"role": "user", "content": "hello"}],
            SampleOut,
            cfg=cfg,
            client=client,
        )
    assert seen["model"] == "deepseek-v4-flash-0731:free"
    assert seen["reasoning_effort"] == "none"


@pytest.mark.asyncio
async def test_default_route_falls_back_to_luna_without_reasoning_override() -> None:
    seen: list[dict[str, object]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content)
        seen.append(body)
        if body["model"] == "deepseek-v4-flash-0731:free":
            return httpx.Response(502, json={"error": "upstream down"})
        return _ok_resp('{"reply_en": "Fallback teacher", "score": 9}')

    cfg = Settings(_env_file=None, openai_compat_api_key="test-key")
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        parsed, meta = await complete_json(
            "sparring",
            "sys",
            [{"role": "user", "content": "hello"}],
            SampleOut,
            cfg=cfg,
            client=client,
        )
    assert [body["model"] for body in seen] == ["deepseek-v4-flash-0731:free", "gpt-6-luna"]
    assert seen[0]["reasoning_effort"] == "none"
    assert "reasoning_effort" not in seen[1]
    assert parsed.reply_en == "Fallback teacher"
    assert meta.fallback_used is True
