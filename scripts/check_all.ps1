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
    Write-Host "=== 0/4 Cleaning caches ===" -ForegroundColor Yellow
    Get-ChildItem -Path (Join-Path $root "backend") -Directory -Recurse -Include "__pycache__", ".pytest_cache" -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force (Join-Path $root "frontend\dist") -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force (Join-Path $root "frontend\node_modules\.vite") -ErrorAction SilentlyContinue
}

Write-Host "=== 1/4 Backend Repo Audit ===" -ForegroundColor Cyan
Set-Location (Join-Path $root "backend")
Invoke-Checked -Label "Backend Repo Audit" -Command { & .\.venv\Scripts\python.exe scripts\audit_repo.py }

Write-Host "=== 2/4 Backend Pytest Suite ===" -ForegroundColor Cyan
$env:PYTHONPATH = "."
Invoke-Checked -Label "Backend Pytest Suite" -Command { & .\.venv\Scripts\python.exe -m pytest -v }

Write-Host "=== 3/4 Frontend TypeScript Strict Check ===" -ForegroundColor Cyan
Set-Location (Join-Path $root "frontend")
Invoke-Checked -Label "Frontend TypeScript Strict Check" -Command { npm run typecheck }

Write-Host "=== 4/4 Frontend Production PWA Build ===" -ForegroundColor Cyan
Invoke-Checked -Label "Frontend Production PWA Build" -Command { npm run build }

Write-Host "ALL CHECKS PASSED (10/10 READY)" -ForegroundColor Green
