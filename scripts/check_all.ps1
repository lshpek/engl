param(
    [switch]$Clean
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

function Invoke-Checked {
    param([scriptblock]$Command, [string]$Label)
    & $Command
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED: $Label (exit code $LASTEXITCODE)" -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

if ($Clean) {
    Write-Host "=== 0/6 Cleaning caches ===" -ForegroundColor Yellow
    Get-ChildItem -Path (Join-Path $root "backend") -Directory -Recurse -Include "__pycache__", ".pytest_cache" -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force (Join-Path $root "frontend\dist") -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force (Join-Path $root "frontend\node_modules\.vite") -ErrorAction SilentlyContinue
}

Write-Host "=== 1/6 Backend Repo Audit ===" -ForegroundColor Cyan
Set-Location (Join-Path $root "backend")
Invoke-Checked -Label "Backend Repo Audit" -Command { & .\.venv\Scripts\python.exe scripts\audit_repo.py }

Write-Host "=== 2/6 Content Pack Coverage (strict) ===" -ForegroundColor Cyan
$env:PYTHONPATH = "."
Invoke-Checked -Label "Content Pack Coverage" -Command { & .\.venv\Scripts\python.exe scripts\pipeline\content_report.py --strict }

Write-Host "=== 3/6 SQLite 4,500-Item Scale Benchmark ===" -ForegroundColor Cyan
Invoke-Checked -Label "Scale Benchmark" -Command { & .\.venv\Scripts\python.exe scripts\bench_scale.py --items 4500 --cards 600 }

Write-Host "=== 4/6 Backend Pytest Suite ===" -ForegroundColor Cyan
Invoke-Checked -Label "Backend Pytest Suite" -Command { & .\.venv\Scripts\python.exe -m pytest -q }

Write-Host "=== 5/6 Frontend TypeScript Strict Check ===" -ForegroundColor Cyan
Set-Location (Join-Path $root "frontend")
Invoke-Checked -Label "Frontend TypeScript Strict Check" -Command { npm run typecheck }

Write-Host "=== 6/6 Frontend Production PWA Build ===" -ForegroundColor Cyan
Invoke-Checked -Label "Frontend Production PWA Build" -Command { npm run build }

Write-Host "ALL CHECKS PASSED (10/10 READY)" -ForegroundColor Green
