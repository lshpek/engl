from __future__ import annotations

from typing import Any

FOCUS_LABELS: dict[str, str] = {
    "pronunciation": "произношение",
    "listening": "аудирование",
    "vocabulary": "лексика",
    "grammar": "грамматика",
    "speaking": "говорение",
    "writing": "письмо",
}

LEVEL_ORDER: tuple[str, ...] = ("A1", "A2", "B1", "B2")
ADJACENT_LEVELS: dict[str, tuple[str, ...]] = {
    "A0": ("A1",),
    "A1": ("A2",),
    "A2": ("A1", "B1"),
    "B1": ("A2", "B2"),
    "B2": ("B1",),
    "C1": ("B2",),
}


def focus_label(focus: str) -> str:
    return FOCUS_LABELS.get(focus, focus)


def effective_level(level: str) -> str:
    """Video catalog covers A1-B2; A0 maps to A1, C1 maps to B2."""
    if level == "A0":
        return "A1"
    return level if level in LEVEL_ORDER else "B2"


def rank_videos(
    videos: list[dict[str, Any]],
    level: str,
    unit_slug: str,
    unit_title: str,
    focuses: list[str],
    watched_ids: set[str] | None = None,
    limit: int = 3,
) -> list[dict[str, Any]]:
    """Rule-based picker: current unit first, then level, then the next skill.

    Every candidate is scored. Unwatched videos are picked first, so the next
    lesson appears instead of repeating yesterday's pick. Watched videos return
    only when every unwatched candidate has been exhausted.
    """
    watched = watched_ids or set()
    current = effective_level(level)
    adjacent = ADJACENT_LEVELS.get(current, ())
    scored: list[tuple[int, int, dict[str, Any]]] = []
    for order, video in enumerate(videos):
        score = 0
        if unit_slug and unit_slug in video.get("unit_slugs", []):
            score += 100
        if video.get("focus") in focuses:
            score += 25
        video_levels = video.get("levels", [])
        if current in video_levels:
            score += 30
        elif any(adj in video_levels for adj in adjacent):
            score += 12
        scored.append((score, order, video))

    scored.sort(key=lambda item: (-item[0], item[1]))
    unwatched = [item for item in scored if item[2]["id"] not in watched]
    watched_items = [item for item in scored if item[2]["id"] in watched]
    selected = (unwatched + watched_items)[:limit]
    ranked: list[dict[str, Any]] = []
    for score, _order, video in selected:
        focus = focus_label(str(video["focus"]))
        if unit_slug and unit_slug in video.get("unit_slugs", []):
            reason = f"К юниту «{unit_title}» · {focus}"
        elif video.get("focus") in focuses:
            reason = f"Следующий навык ступени · {focus}"
        else:
            levels = "–".join(video_levels[:2])
            reason = f"Уровень {levels} · {focus}"
        ranked.append({"video_id": video["id"], "reason": reason, "score": score})
    return ranked
