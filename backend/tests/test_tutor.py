from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import TutorMessage, User
from app.schemas.tutor import TutorExplainLLM, TutorLLMReply
from app.services import tutor_service
from app.services.ai_router import AIRouterError


@asynccontextmanager
async def _client(cefr: str = "B1"):
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as session:
        session.add(User(id=1, cefr_level=cefr))
        await session.commit()

    async def override_get_db():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
    try:
        yield client, factory
    finally:
        app.dependency_overrides.clear()
        await client.aclose()
        await engine.dispose()


def _install_reply(
    monkeypatch: pytest.MonkeyPatch,
    calls: list,
    *,
    reply: str = "Хороший вопрос!",
    reminder: dict | None = None,
) -> None:
    async def fake(system_prompt: str, messages: list[dict[str, str]]):
        calls.append((system_prompt, messages))
        return TutorLLMReply(reply=reply, **(reminder or {})), SimpleNamespace(
            input_tokens=120, output_tokens=30
        )

    monkeypatch.setattr(tutor_service, "generate_tutor_reply", fake)


def _install_explain(
    monkeypatch: pytest.MonkeyPatch, calls: list, texts: tuple[str, ...]
) -> None:
    async def fake(system_prompt: str, messages: list[dict[str, str]]):
        calls.append((system_prompt, messages))
        return TutorExplainLLM(explanation=texts[min(len(calls) - 1, len(texts) - 1)]), SimpleNamespace(
            input_tokens=200, output_tokens=90
        )

    monkeypatch.setattr(tutor_service, "generate_tutor_explanation", fake)


def _dt(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    assert parsed.tzinfo is not None
    return parsed.astimezone(timezone.utc)


@pytest.mark.asyncio
async def test_sessions_messages_titles_and_llm_reminder(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: list = []
    reply = "Отличное начало! Исправь went на go."
    _install_reply(
        monkeypatch, captured, reply=reply,
        reminder={"reminder_text": "Повторить Past Simple", "reminder_at": "2099-01-02T09:00:00+03:00",
                  "reminder_repeat": "daily"},
    )
    async with _client("B2") as (client, factory):
        created = await client.post("/api/v1/tutor/sessions", json={})
        assert created.status_code == 200
        session = created.json()
        assert session["title"] == "Новый чат" and session["message_count"] == 0
        assert {"id", "title", "created_at", "updated_at", "message_count"} <= session.keys()
        assert _dt(session["created_at"]) and _dt(session["updated_at"])

        text = "  Помоги разобраться с временами английского языка и Present Perfect, пожалуйста. " * 2 + " "
        sent = await client.post(
            f"/api/v1/tutor/sessions/{session['id']}/messages", json={"text": text, "active_ms": 999999}
        )
        assert sent.status_code == 200
        body = sent.json()
        user_msg, assistant_msg = body["user_message"], body["assistant_message"]
        assert user_msg["content"] == text.strip() and user_msg["active_ms"] == 600000
        assert user_msg["attachments"] == [] and user_msg["explanation"] is None
        assert assistant_msg["role"] == "assistant" and assistant_msg["content"] == reply
        async with factory() as db:
            rows = (await db.execute(select(TutorMessage).order_by(TutorMessage.id))).scalars().all()
            assert [(r.role, r.tokens_in, r.tokens_out) for r in rows] == [("user", 0, 0), ("assistant", 120, 30)]

        compact = " ".join(text.split())
        auto_title = compact if len(compact) <= 60 else compact[:59].rstrip() + "…"
        detail = (await client.get(f"/api/v1/tutor/sessions/{session['id']}")).json()
        assert detail["session"]["title"] == auto_title and detail["session"]["message_count"] == 2
        assert [m["role"] for m in detail["messages"]] == ["user", "assistant"]
        listed = (await client.get("/api/v1/tutor/sessions")).json()["sessions"]
        assert listed[0] == {
            "id": session["id"], "title": auto_title, "preview": reply,
            "updated_at": listed[0]["updated_at"], "message_count": 2,
        }
        system_prompt, history = captured[0]
        assert "B2" in system_prompt and "недоверен" in system_prompt and "Сегодня" in system_prompt
        assert history[-1] == {"role": "user", "content": text.strip()}

        reminders = (await client.get("/api/v1/tutor/reminders")).json()["reminders"]
        assert len(reminders) == 1
        assert reminders[0]["text"] == "Повторить Past Simple" and reminders[0]["repeat_rule"] == "daily"
        assert _dt(reminders[0]["remind_at"]) == datetime(2099, 1, 2, 6, 0, tzinfo=timezone.utc)
        assert reminders[0]["active"] is True and reminders[0]["last_notified_at"] is None

        _install_reply(monkeypatch, captured, reply="Keep going!")
        titled = (await client.post("/api/v1/tutor/sessions", json={"title": "  Моя тема  "})).json()
        assert titled["title"] == "Моя тема"
        await client.post(f"/api/v1/tutor/sessions/{titled['id']}/messages", json={"text": "Hello"})
        ordered = (await client.get("/api/v1/tutor/sessions")).json()["sessions"]
        assert [s["id"] for s in ordered] == [titled["id"], session["id"]]
        assert ordered[0]["title"] == "Моя тема" and ordered[0]["preview"] == "Keep going!"

        patched = await client.patch(f"/api/v1/tutor/sessions/{session['id']}", json={"title": "Новое имя"})
        assert patched.status_code == 200 and patched.json()["title"] == "Новое имя"
        assert patched.json()["message_count"] == 2
        assert (await client.get("/api/v1/tutor/sessions")).json()["sessions"][0]["id"] == session["id"]
        assert (await client.delete(f"/api/v1/tutor/sessions/{titled['id']}")).json() == {"ok": True}
        assert (await client.get(f"/api/v1/tutor/sessions/{titled['id']}")).status_code == 404
        assert (await client.patch("/api/v1/tutor/sessions/99999", json={"title": "x"})).status_code == 404


@pytest.mark.asyncio
async def test_llm_failure_keeps_user_message(monkeypatch: pytest.MonkeyPatch) -> None:
    async with _client() as (client, factory):
        session = (await client.post("/api/v1/tutor/sessions", json={})).json()

        async def failing(_system_prompt: str, _messages: list[dict[str, str]]):
            raise AIRouterError("provider down")

        monkeypatch.setattr(tutor_service, "generate_tutor_reply", failing)
        response = await client.post(
            f"/api/v1/tutor/sessions/{session['id']}/messages", json={"text": "Не потеряй меня"}
        )
        assert response.status_code == 503
        detail = (await client.get(f"/api/v1/tutor/sessions/{session['id']}")).json()
        assert [(m["role"], m["content"]) for m in detail["messages"]] == [("user", "Не потеряй меня")]
        assert detail["session"]["title"] == "Не потеряй меня"
        async with factory() as db:
            assert (await db.execute(select(func.count(TutorMessage.id)))).scalar_one() == 1

        _install_reply(monkeypatch, [], reply="Теперь получилось.")
        retried = await client.post(
            f"/api/v1/tutor/sessions/{session['id']}/messages", json={"text": "Повтор"}
        )
        assert retried.status_code == 200
        detail = (await client.get(f"/api/v1/tutor/sessions/{session['id']}")).json()
        assert [m["role"] for m in detail["messages"]] == ["user", "user", "assistant"]


@pytest.mark.asyncio
async def test_explanation_cached_and_focus(monkeypatch: pytest.MonkeyPatch) -> None:
    replies: list = []
    _install_reply(monkeypatch, replies, reply="Нужно говорить I went to London.")
    explanations: list = []
    _install_explain(
        monkeypatch, explanations, ("Полное объяснение", "Объяснение с фокусом", "Фокус без полного")
    )
    async with _client() as (client, _factory):
        session = (await client.post("/api/v1/tutor/sessions", json={})).json()
        url = f"/api/v1/tutor/sessions/{session['id']}/messages"
        first = (await client.post(url, json={"text": "I have went to London."})).json()
        assistant_id = first["assistant_message"]["id"]
        user_id = first["user_message"]["id"]
        second = (await client.post(url, json={"text": "Почему?"})).json()
        second_assistant_id = second["assistant_message"]["id"]

        explained = await client.post(f"/api/v1/tutor/messages/{assistant_id}/explain", json={})
        assert explained.status_code == 200 and explained.json()["explanation"] == "Полное объяснение"
        assert len(explanations) == 1
        system_prompt, history = explanations[0]
        assert "B1" in system_prompt and "2–3" in system_prompt and "Частая ошибка" in system_prompt
        assert history[-2] == {"role": "assistant", "content": "Нужно говорить I went to London."}
        assert all("Почему?" not in message["content"] for message in history)
        detail = (await client.get(f"/api/v1/tutor/sessions/{session['id']}")).json()
        assert len(detail["messages"]) == 4
        assert next(m for m in detail["messages"] if m["id"] == assistant_id)["explanation"] == "Полное объяснение"

        cached = await client.post(
            f"/api/v1/tutor/messages/{assistant_id}/explain", json={"scope": "full"}
        )
        assert cached.status_code == 200 and cached.json()["explanation"] == "Полное объяснение"
        assert len(explanations) == 1

        focused = await client.post(
            f"/api/v1/tutor/messages/{assistant_id}/explain",
            json={"scope": "focus", "focus": "Present Perfect vs Past Simple"},
        )
        assert focused.status_code == 200 and focused.json()["explanation"] == "Объяснение с фокусом"
        assert len(explanations) == 2
        assert "Present Perfect vs Past Simple" in explanations[1][1][-1]["content"]
        detail = (await client.get(f"/api/v1/tutor/sessions/{session['id']}")).json()
        assert len(detail["messages"]) == 4
        assert next(m for m in detail["messages"] if m["id"] == assistant_id)["explanation"] == "Полное объяснение"
        focused_only = await client.post(
            f"/api/v1/tutor/messages/{second_assistant_id}/explain",
            json={"scope": "focus", "focus": "Артикли"},
        )
        assert focused_only.status_code == 200
        assert focused_only.json()["explanation"] == "Фокус без полного"
        assert len(explanations) == 3
        detail = (await client.get(f"/api/v1/tutor/sessions/{session['id']}")).json()
        assert next(m for m in detail["messages"] if m["id"] == second_assistant_id)["explanation"] == "Фокус без полного"
        cached_focus = await client.post(f"/api/v1/tutor/messages/{second_assistant_id}/explain", json={})
        assert cached_focus.status_code == 200 and cached_focus.json()["explanation"] == "Фокус без полного"
        assert len(explanations) == 3
        assert (await client.post(
            f"/api/v1/tutor/messages/{assistant_id}/explain", json={"scope": "focus"}
        )).status_code == 400
        assert (await client.post(f"/api/v1/tutor/messages/{user_id}/explain", json={})).status_code == 400
        assert (await client.post("/api/v1/tutor/messages/99999/explain", json={})).status_code == 404
        assert len(explanations) == 3
