import ast
import sys
from pathlib import Path

SOFT_LINE_LIMIT = 250
HARD_LINE_LIMIT = 300

FORBIDDEN_LAYER_IMPORTS: dict[str, tuple[str, ...]] = {
    "app/models/": ("app.services", "app.api", "app.repositories"),
    "app/repositories/": ("app.api",),
}


def _check_layer_imports(rel: str, tree: ast.AST) -> list[str]:
    violations: list[str] = []
    for prefix, forbidden_prefixes in FORBIDDEN_LAYER_IMPORTS.items():
        if not rel.endswith(".py") or prefix not in rel:
            continue
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    if alias.name.startswith(forbidden_prefixes):
                        violations.append(f"Layer violation in {rel}: imports {alias.name}")
            elif isinstance(node, ast.ImportFrom) and node.module:
                if node.module.startswith(forbidden_prefixes):
                    violations.append(f"Layer violation in {rel}: imports {node.module}")
    return violations


def audit_repository(repo_root: Path) -> list[str]:
    issues: list[str] = []

    for path in sorted(repo_root.rglob("*")):
        if not path.is_file():
            continue
        if any(part in path.parts for part in {".venv", "node_modules", "__pycache__", ".pytest_cache", "dist"}):
            continue
        rel = path.relative_to(repo_root).as_posix()
        if path.stem.endswith("_2"):
            issues.append(f"Duplicate suffix artifact found: {rel}")

        if path.suffix in {".py", ".ts", ".tsx", ".css"}:
            text = path.read_text(encoding="utf-8")
            line_count = len(text.splitlines())
            if line_count > HARD_LINE_LIMIT:
                issues.append(f"HARD limit exceeded ({line_count}>{HARD_LINE_LIMIT} lines): {rel}")
            elif line_count > SOFT_LINE_LIMIT:
                issues.append(f"SOFT limit warning ({line_count}>{SOFT_LINE_LIMIT} lines): {rel}")

            if path.suffix == ".py":
                try:
                    tree = ast.parse(text, filename=str(path))
                    issues.extend(_check_layer_imports(rel, tree))
                except SyntaxError as exc:
                    issues.append(f"Python syntax error in {rel}: {exc}")

    return issues


def main() -> None:
    backend_dir = Path(__file__).resolve().parents[1]
    repo_root = backend_dir.parent
    issues = audit_repository(repo_root)
    hard_or_errors = [i for i in issues if not i.startswith("SOFT limit warning")]
    for issue in issues:
        print(issue)
    if hard_or_errors:
        sys.exit(1)
    print(f"Repository audit passed ({len(issues)} soft warnings).")


if __name__ == "__main__":
    main()
