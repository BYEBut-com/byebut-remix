<#
.SYNOPSIS
    BICC Autonomous Storage Optimizer (ByeBut Intelligent Compression Cache)
.DESCRIPTION
    Scans the ByeBut monorepo, preserves essential release binaries to bin/,
    purges massive intermediate build artifacts (debug .pdb, incremental compiler caches,
    stale .next outputs), and executes BICC cache verification.
#>

[CmdletBinding()]
param(
    [switch]$DryRun,
    [switch]$SkipNextCache
)

$ErrorActionPreference = "Continue"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "       BICC Autonomous Storage Optimizer (Production)       " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$repoRoot = (Resolve-Path "$PSScriptRoot\..").Path
Write-Host "[bicc] Repository Root: $repoRoot" -ForegroundColor Yellow

# 1. Ensure bin/ directory exists and critical BICC tools are secured
$binDir = Join-Path $repoRoot "bin"
if (!(Test-Path $binDir)) {
    New-Item -ItemType Directory -Path $binDir -Force | Out-Null
}

$biccDebug = Join-Path $repoRoot "target\debug\bicc.exe"
$biccDest = Join-Path $binDir "bicc.exe"
if ((Test-Path $biccDebug) -and !(Test-Path $biccDest)) {
    Copy-Item $biccDebug -Destination $biccDest -Force
    Write-Host "[bicc] Secured bicc.exe into bin/" -ForegroundColor Green
}

$httpDebug = Join-Path $repoRoot "target\release\bicc-http-service.exe"
$httpDest = Join-Path $binDir "bicc-http-service.exe"
if ((Test-Path $httpDebug) -and !(Test-Path $httpDest)) {
    Copy-Item $httpDebug -Destination $httpDest -Force
    Write-Host "[bicc] Secured bicc-http-service.exe into bin/" -ForegroundColor Green
}

# 2. Identify candidate bloat targets
$targetPatterns = @(
    "rust-sidecar\target",
    "rust-sidecar-core\target",
    "rust-autonomous-sidecar\target",
    "target",
    "rust-media-sidecar\target",
    "rust-prediction-sidecar\target",
    "rust-dev-core-gateway\target",
    "rust-game-dev-sidecar\target",
    "rust-shared-modules\target",
    "src-tauri\target"
)

if (!$SkipNextCache) {
    $targetPatterns += "landing-next\.next"
}

Write-Host "`n[bicc] Scanning repository for bloated cache & build directories..." -ForegroundColor Cyan

$targetsToClean = @()
$totalInitialBytes = [int64]0
$totalInitialFiles = [int64]0

foreach ($relPath in $targetPatterns) {
    $fullPath = Join-Path $repoRoot $relPath
    if (Test-Path $fullPath) {
        $bytes = [int64]0
        $files = 0
        try {
            $enum = [System.IO.Directory]::EnumerateFiles($fullPath, "*", [System.IO.SearchOption]::AllDirectories)
            foreach ($f in $enum) {
                try {
                    $bytes += (New-Object System.IO.FileInfo($f)).Length
                    $files++
                } catch {}
            }
        } catch {}

        $gb = [math]::Round($bytes / 1GB, 2)
        if ($gb -gt 0.01) {
            $targetsToClean += [PSCustomObject]@{
                Name = $relPath
                FullPath = $fullPath
                SizeGB = $gb
                SizeBytes = $bytes
                Files = $files
            }
            $totalInitialBytes += $bytes
            $totalInitialFiles += $files
            Write-Host ("  -> {0,-35} : {1,7:N2} GB ({2,6} files)" -f $relPath, $gb, $files) -ForegroundColor Gray
        }
    }
}

$totalInitialGB = [math]::Round($totalInitialBytes / 1GB, 2)
Write-Host "`n[bicc] Total Bloat Detected: $totalInitialGB GB across $totalInitialFiles files" -ForegroundColor Yellow

if ($DryRun) {
    Write-Host "[bicc] DRY-RUN mode active. No files were removed." -ForegroundColor Magenta
    exit 0
}

# 3. Preserve any release executables before cleaning
Write-Host "`n[bicc] Safeguarding release binaries to bin/ before cleanup..." -ForegroundColor Cyan
foreach ($target in $targetsToClean) {
    $releaseDir = Join-Path $target.FullPath "release"
    if (Test-Path $releaseDir) {
        Get-ChildItem -Path $releaseDir -Filter "*.exe" -File -ErrorAction SilentlyContinue | ForEach-Object {
            $destFile = Join-Path $binDir $_.Name
            if (!(Test-Path $destFile)) {
                Copy-Item $_.FullName -Destination $destFile -Force -ErrorAction SilentlyContinue
                Write-Host "   + Preserved: $($_.Name)" -ForegroundColor Green
            }
        }
    }
}

# 4. Perform atomic purge of the intermediate bloat directories
Write-Host "`n[bicc] Purging stale intermediate caches and compilation junk..." -ForegroundColor Cyan

$reclaimedBytes = [int64]0
$reclaimedFiles = 0

foreach ($target in $targetsToClean) {
    Write-Host ("   Cleaning {0} ({1:N2} GB)..." -f $target.Name, $target.SizeGB) -NoNewline
    try {
        # Fast removal via .NET or robocopy empty dir
        [System.IO.Directory]::Delete($target.FullPath, $true)
        $reclaimedBytes += $target.SizeBytes
        $reclaimedFiles += $target.Files
        Write-Host " [RECLAIMED]" -ForegroundColor Green
    } catch {
        # Fallback to PowerShell Remove-Item
        try {
            Remove-Item -LiteralPath $target.FullPath -Recurse -Force -ErrorAction Stop
            $reclaimedBytes += $target.SizeBytes
            $reclaimedFiles += $target.Files
            Write-Host " [RECLAIMED]" -ForegroundColor Green
        } catch {
            Write-Host " [LOCKED/SKIPPED: $($_.Exception.Message)]" -ForegroundColor Red
        }
    }
}

$reclaimedGB = [math]::Round($reclaimedBytes / 1GB, 2)

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "                 BICC OPTIMIZATION RESULTS                  " -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host (" Storage Reclaimed:        {0,7:N2} GB" -f $reclaimedGB) -ForegroundColor Green
Write-Host (" Files Purged:             {0,7:N0}" -f $reclaimedFiles) -ForegroundColor Green
Write-Host "------------------------------------------------------------" -ForegroundColor Cyan

# 5. Measure current repo size
Write-Host "[bicc] Measuring current repository properties..." -ForegroundColor Cyan
try {
    $currentBytes = [int64]0
    $currentFiles = 0
    foreach ($f in [System.IO.Directory]::EnumerateFiles($repoRoot, "*", [System.IO.SearchOption]::AllDirectories)) {
        try {
            $currentBytes += (New-Object System.IO.FileInfo($f)).Length
            $currentFiles++
        } catch {}
    }
    $currentGB = [math]::Round($currentBytes / 1GB, 2)
    Write-Host (" Current Repository Size:  {0,7:N2} GB" -f $currentGB) -ForegroundColor Green
    Write-Host (" Total Files Remaining:    {0,7:N0}" -f $currentFiles) -ForegroundColor Green
} catch {
    Write-Host "[bicc] Could not calculate total final repository size." -ForegroundColor Yellow
}

# 6. Verify BICC CLI is functional
Write-Host "`n[bicc] Verifying BICC CLI status..." -ForegroundColor Cyan
$biccExe = Join-Path $binDir "bicc.exe"
if (Test-Path $biccExe) {
    & $biccExe stats
}

Write-Host "`n[bicc] Optimization complete! Monorepo is lean and lightning-fast." -ForegroundColor Green

