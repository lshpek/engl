from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, update

from app.main import app
from app.models import FSRSCard
from app.core.database import get_db
from tests.test_quiz_flow import _make_client


@pytest.mark.asyncio
async def test_start_study_reviews_due_first_then_enrolls_selected_material() -> None:
    client, factory, engine = await _make_client()
    try:
        first = (await client.post(
            "/api/v1/fsrs/start-study",
            json={"unit_type": "word", "cefr_level": "A1", "limit": 3},
        )).json()
        assert first["mode"] == "review"
        assert first["due_in_scope"] == 6
        assert first["enrolled_new"] == 0

        async with factory() as session:
            await session.execute(
                update(FSRSCard).values(due=datetime.now(timezone.utc) + timedelta(days=2))
            )
            await session.commit()

        started = (await client.post(
            "/api/v1/fsrs/start-study",
            json={"unit_type": "word", "cefr_level": "A1", "limit": 3},
        )).json()
        assert started["mode"] == "new"
        assert started["enrolled_new"] == 3
        assert started["due_in_scope"] == 0

        quiz = (await client.get(
            "/api/v1/fsrs/quiz?limit=30&unit_type=word&cefr=A1"
        )).json()
        assert len(quiz["questions"]) == 3
        assert all(q["cefr_level"] == "A1" for q in quiz["questions"])

        again = (await client.post(
            "/api/v1/fsrs/start-study",
            json={"unit_type": "word", "cefr_level": "A1", "limit": 3},
        )).json()
        assert again["mode"] == "review"
        assert again["due_in_scope"] == 3
        assert again["enrolled_new"] == 0
    finally:
        app.dependency_overrides.clear()
        await client.aclose()
        await engine.dispose()


@pytest.mark.asyncio
async def test_start_study_does_not_add_new_while_other_due_cards_wait() -> None:
    client, factory, engine = await _make_client()
    try:
        async with factory() as session:
            cards = (await session.execute(select(FSRSCard).order_by(FSRSCard.id))).scalars().all()
            keep = cards[0]
            for card in cards[1:]:
                card.due = datetime.now(timezone.utc) + timedelta(days=2)
            keep.due = datetime.now(timezone.utc) - timedelta(minutes=1)
            await session.commit()
            due_card_id = keep.id

        started = (await client.post(
            "/api/v1/fsrs/start-study",
            json={"unit_type": "phrase", "cefr_level": "A1", "limit": 5},
        )).json()
        assert started["mode"] == "review"
        assert started["enrolled_new"] == 0
        assert started["due_in_scope"] >= 1

        async with factory() as session:
            card = await session.get(FSRSCard, due_card_id)
            assert card is not None
            card.due = datetime.now(timezone.utc) + timedelta(days=2)
            await session.commit()
        started_phrase = (await client.post(
            "/api/v1/fsrs/start-study",
            json={"unit_type": "phrase", "cefr_level": "A1", "limit": 5},
        )).json()
        assert started_phrase["mode"] in {"new", "empty"}
    finally:
        app.dependency_overrides.clear()
        await client.aclose()
        await engine.dispose()
