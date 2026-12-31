from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator

TutorTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
TutorReminderText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)
]
NonEmptyText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
RepeatRule = Literal["once", "daily"]
TutorRole = Literal["classic", "angry", "kind", "sarcastic"]
VoiceMode = Literal["chat", "voice"]
TutorVoiceName = Literal["onyx", "echo", "fable", "alloy", "nova", "shimmer"]


class TutorSessionCreateIn(BaseModel):
    title: str | None = Field(default=None, max_length=160)


class TutorSessionPatchIn(BaseModel):
    title: TutorTitle


class TutorSessionOut(BaseModel):
    id: int
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class TutorSessionSummaryOut(BaseModel):
    id: int
    title: str
    preview: str
    updated_at: datetime
    message_count: int


class TutorSessionListOut(BaseModel):
    sessions: list[TutorSessionSummaryOut]


class TutorAttachmentOut(BaseModel):
    id: int
    filename: str
    kind: Literal["image", "file"]
    mime: str
    url: str


class TutorMessageOut(BaseModel):
    id: int
    role: Literal["user", "assistant"]
    content: str
    explanation: str | None = None
    attachments: list[TutorAttachmentOut] = Field(default_factory=list)
    active_ms: int = 0
    created_at: datetime


class TutorSessionDetailOut(BaseModel):
    session: TutorSessionOut
    messages: list[TutorMessageOut]


class TutorSendMessageIn(BaseModel):
    text: str = Field(default="", max_length=4000)
    active_ms: int = 0
    attachment_ids: list[int] = Field(default_factory=list)
    role: TutorRole = "angry"
    mode: VoiceMode = "chat"

    @field_validator("active_ms", mode="before")
    @classmethod
    def _clamp_active_ms(cls, value: object) -> int:
        return max(0, min(int(value or 0), 600_000))


class TutorLLMReply(BaseModel):
    reply: NonEmptyText
    reminder_text: str | None = None
    reminder_at: str | None = None
    reminder_repeat: str | None = None
    mood: str = "neutral"
    gesture: str = "idle"
    anger: int = 2
    sfx: str = "none"


class TutorExplainLLM(BaseModel):
    explanation: NonEmptyText


class TutorSendMessageOut(BaseModel):
    user_message: TutorMessageOut
    assistant_message: TutorMessageOut
    assistant_mood: str = "neutral"
    assistant_gesture: str = "idle"
    assistant_anger: int = 2
    assistant_sfx: str = "none"


class TutorExplainIn(BaseModel):
    scope: Literal["full", "focus"] = "full"
    focus: str | None = Field(default=None, max_length=500)


class TutorAnalyticsDayOut(BaseModel):
    date: date
    weekday: str
    reviews: int
    quiz_correct: int
    accuracy: float
    new_words: int
    minutes: float
    input_done: bool
    shadowing_done: bool
    sparring_done: bool
    chat_messages: int
    notes: int


class TutorAnalyticsTotalsOut(BaseModel):
    reviews: int
    quiz_correct: int
    accuracy: float
    new_words: int
    minutes: float
    chat_messages: int
    notes: int
    active_days: int


class TutorAnalyticsOut(BaseModel):
    today: TutorAnalyticsDayOut
    days: list[TutorAnalyticsDayOut]
    totals: TutorAnalyticsTotalsOut
    summary_ru: str


class TutorReminderOut(BaseModel):
    id: int
    text: str
    remind_at: datetime
    repeat_rule: RepeatRule
    active: bool
    last_notified_at: datetime | None = None


class TutorReminderListOut(BaseModel):
    reminders: list[TutorReminderOut]


class TutorReminderCreateIn(BaseModel):
    text: TutorReminderText
    remind_at: datetime
    repeat_rule: RepeatRule = "once"


class TutorReminderPatchIn(BaseModel):
    active: bool | None = None
    notified: bool | None = None
    text: TutorReminderText | None = None
    remind_at: datetime | None = None


class TutorVoiceRoleOut(BaseModel):
    id: TutorRole
    label: str
    description: str
    sample: str
    default_voice: TutorVoiceName
    warning: str | None = None


class TutorVoiceToneOut(BaseModel):
    id: TutorVoiceName
    label: str
    description: str
    gender: str


class TutorVoiceOptionsOut(BaseModel):
    roles: list[TutorVoiceRoleOut]
    voices: list[TutorVoiceToneOut]


class TutorVoicePreviewIn(BaseModel):
    role: TutorRole = "angry"
    voice: TutorVoiceName | None = None


class TutorVoicePreviewOut(BaseModel):
    role: TutorRole
    voice: TutorVoiceName
    audio_url: str
    text: str


class TutorVoiceStartIn(BaseModel):
    role: TutorRole = "angry"
    voice: TutorVoiceName | None = None


class TutorVoiceStartOut(BaseModel):
    session_id: int
    role: TutorRole
    voice: TutorVoiceName
    greeting_text: str
    audio_url: str | None = None
    assistant_message: TutorMessageOut
    mood: str = "neutral"
    gesture: str = "idle"
    anger: int = 2
    sfx: str = "none"


class TutorVoiceTurnOut(BaseModel):
    session_id: int
    role: TutorRole
    voice: TutorVoiceName
    user_text: str
    user_message: TutorMessageOut
    assistant_message: TutorMessageOut
    audio_url: str | None = None
    mood: str = "neutral"
    gesture: str = "idle"
    anger: int = 2
    sfx: str = "none"
