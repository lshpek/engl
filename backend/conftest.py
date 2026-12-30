"""Pytest bootstrap: keep temp files inside the project workspace.

The default per-user system temp dir (``%TEMP%\\pytest-of-<user>``) may be
inaccessible on this machine, which makes every ``tmp_path`` fixture fail with
PermissionError. We point ``basetemp`` at a workspace-local directory before
the session creates its factory.
"""

from __future__ import annotations

from pathlib import Path

import pytest


@pytest.hookimpl(tryfirst=True)
def pytest_configure(config: pytest.Config) -> None:
    if not getattr(config.option, "basetemp", None):
        local_tmp = Path(__file__).resolve().parent / ".pytest_tmp"
        local_tmp.mkdir(parents=True, exist_ok=True)
        config.option.basetemp = str(local_tmp)
