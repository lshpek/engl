param(
    [string]$Root = "C:\Users\1\Desktop\grengl",
    [string]$BaseUrl = "http://127.0.0.1:8001",
    [switch]$SkipBuildCheck
)

$ErrorActionPreference = "Stop"
$backend = Join-Path $Root "backend"
$frontend = Join-Path $Root "frontend"
$dist = Join-Path $frontend "dist"
$py = Join-Path $backend ".venv\Scripts\python.exe"

Write-Host "=== 1/4 Full automated suite (check_all.ps1 -Clean) ===" -ForegroundColor Cyan
if (-not $SkipBuildCheck) {
    Set-Location $Root
    & powershell -ExecutionPolicy Bypass -File (Join-Path $Root "scripts\check_all.ps1") -Clean
    if ($LASTEXITCODE -ne 0) { throw "check_all.ps1 failed (exit $LASTEXITCODE)" }
} else {
    Write-Host "Skipped (-SkipBuildCheck)." -ForegroundColor Yellow
}

Write-Host "=== 2/4 ffmpeg & PWA dist invariants ===" -ForegroundColor Cyan
$ffmpeg = Get-Command ffmpeg -ErrorAction SilentlyContinue
if ($ffmpeg) {
    Write-Host "OK: ffmpeg found at $($ffmpeg.Source)" -ForegroundColor Green
} else {
    Write-Host "WARN: ffmpeg not found in PATH (needed for WebM/MP4 -> WAV 16kHz conversion)." -ForegroundColor Yellow
}

$manifest = Join-Path $dist "manifest.webmanifest"
if (Test-Path $manifest) {
    $m = Get-Content $manifest -Raw -Encoding UTF8 | ConvertFrom-Json
    Write-Host "OK: manifest.webmanifest name=$($m.name) display=$($m.display)" -ForegroundColor Green
} else {
    Write-Host "WARN: $manifest not found (run npm run build)." -ForegroundColor Yellow
}

$swJs = Join-Path $dist "sw.js"
if (Test-Path $swJs) {
    Write-Host "OK: sw.js built ($([int]((Get-Item $swJs).Length / 1KB)) KB)" -ForegroundColor Green
} else {
    Write-Host "WARN: $swJs not found." -ForegroundColor Yellow
}

Write-Host "=== 3/4 Content pack volume check ===" -ForegroundColor Cyan
if (Test-Path $py) {
    Set-Location $backend
    $env:PYTHONPATH = "."
    & $py scripts\pipeline\content_report.py --strict
    if ($LASTEXITCODE -ne 0) { throw "content_report.py --strict failed" }
}

Write-Host "=== 4/4 Live API smoke checks ($BaseUrl) ===" -ForegroundColor Cyan
try {
    $health = Invoke-RestMethod "$BaseUrl/api/v1/health" -TimeoutSec 5
    Write-Host "OK: /health -> status=$($health.status) wal=$($health.wal_enabled) fk=$($health.foreign_keys_enabled)" -ForegroundColor Green

    $lex = Invoke-RestMethod "$BaseUrl/api/v1/vault/lexicon?limit=5&offset=0" -TimeoutSec 5
    Write-Host "OK: /vault/lexicon -> total=$($lex.total) returned=$($lex.items.Count)" -ForegroundColor Green

    $pq = Invoke-RestMethod "$BaseUrl/api/v1/placement/questions" -TimeoutSec 5
    Write-Host "OK: /placement/questions -> total=$($pq.total)" -ForegroundColor Green

    $rm = Invoke-RestMethod "$BaseUrl/api/v1/courses/roadmap-365" -TimeoutSec 5
    Write-Host "OK: /courses/roadmap-365 -> days=$($rm.total_days) weeks=$($rm.weeks.Count)" -ForegroundColor Green

    $push = Invoke-RestMethod "$BaseUrl/api/v1/push/status" -TimeoutSec 5
    Write-Host "OK: /push/status -> subscribed=$($push.subscribed)" -ForegroundColor Green
} catch {
    Write-Host "WARN: Backend not reachable at $BaseUrl ($($_.Exception.Message)). Start backend on 8001 for live smoke checks." -ForegroundColor Yellow
}

Write-Host "STAGE 3 ACCEPTANCE SCRIPT FINISHED." -ForegroundColor Green
