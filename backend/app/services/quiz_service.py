from __future__ import annotations

import random
import re
import unicodedata
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LexiconItem
from app.repositories import fsrs_repo, quest_repo
from app.schemas.fsrs import FSRSQueueCard, FSRSReviewRequest
from app.schemas.quiz import (
    QuizAnswerRequest,
    QuizAnswerResponse,
    QuizKind,
    QuizQuestion,
    QuizSessionResponse,
)
from app.services import fsrs_service

_ANSWER_CLEAN = re.compile(r"\s+")


def normalize_answer(value: str) -> str:
    text = unicodedata.normalize("NFKC", str(value or "")).lower().strip()
    text = text.replace("’", "'").replace("`", "'")
    text = text.replace("_", " ")
    text = re.sub(r"[^\w' ]+", " ", text)
    return _ANSWER_CLEAN.sub(" ", text).strip(" '")


def _choose_kind(card: FSRSQueueCard, index: int) -> QuizKind:
    """CEFR-aware ladder: A1 recognition only; higher levels add context and typing."""
    level = (card.cefr_level or "").upper()
    stability = card.stability or 0.0
    if level == "A1":
        return "choice_meaning" if index % 2 == 0 else "choice_translation"
    if card.state == 0 or (card.state == 1 and stability < 1.0):
        return "choice_meaning" if index % 2 == 0 else "choice_translation"
    if level == "A2":
        if stability < 7.0:
            return "choice_context" if index % 2 == 0 else "choice_meaning"
        return "choice_context" if index % 2 == 0 else "typing_context"
    if card.state == 1:
        return "typing_context" if index % 3 == 0 else "choice_context"
    if stability >= 7.0:
        return "typing_context" if index % 2 == 0 else "choice_translation"
    return "typing_context" if index % 2 == 0 else "choice_context"


async def _distractor_values(
    db: AsyncSession,
    lex: LexiconItem,
    field: str,
    count: int = 3,
) -> list[str]:
    if field == "cloze_target":
        attr = LexiconItem.cloze_target
    elif field == "chunk_ru":
        attr = LexiconItem.chunk_ru
    else:
        attr = LexiconItem.chunk_en
    target_norm = normalize_answer(str(getattr(lex, field) or ""))

    async def load(level_only: bool) -> list[str]:
        stmt = select(attr).where(LexiconItem.id != lex.id, attr.is_not(None), attr != "")
        stmt = stmt.where(LexiconItem.cefr_level == lex.cefr_level)
        if not level_only:
            stmt = stmt.where(LexiconItem.pos == lex.pos)
        rows = (await db.execute(
            stmt.order_by(LexiconItem.freq_rank.asc(), LexiconItem.id.asc()).limit(160)
        )).scalars().all()
        return [str(row).strip() for row in rows if str(row).strip()]

    def unique(values: list[str], current: list[str]) -> list[str]:
        seen = {normalize_answer(v) for v in current}
        out = []
        for value in values:
            norm = normalize_answer(value)
            if not norm or norm == target_norm or norm in seen:
                continue
            seen.add(norm)
            out.append(value)
            if len(out) >= count:
                break
        return out

    values = unique(await load(level_only=False), [])
    if len(values) < count:
        values = unique(await load(level_only=True), values)
    if len(values) < count:
        rows = (await db.execute(
            select(attr).where(LexiconItem.id != lex.id, attr.is_not(None), attr != "")
            .order_by(LexiconItem.freq_rank.asc(), LexiconItem.id.asc()).limit(200)
        )).scalars().all()
        values = unique([str(row).strip() for row in rows if str(row).strip()], values)
    rng = random.Random(f"{lex.id}:{field}:{count}")
    rng.shuffle(values)
    return values[:count]


async def _make_question(
    db: AsyncSession,
    card_id: int,
    lex: LexiconItem,
    kind: QuizKind,
    is_retry: bool,
) -> QuizQuestion:
    if kind == "choice_translation":
        correct = lex.chunk_en
        distractors = await _distractor_values(db, lex, "chunk_en")
        options = [correct, *distractors]
        rng = random.Random(f"{lex.id}:{kind}")
        rng.shuffle(options)
        return QuizQuestion(
            card_id=card_id,
            lexicon_item_id=lex.id,
            kind=kind,
            prompt=lex.chunk_ru,
            options=options,
            hint="Выбери английский вариант",
            cefr_level=lex.cefr_level,
            pos=lex.pos,
            is_retry=is_retry,
        )
    if kind == "choice_meaning":
        correct = lex.chunk_ru
        distractors = await _distractor_values(db, lex, "chunk_ru")
        options = [correct, *distractors]
        rng = random.Random(f"{lex.id}:{kind}")
        rng.shuffle(options)
        return QuizQuestion(
            card_id=card_id,
            lexicon_item_id=lex.id,
            kind=kind,
            prompt=lex.chunk_en,
            options=options,
            hint="Выбери перевод",
            cefr_level=lex.cefr_level,
            pos=lex.pos,
            is_retry=is_retry,
        )
    if kind == "choice_context":
        correct = lex.cloze_target
        distractors = await _distractor_values(db, lex, "cloze_target")
        options = [correct, *distractors]
        rng = random.Random(f"{lex.id}:{kind}")
        rng.shuffle(options)
        return QuizQuestion(
            card_id=card_id,
            lexicon_item_id=lex.id,
            kind=kind,
            prompt=lex.cloze_sentence_en,
            prompt_ru=lex.sentence_ru,
            options=options,
            hint="Выбери слово, которое пропущено",
            cefr_level=lex.cefr_level,
            pos=lex.pos,
            is_retry=is_retry,
        )
    return QuizQuestion(
        card_id=card_id,
        lexicon_item_id=lex.id,
        kind="typing_context",
        prompt=lex.cloze_sentence_en,
        prompt_ru=lex.sentence_ru,
        hint="Впиши пропущенное слово или фразу",
        cefr_level=lex.cefr_level,
        pos=lex.pos,
        is_retry=is_retry,
    )


async def build_quiz(
    db: AsyncSession,
    user_id: int = 1,
    limit: int = 20,
    cefr: str | None = None,
    unit_type: str = "all",
) -> QuizSessionResponse:
    today = datetime.now(timezone.utc).date()
    quest = await quest_repo.get_daily_quest(db, user_id, today)
    if quest is not None and quest.is_mini_mode:
        limit = min(limit, 5)
    queue = await fsrs_service.get_review_queue(
        db, user_id=user_id, limit=limit, cefr=cefr, unit_type=unit_type
    )
    if not queue.cards:
        return QuizSessionResponse(total_due=queue.total_due, questions=[])
    ids = [card.lexicon_item_id for card in queue.cards]
    rows = (await db.execute(select(LexiconItem).where(LexiconItem.id.in_(ids)))).scalars().all()
    lex_by_id = {lex.id: lex for lex in rows}
    questions: list[QuizQuestion] = []
    for index, card in enumerate(queue.cards):
        lex = lex_by_id.get(card.lexicon_item_id)
        if lex is None:
            continue
        questions.append(
            await _make_question(db, card.card_id, lex, _choose_kind(card, index), False)
        )
    return QuizSessionResponse(total_due=queue.total_due, questions=questions)


async def submit_quiz_answer(
    db: AsyncSession,
    payload: QuizAnswerRequest,
    user_id: int = 1,
) -> QuizAnswerResponse:
    card = await fsrs_repo.get_card_by_id(db, user_id, payload.card_id)
    if card is None:
        raise HTTPException(status_code=404, detail="FSRS card not found")
    lex = (await db.execute(select(LexiconItem).where(LexiconItem.id == card.lexicon_item_id))).scalar_one_or_none()
    if lex is None:
        raise HTTPException(status_code=404, detail="Lexicon item not found")

    if payload.kind == "choice_translation":
        expected = lex.chunk_en
    elif payload.kind == "choice_meaning":
        expected = lex.chunk_ru
    else:
        expected = lex.cloze_target
    normalized = normalize_answer(payload.answer)
    correct = bool(normalized) and normalized == normalize_answer(expected)

    fields = {
        "correct_answer": expected,
        "headword": lex.headword,
        "chunk_en": lex.chunk_en,
        "chunk_ru": lex.chunk_ru,
        "sentence_ru": lex.sentence_ru,
        "usage_tip_ru": lex.usage_tip_ru,
        "ipa": lex.ipa,
        "audio_path": lex.audio_path,
    }
    retry = None
    if not correct and not payload.is_retry:
        retry_kind: QuizKind = "choice_meaning" if lex.cefr_level == "A1" else "choice_context"
        retry = await _make_question(db, card.id, lex, retry_kind, True)

    review = await fsrs_service.submit_review(
        db,
        FSRSReviewRequest(
            card_id=card.id,
            rating=3 if correct else 1,
            review_duration_ms=payload.review_duration_ms,
        ),
        user_id=user_id,
    )
    return QuizAnswerResponse(
        correct=correct,
        review=review,
        retry_question=retry,
        **fields,
    )
