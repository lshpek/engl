from __future__ import annotations

from pydantic import BaseModel

from app.schemas.roadmap import RoadmapLevel, RoadmapPhaseOut


class RoadmapWeekOut(BaseModel):
    week: int
    day_start: int
    day_end: int
    level: RoadmapLevel
    focus_strand: str
    goal_ru: str


STRAND_CYCLE: tuple[str, ...] = ("form", "input", "fluency", "output")


def build_52_weeks(phases: tuple[RoadmapPhaseOut, ...]) -> list[RoadmapWeekOut]:
    """Generate 52 concrete weekly milestones covering days 1..365 without gaps."""
    weeks: list[RoadmapWeekOut] = []
    for w in range(1, 53):
        day_start = (w - 1) * 7 + 1
        day_end = 365 if w == 52 else w * 7
        phase = next((p for p in phases if p.day_start <= day_start <= p.day_end), phases[-1])
        topic = phase.grammar_syllabus[(w - 1) % len(phase.grammar_syllabus)]
        strand = STRAND_CYCLE[(w - 1) % len(STRAND_CYCLE)]
        weeks.append(
            RoadmapWeekOut(
                week=w,
                day_start=day_start,
                day_end=day_end,
                level=phase.level,
                focus_strand=strand,
                goal_ru=f"{phase.level}: {topic}",
            )
        )
    return weeks
