from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FSRSCard, LexiconItem
from app.repositories import fsrs_repo, sparring_repo
from app.schemas.sparring import PromoteGapResponse
from app.services.tts_cache_compat import synthesize_cached_tts


async def promote_gap_to_fsrs(
    db: AsyncSession,
    gap_id: int,
    user_id: int = 1,
) -> PromoteGapResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    gap = await sparring_repo.get_gap_by_id(db, user.id, gap_id)
    if gap is None:
        raise HTTPException(status_code=404, detail="Gap not found")

    if gap.promoted_to_card_id is not None:
        card = await fsrs_repo.get_card_by_id(db, user.id, gap.promoted_to_card_id)
        if card is not None:
            return PromoteGapResponse(
                gap_id=gap.id,
                lexicon_item_id=card.lexicon_item_id,
                card_id=card.id,
                chunk_en=gap.corrected_chunk_en,
            )

    audio_path = await synthesize_cached_tts(gap.corrected_chunk_en, subdir="gaps")
    lex = LexiconItem(
        unit_id=None,
        headword=gap.corrected_chunk_en.split()[0][:120],
        pos="phrase",
        cefr_level=user.cefr_level,
        freq_rank=1,
        ipa="",
        chunk_en=gap.corrected_chunk_en,
        chunk_ru=gap.explanation_ru[:255],
        cloze_sentence_en=f"___ (вместо: {gap.original_attempt})",
        cloze_target=gap.corrected_chunk_en[:120],
        sentence_ru=gap.explanation_ru,
        usage_tip_ru=f"Ошибка из спарринга ({gap.error_category}): {gap.original_attempt}",
        audio_path=audio_path,
        source="user_gap",
    )
    db.add(lex)
    await db.flush()

    card = FSRSCard(user_id=user.id, lexicon_item_id=lex.id)
    db.add(card)
    await db.flush()

    gap.promoted_to_card_id = card.id
    await db.commit()

    return PromoteGapResponse(
        gap_id=gap.id,
        lexicon_item_id=lex.id,
        card_id=card.id,
        chunk_en=lex.chunk_en,
    )
