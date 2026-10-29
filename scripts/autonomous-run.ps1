# scripts/autonomous-run.ps1
param(
    [string]$TargetPath = "src",
    [string]$Pipeline = "code_quality_loop",
    [switch]$AutoApplyFixes = $false
)

Write-Host "ByeBut Autonomous Execution Script" -ForegroundColor Green
Write-Host "=====================================" -ForegroundColor Green
Write-Host ""

$exePath = "rust-autonomous-sidecar\target\release\rust-autonomous-sidecar.exe"
if (-not (Test-Path $exePath)) {
    $exePath = "target\release\rust-autonomous-sidecar.exe"
}

$sidecarProcess = $null
$startedLocally = $false

# Verificar si el sidecar ya está respondiendo en el puerto 8084
try {
    $check = Invoke-RestMethod -Uri "http://localhost:8084/health" -Method Get -TimeoutSec 2 -ErrorAction Stop
    Write-Host "Sidecar already running on port 8084 ($($check.status))" -ForegroundColor Cyan
} catch {
    Write-Host "Starting rust-autonomous-sidecar ($exePath)..." -ForegroundColor Yellow
    $sidecarProcess = Start-Process -FilePath $exePath -PassThru
    $startedLocally = $true
    Start-Sleep -Seconds 3
    Write-Host "Sidecar started on port 8084" -ForegroundColor Green
}

Write-Host ""
Write-Host "Executing pipeline: $Pipeline on target: $TargetPath" -ForegroundColor Yellow

$payload = @{
    pipeline_id = [guid]::NewGuid().ToString()
    pipeline_name = $Pipeline
    target_path = $TargetPath
    auto_apply_fixes = [bool]$AutoApplyFixes.IsPresent
} | ConvertTo-Json -Depth 10

try {
    $response = Invoke-RestMethod -Uri "http://localhost:8084/api/v1/autonomous/pipeline" -Method Post -Body $payload -ContentType "application/json"

    Write-Host "Pipeline Results:" -ForegroundColor Cyan
    Write-Host "   Total Tasks: $($response.total_tasks)" -ForegroundColor White
    Write-Host "   Successful:  $($response.successful)" -ForegroundColor Green
    Write-Host "   Failed:      $($response.failed)" -ForegroundColor Red
    Write-Host ""

    $reportPath = "autonomous-report-$(Get-Date -Format 'yyyyMMdd-HHmmss').json"
    $response | ConvertTo-Json -Depth 10 | Out-File -FilePath $reportPath -Encoding UTF8
    Write-Host "Report saved to: $reportPath" -ForegroundColor Green
} catch {
    Write-Host "Pipeline execution error: $_" -ForegroundColor Red
}

if ($startedLocally -and $sidecarProcess) {
    Write-Host "Stopping locally launched sidecar..." -ForegroundColor Yellow
    Stop-Process -Id $sidecarProcess.Id -Force
    Write-Host "Sidecar stopped" -ForegroundColor Green
}

Write-Host "Autonomous execution cycle completed!" -ForegroundColor Green
