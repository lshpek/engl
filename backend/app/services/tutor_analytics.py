"""Daily learning analytics: canonical DB upsert plus compact AI context."""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories import fsrs_repo, tutor_repo
from app.schemas.tutor import (
    TutorAnalyticsDayOut,
    TutorAnalyticsOut,
    TutorAnalyticsTotalsOut,
)

WEEKDAYS_RU = ("пн", "вт", "ср", "чт", "пт", "сб", "вс")


def _format_minutes(value: float) -> str:
    text = f"{value:.1f}".rstrip("0").rstrip(".")
    return (text or "0").replace(".", ",")


def _days_word(days: int) -> str:
    if days % 10 == 1 and days % 100 != 11:
        return "день"
    if days % 10 in (2, 3, 4) and days % 100 not in (12, 13, 14):
        return "дня"
    return "дней"


def _has_activity(day: TutorAnalyticsDayOut) -> bool:
    return bool(
        day.reviews or day.quiz_correct or day.new_words or day.minutes
        or day.chat_messages or day.notes or day.input_done
        or day.shadowing_done or day.sparring_done
    )


def _totals(days: list[TutorAnalyticsDayOut]) -> TutorAnalyticsTotalsOut:
    reviews = sum(day.reviews for day in days)
    quiz_correct = sum(day.quiz_correct for day in days)
    return TutorAnalyticsTotalsOut(
        reviews=reviews,
        quiz_correct=quiz_correct,
        accuracy=round(quiz_correct / reviews * 100, 1) if reviews else 0.0,
        new_words=sum(day.new_words for day in days),
        minutes=round(sum(day.minutes for day in days), 1),
        chat_messages=sum(day.chat_messages for day in days),
        notes=sum(day.notes for day in days),
        active_days=sum(1 for day in days if _has_activity(day)),
    )


def _summary(days: list[TutorAnalyticsDayOut], totals: TutorAnalyticsTotalsOut) -> str:
    today = days[-1]
    count = len(days)
    return (
        f"Сегодня: повторов {today.reviews}, верно {today.quiz_correct}, "
        f"мин {_format_minutes(today.minutes)}. За {count} {_days_word(count)}: "
        f"повторов {totals.reviews}, верно {totals.quiz_correct} "
        f"({_format_minutes(totals.accuracy)}%), новых слов {totals.new_words}, "
        f"мин {_format_minutes(totals.minutes)}, чат {totals.chat_messages}, "
        f"заметок {totals.notes}, активных дней {totals.active_days}."
    )


async def get_analytics(db: AsyncSession, user_id: int = 1, days: int = 14) -> TutorAnalyticsOut:
    """Aggregate source tables for the last `days` UTC days (including today)."""
    days = max(1, min(days, 90))
    await fsrs_repo.get_user_or_default(db, user_id)
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=days - 1)
    items = await tutor_repo.compute_daily_stats(db, user_id, start, today)
    await tutor_repo.upsert_daily_stats(db, user_id, items)
    await db.commit()

    day_outs: list[TutorAnalyticsDayOut] = []
    for item in items:
        current = date.fromisoformat(item["stat_date"])
        reviews = int(item["reviews"])
        correct = int(item["quiz_correct"])
        day_outs.append(
            TutorAnalyticsDayOut(
                date=current,
                weekday=WEEKDAYS_RU[current.weekday()],
                reviews=reviews,
                quiz_correct=correct,
                accuracy=round(correct / reviews * 100, 1) if reviews else 0.0,
                new_words=int(item["new_words"]),
                minutes=float(item["minutes"]),
                input_done=bool(item["input_done"]),
                shadowing_done=bool(item["shadowing_done"]),
                sparring_done=bool(item["sparring_done"]),
                chat_messages=int(item["chat_messages"]),
                notes=int(item["notes"]),
            )
        )
    totals = _totals(day_outs)
    return TutorAnalyticsOut(
        today=day_outs[-1], days=day_outs, totals=totals, summary_ru=_summary(day_outs, totals)
    )


def compact_stats_context(analytics: TutorAnalyticsOut) -> str:
    """Small prompt fragment: today's folder plus the previous 7 days."""
    today = analytics.today
    previous = _totals(analytics.days[:-1])

    def flag(done: bool) -> str:
        return "да" if done else "нет"

    return (
        f"Сегодня {today.date.isoformat()}: повторов {today.reviews}, верно {today.quiz_correct}, "
        f"новых слов {today.new_words}, мин {_format_minutes(today.minutes)}, "
        f"чат {today.chat_messages}, заметки {today.notes}; задания: ввод {flag(today.input_done)}, "
        f"shadowing {flag(today.shadowing_done)}, sparring {flag(today.sparring_done)}.\n"
        f"За прошлые {len(analytics.days) - 1} {_days_word(len(analytics.days) - 1)}: "
        f"повторов {previous.reviews}, верно {previous.quiz_correct}, "
        f"новых слов {previous.new_words}, мин {_format_minutes(previous.minutes)}, "
        f"чат {previous.chat_messages}, заметки {previous.notes}, "
        f"активных дней {previous.active_days}."
    )
