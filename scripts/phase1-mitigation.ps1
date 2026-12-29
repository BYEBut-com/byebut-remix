# Phase 1 Mitigation: Free ~200MB RAM by killing non-critical sidecars
# Usage: ./scripts/phase1-mitigation.ps1
# Restore: pm2 start ecosystem.config.cjs (after OOM resolved)

Write-Host "=== Phase 1 Mitigation: Freeing RAM ===" -ForegroundColor Green
Write-Host "Current host RAM: 93.4% (CRITICAL)" -ForegroundColor Red
Write-Host ""

# Non-critical sidecars (can safely kill for E2E tests)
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
  "byebut-sidecar-l1"      # Monolito Blockchain L1 (bloated, can restart later)
)

Write-Host "Stopping non-critical sidecars..." -ForegroundColor Yellow
foreach ($sidecar in $NonCritical) {
  $proc = pm2 list | Select-String $sidecar
  if ($proc) {
    Write-Host "  Stopping: $sidecar" -ForegroundColor Gray
    pm2 stop $sidecar 2>&1 | Out-Null
  }
}

Write-Host "Verifying critical services are still online..." -ForegroundColor Yellow
$Critical = @(
  "byebut-landing",
  "byebut-api",
  "byebut-autonomous-sidecar",
  "byebut-prediction-sidecar",
  "byebut-media-sidecar",
  "byebut-llm-sidecar",
  "byebut-sidecar-core",
  "byebut-game-dev-sidecar",
  "byebut-dev-gateway",
  "byebut-ws-server"
)

foreach ($sidecar in $Critical) {
  $proc = pm2 describe $sidecar 2>&1 | Select-String "online"
  if ($proc) {
    Write-Host "  ✓ $sidecar" -ForegroundColor Green
  } else {
    Write-Host "  ✗ $sidecar OFFLINE" -ForegroundColor Red
  }
}

Write-Host ""
Write-Host "Checking host resources..." -ForegroundColor Yellow
$hostMetrics = pm2 list | Select-String "host metrics"
Write-Host "  $hostMetrics" -ForegroundColor Cyan

Write-Host ""
Write-Host "Next steps:" -ForegroundColor Green
Write-Host "1. Wait 10s for PM2 to stabilize"
Write-Host "2. Check health: npm run session:check"
Write-Host "3. Run E2E: npm run test:e2e"
Write-Host "4. After tests pass: ./scripts/phase1-restore.ps1 to restart sidecars"
Write-Host ""
