param(
    [string]$Root = "C:\Users\1\Desktop\grengl",
    [int]$Concurrency = 20,
    [int]$BatchSize = 10,
    [int]$SubtlexLimit = 1800,
    [ValidateSet("all", "words", "phrases", "slang")]
    [string]$Scope = "all",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$backend = Join-Path $Root "backend"
$py = Join-Path $backend ".venv\Scripts\python.exe"
$envFile = Join-Path $backend ".env"
$dbPath = Join-Path $backend "data\app.db"
$rawDir = Join-Path $backend "data\pipeline\raw"

if (-not (Test-Path $py)) { throw "Python venv not found: $py" }
if (-not $DryRun -and -not (Test-Path $envFile)) {
    throw "Missing backend/.env with OPENAI_COMPAT_API_KEY. Create it or pass -DryRun."
}

Set-Location $backend
$env:PYTHONPATH = "."

if (-not $DryRun -and (Test-Path $dbPath)) {
    Write-Host "=== Backup app.db ===" -ForegroundColor Cyan
    & $py scripts\backup_db.py --db $dbPath --out-dir (Join-Path $backend "data\backups")
    if ($LASTEXITCODE -ne 0) { throw "DB backup failed (exit $LASTEXITCODE)" }
}

if (-not (Test-Path (Join-Path $rawDir "ngsl_12.csv")) -or
    -not (Test-Path (Join-Path $rawDir "ngsl_s_12.csv")) -or
    -not (Test-Path (Join-Path $rawDir "subtlex_us_top5000.csv"))) {
    Write-Host "=== Fetch NGSL / NGSL-S / SUBTLEX lists ===" -ForegroundColor Cyan
    & $py scripts\pipeline\fetch_open_lists.py --out-dir $rawDir
    if ($LASTEXITCODE -ne 0) { throw "fetch_open_lists.py failed (exit $LASTEXITCODE)" }
}

function Invoke-Volume {
    param([string[]]$VolumeArgs)
    & $py scripts\pipeline\volume_build.py @VolumeArgs
    if ($LASTEXITCODE -ne 0) { throw "volume_build.py failed (exit $LASTEXITCODE)" }
}

$common = @("--batch-size", "$BatchSize", "--concurrency", "$Concurrency")
if ($DryRun) { $common += "--dry" }

if ($Scope -in @("all", "words")) {
    Write-Host "=== Words: NGSL 1.2 + NGSL-S 1.2 + SUBTLEX-US (top $SubtlexLimit new) ===" -ForegroundColor Cyan
    Invoke-Volume ($common + @("--subtlex-new", "$SubtlexLimit"))
}
if ($Scope -in @("all", "phrases")) {
    Write-Host "=== Phrases: phrasal verbs + collocations (open CC BY 4.0 lists) ===" -ForegroundColor Cyan
    Invoke-Volume ($common + @("--phrases-only"))
}
if ($Scope -in @("all", "slang")) {
    Write-Host "=== American slang / informal US English ===" -ForegroundColor Cyan
    Invoke-Volume ($common + @("--slang-only"))
}

if ($DryRun) {
    Write-Host "DRY RUN OK: no LLM calls, no database changes." -ForegroundColor Green
    return
}

Write-Host "=== Verification: SQLite counts ===" -ForegroundColor Green
& $py -c "import sqlite3; c=sqlite3.connect(r'$dbPath'); print('units:', c.execute('SELECT COUNT(*) FROM units').fetchone()[0]); print('lexicon_items:', c.execute('SELECT COUNT(*) FROM lexicon_items').fetchone()[0]); print('by_source:', dict(c.execute('SELECT source, COUNT(*) FROM lexicon_items GROUP BY source').fetchall())); print('by_level:', dict(c.execute('SELECT cefr_level, COUNT(*) FROM lexicon_items GROUP BY cefr_level').fetchall())); c.close()"
Write-Host "DONE. Each source has its own checkpoint under backend\data\pipeline\volume_out; re-run to resume." -ForegroundColor Green
