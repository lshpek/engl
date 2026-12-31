from typing import Literal

from pydantic import BaseModel, Field

StudySection = Literal["word", "phrase", "slang"]
StudyCefr = Literal["A1", "A2", "B1", "B2"]
StudyMode = Literal["review", "new", "empty"]


class StudyStartRequest(BaseModel):
    unit_type: StudySection
    cefr_level: StudyCefr | None = None
    limit: int = Field(default=20, ge=1, le=30)


class StudyStartResponse(BaseModel):
    unit_type: StudySection
    cefr_level: StudyCefr
    mode: StudyMode
    due_in_scope: int
    enrolled_new: int
    available_new: int
    daily_new_limit: int
    detail: str
