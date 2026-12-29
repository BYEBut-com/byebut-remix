# Step 2: Reduce prediction-sidecar memory footprint
# Optimize: batch size, cache TTL, report cache

Write-Host "=== Step 2: Optimize Prediction Sidecar Memory ===" -ForegroundColor Green

# Update prediction-sidecar .env with memory-optimized settings
$predictionEnv = "rust-prediction-sidecar\.env"

# Check if .env exists, create from .env.example if not
if (-Not (Test-Path $predictionEnv)) {
  Write-Host "Creating $predictionEnv from .env.example..." -ForegroundColor Yellow
  Copy-Item "$predictionEnv.example" $predictionEnv -ErrorAction SilentlyContinue
}

# Optimize settings for lower RAM
$settings = @{
  "BYEBUT_BATTERY_BATCH_SIZE" = "32"              # Default ~100, reduce to 32
  "BYEBUT_BATTERY_CACHE_TTL_SECS" = "600"         # Default 300, increase to 600 (refresh less often)
  "BYEBUT_REPORT_CACHE_TTL_SECS" = "900"          # Increase from 300 to 900
  "BYEBUT_PREDICTION_MAX_PARALLEL" = "2"          # Reduce parallel embeddings
  "BYEBUT_EMBED_BATCH_SIZE" = "8"                 # Reduce from 16 to 8
  "BYEBUT_PROCESS_PRIORITY" = "below_normal"      # Already set, but confirm
}

Write-Host "Applying memory optimizations..." -ForegroundColor Yellow
foreach ($key in $settings.Keys) {
  $value = $settings[$key]
  Write-Host "  $key = $value" -ForegroundColor Gray
  
  # Update or add the setting
  if (Select-String -Path $predictionEnv -Pattern "^$key=" -Quiet) {
    (Get-Content $predictionEnv) -replace "^$key=.*", "$key=$value" | Set-Content $predictionEnv
  } else {
    Add-Content $predictionEnv "`n$key=$value"
  }
}

Write-Host ""
Write-Host "Restarting prediction-sidecar with optimized settings..." -ForegroundColor Yellow
pm2 restart byebut-prediction-sidecar --update-env 2>&1 | Out-Null

Start-Sleep -Seconds 5

# Verify restart successful
$health = pm2 describe byebut-prediction-sidecar | Select-String "online"
if ($health) {
  Write-Host "  ✓ Prediction sidecar restarted successfully" -ForegroundColor Green
} else {
  Write-Host "  ✗ Prediction sidecar failed to restart" -ForegroundColor Red
}

Write-Host ""
Write-Host "Memory settings updated. Next: npm run session:check" -ForegroundColor Green
