from typing import Any

from pydantic import BaseModel, Field


class PushPublicKeyResponse(BaseModel):
    vapid_public_key: str
    configured: bool
    subscribed: bool


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(..., min_length=10)
    expirationTime: int | None = None
    keys: dict[str, str]


class PushStatusResponse(BaseModel):
    subscribed: bool


class PushSendRequest(BaseModel):
    title: str = Field(default="Bringl · План на сегодня", max_length=80)
    body: str = Field(
        default="Пора закрыть 5 минут FSRS и сохранить стрик!",
        max_length=200,
    )
    url: str = Field(default="/", max_length=200)


class PushSendResponse(BaseModel):
    web_push_sent: bool
    telegram_sent: bool
    detail: str


class MiniModeResponse(BaseModel):
    is_mini_mode: bool
    due_limit: int
    streak_days: int


class FluencyCompleteRequest(BaseModel):
    unit_id: int | None = None
    rounds_completed: int = Field(default=3, ge=1, le=3)
    duration_sec: int = Field(default=65, ge=5, le=600)


class FluencyCompleteResponse(BaseModel):
    completed: bool
    minutes_spent_today: int
    streak_days: int
    raw_meta: dict[str, Any] = Field(default_factory=dict)
