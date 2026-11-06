# PowerShell script para ejecutar validación de predictores via autonomous sidecar

$ErrorActionPreference = "Stop"

cd "C:\Users\byebu\Desktop\ByeBut Remix"

# Iniciar autonomous sidecar en background
cd rust-autonomous-sidecar
$process = Start-Process -FilePath "cargo" -ArgumentList "run" -PassThru -WindowStyle Hidden

# Esperar a que el servicio inicie
Write-Host "Esperando a que rust-autonomous-sidecar inicie..."
Start-Sleep -Seconds 10

# Invocar al agente de validación
Write-Host "Invocando PredictionValidationAgent..."
$body = @{
    task_id = "validate-predictors-2026-11-06"
    task_type = "validate_predictors"
    parameters = @{
        predictor_files = @(
            "rust-sidecar/src/modules/unified_prediction_engine.rs",
            "rust-sidecar/src/modules/market_research_engine.rs",
            "rust-sidecar/src/modules/technology_fusion_engine.rs",
            "rust-sidecar/src/modules/prediction_learning.rs"
        )
    }
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "http://127.0.0.1:8084/api/v1/autonomous/execute" `
        -Method Post `
        -ContentType "application/json" `
        -Body $body

    Write-Host "Response:"
    $response | ConvertTo-Json -Depth 10
} catch {
    Write-Host "Error invoking agent: $_"
} finally {
    # Matar el sidecar
    Stop-Process -Id $process.Id -Force
}
