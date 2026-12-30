from datetime import date

from pydantic import BaseModel


class QuestTodayResponse(BaseModel):
    quest_date: date
    unit_id: int | None
    unit_title: str | None
    cefr_level: str
    fsrs_done: bool
    input_done: bool
    shadowing_done: bool
    sparring_done: bool
    is_mini_mode: bool
    due_cards_count: int
    streak_days: int
    passive_vocab_count: int
    active_vocab_count: int
