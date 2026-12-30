from datetime import date, datetime
from typing import Any

from sqlalchemy import Boolean, Date, DateTime, Float, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import utcnow


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cefr_level: Mapped[str] = mapped_column(String(4), nullable=False, default="A1")
    daily_new_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=8)
    desired_retention: Mapped[float] = mapped_column(Float, nullable=False, default=0.90)
    fsrs_weights_json: Mapped[list[float] | None] = mapped_column(JSON, nullable=True)
    streak_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    freeze_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_active_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    push_subscription_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
