from __future__ import annotations

from pathlib import Path


def resolve_sqlite_path(database_url: str) -> Path:
    """Extract a local filesystem Path from a sqlite/sqlite+aiosqlite SQLAlchemy URL."""
    raw = database_url.strip()
    for prefix in ("sqlite+aiosqlite:///", "sqlite:///"):
        if raw.startswith(prefix):
            path_part = raw[len(prefix) :].split("?", 1)[0]
            if not path_part or path_part == ":memory:":
                return Path("data/app.db")
            return Path(path_part)
    raise ValueError(f"Unsupported database URL for SQLite helper: {raw}")
