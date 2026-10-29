# Git Pre-Push Hook for ByeBut Zero-Touch Autonomous Development Loop
# This hook runs automation agents before allowing git push

$ErrorActionPreference = "Stop"

Write-Host "🚀 Running ByeBut Zero-Touch Autonomous Development Loop pre-push validation..." -ForegroundColor Cyan

# Get the script directory
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir
$RustSidecar = Join-Path $ProjectRoot "rust-sidecar"

# Check if rust-sidecar exists
if (-not (Test-Path $RustSidecar)) {
    Write-Host "⚠️  Warning: rust-sidecar not found, skipping validation" -ForegroundColor Yellow
    exit 0
}

Set-Location $RustSidecar

# Run the automation test
Write-Host "🔍 Running automation validation..." -ForegroundColor Cyan
$testResult = cargo test --test test_automation_loop -- --nocapture

# Check the result
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ All validations passed. Push allowed." -ForegroundColor Green
    exit 0
} else {
    Write-Host "❌ Validation failed. Push blocked." -ForegroundColor Red
    Write-Host "   Fix the issues before pushing." -ForegroundColor Red
    exit 1
}
