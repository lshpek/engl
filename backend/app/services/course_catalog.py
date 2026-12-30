from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

CATALOG_PATH = Path(__file__).resolve().parents[1] / "data" / "course_catalog.json"


@lru_cache(maxsize=1)
def load_catalog() -> dict[str, Any]:
    with CATALOG_PATH.open("r", encoding="utf-8") as handle:
        data: dict[str, Any] = json.load(handle)
    return data


def catalog_videos() -> list[dict[str, Any]]:
    return list(load_catalog().get("videos", []))


def video_exists(video_id: str) -> bool:
    return any(video.get("id") == video_id for video in catalog_videos())


def embed_url(youtube_id: str) -> str:
    return (
        f"https://www.youtube-nocookie.com/embed/{youtube_id}"
        "?autoplay=1&rel=0&modestbranding=1&playsinline=1&hl=ru"
    )


def watch_url(youtube_id: str) -> str:
    return f"https://www.youtube.com/watch?v={youtube_id}"
