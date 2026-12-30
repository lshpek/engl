from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.health import HealthResponse

router = APIRouter(prefix="/api/v1", tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(db: AsyncSession = Depends(get_db)) -> HealthResponse:
    journal_mode_res = await db.execute(text("PRAGMA journal_mode;"))
    journal_mode = str(journal_mode_res.scalar() or "").lower()

    fk_res = await db.execute(text("PRAGMA foreign_keys;"))
    fk_val = int(fk_res.scalar() or 0)

    return HealthResponse(
        status="ok",
        db="ok",
        wal_enabled=(journal_mode == "wal"),
        foreign_keys_enabled=(fk_val == 1),
    )
