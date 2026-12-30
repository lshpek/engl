import hashlib
import hmac
import json
import time
from urllib.parse import parse_qsl

from fastapi import Header, HTTPException, status

from app.core.config import settings


def verify_telegram_init_data(init_data: str, bot_token: str, max_age_sec: int = 86400) -> dict:
    if not init_data or not bot_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing initData")

    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received_hash = pairs.pop("hash", None)
    if not received_hash:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing initData hash")

    auth_date_raw = pairs.get("auth_date")
    try:
        auth_date = int(auth_date_raw)
    except (TypeError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid auth_date")

    if int(time.time()) - auth_date > max_age_sec:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Expired initData")

    check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    expected_hash = hmac.new(secret_key, check_string.encode("utf-8"), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(expected_hash, received_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid initData signature")

    user_raw = pairs.get("user")
    return json.loads(user_raw) if user_raw else {}


async def require_tma_auth(x_telegram_init_data: str | None = Header(default=None)) -> dict:
    if not settings.require_telegram_auth:
        return {}
    return verify_telegram_init_data(
        init_data=x_telegram_init_data or "",
        bot_token=settings.telegram_bot_token,
        max_age_sec=settings.telegram_auth_max_age_sec,
    )