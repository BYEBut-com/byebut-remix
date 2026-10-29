# BYEBUT PROPRIETARY - TRADE SECRET
# CHRONOS Build Optimization Script (PowerShell)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$WorkspaceRoot = Split-Path -Parent $ScriptDir

# Check if prediction sidecar is running
try {
    $response = Invoke-WebRequest -Uri "http://127.0.0.1:8087/health" -UseBasicParsing -TimeoutSec 2
} catch {
    Write-Host "❌ Prediction sidecar not running. Please start it first:" -ForegroundColor Red
    Write-Host "   cd rust-prediction-sidecar; cargo run"
    exit 1
}

# Get current workspace
if ($args.Count -eq 0) {
    $CargoDir = $WorkspaceRoot
} else {
    $CargoDir = $args[0]
}

if (-not (Test-Path "$CargoDir\Cargo.toml")) {
    Write-Host "❌ Cargo.toml not found in $CargoDir" -ForegroundColor Red
    exit 1
}

Write-Host "🚀 CHRONOS Build Optimization" -ForegroundColor Cyan
Write-Host "📁 Workspace: $CargoDir"
Write-Host ""

# Parse Cargo.toml for dependencies
$deps = @()
$cargoContent = Get-Content "$CargoDir\Cargo.toml" -Raw
$inDeps = $false
foreach ($line in $cargoContent -split "`n") {
    if ($line -match '^\[dependencies\]') {
        $inDeps = $true
        continue
    }
    if ($inDeps -and $line -match '^\[') {
        break
    }
    if ($inDeps -and $line -match '^(\w+)\s*=') {
        $deps += $matches[1]
    }
}

Write-Host "📦 Dependencies detected:" -ForegroundColor Yellow
foreach ($dep in $deps) {
    Write-Host "   - $dep"
}
Write-Host ""

# Prepare CHRONOS request
$manifestDeps = @()
foreach ($dep in $deps) {
    $manifestDeps += @{
        name = $dep
        version = "^1.0"
        source = "cargo"
    }
}

# Call CHRONOS orchestrate endpoint
Write-Host "🔬 Analyzing dependencies with CHRONOS..." -ForegroundColor Cyan

$body = @{
    manifest_deps = $manifestDeps
    conflict_pairs = @()
    crates = @("rust-shared-modules", "rust-sidecar-core")
    dag_dependencies = @{
        "rust-sidecar-core" = @("rust-shared-modules")
    }
} | ConvertTo-Json -Depth 10

try {
    $response = Invoke-WebRequest -Uri "http://127.0.0.1:8087/api/v1/predictions/chronos/orchestrate" `
        -Method POST `
        -ContentType "application/json" `
        -Body $body `
        -UseBasicParsing

    $responseData = $response.Content | ConvertFrom-Json

    Write-Host ""
    Write-Host "📊 CHRONOS Analysis Result:" -ForegroundColor Green
    $responseData | ConvertTo-Json -Depth 10
    Write-Host ""

    Write-Host "⚡ Build Optimization:" -ForegroundColor Yellow
    Write-Host "   - Total stages: $($responseData.optimization.total_stages)"
    Write-Host "   - Estimated duration: $($responseData.optimization.estimated_duration_ms)ms"
    Write-Host "   - Speedup: $($responseData.optimization.speedup_factor)x"
    Write-Host ""

    if ($responseData.cache_manifest.Count -gt 0) {
        Write-Host "💾 BICC Cache Entries:" -ForegroundColor Yellow
        foreach ($entry in $responseData.cache_manifest) {
            Write-Host "   - $($entry.bicc_uri)"
        }
    }

    Write-Host ""
    Write-Host "✅ CHRONOS analysis complete" -ForegroundColor Green
    Write-Host ""
    Write-Host "💡 Recommended next steps:" -ForegroundColor Cyan
    Write-Host "   1. Review conflicts detected (if any)"
    Write-Host "   2. Apply BICC cache to accelerate builds"
    Write-Host "   3. Use parallel build stages based on DAG"

} catch {
    Write-Host "❌ Failed to call CHRONOS endpoint: $_" -ForegroundColor Red
    exit 1
}
