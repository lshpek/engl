from pathlib import Path

from scripts.audit_repo import audit_repository


def test_repo_audit_has_no_hard_failures() -> None:
    backend_dir = Path(__file__).resolve().parents[1]
    repo_root = backend_dir.parent
    issues = audit_repository(repo_root)
    hard_or_errors = [i for i in issues if not i.startswith("SOFT limit warning")]
    assert hard_or_errors == []
