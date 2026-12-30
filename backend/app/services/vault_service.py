from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import FSRSCard
from app.repositories import fsrs_repo, vault_repo
from app.schemas.vault import (
    CategoryCount,
    ForecastDay,
    FSRSOptimizeResponse,
    VaultGapRow,
    VaultLexiconResponse,
    VaultLexiconRow,
    VaultOverviewResponse,
    VocabStatus,
)

OPTIMIZER_MIN_INTERDAY = 512
LEECH_LAPSES_THRESHOLD = 4


def _classify_status(card: FSRSCard | None) -> VocabStatus:
    if card is None:
        return "new"
    if card.active_uses_count >= 2:
        return "active"
    if card.stability is not None and card.stability >= 21.0:
        return "passive"
    return "learning"


async def get_vault_lexicon(
    db: AsyncSession,
    search: str = "",
    cefr: str | None = None,
    status_filter: str = "all",
    unit_type: str = "all",
    limit: int = 50,
    offset: int = 0,
    user_id: int = 1,
) -> VaultLexiconResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    lapses_map = await vault_repo.count_lapses_by_card(db, user.id)
    safe_limit = max(1, min(limit, 200))
    safe_offset = max(0, offset)

    total = await vault_repo.count_lexicon_filtered(
        db=db,
        search=search,
        cefr=cefr,
        unit_type=unit_type,
        status=status_filter,
        user_id=user.id,
    )
    rows = await vault_repo.list_lexicon_with_cards(
        db=db,
        user_id=user.id,
        search=search,
        cefr=cefr,
        unit_type=unit_type,
        status=status_filter,
        limit=safe_limit,
        offset=safe_offset,
    )
    matched_rows: list[tuple[object, FSRSCard | None, VocabStatus, int, bool]] = []
    for lex, card in rows:
        st = _classify_status(card)
        lapses = lapses_map.get(card.id, 0) if card is not None else 0
        matched_rows.append((lex, card, st, lapses, lapses >= LEECH_LAPSES_THRESHOLD))

    items: list[VaultLexiconRow] = []
    for lex, card, st, lapses, is_leech in matched_rows:
        items.append(
            VaultLexiconRow(
                lexicon_item_id=lex.id,
                headword=lex.headword,
                pos=lex.pos,
                cefr_level=lex.cefr_level,
                ipa=lex.ipa,
                chunk_en=lex.chunk_en,
                chunk_ru=lex.chunk_ru,
                audio_path=lex.audio_path,
                source=lex.source,
                status=st,
                stability=round(card.stability, 1) if (card and card.stability is not None) else None,
                active_uses_count=card.active_uses_count if card else 0,
                lapses_count=lapses,
                is_leech=is_leech,
            )
        )

    return VaultLexiconResponse(total=total, items=items)


async def get_vault_overview(
    db: AsyncSession,
    user_id: int = 1,
) -> VaultOverviewResponse:
    now_utc = datetime.now(timezone.utc)
    user = await fsrs_repo.get_user_or_default(db, user_id)
    total_lex = await vault_repo.count_total_lexicon(db)
    passive_count, active_count = await fsrs_repo.count_vocab_stats(db, user.id)
    stable_21d, stable_90d = await vault_repo.count_stability_milestones(db, user.id)
    avg_pron, avg_fluency = await vault_repo.get_shadowing_averages(db, user.id)
    total_words, total_gaps = await vault_repo.count_user_sparring_words_and_gaps(db, user.id)

    denom = max(passive_count, stable_21d, active_count)
    passive_to_active_pct = round((active_count / denom) * 100.0, 1) if denom > 0 else 0.0
    estimated_wpm = round(85 + (avg_fluency * 0.75)) if avg_fluency is not None else None
    error_density = round((total_gaps / total_words) * 100.0, 1) if total_words > 0 else 0.0

    logs = await vault_repo.list_user_review_logs(db, user.id)
    interday_count = vault_repo.count_interday_reviews(logs)

    categories = await vault_repo.count_gap_categories(db, user.id)
    recent_gaps = await vault_repo.list_recent_gaps(db, user.id, limit=10)

    forecast: list[ForecastDay] = []
    day_start = now_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    for offset in range(7):
        start_dt = day_start + timedelta(days=offset)
        end_dt = start_dt + timedelta(days=1)
        due_cnt = await vault_repo.count_due_between(db, user.id, start_dt, end_dt)
        forecast.append(ForecastDay(date=start_dt.date().isoformat(), due_count=due_cnt))

    return VaultOverviewResponse(
        cefr_level=user.cefr_level,
        total_lexicon=total_lex,
        passive_count=passive_count,
        active_count=active_count,
        stable_21d_count=stable_21d,
        stable_90d_count=stable_90d,
        passive_to_active_pct=passive_to_active_pct,
        estimated_wpm=estimated_wpm,
        avg_pron_score=avg_pron,
        error_density_per_100_words=error_density,
        interday_reviews_count=interday_count,
        optimizer_required_reviews=OPTIMIZER_MIN_INTERDAY,
        optimizer_ready=(interday_count >= OPTIMIZER_MIN_INTERDAY),
        has_custom_weights=bool(user.fsrs_weights_json and len(user.fsrs_weights_json) == 21),
        top_error_categories=[CategoryCount(category=c, count=n) for c, n in categories],
        recent_gaps=[
            VaultGapRow(
                id=g.id,
                original_attempt=g.original_attempt,
                corrected_chunk_en=g.corrected_chunk_en,
                explanation_ru=g.explanation_ru,
                error_category=g.error_category,
                promoted_to_card_id=g.promoted_to_card_id,
                created_at=g.created_at,
            )
            for g in recent_gaps
        ],
        forecast_7d=forecast,
    )


async def optimize_fsrs_weights(
    db: AsyncSession,
    user_id: int = 1,
) -> FSRSOptimizeResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    logs = await vault_repo.list_user_review_logs(db, user.id)
    interday_count = vault_repo.count_interday_reviews(logs)

    if interday_count < OPTIMIZER_MIN_INTERDAY:
        return FSRSOptimizeResponse(
            optimized=False,
            interday_reviews_count=interday_count,
            required_reviews=OPTIMIZER_MIN_INTERDAY,
            detail=(
                f"Пока рано менять расписание: нужно ещё немного повторений ({interday_count} из {OPTIMIZER_MIN_INTERDAY}). "
                "Пока используем обычное расписание."
            ),
        )

    try:
        from fsrs import Optimizer, Rating, ReviewLog
    except ImportError:
        return FSRSOptimizeResponse(
            optimized=False,
            interday_reviews_count=interday_count,
            required_reviews=OPTIMIZER_MIN_INTERDAY,
            detail="Не удалось включить улучшение расписания на этом устройстве. Повторения продолжают работать как обычно.",
        )

    fsrs_logs = [
        ReviewLog(
            card_id=row.card_id,
            rating=Rating(row.rating),
            review_datetime=row.review_datetime.replace(tzinfo=timezone.utc)
            if row.review_datetime.tzinfo is None
            else row.review_datetime.astimezone(timezone.utc),
            review_duration=row.review_duration_ms,
        )
        for row in logs
    ]
    optimizer = Optimizer(fsrs_logs)
    optimal_params = [float(x) for x in optimizer.compute_optimal_parameters()]
    user.fsrs_weights_json = optimal_params
    await db.commit()

    return FSRSOptimizeResponse(
        optimized=True,
        interday_reviews_count=interday_count,
        required_reviews=OPTIMIZER_MIN_INTERDAY,
        cards_rescheduled=len(await vault_repo.list_user_cards(db, user.id)),
        detail="Готово: расписание стало точнее. Слова будут возвращаться в удобное время.",
        weights=optimal_params,
    )
