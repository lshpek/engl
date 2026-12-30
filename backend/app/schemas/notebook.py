from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ReminderCategory = Literal["rule", "media", "habit"]


class NoteCreateIn(BaseModel):
    title: str = Field(default="", max_length=140)
    body: str = Field(..., min_length=1, max_length=4000)
    phrase_en: str | None = Field(default=None, max_length=255)
    pinned: bool = False


class NotePatchIn(BaseModel):
    title: str | None = Field(default=None, max_length=140)
    body: str | None = Field(default=None, min_length=1, max_length=4000)
    phrase_en: str | None = Field(default=None, max_length=255)
    pinned: bool | None = None


class NoteOut(BaseModel):
    id: int
    title: str
    body: str
    phrase_en: str | None = None
    pinned: bool
    created_at: datetime
    updated_at: datetime


class ReminderCreateIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=240)
    category: ReminderCategory = "rule"


class ReminderPatchIn(BaseModel):
    text: str | None = Field(default=None, min_length=1, max_length=240)
    category: ReminderCategory | None = None
    done: bool | None = None


class ReminderOut(BaseModel):
    id: int
    text: str
    category: ReminderCategory
    done: bool
    created_at: datetime


class NotebookStateOut(BaseModel):
    strict_rules: list[str]
    reminders: list[ReminderOut]
    notes: list[NoteOut]


class PromoteNoteToFSRSOut(BaseModel):
    note_id: int
    lexicon_item_id: int
    card_id: int
    chunk_en: str
