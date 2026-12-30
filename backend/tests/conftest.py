from __future__ import annotations

import pytest

from app.core.config import settings


@pytest.fixture(autouse=True)
def _never_use_real_ai_in_tests(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep unit tests offline even when backend/.env contains a real API key."""
    monkeypatch.setattr(settings, "openai_compat_api_key", "")
