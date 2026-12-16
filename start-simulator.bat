@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$raw = Get-Content -Raw -LiteralPath '%~f0'; $idx = $raw.IndexOf('#__PS_' + 'START__'); Invoke-Expression $raw.Substring($idx)"
exit /b %ERRORLEVEL%

#__PS_START__
$ErrorActionPreference = 'Stop'
$RootDir = Get-Location
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Producer-Consumer Synchronization Simulator Launcher" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $RootDir "engine\sync_engine.exe"))) {
    Write-Host "[SETUP] Building C synchronization engine..." -ForegroundColor Yellow
    & powershell -ExecutionPolicy Bypass -File (Join-Path $RootDir "scripts\build.ps1")
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not (Test-Path (Join-Path $RootDir "backend\node_modules"))) {
    Write-Host "[SETUP] Installing backend dependencies..." -ForegroundColor Yellow
    & npm --prefix (Join-Path $RootDir "backend") install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not (Test-Path (Join-Path $RootDir "frontend\node_modules"))) {
    Write-Host "[SETUP] Installing frontend dependencies..." -ForegroundColor Yellow
    & npm --prefix (Join-Path $RootDir "frontend") install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "[LAUNCH] Starting Backend (port 4000) and Frontend (port 5173)..." -ForegroundColor Green

$backendProc = $null
$frontendProc = $null

function Stop-ProcTree([int]$ProcessId) {
    if ($ProcessId -gt 0) {
        try { & taskkill /PID $ProcessId /T /F 2>$null | Out-Null } catch {}
    }
}

try {
    $backendProc = Start-Process -FilePath "node" `
        -ArgumentList "backend/server.js" `
        -WorkingDirectory $RootDir `
        -NoNewWindow -PassThru

    $frontendProc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm --prefix frontend run dev" `
        -WorkingDirectory $RootDir `
        -NoNewWindow -PassThru

    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Milliseconds 400
        if ($backendProc.HasExited -or $frontendProc.HasExited) {
            throw "One of the servers exited unexpectedly during startup."
        }
        try {
            $b = Invoke-RestMethod -Uri "http://localhost:4000/api/health" -TimeoutSec 2
            $f = Invoke-WebRequest -Uri "http://localhost:5173/" -UseBasicParsing -TimeoutSec 2
            if ($b.ok -and $b.engineRunning -and $f.StatusCode -eq 200) {
                $ready = $true
                break
            }
        } catch {}
    }

    if (-not $ready) {
        throw "Timed out waiting for Backend (4000) and Frontend (5173) to become ready."
    }

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host "  BOTH SERVERS ARE RUNNING AND ACTIVE!" -ForegroundColor Green
    Write-Host "  Frontend Dashboard : http://localhost:5173" -ForegroundColor White
    Write-Host "  Backend + C Engine : http://localhost:4000/api/health" -ForegroundColor White
    Write-Host "  Press Ctrl+C to stop both servers cleanly." -ForegroundColor Yellow
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host ""

    if (-not $env:NO_OPEN) {
        Start-Process "http://localhost:5173"
    }

    while (-not $backendProc.HasExited -and -not $frontendProc.HasExited) {
        Start-Sleep -Milliseconds 500
    }
} finally {
    Write-Host "`n[SHUTDOWN] Stopping Frontend, Backend, and C Engine..." -ForegroundColor Yellow
    if ($frontendProc) { Stop-ProcTree $frontendProc.Id }
    if ($backendProc) { Stop-ProcTree $backendProc.Id }
}
