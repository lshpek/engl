from __future__ import annotations

import json
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import (
    DailyLearningStat, DailyQuest, FSRSCard, FSRSReviewLog, LexiconItem, TutorAttachment,
    TutorMessage, TutorSession, User, UserNote,
)
from app.schemas.tutor import TutorLLMReply
from app.services import tutor_service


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
    monkeypatch: pytest.MonkeyPatch, calls: list, *, reply: str = "Хороший вопрос!"
) -> None:
    async def fake(system_prompt: str, messages: list[dict[str, str]]):
        calls.append((system_prompt, messages))
        return TutorLLMReply(reply=reply), SimpleNamespace(input_tokens=120, output_tokens=30)

    monkeypatch.setattr(tutor_service, "generate_tutor_reply", fake)


def _dt(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    assert parsed.tzinfo is not None
    return parsed.astimezone(timezone.utc)


@pytest.mark.asyncio
async def test_attachment_upload_limits_excerpt_and_binding(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setattr(tutor_service.settings, "media_dir", tmp_path)
    assert tutor_service.MAX_ATTACHMENT_BYTES == 10 * 1024 * 1024
    captured: list = []
    _install_reply(monkeypatch, captured, reply="Вижу вложения.")
    async with _client() as (client, factory):
        raw = ("A" * 4500).encode()
        response = await client.post(
            "/api/v1/tutor/attachments",
            files={"file": ("../../secret.txt", raw, "text/plain; charset=utf-8")},
        )
        assert response.status_code == 200
        text_att = response.json()
        assert text_att["filename"] == "secret.txt" and text_att["kind"] == "file"
        assert text_att["mime"] == "text/plain" and text_att["url"].startswith("/media/tutor/")
        stored = Path(text_att["url"]).name
        assert len(stored) == 36 and stored.endswith(".txt") and ".." not in stored
        assert (tmp_path / "tutor" / stored).read_bytes() == raw
        image = await client.post(
            "/api/v1/tutor/attachments", files={"file": ("photo.png", b"\x89PNG\r\n", "image/png")}
        )
        assert image.status_code == 200 and image.json()["kind"] == "image"
        assert image.json()["url"].endswith(".png") and image.json()["mime"] == "image/png"
        empty = await client.post(
            "/api/v1/tutor/attachments", files={"file": ("empty.txt", b"", "text/plain")}
        )
        assert empty.status_code == 400
        with monkeypatch.context() as small:
            small.setattr(tutor_service, "MAX_ATTACHMENT_BYTES", 8)
            too_big = await client.post(
                "/api/v1/tutor/attachments", files={"file": ("big.txt", b"123456789", "text/plain")}
            )
            assert too_big.status_code == 400
        assert len(list((tmp_path / "tutor").iterdir())) == 2
        async with factory() as db:
            rows = (await db.execute(select(TutorAttachment).order_by(TutorAttachment.id))).scalars().all()
            assert [r.filename for r in rows] == ["secret.txt", "photo.png"]
            assert rows[0].text_excerpt == "A" * 4000 and rows[1].text_excerpt is None
            db.add(User(id=2))
            await db.flush()
            foreign = TutorAttachment(
                user_id=2, filename="foreign.txt", kind="file", mime="text/plain",
                size_bytes=1, url="/media/tutor/foreign.txt",
            )
            db.add(foreign)
            await db.commit()
            foreign_id = foreign.id

        session = (await client.post("/api/v1/tutor/sessions", json={})).json()
        url = f"/api/v1/tutor/sessions/{session['id']}/messages"
        sent = await client.post(
            url, json={"text": "", "attachment_ids": [text_att["id"], image.json()["id"]]}
        )
        assert sent.status_code == 200
        user_msg = sent.json()["user_message"]
        assert user_msg["content"] == "" and [a["filename"] for a in user_msg["attachments"]] == [
            "secret.txt", "photo.png"
        ]
        system_prompt, history = captured[0]
        sent_content = history[-1]["content"]
        assert "secret.txt" in sent_content and "AAAA" in sent_content and "photo.png" in sent_content
        assert "secret.txt" not in system_prompt and "недоверен" in system_prompt
        assert (await client.post(url, json={"text": "again", "attachment_ids": [text_att["id"]]})).status_code == 400
        assert (await client.post(url, json={"text": "   "})).status_code == 400
        assert (await client.post(url, json={"text": "hi", "attachment_ids": [foreign_id]})).status_code == 400
        assert (await client.post(url, json={"text": "hi", "attachment_ids": [99999]})).status_code == 400


@pytest.mark.asyncio
async def test_analytics_upserts_daily_stats_and_feeds_ai_context(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    now = datetime.now(timezone.utc)
    today = now.date()
    yesterday = today - timedelta(days=1)

    def stamp(day, hour: int, aware: bool = True) -> datetime:
        value = datetime(day.year, day.month, day.day, hour, tzinfo=timezone.utc)
        return value if aware else value.replace(tzinfo=None)

    captured: list = []
    _install_reply(monkeypatch, captured, reply="Коротко о твоём прогрессе.")
    async with _client("B1") as (client, factory):
        async with factory() as db:
            lex = LexiconItem(
                unit_id=None, headword="go", pos="verb", cefr_level="B1",
                chunk_en="go home", chunk_ru="идти домой", cloze_sentence_en="I ___ home.",
                cloze_target="go", sentence_ru="Я иду домой.",
            )
            db.add(lex)
            await db.flush()
            card = FSRSCard(user_id=1, lexicon_item_id=lex.id)
            db.add(card)
            await db.flush()
            db.add_all([
                FSRSReviewLog(card_id=card.id, rating=3, review_datetime=stamp(today, 10),
                              review_duration_ms=120000, state_before=0),
                FSRSReviewLog(card_id=card.id, rating=2, review_datetime=stamp(today, 11, False),
                              review_duration_ms=60000, state_before=2),
                FSRSReviewLog(card_id=card.id, rating=4, review_datetime=stamp(yesterday, 12),
                              review_duration_ms=30000, state_before=1),
                FSRSReviewLog(card_id=card.id, rating=4, review_datetime=stamp(today - timedelta(days=5), 12),
                              review_duration_ms=99000, state_before=1),
                DailyQuest(user_id=1, quest_date=today, input_done=True, shadowing_done=True,
                           sparring_done=True, minutes_spent=4),
                UserNote(user_id=1, title="", body="Заметка", created_at=now),
            ])
            session = TutorSession(user_id=1)
            db.add(session)
            await db.flush()
            db.add_all([
                TutorMessage(session_id=session.id, user_id=1, role="user", content="chat",
                             active_ms=30000, created_at=now),
                TutorMessage(session_id=session.id, user_id=1, role="assistant", content="reply",
                             active_ms=999999, created_at=now),
            ])
            await db.commit()

        analytics = await client.get("/api/v1/tutor/analytics?days=3")
        assert analytics.status_code == 200
        data = analytics.json()
        assert [d["date"] for d in data["days"]] == [
            (today - timedelta(days=2)).isoformat(), yesterday.isoformat(), today.isoformat()
        ]
        assert data["today"] == data["days"][-1]
        day = data["today"]
        assert (day["reviews"], day["quiz_correct"], day["accuracy"], day["new_words"]) == (2, 1, 50.0, 1)
        assert day["minutes"] == 7.5 and day["chat_messages"] == 1 and day["notes"] == 1
        assert day["input_done"] is True and day["shadowing_done"] is True and day["sparring_done"] is True
        prev = data["days"][1]
        assert (prev["reviews"], prev["quiz_correct"], prev["accuracy"], prev["new_words"]) == (1, 1, 100.0, 0)
        assert prev["minutes"] == 0.5 and prev["chat_messages"] == 0 and prev["notes"] == 0
        assert data["days"][0]["reviews"] == 0 and data["days"][0]["accuracy"] == 0
        assert data["days"][0]["minutes"] == 0.0 and data["days"][0]["input_done"] is False
        totals = data["totals"]
        assert totals == {
            "reviews": 3, "quiz_correct": 2, "accuracy": 66.7, "new_words": 1, "minutes": 8.0,
            "chat_messages": 1, "notes": 1, "active_days": 2,
        }
        summary = data["summary_ru"]
        assert summary.startswith("Сегодня: повторов 2, верно 1, мин 7,5.")
        assert "За 3 дня:" in summary and "повторов 3" in summary and "активных дней 2" in summary

        async with factory() as db:
            rows = (await db.execute(select(DailyLearningStat).order_by(DailyLearningStat.stat_date))).scalars().all()
            assert len(rows) == 3 and rows[-1].stat_date == today.isoformat()
            assert (rows[-1].reviews, rows[-1].minutes, rows[-1].chat_messages) == (2, 7.5, 1)
            assert rows[-1].input_done is True and rows[-1].shadowing_done is True and rows[-1].sparring_done is True
            details = json.loads(rows[-1].details_json)
            assert details["minutes_sources"] == {
                "fsrs_review_minutes": 3.0, "quest_minutes": 4, "tutor_active_minutes": 0.5
            }
            assert details["chat_messages_counted"] == "user"
            db.add(UserNote(user_id=1, title="", body="Ещё", created_at=now))
            await db.commit()
        again = (await client.get("/api/v1/tutor/analytics?days=3")).json()
        assert again["today"]["notes"] == 2
        async with factory() as db:
            assert (await db.execute(select(func.count(DailyLearningStat.id)))).scalar_one() == 3
            assert len((await db.execute(select(DailyQuest))).scalars().all()) == 1

        session = (await client.post("/api/v1/tutor/sessions", json={})).json()
        sent = await client.post(
            f"/api/v1/tutor/sessions/{session['id']}/messages", json={"text": "Что я изучал?"}
        )
        assert sent.status_code == 200
        prompt = captured[0][0]
        assert "B1" in prompt and "прошлые 7 дней" in prompt
        assert "повторов 2" in prompt and "заметки 2" in prompt and "верно 1" in prompt


@pytest.mark.asyncio
async def test_reminders_daily_once_and_crud() -> None:
    async with _client() as (client, _factory):
        created = await client.post(
            "/api/v1/tutor/reminders",
            json={"text": "Повторять слова", "remind_at": "2026-12-31T10:00:00+03:00", "repeat_rule": "daily"},
        )
        assert created.status_code == 200
        daily = created.json()
        assert daily["text"] == "Повторять слова" and daily["repeat_rule"] == "daily"
        assert daily["active"] is True and daily["last_notified_at"] is None
        assert _dt(daily["remind_at"]) == datetime(2026, 12, 31, 7, 0, tzinfo=timezone.utc)
        once = (await client.post(
            "/api/v1/tutor/reminders", json={"text": "Сделать shadowing", "remind_at": "2026-12-31T12:00:00Z"}
        )).json()
        assert once["repeat_rule"] == "once"
        listed = (await client.get("/api/v1/tutor/reminders")).json()["reminders"]
        assert [r["id"] for r in listed] == [daily["id"], once["id"]]

        notified = await client.patch(f"/api/v1/tutor/reminders/{daily['id']}", json={"notified": True})
        assert notified.status_code == 200
        daily_next = notified.json()
        assert daily_next["active"] is True and daily_next["last_notified_at"] is not None
        assert _dt(daily_next["remind_at"]) == _dt(daily["remind_at"]) + timedelta(days=1)
        notified_once = await client.patch(f"/api/v1/tutor/reminders/{once['id']}", json={"notified": True})
        once_done = notified_once.json()
        assert once_done["active"] is False and once_done["last_notified_at"] is not None
        assert _dt(once_done["remind_at"]) == _dt(once["remind_at"])
        listed = (await client.get("/api/v1/tutor/reminders")).json()["reminders"]
        assert [r["id"] for r in listed] == [daily["id"], once["id"]]
        assert [r["active"] for r in listed] == [True, False]

        edited = await client.patch(
            f"/api/v1/tutor/reminders/{daily['id']}",
            json={"text": "  Новый текст  ", "remind_at": "2027-01-02T00:00:00Z"},
        )
        assert edited.status_code == 200 and edited.json()["text"] == "Новый текст"
        assert _dt(edited.json()["remind_at"]) == datetime(2027, 1, 2, tzinfo=timezone.utc)
        deactivated = await client.patch(
            f"/api/v1/tutor/reminders/{daily['id']}", json={"active": False}
        )
        assert deactivated.json()["active"] is False
        assert (await client.delete(f"/api/v1/tutor/reminders/{daily['id']}")).json() == {"ok": True}
        assert (await client.delete(f"/api/v1/tutor/reminders/{once['id']}")).json() == {"ok": True}
        assert (await client.get("/api/v1/tutor/reminders")).json()["reminders"] == []
        assert (await client.delete(f"/api/v1/tutor/reminders/{daily['id']}")).status_code == 404
