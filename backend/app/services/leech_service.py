from __future__ import annotations

from typing import Any

import httpx
from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.models import FSRSCard, LexiconItem
from app.services.ai_router import AIRouterError, complete_json


class LeechRewriteSchema(BaseModel):
    cloze_sentence_en: str
    cloze_target: str
    sentence_ru: str
    usage_tip_ru: str


def _fallback_rewrite(word: str, chunk_en: str, chunk_ru: str) -> LeechRewriteSchema:
    target = chunk_en.strip() or word.strip()
    return LeechRewriteSchema(
        cloze_sentence_en=f"I try to use ___ every day.",
        cloze_target=target,
        sentence_ru=f"Я стараюсь использовать «{chunk_ru or target}» каждый день.",
        usage_tip_ru=f"Свяжи «{target}» с одной простой личной ситуацией и проговори вслух 2 раза.",
    )


async def rewrite_leech_card(
    word: str,
    chunk_en: str,
    chunk_ru: str,
    current_sentence_en: str = "",
    *,
    cfg: Settings | None = None,
    client: httpx.AsyncClient | None = None,
) -> tuple[LeechRewriteSchema, bool]:
    """Rewrite a leech card via AI router with safe template fallback.

    Returns (rewrite_payload, used_fallback).
    """
    system_prompt = (
        "You are an expert English tutor for Russian speakers. "
        "Rewrite a hard vocabulary card into a simpler, memorable example. "
        "cloze_sentence_en MUST contain the exact placeholder '___'."
    )
    user_msg = (
        f"Word: {word}\n"
        f"Chunk EN: {chunk_en}\n"
        f"Chunk RU: {chunk_ru}\n"
        f"Previous example: {current_sentence_en}\n"
        "Create a clearer A1-A2 example and a concise Russian mnemonic tip."
    )
    try:
        parsed, _meta = await complete_json(
            task="leech",
            system_prompt=system_prompt,
            messages=[{"role": "user", "content": user_msg}],
            schema_cls=LeechRewriteSchema,
            temperature=0.5,
            max_tokens=280,
            cfg=cfg or get_settings(),
            client=client,
        )
        if "___" not in parsed.cloze_sentence_en:
            return _fallback_rewrite(word, chunk_en, chunk_ru), True
        return parsed, False
    except AIRouterError:
        return _fallback_rewrite(word, chunk_en, chunk_ru), True


def apply_leech_recovery(card: object, item: object, rewrite: LeechRewriteSchema) -> None:
    """Apply rewrite to ORM objects and unsuspend the card safely."""
    if "___" in rewrite.cloze_sentence_en:
        setattr(item, "cloze_sentence_en", rewrite.cloze_sentence_en)
    if rewrite.cloze_target.strip():
        setattr(item, "cloze_target", rewrite.cloze_target.strip())
    if rewrite.sentence_ru.strip():
        setattr(item, "sentence_ru", rewrite.sentence_ru.strip())
    if rewrite.usage_tip_ru.strip():
        setattr(item, "usage_tip_ru", rewrite.usage_tip_ru.strip())
    setattr(card, "is_suspended", False)


async def rewrite_leech_example(
    db: AsyncSession,
    lexicon_item_id: int,
) -> dict[str, Any]:
    """Regenerate a clearer example for a leech and return it to practice."""
    res = await db.execute(select(LexiconItem).where(LexiconItem.id == lexicon_item_id))
    lex = res.scalar_one_or_none()
    if lex is None:
        raise HTTPException(status_code=404, detail="Lexicon item not found")

    rewrite, used_fallback = await rewrite_leech_card(
        lex.headword,
        lex.chunk_en,
        lex.chunk_ru,
        lex.cloze_sentence_en,
    )
    cards_res = await db.execute(select(FSRSCard).where(FSRSCard.lexicon_item_id == lex.id))
    cards = list(cards_res.scalars().all())
    for card in cards:
        apply_leech_recovery(card, lex, rewrite)
    await db.commit()

    detail = (
        "Готово: у слова новая подсказка, которая поможет его запомнить."
        if used_fallback
        else "Готово: у слова новый пример и подсказка."
    )
    return {
        "lexicon_item_id": lex.id,
        "cloze_sentence_en": lex.cloze_sentence_en,
        "usage_tip_ru": lex.usage_tip_ru,
        "detail": detail,
    }
