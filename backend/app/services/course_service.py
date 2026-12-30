from __future__ import annotations

from pathlib import Path
from typing import Any

from app.schemas.course import (
    ActiveUnitOut,
    CourseGoalOut,
    CourseOverviewResponse,
    CourseProviderOut,
    CourseStageOut,
    CourseStatsOut,
    MethodOut,
    RecommendationOut,
    SourceOut,
    StageCourseOut,
    StrandOut,
    VideoOut,
)
from app.services.course_catalog import (
    catalog_videos,
    embed_url,
    load_catalog,
    watch_url,
)
from app.services.course_progress import (
    CourseContext,
    get_course_context,
    mark_video_watched,
)
from app.services.course_recommender import effective_level, rank_videos

STAGE_LEVELS: tuple[str, ...] = ("A1", "A2", "B1", "B2")


def _pick_active_unit(
    units: list[dict[str, Any]], level: str, active_slug: str
) -> dict[str, Any] | None:
    if not units:
        return None
    if active_slug:
        for unit in units:
            if unit["slug"] == active_slug:
                return unit
    for unit in units:
        if unit["cefr_level"] == level:
            return unit
    return None


def _stage_state(stage_level: str, current_level: str) -> str:
    if current_level == "A0":
        return "next"
    current_idx = (
        STAGE_LEVELS.index(current_level) if current_level in STAGE_LEVELS else len(STAGE_LEVELS)
    )
    stage_idx = STAGE_LEVELS.index(stage_level)
    if stage_idx < current_idx:
        return "passed"
    if stage_idx == current_idx:
        return "current"
    return "next"


def _build_videos(catalog: dict[str, Any], watched_ids: set[str]) -> list[VideoOut]:
    provider_names = {p["id"]: p["name"] for p in catalog["providers"]}
    result: list[VideoOut] = []
    for raw in catalog["videos"]:
        result.append(
            VideoOut(
                **raw,
                provider_name=provider_names[raw["provider_id"]],
                embed_url=embed_url(raw["youtube_id"]),
                watch_url=watch_url(raw["youtube_id"]),
                watched=raw["id"] in watched_ids,
            )
        )
    return result


def _build_stages(
    catalog: dict[str, Any],
    providers: list[CourseProviderOut],
    units: list[dict[str, Any]],
    current_level: str,
) -> list[CourseStageOut]:
    provider_map = {provider.id: provider for provider in providers}
    module_map = {
        module.id: (provider, module)
        for provider in providers
        for module in provider.modules
    }
    stages: list[CourseStageOut] = []
    for raw in catalog["stages"]:
        courses: list[StageCourseOut] = []
        for reference in raw["courses"]:
            provider, module = module_map[reference["module_id"]]
            if provider.id != reference["provider_id"]:
                raise ValueError(f"Module {module.id} does not belong to {reference['provider_id']}")
            courses.append(
                StageCourseOut(
                    provider_id=provider.id,
                    provider_name=provider.name,
                    module_title=module.title,
                    url=module.url,
                    when=reference["when"],
                    why=reference["why"],
                )
            )
        stages.append(
            CourseStageOut(
                level=raw["level"],
                name=raw["name"],
                tagline=raw["tagline"],
                can_do=list(raw["can_do"]),
                hours=raw["hours"],
                checkpoint=list(raw["checkpoint"]),
                units=[ActiveUnitOut(**unit) for unit in units if unit["cefr_level"] == raw["level"]],
                courses=courses,
                plan=list(raw["plan"]),
                state=_stage_state(raw["level"], current_level),
            )
        )
    return stages


def _build_recommendations(
    catalog: dict[str, Any],
    videos: list[VideoOut],
    watched_ids: set[str],
    level: str,
    unit: dict[str, Any] | None,
) -> list[RecommendationOut]:
    unit_slug = str(unit["slug"]) if unit else ""
    unit_title = str(unit["title"]) if unit else ""
    focuses = list(catalog.get("unit_focus", {}).get(unit_slug, []))
    ranked = rank_videos(
        catalog_videos(),
        level=effective_level(level),
        unit_slug=unit_slug,
        unit_title=unit_title,
        focuses=focuses,
        watched_ids=watched_ids,
        limit=3,
    )
    by_id = {video.id: video for video in videos}
    return [
        RecommendationOut(video=by_id[item["video_id"]], reason=str(item["reason"]))
        for item in ranked
    ]


def _build_overview(catalog: dict[str, Any], context: CourseContext) -> CourseOverviewResponse:
    providers = [CourseProviderOut(**provider) for provider in catalog["providers"]]
    videos = _build_videos(catalog, context.watched_ids)
    active_unit = _pick_active_unit(
        context.units, context.current_level, context.active_slug
    )
    active_unit_out = ActiveUnitOut(**active_unit) if active_unit else None
    stages = _build_stages(catalog, providers, context.units, context.current_level)
    recommendations = _build_recommendations(
        catalog, videos, context.watched_ids, context.current_level, active_unit
    )
    goal_raw = catalog["goal"]
    return CourseOverviewResponse(
        version=str(catalog["version"]),
        verified_on=str(catalog["verified_on"]),
        target_level=goal_raw["target_level"],
        current_level=context.current_level,
        active_unit=active_unit_out,
        goal=CourseGoalOut(**goal_raw),
        stages=stages,
        providers=providers,
        videos=videos,
        recommendations=recommendations,
        methods=[MethodOut(**method) for method in catalog["methods"]],
        strands=[StrandOut(**strand) for strand in catalog["strands"]],
        stats=CourseStatsOut(
            units_total=len(context.units),
            lexicon_total=context.lexicon_total,
            providers_total=len(providers),
            videos_total=len(videos),
            videos_watched=len(context.watched_ids & {video.id for video in videos}),
        ),
        sources=[SourceOut(**source) for source in catalog["sources"]],
    )


async def get_course_overview(db_path: Path) -> CourseOverviewResponse:
    context = await get_course_context(db_path)
    return _build_overview(load_catalog(), context)
