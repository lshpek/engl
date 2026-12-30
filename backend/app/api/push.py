from __future__ import annotations

from fastapi import APIRouter, Body, Query

from app.core.config import get_settings
from app.schemas.push import PushPublicKeyResponse
from app.services.db_path import resolve_sqlite_path
from app.services.push_store import (
    PushSubscriptionPayload,
    PushUnsubscribePayload,
    count_push_subscriptions,
    delete_push_subscription,
    save_push_subscription,
)

router = APIRouter(prefix="/api/v1/push", tags=["push"])


@router.get("/public-key", response_model=PushPublicKeyResponse)
async def push_public_key() -> PushPublicKeyResponse:
    settings = get_settings()
    db_path = resolve_sqlite_path(settings.database_url)
    count = await count_push_subscriptions(db_path)
    pub = settings.vapid_public_key.strip()
    priv = settings.vapid_private_key.strip()
    return PushPublicKeyResponse(
        vapid_public_key=pub,
        configured=bool(pub and priv),
        subscribed=count > 0,
    )


@router.get("/status")
async def push_status() -> dict[str, object]:
    db_path = resolve_sqlite_path(get_settings().database_url)
    count = await count_push_subscriptions(db_path)
    return {"subscribed": count > 0, "count": count}


@router.post("/subscribe")
async def push_subscribe(payload: PushSubscriptionPayload) -> dict[str, object]:
    db_path = resolve_sqlite_path(get_settings().database_url)
    await save_push_subscription(db_path, payload)
    return {"ok": True, "subscribed": True}


@router.delete("/subscribe")
async def push_unsubscribe(
    endpoint: str | None = Query(default=None),
    body: PushUnsubscribePayload | None = Body(default=None),
) -> dict[str, object]:
    """Idempotent unsubscribe: returns 200 OK even when no subscription exists."""
    target = endpoint or (body.endpoint if body else None)
    db_path = resolve_sqlite_path(get_settings().database_url)
    removed = await delete_push_subscription(db_path, target)
    return {"ok": True, "deleted": removed > 0, "removed_count": removed}
