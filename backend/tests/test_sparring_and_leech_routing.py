from __future__ import annotations

from types import SimpleNamespace
import httpx
import pytest
from fastapi import HTTPException

from app.core.config import Settings
from app.services.leech_service import apply_leech_recovery, rewrite_leech_card
from app.services.sparring_llm import generate_sparring_turn


def _cfg() -> Settings:
    return Settings(
        openai_compat_base_url="https://anymodel.test/v1",
        openai_compat_api_key="test-key",
        model_sparring="gemini-3.8-flash",
        model_sparring_fallback="claude-haiku-5.5",
        model_leech="claude-haiku-5.5",
    )


@pytest.mark.asyncio
async def test_sparring_returns_503_when_router_fails() -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": "down"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(HTTPException) as exc:
            await generate_sparring_turn(
                "sys", [{"role": "user", "content": "hello"}], cfg=_cfg(), client=client
            )
    assert exc.value.status_code == 503
    assert exc.value.detail["retryable"] is True


@pytest.mark.asyncio
async def test_leech_uses_template_fallback_and_unsuspends() -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        return httpx.Response(429, json={"error": "limit"})

    card = SimpleNamespace(is_suspended=True)
    item = SimpleNamespace(
        cloze_sentence_en="old",
        cloze_target="old",
        sentence_ru="old",
        usage_tip_ru="old",
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        rewrite, used_fallback = await rewrite_leech_card(
            "take off", "take off", "взлетать", cfg=_cfg(), client=client
        )
    assert used_fallback is True
    assert "___" in rewrite.cloze_sentence_en
    apply_leech_recovery(card, item, rewrite)
    assert card.is_suspended is False
    assert "___" in item.cloze_sentence_en
