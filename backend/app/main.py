import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.coverage import router as coverage_router
from app.api.courses import router as courses_router
from app.api.fsrs import router as fsrs_router
from app.api.health import router as health_router
from app.api.notebook import router as notebook_router
from app.api.placement import router as placement_router
from app.api.push import router as push_router
from app.api.quest import router as quest_router
from app.api.shadowing import router as shadowing_router
from app.api.sparring import router as sparring_router
from app.api.tts import router as tts_router
from app.api.units import router as units_router
from app.api.tutor import router as tutor_router
from app.api.settings import router as settings_router
from app.api.vault import api_router as vault_api_router
from app.api.vault import router as vault_router
from app.core.config import settings
from app.core.database import engine
from app.services.content_seed import auto_seed_content
from app.services.db_path import resolve_sqlite_path

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings.ensure_data_dir()
    try:
        report = await asyncio.to_thread(
            auto_seed_content, resolve_sqlite_path(settings.database_url)
        )
        if report.status == "missing_pack":
            logger.warning("Bundled content pack was not found; auto-seed skipped")
        elif report.status == "applied":
            logger.info(
                "Bundled content pack %s applied: %s units, %s items, %s initial cards",
                report.pack_version,
                report.units_upserted,
                report.items_upserted,
                report.initial_cards,
            )
    except Exception:
        logger.exception("Bundled content auto-seed failed; starting without seeding")
    yield
    await engine.dispose()


settings.ensure_data_dir()

app = FastAPI(
    title=settings.app_name,
    version="1.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(notebook_router)
app.include_router(quest_router)
app.include_router(coverage_router)
app.include_router(fsrs_router)
app.include_router(units_router)
app.include_router(shadowing_router)
app.include_router(sparring_router)
app.include_router(push_router)
app.include_router(vault_router)
app.include_router(vault_api_router)
app.include_router(tts_router)
app.include_router(settings_router)
app.include_router(courses_router)
app.include_router(placement_router)
app.include_router(tutor_router)

app.mount(
    "/media",
    StaticFiles(directory=str(Path(settings.media_dir))),
    name="media",
)

# Optional single-container SPA serving when frontend/dist is built
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_DIST / "assets")),
        name="spa_assets",
    )

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str) -> FileResponse:
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
