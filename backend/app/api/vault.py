from __future__ import annotations

import json
from typing import Literal

from app.api.telegram_auth import require_tma_auth
from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.schemas.vault import (
    FSRSOptimizeResponse,
    VaultLexiconResponse,
    VaultOverviewResponse,
)
from app.services import leech_service, vault_service
from app.services.db_path import resolve_sqlite_path
from app.services.vault_export import (
    build_seven_day_summary,
    export_vault_data,
    format_vault_csv_bom,
)

router = APIRouter(prefix="/api/v1/vault", tags=["vault"])
api_router = APIRouter(prefix="/api/v1", tags=["vault"], dependencies=[Depends(require_tma_auth)])


@router.get("/summary")
async def vault_summary(days: int = Query(default=7, ge=1, le=30)) -> dict[str, object]:
    db_path = resolve_sqlite_path(get_settings().database_url)
    return await build_seven_day_summary(db_path, days=days)


@router.get("/export")
async def vault_export(
    format: Literal["json", "csv"] = Query(default="json"),
) -> Response:
    db_path = resolve_sqlite_path(get_settings().database_url)
    data = await export_vault_data(db_path)
    if format == "csv":
        csv_text = format_vault_csv_bom(data)
        return Response(
            content=csv_text.encode("utf-8"),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="bringl_vault.csv"'},
        )
    return Response(
        content=json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8"),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="bringl_vault.json"'},
    )


@api_router.get("/vault/overview", response_model=VaultOverviewResponse)
async def read_vault_overview(
    db: AsyncSession = Depends(get_db),
) -> VaultOverviewResponse:
    return await vault_service.get_vault_overview(db)


@api_router.get("/vault/lexicon", response_model=VaultLexiconResponse)
async def read_vault_lexicon(
    search: str = Query(default="", max_length=80),
    cefr: str | None = Query(default=None),
    status: str = Query(default="all"),
    unit_type: str = Query(default="all"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db),
) -> VaultLexiconResponse:
    return await vault_service.get_vault_lexicon(
        db=db,
        search=search,
        cefr=cefr,
        status_filter=status,
        unit_type=unit_type,
        limit=limit,
        offset=offset,
    )


@api_router.post("/fsrs/optimize", response_model=FSRSOptimizeResponse)
async def post_fsrs_optimize(
    db: AsyncSession = Depends(get_db),
) -> FSRSOptimizeResponse:
    return await vault_service.optimize_fsrs_weights(db)


@api_router.post("/vault/leeches/{lexicon_item_id}/rewrite")
async def post_rewrite_leech(
    lexicon_item_id: int,
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    return await leech_service.rewrite_leech_example(db, lexicon_item_id)
