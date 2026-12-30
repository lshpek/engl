from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

RoadmapLevel = Literal["A0", "A1", "A2", "B1", "B2"]


class FreeAnchorOut(BaseModel):
    provider: str
    title: str
    url: str
    role: str


class StrandAllocationOut(BaseModel):
    id: Literal["input", "output", "form", "fluency"]
    label: str
    share_pct: int = Field(ge=1, le=100)
    minutes_per_day: int = Field(ge=1, le=60)
    app_activity: str


class RoadmapPhaseOut(BaseModel):
    level: RoadmapLevel
    title: str
    day_start: int = Field(ge=1, le=365)
    day_end: int = Field(ge=1, le=365)
    days_count: int = Field(ge=1, le=365)
    daily_minutes: int = Field(ge=15, le=120)
    estimated_hours: int = Field(ge=10, le=300)
    grammar_syllabus: list[str]
    free_anchors: list[FreeAnchorOut]
    milestone_ru: str


class DailyTemplateBlockOut(BaseModel):
    order: int
    minutes: int
    strand: Literal["input", "output", "form", "fluency"]
    title: str
    detail: str


class RoadmapWeekOut(BaseModel):
    week: int
    day_start: int
    day_end: int
    level: RoadmapLevel
    focus_strand: str
    goal_ru: str


class Roadmap365Response(BaseModel):
    version: str
    total_days: int
    estimated_hours_range: str
    daily_minutes_range: str
    strands: list[StrandAllocationOut]
    daily_template: list[DailyTemplateBlockOut]
    phases: list[RoadmapPhaseOut]
    weeks: list[RoadmapWeekOut] = Field(default_factory=list)
