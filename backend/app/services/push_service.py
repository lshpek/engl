import asyncio
import json
from typing import Any

import httpx
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.repositories import fsrs_repo
from app.schemas.push import (
    PushPublicKeyResponse,
    PushSendRequest,
    PushSendResponse,
    PushStatusResponse,
    PushSubscriptionIn,
)


async def get_push_config(
    db: AsyncSession,
    user_id: int = 1,
) -> PushPublicKeyResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    pub = settings.vapid_public_key.strip()
    priv = settings.vapid_private_key.strip()
    return PushPublicKeyResponse(
        vapid_public_key=pub,
        configured=bool(pub and priv),
        subscribed=bool(user.push_subscription_json),
    )


async def save_subscription(
    db: AsyncSession,
    payload: PushSubscriptionIn,
    user_id: int = 1,
) -> PushStatusResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    user.push_subscription_json = payload.model_dump()
    await db.commit()
    return PushStatusResponse(subscribed=True)


async def delete_subscription(
    db: AsyncSession,
    user_id: int = 1,
) -> PushStatusResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    user.push_subscription_json = None
    await db.commit()
    return PushStatusResponse(subscribed=False)


def _send_webpush_sync(subscription: dict[str, Any], payload_json: str) -> None:
    from pywebpush import webpush

    webpush(
        subscription_info=subscription,
        data=payload_json,
        vapid_private_key=settings.vapid_private_key.strip(),
        vapid_claims={"sub": settings.vapid_subject.strip()},
        ttl=3600,
    )


async def _send_telegram_fallback(title: str, body: str) -> bool:
    token = settings.telegram_bot_token.strip()
    chat_id = settings.telegram_chat_id.strip()
    if not token or not chat_id:
        return False

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, connect=4.0)) as client:
        try:
            resp = await client.post(
                url,
                json={"chat_id": chat_id, "text": f"{title}\n{body}"},
            )
            return resp.status_code == 200
        except httpx.HTTPError:
            return False


async def send_reminder(
    db: AsyncSession,
    req: PushSendRequest,
    user_id: int = 1,
) -> PushSendResponse:
    user = await fsrs_repo.get_user_or_default(db, user_id)
    web_push_sent = False
    detail = "No delivery channel configured"

    if user.push_subscription_json and settings.vapid_private_key.strip():
        payload_json = json.dumps(
            {"title": req.title, "body": req.body, "url": req.url},
            ensure_ascii=False,
        )
        try:
            await asyncio.to_thread(
                _send_webpush_sync,
                user.push_subscription_json,
                payload_json,
            )
            web_push_sent = True
            detail = "Web Push delivered"
        except Exception as exc:  # noqa: BLE001
            detail = f"Web Push failed: {exc}"

    telegram_sent = False
    if not web_push_sent:
        telegram_sent = await _send_telegram_fallback(req.title, req.body)
        if telegram_sent:
            detail = "Delivered via Telegram fallback"

    if not web_push_sent and not telegram_sent:
        raise HTTPException(status_code=503, detail=detail)

    return PushSendResponse(
        web_push_sent=web_push_sent,
        telegram_sent=telegram_sent,
        detail=detail,
    )
