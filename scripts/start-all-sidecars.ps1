# Start All Rust Sidecars
# PowerShell script to launch all ByeBut Rust sidecars in parallel

$ErrorActionPreference = "Continue"

# Colors
$Green = "`e[32m"
$Red = "`e[31m"
$Yellow = "`e[33m"
$Blue = "`e[34m"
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

# Sidecar configuration
$Sidecars = @(
    # Temporarily skip rust-sidecar-core due to PostgreSQL dependency issues
    # @{
    #     Name = "rust-sidecar-core"
    #     Path = "rust-sidecar-core"
    #     Port = 8080
    #     HealthPath = "/health"
    #     Description = "5 Superpoderes + DRP + ESG"
    # },
    @{
        Name = "rust-media-sidecar"
        Path = "rust-media-sidecar"
        Port = 8083
        HealthPath = "/health"
        Description = "Neural Media Studio"
    },
    @{
        Name = "rust-autonomous-sidecar"
        Path = "rust-autonomous-sidecar"
        Port = 8084
        HealthPath = "/health"
        Description = "Autonomous Execution"
    },
    @{
        Name = "rust-prediction-sidecar"
        Path = "rust-prediction-sidecar"
        Port = 8087
        HealthPath = "/live"
        Description = "Prediction Engine + 6 Innovation Engines"
    },
    @{
        Name = "rust-dev-core-gateway"
        Path = "rust-dev-core-gateway"
        Port = 4040
        HealthPath = "/health"
        Description = "NEXUS Mesh Orchestrator"
    }
)

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LogsDir = Join-Path $RepoRoot "logs"
$Processes = @()

# Create logs directory
if (-not (Test-Path $LogsDir)) {
    New-Item -ItemType Directory -Path $LogsDir | Out-Null
    Write-ColorOutput "Created logs directory: $LogsDir" $Green
}

Write-Header "Starting All Rust Sidecars"

# Function to check if port is in use
function Test-PortInUse {
    param([int]$Port)
    try {
        $connection = New-Object System.Net.Sockets.TcpClient
        $connection.Connect("127.0.0.1", $Port)
        $connection.Close()
        return $true
    } catch {
        return $false
    }
}

# Function to wait for health check
function Wait-ForHealth {
    param(
        [string]$Url,
        [int]$TimeoutSeconds = 30
    )

    $startTime = Get-Date
    while (((Get-Date) - $startTime).TotalSeconds -lt $TimeoutSeconds) {
        try {
            $response = Invoke-RestMethod -Uri $Url -Method Get -TimeoutSec 2
            # Check if status is "healthy", "alive", or "degraded" (degraded means running but DB unavailable)
            if ($response.status -eq "healthy" -or $response.status -eq "alive" -or $response.status -eq "degraded" -or $response.live -eq $true -or $response.ready -eq $true) {
                return $true
            }
        } catch {
            # Ignore errors and retry
        }
        Start-Sleep -Seconds 1
    }
    return $false
}

# Start each sidecar
foreach ($sidecar in $Sidecars) {
    $sidecarPath = Join-Path $RepoRoot $sidecar.Path

    if (-not (Test-Path $sidecarPath)) {
        Write-ColorOutput "⚠ Path not found: $sidecarPath - skipping" $Yellow
        continue
    }

    # Check if port is already in use
    if (Test-PortInUse -Port $sidecar.Port) {
        Write-ColorOutput "⚠ Port $($sidecar.Port) already in use - skipping $($sidecar.Name)" $Yellow
        continue
    }

    Write-ColorOutput "Starting $($sidecar.Name) on port $($sidecar.Port)..." $Blue
    Write-ColorOutput "  Description: $($sidecar.Description)" $Blue

    $logFile = Join-Path $LogsDir "$($sidecar.Name).log"
    $errorLogFile = Join-Path $LogsDir "$($sidecar.Name)-error.log"

    # Start the sidecar in background
    $process = Start-Process -FilePath "cargo" -ArgumentList "run" -WorkingDirectory $sidecarPath -NoNewWindow -RedirectStandardOutput $logFile -RedirectStandardError $errorLogFile -PassThru

    if ($null -eq $process) {
        Write-ColorOutput "✗ Failed to start $($sidecar.Name)" $Red
        continue
    }

    $Processes += @{
        Name = $sidecar.Name
        Process = $process
        Port = $sidecar.Port
        HealthPath = $sidecar.HealthPath
        LogFile = $logFile
    }

    Write-ColorOutput "✓ $($sidecar.Name) started (PID: $($process.Id))" $Green
    Write-ColorOutput "  Log: $logFile" $Green
}

Write-Host ""
Write-Header "Waiting for Sidecars to be Healthy"

# Wait for all sidecars to be healthy
$HealthyCount = 0
foreach ($procInfo in $Processes) {
    $healthUrl = "http://127.0.0.1:$($procInfo.Port)$($procInfo.HealthPath)"

    Write-ColorOutput "Checking $($procInfo.Name) health at $healthUrl..." $Blue

    if (Wait-ForHealth -Url $healthUrl -TimeoutSeconds 30) {
        Write-ColorOutput "✓ $($procInfo.Name) is healthy" $Green
        $HealthyCount++
    } else {
        Write-ColorOutput "✗ $($procInfo.Name) failed health check" $Red
    }
}

Write-Host ""
Write-Header "Startup Summary"

Write-ColorOutput "Total sidecars started: $($Processes.Count)" $Cyan
Write-ColorOutput "Healthy sidecars: $HealthyCount" $Green
Write-ColorOutput "Failed sidecars: $($Processes.Count - $HealthyCount)" $Red

Write-Host ""
Write-ColorOutput "Sidecar Status:" $Cyan
foreach ($procInfo in $Processes) {
    $status = if (Test-PortInUse -Port $procInfo.Port) { "Running" } else { "Stopped" }
    $color = if ($status -eq "Running") { $Green } else { $Red }
    Write-ColorOutput "  $($procInfo.Name): $status (port $($procInfo.Port))" $color
}

Write-Host ""
Write-ColorOutput "Logs directory: $LogsDir" $Cyan
Write-ColorOutput "To stop all sidecars, run: .\scripts\stop-all-sidecars.ps1" $Yellow
Write-ColorOutput "To view logs, run: Get-Content $LogsDir\*.log" $Yellow

# Export process IDs for cleanup
$ProcessIds = $Processes | ForEach-Object { $_.Process.Id }
$ProcessIds | Out-File -FilePath (Join-Path $LogsDir "sidecar-pids.txt") -Encoding UTF8

Write-Host ""
Write-ColorOutput "Process IDs saved to: $LogsDir\sidecar-pids.txt" $Green
