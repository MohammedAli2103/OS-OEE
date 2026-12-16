$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$EngineDir = Join-Path $RootDir "engine"
$OutBin = Join-Path $EngineDir "sync_engine.exe"

# Ensure GCC from WinLibs is discoverable even in a fresh shell before PATH refresh
if (-not (Get-Command gcc -ErrorAction SilentlyContinue)) {
    $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $MachinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $env:PATH = "$UserPath;$MachinePath;$env:PATH"
}

if (-not (Get-Command gcc -ErrorAction SilentlyContinue)) {
    $Found = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter "gcc.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($Found) {
        $env:PATH = "$($Found.DirectoryName);$env:PATH"
    }
}

if (-not (Get-Command gcc -ErrorAction SilentlyContinue)) {
    Write-Error "GCC compiler not found. Install WinLibs (winget install BrechtSanders.WinLibs.POSIX.UCRT) or use WSL2 Ubuntu."
}

Write-Host "Building C synchronization engine -> $OutBin"
& gcc -Wall -Wextra -O2 -pthread (Join-Path $EngineDir "main.c") (Join-Path $EngineDir "synchronization.c") -o $OutBin -static -lpthread
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}
Write-Host "Build complete: $OutBin"
