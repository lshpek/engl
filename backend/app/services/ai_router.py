from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from dataclasses import dataclass
from typing import Any, Literal, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.core.config import Settings, get_settings

logger = logging.getLogger("bringl.ai")
T = TypeVar("T", bound=BaseModel)
TaskName = Literal["sparring", "leech", "debrief", "batch_lexicon", "batch_units"]

_FENCE_RE = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL | re.IGNORECASE)
_RATE_LIMIT_BACKOFF_SEC = 0.35

# Approximate USD per 1M tokens, converted from PlusVibeAPI RUB prices at ~80 RUB/USD.
# Used only for internal cost telemetry; the provider's balance is the source of truth.
_EST_PRICE_PER_1M: dict[str, tuple[float, float]] = {
    "deepseek-v4-flash-0731:free": (0.0, 0.0),
    "anthropic/claude-haiku-5.5": (0.04, 0.16),
    "claude-haiku-5.5": (0.04, 0.16),
    "gpt-6-luna": (0.007, 0.037),
    "gpt-6.2-sol": (0.05, 0.21),
    "google/gemini-3.8-flash": (0.19, 0.91),
    "gemini-3.8-flash": (0.19, 0.91),
    "google/gemini-3.1-flash-lite": (0.25, 1.45),
    "gemini-3.1-flash-lite": (0.25, 1.45),
}

_shared_client: httpx.AsyncClient | None = None


class AIRouterError(RuntimeError):
    """Raised when primary and fallback AI providers both fail."""

    def __init__(self, message: str, retryable: bool = True) -> None:
        super().__init__(message)
        self.retryable = retryable


@dataclass(frozen=True)
class AIMeta:
    task: str
    model: str
    latency_ms: int
    input_tokens: int
    output_tokens: int
    est_cost_usd: float
    fallback_used: bool
    ok: bool


def get_http_client(cfg: Settings | None = None) -> httpx.AsyncClient:
    global _shared_client
    if _shared_client is None or _shared_client.is_closed:
        s = cfg or get_settings()
        timeout = httpx.Timeout(s.ai_request_timeout_sec, connect=s.ai_connect_timeout_sec)
        _shared_client = httpx.AsyncClient(timeout=timeout)
    return _shared_client


async def close_http_client() -> None:
    """Gracefully close the shared httpx.AsyncClient during FastAPI lifespan shutdown."""
    global _shared_client
    if _shared_client is not None:
        client = _shared_client
        _shared_client = None
        if not client.is_closed:
            await client.aclose()


def strip_markdown_fences(raw: str) -> str:
    text = raw.strip()
    match = _FENCE_RE.match(text)
    return match.group(1).strip() if match else text


def _estimate_cost_usd(model: str, in_tok: int, out_tok: int) -> float:
    in_rate, out_rate = _EST_PRICE_PER_1M.get(model, (0.10, 0.40))
    return round((in_tok * in_rate + out_tok * out_rate) / 1_000_000, 6)


def _log_event(meta: AIMeta, error: str | None = None) -> None:
    payload: dict[str, Any] = {
        "task": meta.task, "model": meta.model, "latency_ms": meta.latency_ms,
        "input_tokens": meta.input_tokens, "output_tokens": meta.output_tokens,
        "est_cost_usd": meta.est_cost_usd, "fallback_used": meta.fallback_used, "ok": meta.ok,
    }
    if error:
        payload["error"] = error
    logger.info(json.dumps(payload, ensure_ascii=False))


def _resolve_models(task: TaskName, cfg: Settings) -> list[str]:
    fallback = cfg.model_sparring_fallback
    if task == "sparring":
        models = [cfg.model_sparring, fallback]
    elif task in ("leech", "debrief"):
        models = [cfg.model_leech, fallback]
    elif task == "batch_lexicon":
        models = [cfg.model_batch_lexicon, fallback]
    else:
        models = [cfg.model_batch_units, fallback]
    seen: list[str] = []
    for m in models:
        if m and m not in seen:
            seen.append(m)
    return seen


def reasoning_effort_for(model: str, cfg: Settings) -> str | None:
    """Return an explicit reasoning effort only for configured models."""
    effort = (cfg.ai_reasoning_effort or "").strip()
    if not effort:
        return None
    models = {
        item.strip()
        for item in (cfg.ai_reasoning_effort_models or "").split(",")
        if item.strip()
    }
    return effort if model in models else None


def _build_schema_prompt(system_prompt: str, schema_cls: type[BaseModel]) -> str:
    compact = json.dumps(schema_cls.model_json_schema(), ensure_ascii=False)
    return (
        f"{system_prompt}\n\n"
        "Respond ONLY with a valid JSON object matching this schema (no markdown):\n"
        f"{compact}"
    )


async def _call_openai_compat(
    client: httpx.AsyncClient,
    cfg: Settings,
    model: str,
    system_prompt: str,
    messages: list[dict[str, str]],
    temperature: float,
    max_tokens: int,
) -> tuple[str, int, int]:
    url = f"{cfg.openai_compat_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {cfg.openai_compat_api_key}",
        "Content-Type": "application/json",
    }
    body: dict[str, Any] = {
        "model": model,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "system", "content": system_prompt}, *messages],
    }
    effort = reasoning_effort_for(model, cfg)
    if effort:
        body["reasoning_effort"] = effort
    resp = await client.post(url, headers=headers, json=body)
    if resp.status_code == 429 or resp.status_code >= 500:
        raise httpx.HTTPStatusError(
            f"Upstream HTTP {resp.status_code}", request=resp.request, response=resp
        )
    resp.raise_for_status()
    data = resp.json()
    choices = data.get("choices") or []
    if not choices:
        raise ValueError("Empty choices in LLM response")
    content = str(choices[0].get("message", {}).get("content", ""))
    usage = data.get("usage") or {}
    in_tok = int(usage.get("prompt_tokens", 0) or 0)
    out_tok = int(usage.get("completion_tokens", 0) or 0)
    return content, in_tok, out_tok


async def complete_json(
    task: TaskName,
    system_prompt: str,
    messages: list[dict[str, str]],
    schema_cls: type[T],
    *,
    temperature: float = 0.4,
    max_tokens: int = 512,
    rate_limit_backoff_sec: float = _RATE_LIMIT_BACKOFF_SEC,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> tuple[T, AIMeta]:
    s = cfg or get_settings()
    if not s.openai_compat_api_key:
        raise AIRouterError("OPENAI_COMPAT_API_KEY is not configured", retryable=False)

    http = client or get_http_client(s)
    full_system = _build_schema_prompt(system_prompt, schema_cls)
    models = _resolve_models(task, s)
    last_error = "No models configured"

    for idx, model in enumerate(models):
        is_fallback = idx > 0
        attempt_msgs = list(messages)
        attempt_temp = temperature
        retried_429 = False

        for attempt in range(2):
            t0 = time.perf_counter()
            in_tok = 0
            out_tok = 0
            try:
                raw, in_tok, out_tok = await _call_openai_compat(
                    http, s, model, full_system, attempt_msgs, attempt_temp, max_tokens
                )
                parsed = schema_cls.model_validate_json(strip_markdown_fences(raw))
                latency_ms = int((time.perf_counter() - t0) * 1000)
                meta = AIMeta(
                    task, model, latency_ms, in_tok, out_tok,
                    _estimate_cost_usd(model, in_tok, out_tok), is_fallback, True,
                )
                _log_event(meta)
                return parsed, meta
            except (ValidationError, json.JSONDecodeError) as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                latency_ms = int((time.perf_counter() - t0) * 1000)
                _log_event(
                    AIMeta(task, model, latency_ms, in_tok, out_tok, 0.0, is_fallback, False),
                    error=last_error[:240],
                )
                if attempt == 0:
                    attempt_temp = 0.1
                    attempt_msgs = [
                        *messages,
                        {
                            "role": "user",
                            "content": f"Fix JSON to match schema. Validation error: {last_error[:300]}",
                        },
                    ]
                    continue
                break
            except httpx.HTTPStatusError as exc:
                status_code = exc.response.status_code if exc.response is not None else 0
                last_error = f"HTTPStatusError: {exc}"
                latency_ms = int((time.perf_counter() - t0) * 1000)
                _log_event(
                    AIMeta(task, model, latency_ms, in_tok, out_tok, 0.0, is_fallback, False),
                    error=last_error[:240],
                )
                if status_code == 429 and not retried_429 and attempt == 0:
                    retried_429 = True
                    if rate_limit_backoff_sec > 0:
                        await asyncio.sleep(rate_limit_backoff_sec)
                    continue
                break
            except (httpx.TimeoutException, httpx.RequestError, ValueError) as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                latency_ms = int((time.perf_counter() - t0) * 1000)
                _log_event(
                    AIMeta(task, model, latency_ms, in_tok, out_tok, 0.0, is_fallback, False),
                    error=last_error[:240],
                )
                break

    raise AIRouterError(f"All AI models failed for task '{task}': {last_error}", retryable=True)
