from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import utcnow


class FSRSCard(Base):
    __tablename__ = "fsrs_cards"
    __table_args__ = (
        UniqueConstraint("user_id", "lexicon_item_id", name="uq_fsrs_user_lexicon"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    lexicon_item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("lexicon_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # py-fsrs v6 states: 1=Learning, 2=Review, 3=Relearning
    state: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    step: Mapped[int | None] = mapped_column(Integer, nullable=True, default=0)
    stability: Mapped[float | None] = mapped_column(Float, nullable=True)
    difficulty: Mapped[float | None] = mapped_column(Float, nullable=True)
    due: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    last_review: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    active_uses_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_suspended: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    review_logs: Mapped[list["FSRSReviewLog"]] = relationship(
        back_populates="card", cascade="all, delete-orphan"
    )


class FSRSReviewLog(Base):
    __tablename__ = "fsrs_review_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    card_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("fsrs_cards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # py-fsrs v6 ratings: 1=Again, 2=Hard, 3=Good, 4=Easy
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    review_datetime: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, index=True
    )
    review_duration_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    state_before: Mapped[int] = mapped_column(Integer, nullable=False)

    card: Mapped[FSRSCard] = relationship(back_populates="review_logs")
