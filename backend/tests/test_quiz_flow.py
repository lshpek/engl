from __future__ import annotations

import importlib
from pathlib import Path
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, apply_sqlite_pragmas, get_db
from app.main import app
from app.models import FSRSCard, FSRSReviewLog, LexiconItem
from app.services.quiz_service import _choose_kind, normalize_answer

seed_mod = importlib.import_module("scripts.pipeline.05_seed_db")
seed_bundle_into_db = seed_mod.seed_bundle_into_db


async def _make_client() -> tuple[AsyncClient, async_sessionmaker[AsyncSession], object]:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    event.listen(engine.sync_engine, "connect", apply_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with factory() as seed_session:
        await seed_bundle_into_db(seed_session, Path("data/pipeline/starter_a1.json"), None)

    async def override_get_db():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
    return client, factory, engine


def test_answer_normalization_is_forgiving_but_not_empty() -> None:
    assert normalize_answer("  It   is COLD! ") == "it is cold"
    assert normalize_answer("don’t") == "don't"
    assert normalize_answer("  Мне, пожалуйста! ") == "мне пожалуйста"
    assert normalize_answer("") == ""
    assert normalize_answer("___") == ""


def test_quiz_kind_ladder_respects_cefr_and_maturity() -> None:
    def card(level: str, state: int, stability: float | None) -> SimpleNamespace:
        return SimpleNamespace(cefr_level=level, state=state, stability=stability)

    a1 = {_choose_kind(card("A1", 2, 30.0), i) for i in range(6)}
    assert a1 <= {"choice_meaning", "choice_translation"}

    a2_new = {_choose_kind(card("A2", 1, None), i) for i in range(6)}
    assert a2_new <= {"choice_meaning", "choice_translation"}

    a2_ready = {_choose_kind(card("A2", 2, 10.0), i) for i in range(6)}
    assert "choice_context" in a2_ready
    assert "typing_context" in a2_ready

    b1 = {_choose_kind(card("B1", 1, 2.0), i) for i in range(6)}
    assert "choice_context" in b1
    assert "typing_context" in b1

    b2 = {_choose_kind(card("B2", 2, 30.0), i) for i in range(6)}
    assert "typing_context" in b2


@pytest.mark.asyncio
async def test_quiz_requires_recall_and_requeues_a_missed_card() -> None:
    client, factory, engine = await _make_client()
    try:
        quest = (await client.get("/api/v1/quest/today")).json()
        assert quest["due_cards_count"] == 6

        quiz_res = await client.get("/api/v1/fsrs/quiz?limit=20")
        assert quiz_res.status_code == 200
        quiz = quiz_res.json()
        assert quiz["total_due"] == 6
        assert len(quiz["questions"]) == 6
        for question in quiz["questions"]:
            assert question["card_id"] > 0
            assert question["prompt"]
            assert question["kind"] in {"choice_meaning", "choice_translation"}
            if question["kind"] == "typing_context":
                assert question["options"] == []
            else:
                assert len(question["options"]) >= 2
            assert question["is_retry"] is False
            assert question["audio_path"] is None
            assert question["audio_text"] == ""

        first = next(question for question in quiz["questions"] if question["kind"] == "choice_meaning")
        wrong = (await client.post(
            "/api/v1/fsrs/quiz/answer",
            json={
                "card_id": first["card_id"],
                "kind": first["kind"],
                "answer": "__not_the_answer__",
                "review_duration_ms": 900,
                "is_retry": False,
            },
        )).json()
        assert wrong["correct"] is False
        assert wrong["correct_answer"]
        assert wrong["retry_question"] is not None
        retry = wrong["retry_question"]
        assert retry["is_retry"] is True
        assert retry["kind"] == "choice_meaning"
        assert retry["card_id"] == first["card_id"]
        assert wrong["review"]["remaining_due"] <= 5

        fixed = (await client.post(
            "/api/v1/fsrs/quiz/answer",
            json={
                "card_id": retry["card_id"],
                "kind": retry["kind"],
                "answer": wrong["correct_answer"].upper(),
                "review_duration_ms": 700,
                "is_retry": True,
            },
        )).json()
        assert fixed["correct"] is True
        assert fixed["retry_question"] is None
        assert fixed["review"]["new_state"] >= 0

        async with factory() as check_session:
            logs = (await check_session.execute(
                select(FSRSReviewLog).order_by(FSRSReviewLog.id)
            )).scalars().all()
            assert [log.rating for log in logs] == [1, 3]
        assert quest["fsrs_done"] is False
    finally:
        app.dependency_overrides.clear()
        await client.aclose()
        await engine.dispose()


@pytest.mark.asyncio
async def test_translation_miss_returns_context_retry_and_mini_mode_caps_five() -> None:
    client, _factory, engine = await _make_client()
    try:
        await client.get("/api/v1/quest/today")
        mini = (await client.post("/api/v1/quest/mini-mode")).json()
        assert mini["is_mini_mode"] is True

        quiz = (await client.get("/api/v1/fsrs/quiz?limit=20")).json()
        assert len(quiz["questions"]) == 5
        translation = next(
            question for question in quiz["questions"] if question["kind"] == "choice_translation"
        )
        assert translation["audio_text"] == ""
        wrong = (await client.post(
            "/api/v1/fsrs/quiz/answer",
            json={
                "card_id": translation["card_id"],
                "kind": translation["kind"],
                "answer": "__wrong_translation__",
                "review_duration_ms": 500,
                "is_retry": False,
            },
        )).json()
        assert wrong["correct"] is False
        assert wrong["correct_answer"]
        assert wrong["retry_question"]["kind"] == "choice_meaning"
        assert wrong["retry_question"]["is_retry"] is True
    finally:
        app.dependency_overrides.clear()
        await client.aclose()
        await engine.dispose()


@pytest.mark.asyncio
async def test_mature_card_gets_typed_context_question() -> None:
    client, factory, engine = await _make_client()
    try:
        await client.get("/api/v1/quest/today")
        async with factory() as session:
            card = (await session.execute(
                select(FSRSCard).order_by(FSRSCard.id)
            )).scalars().first()
            assert card is not None
            card.state = 2
            card.stability = 30.0
            card.difficulty = 5.0
            lex = await session.get(LexiconItem, card.lexicon_item_id)
            assert lex is not None
            lex.cefr_level = "B2"
            await session.commit()
            target_id = card.id

        quiz = (await client.get("/api/v1/fsrs/quiz?limit=20")).json()
        typing = [q for q in quiz["questions"] if q["kind"] == "typing_context"]
        assert typing
        typed = typing[0]
        assert typed["options"] == []
        assert typed["prompt_ru"]
        assert typed["card_id"] != 0

        answer = (await client.post(
            "/api/v1/fsrs/quiz/answer",
            json={
                "card_id": typed["card_id"],
                "kind": typed["kind"],
                "answer": "definitely wrong",
                "review_duration_ms": 1200,
                "is_retry": False,
            },
        )).json()
        assert answer["correct"] is False
        assert answer["retry_question"]["kind"] == "choice_context"
        assert answer["retry_question"]["is_retry"] is True
        assert target_id > 0

        typed_fixed = (await client.post(
            "/api/v1/fsrs/quiz/answer",
            json={
                "card_id": typed["card_id"],
                "kind": typed["kind"],
                "answer": "  " + answer["correct_answer"].lower() + "! ",
                "review_duration_ms": 900,
                "is_retry": True,
            },
        )).json()
        assert typed_fixed["correct"] is True

        second = (await client.post(
            "/api/v1/fsrs/quiz/answer",
            json={
                "card_id": typed["card_id"],
                "kind": typed["kind"],
                "answer": "still wrong",
                "review_duration_ms": 800,
                "is_retry": True,
            },
        )).json()
        assert second["correct"] is False
        assert second["retry_question"] is None
    finally:
        app.dependency_overrides.clear()
        await client.aclose()
        await engine.dispose()
