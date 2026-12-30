"""Async ORM seeding used by the API/test bootstrap.

The low-level SQLite importer lives in ``05_seed_db.py``.
This module restores the async ``seed_bundle_into_db(session, bundle_path,
manifest_path)`` contract expected by the integration tests and local tooling.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FSRSCard, LexiconItem, Unit, User
from scripts.pipeline.schemas import ContentBundle


async def ensure_default_user(session: AsyncSession) -> User:
    res = await session.execute(select(User).where(User.id == 1))
    user = res.scalar_one_or_none()
    if user is None:
        user = User(id=1, cefr_level="A1", daily_new_limit=8, desired_retention=0.90)
        session.add(user)
        await session.flush()
    return user


async def seed_bundle_into_db(
    session: AsyncSession,
    bundle_path: Path,
    manifest_path: Path | None = None,
) -> dict[str, int]:
    """Idempotently upsert a ContentBundle through the async ORM session.

    Returns ``units``, ``lexicon_items`` (upserted counts) and
    ``initial_cards`` (newly created FSRS cards for the first unit).
    """
    bundle = ContentBundle.model_validate_json(bundle_path.read_text(encoding="utf-8"))
    manifest: dict[str, Any] = {}
    if manifest_path and manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    user = await ensure_default_user(session)
    units_upserted = 0
    items_upserted = 0
    cards_created = 0

    for u_data in bundle.units:
        story_meta = manifest.get(f"unit:{u_data.slug}:story", {})
        res = await session.execute(select(Unit).where(Unit.slug == u_data.slug))
        unit = res.scalar_one_or_none()

        if unit is None:
            unit = Unit(
                order_idx=u_data.order_idx,
                cefr_level=u_data.cefr_level,
                slug=u_data.slug,
                title=u_data.title,
                grammar_topic=u_data.grammar_topic,
                grammar_micro_note=u_data.grammar_micro_note,
                story_text=u_data.story_text,
                story_translation=u_data.story_translation,
                story_audio_path=story_meta.get("audio_path"),
                story_timestamps_json=story_meta.get("timestamps") or None,
                sparring_prompt_seed=u_data.sparring_prompt_seed.model_dump(),
            )
            session.add(unit)
            await session.flush()
        else:
            unit.title = u_data.title
            unit.grammar_topic = u_data.grammar_topic
            unit.grammar_micro_note = u_data.grammar_micro_note
            unit.story_text = u_data.story_text
            unit.story_translation = u_data.story_translation
            unit.sparring_prompt_seed = u_data.sparring_prompt_seed.model_dump()
            if story_meta.get("audio_path"):
                unit.story_audio_path = story_meta["audio_path"]
                unit.story_timestamps_json = story_meta.get("timestamps") or None
        units_upserted += 1

        for l_data in u_data.lexicon_items:
            lex_key = f"lex:{u_data.slug}:{l_data.headword}:{l_data.chunk_en}"
            lex_meta = manifest.get(lex_key, {})

            l_res = await session.execute(
                select(LexiconItem).where(
                    LexiconItem.unit_id == unit.id,
                    LexiconItem.headword == l_data.headword,
                    LexiconItem.chunk_en == l_data.chunk_en,
                )
            )
            lex = l_res.scalar_one_or_none()
            if lex is None:
                lex = LexiconItem(
                    unit_id=unit.id,
                    headword=l_data.headword,
                    pos=l_data.pos,
                    cefr_level=l_data.cefr_level,
                    freq_rank=l_data.freq_rank,
                    ipa=l_data.ipa,
                    chunk_en=l_data.chunk_en,
                    chunk_ru=l_data.chunk_ru,
                    cloze_sentence_en=l_data.cloze_sentence_en,
                    cloze_target=l_data.cloze_target,
                    sentence_ru=l_data.sentence_ru,
                    usage_tip_ru=l_data.usage_tip_ru,
                    audio_path=lex_meta.get("audio_path"),
                    word_timestamps_json=lex_meta.get("timestamps") or None,
                    source=l_data.source,
                )
                session.add(lex)
                await session.flush()
            else:
                lex.ipa = l_data.ipa
                lex.chunk_ru = l_data.chunk_ru
                lex.cloze_sentence_en = l_data.cloze_sentence_en
                lex.cloze_target = l_data.cloze_target
                lex.sentence_ru = l_data.sentence_ru
                lex.usage_tip_ru = l_data.usage_tip_ru
                if lex_meta.get("audio_path"):
                    lex.audio_path = lex_meta["audio_path"]
                    lex.word_timestamps_json = lex_meta.get("timestamps") or None
            items_upserted += 1

            # Seed initial FSRS cards for Unit 1 so the user can start immediately.
            if u_data.order_idx == 1:
                c_res = await session.execute(
                    select(FSRSCard).where(
                        FSRSCard.user_id == user.id,
                        FSRSCard.lexicon_item_id == lex.id,
                    )
                )
                if c_res.scalar_one_or_none() is None:
                    session.add(FSRSCard(user_id=user.id, lexicon_item_id=lex.id))
                    cards_created += 1

    await session.commit()
    return {
        "units": units_upserted,
        "lexicon_items": items_upserted,
        "initial_cards": cards_created,
    }
