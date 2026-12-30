from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

CourseLevel = Literal["A0", "A1", "A2", "B1", "B2", "C1"]
CourseFocus = Literal[
    "pronunciation", "listening", "vocabulary", "grammar", "speaking", "writing"
]
StageState = Literal["passed", "current", "next"]


class CourseGoalOut(BaseModel):
    target_level: CourseLevel
    title: str
    summary: str
    descriptor: str
    hours_note: str


class ActiveUnitOut(BaseModel):
    id: int
    order_idx: int
    cefr_level: str
    slug: str
    title: str
    grammar_topic: str


class StageCourseOut(BaseModel):
    provider_id: str
    provider_name: str
    module_title: str
    url: str
    when: str
    why: str


class PlanStepOut(BaseModel):
    when: str
    minutes: int = Field(ge=1, le=300)
    title: str
    detail: str
    kind: str


class CourseStageOut(BaseModel):
    level: CourseLevel
    name: str
    tagline: str
    can_do: list[str]
    hours: str
    checkpoint: list[str]
    units: list[ActiveUnitOut]
    courses: list[StageCourseOut]
    plan: list[PlanStepOut]
    state: StageState


class ProviderModuleOut(BaseModel):
    id: str
    title: str
    level: str
    url: str
    format: str
    summary: str
    core: bool = False


class CourseProviderOut(BaseModel):
    id: str
    name: str
    kind: str
    url: str
    tagline: str
    description: str
    levels: list[CourseLevel]
    accent: str
    price: str
    best_for: str
    note: str
    modules: list[ProviderModuleOut]


class MethodOut(BaseModel):
    id: str
    title: str
    summary: str
    body: str
    app: str
    source: str
    source_url: str


class StrandOut(BaseModel):
    id: str
    title: str
    share: str
    description: str
    app: str


class VideoOut(BaseModel):
    id: str
    youtube_id: str
    title: str
    channel: str
    provider_id: str
    provider_name: str
    levels: list[CourseLevel]
    focus: CourseFocus
    duration: str
    accent: str
    description: str
    task: str
    embed_url: str
    watch_url: str
    watched: bool


class RecommendationOut(BaseModel):
    video: VideoOut
    reason: str


class CourseStatsOut(BaseModel):
    units_total: int
    lexicon_total: int
    providers_total: int
    videos_total: int
    videos_watched: int


class SourceOut(BaseModel):
    title: str
    url: str
    note: str


class CourseOverviewResponse(BaseModel):
    version: str
    verified_on: str
    target_level: CourseLevel
    current_level: CourseLevel
    active_unit: ActiveUnitOut | None
    goal: CourseGoalOut
    stages: list[CourseStageOut]
    providers: list[CourseProviderOut]
    videos: list[VideoOut]
    recommendations: list[RecommendationOut]
    methods: list[MethodOut]
    strands: list[StrandOut]
    stats: CourseStatsOut
    sources: list[SourceOut]


class MarkWatchedResponse(BaseModel):
    video_id: str
    watched: bool
    watched_count: int
