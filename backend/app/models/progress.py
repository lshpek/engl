from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import utcnow


class UserGap(Base):
    __tablename__ = "user_gaps"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_session_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("sparring_sessions.id", ondelete="SET NULL"), nullable=True
    )
    original_attempt: Mapped[str] = mapped_column(Text, nullable=False)
    corrected_chunk_en: Mapped[str] = mapped_column(String(255), nullable=False)
    explanation_ru: Mapped[str] = mapped_column(Text, nullable=False)
    error_category: Mapped[str] = mapped_column(String(32), nullable=False, default="vocab")
    promoted_to_card_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("fsrs_cards.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )


class DailyQuest(Base):
    __tablename__ = "daily_quests"
    __table_args__ = (
        UniqueConstraint("user_id", "quest_date", name="uq_daily_quest_user_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    quest_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    unit_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("units.id", ondelete="SET NULL"), nullable=True
    )
    fsrs_done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    input_done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    shadowing_done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sparring_done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_mini_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    minutes_spent: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
