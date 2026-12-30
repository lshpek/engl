import hashlib
import hmac
import json
import time
from urllib.parse import urlencode

import pytest
from fastapi import HTTPException

from app.api.telegram_auth import verify_telegram_init_data


def _sign(payload: dict, bot_token: str) -> str:
    data = {k: (json.dumps(v) if isinstance(v, dict) else str(v)) for k, v in payload.items()}
    check_string = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    data["hash"] = hmac.new(secret_key, check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    return urlencode(data)


def test_valid_init_data():
    token = "123456:TEST_TOKEN"
    raw = _sign({"auth_date": int(time.time()) - 10, "user": {"id": 42}}, token)
    user = verify_telegram_init_data(raw, token, max_age_sec=86400)
    assert user["id"] == 42


def test_expired_auth_date_rejected():
    token = "123456:TEST_TOKEN"
    raw = _sign({"auth_date": int(time.time()) - 90000, "user": {"id": 42}}, token)
    with pytest.raises(HTTPException) as exc:
        verify_telegram_init_data(raw, token, max_age_sec=86400)
    assert exc.value.status_code == 401


def test_bad_signature_rejected():
    token = "123456:TEST_TOKEN"
    raw = _sign({"auth_date": int(time.time()) - 5, "user": {"id": 42}}, "999999:OTHER")
    with pytest.raises(HTTPException) as exc:
        verify_telegram_init_data(raw, token, max_age_sec=86400)
    assert exc.value.status_code == 401

def test_router_rejects_missing_and_expired_init_data_when_required(monkeypatch):
    from fastapi.testclient import TestClient

    from app.core.config import settings
    from app.main import app

    monkeypatch.setattr(settings, "require_telegram_auth", True)
    monkeypatch.setattr(settings, "telegram_bot_token", "123456:TEST_TOKEN")
    monkeypatch.setattr(settings, "telegram_auth_max_age_sec", 86400)

    client = TestClient(app)

    res_missing = client.get("/api/v1/fsrs/queue")
    assert res_missing.status_code == 401

    expired_raw = _sign({"auth_date": int(time.time()) - 90000, "user": {"id": 42}}, "123456:TEST_TOKEN")
    res_expired = client.get("/api/v1/fsrs/queue", headers={"X-Telegram-Init-Data": expired_raw})
    assert res_expired.status_code == 401