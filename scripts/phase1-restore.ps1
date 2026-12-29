# Phase 1 Restore: Bring back non-critical sidecars after E2E tests pass
# Usage: ./scripts/phase1-restore.ps1
# Prerequisites: RAM <70%, E2E tests passing

Write-Host "=== Phase 1 Restore: Restarting Sidecars ===" -ForegroundColor Green
Write-Host ""

# Check RAM before restoring
$hostCheck = pm2 list | Select-String "host metrics"
Write-Host "Current host metrics:" -ForegroundColor Yellow
Write-Host "  $hostCheck" -ForegroundColor Cyan

# Parse RAM usage
if ($hostCheck -match "ram usage: (\d+)\.") {
  $ram = [int]$matches[1]
  if ($ram -gt 75) {
    Write-Host "⚠️  WARNING: Host RAM at $ram% (>75%)" -ForegroundColor Red
    Write-Host "   Consider waiting before restoring sidecars" -ForegroundColor Yellow
    $confirm = Read-Host "   Continue anyway? (y/n)"
    if ($confirm -ne "y") {
      Write-Host "Restore cancelled" -ForegroundColor Yellow
      exit 0
    }
  }
}

Write-Host ""
Write-Host "Restarting non-critical sidecars..." -ForegroundColor Yellow

$NonCritical = @(
  "byebut-env-signals",
  "byebut-canonical-rotate",
  "byebut-debate-gen",
  "byebut-debate-dispatch",
  "byebut-debt-triage",
  "byebut-etl-swarm",
  "byebut-improvement-auto-apply",
  "byebut-knowledge-harvest",
  "byebut-kaggle-token-refresh",
  "byebut-prediction-calibrate",
  "byebut-swarm-bench",
  "byebut-duo-loop",
  "byebut-capability-loop",
  "byebut-sidecar-l1"
)

foreach ($sidecar in $NonCritical) {
  Write-Host "  Restarting: $sidecar" -ForegroundColor Gray
  pm2 start $sidecar 2>&1 | Out-Null
  Start-Sleep -Milliseconds 100
}

Write-Host ""
Write-Host "Waiting for sidecars to stabilize..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

Write-Host ""
Write-Host "Verification:" -ForegroundColor Green
pm2 list | Out-String | Write-Host

Write-Host ""
Write-Host "Next: npm run session:check" -ForegroundColor Green
