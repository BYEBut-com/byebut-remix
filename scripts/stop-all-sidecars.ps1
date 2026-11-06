# Stop All Rust Sidecars
# PowerShell script to stop all running ByeBut Rust sidecars

$ErrorActionPreference = "Continue"

# Colors
$Green = "`e[32m"
$Red = "`e[31m"
$Yellow = "`e[33m"
$Cyan = "`e[36m"
$Reset = "`e[0m"

function Write-ColorOutput {
    param([string]$Message, [string]$Color = $Reset)
    Write-Host "${Color}${Message}${Reset}"
}

function Write-Header {
    param([string]$Text)
    Write-ColorOutput "================================================" $Cyan
    Write-ColorOutput $Text $Cyan
    Write-ColorOutput "================================================" $Cyan
}

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogsDir = Join-Path $RepoRoot "logs"
$PidsFile = Join-Path $LogsDir "sidecar-pids.txt"

Write-Header "Stopping All Rust Sidecars"

$StoppedCount = 0

# Try to load PIDs from file
if (Test-Path $PidsFile) {
    $Pids = Get-Content $PidsFile
    Write-ColorOutput "Found $($Pids.Count) process IDs from file" $Cyan

    foreach ($procId in $Pids) {
        try {
            $process = Get-Process -Id $procId -ErrorAction SilentlyContinue
            if ($null -ne $process) {
                Write-ColorOutput "Stopping process $procId ($($process.ProcessName))..." $Yellow
                Stop-Process -Id $procId -Force
                Write-ColorOutput "✓ Stopped process $procId" $Green
                $StoppedCount++
            } else {
                Write-ColorOutput "⚠ Process $procId not found" $Yellow
            }
        } catch {
            Write-ColorOutput "✗ Failed to stop process $procId`: $_" $Red
        }
    }

    # Remove the PIDs file
    Remove-Item $PidsFile -Force
    Write-ColorOutput "Removed PIDs file" $Green
} else {
    Write-ColorOutput "No PIDs file found, trying to find cargo processes..." $Yellow

    # Find all cargo processes
    $cargoProcesses = Get-Process -Name "cargo" -ErrorAction SilentlyContinue
    if ($null -ne $cargoProcesses) {
        foreach ($process in $cargoProcesses) {
            Write-ColorOutput "Stopping cargo process $($process.Id)..." $Yellow
            Stop-Process -Id $process.Id -Force
            Write-ColorOutput "✓ Stopped cargo process $($process.Id)" $Green
            $StoppedCount++
        }
    } else {
        Write-ColorOutput "No cargo processes found" $Yellow
    }
}

Write-Host ""
Write-Header "Stop Summary"

Write-ColorOutput "Total processes stopped: $StoppedCount" $Green

Write-Host ""
Write-ColorOutput "All sidecars have been stopped" $Green
$CorrectLogsDir = Join-Path $RepoRoot "logs"
Write-ColorOutput "Logs are still available in: $CorrectLogsDir" $Cyan
