$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtimeDir = Join-Path $root '.local-runtime'
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

$sidecar = @{
  Name = 'rust-autonomous-sidecar'
  Directory = Join-Path $root 'rust-autonomous-sidecar'
  Binary = 'rust-autonomous-sidecar'
  HealthUrl = 'http://127.0.0.1:8084/health'
  Port = 8084
  Environment = @{
    HOST = '127.0.0.1'
    RUST_AUTONOMOUS_SIDECAR_PORT = '8084'
    RUST_LOG = 'info'
  }
}

$binaryPath = Join-Path $sidecar.Directory "target\release\$($sidecar.Binary).exe"
if (-not (Test-Path -LiteralPath $binaryPath)) {
  $binaryPath = Join-Path $sidecar.Directory "target\debug\$($sidecar.Binary).exe"
}
if (-not (Test-Path -LiteralPath $binaryPath)) {
  $binaryPath = Join-Path $sidecar.Directory "target\debug\$($sidecar.Binary)"
}
if (-not (Test-Path -LiteralPath $binaryPath)) {
  throw "No se encontró el binario para $($sidecar.Name): $binaryPath"
}

Write-Host "Iniciando $($sidecar.Name) desde: $binaryPath" -ForegroundColor Cyan

$stdout = Join-Path $runtimeDir "$($sidecar.Name).out.log"
$stderr = Join-Path $runtimeDir "$($sidecar.Name).err.log"

$previousEnvironment = @{}
foreach ($key in $sidecar.Environment.Keys) {
  $previousEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
  [Environment]::SetEnvironmentVariable($key, [string]$sidecar.Environment[$key], 'Process')
}

try {
  $process = Start-Process -FilePath $binaryPath -WorkingDirectory $sidecar.Directory `
    -NoNewWindow -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr

  Write-Host "Proceso iniciado con PID: $($process.Id)" -ForegroundColor Green
  Write-Host "Health URL: $($sidecar.HealthUrl)" -ForegroundColor Cyan
  Write-Host "Logs: $stdout, $stderr" -ForegroundColor Gray

  Start-Sleep -Seconds 3

  try {
    $response = Invoke-WebRequest -Uri $sidecar.HealthUrl -Method Get -TimeoutSec 5
    if ($response.StatusCode -eq 200) {
      Write-Host "Sidecar saludable!" -ForegroundColor Green
      Write-Host $response.Content -ForegroundColor Gray
    } else {
      Write-Host "Health check respondió con status: $($response.StatusCode)" -ForegroundColor Yellow
    }
  } catch {
    Write-Host "Health check falló: $_" -ForegroundColor Yellow
  }
} finally {
  foreach ($key in $previousEnvironment.Keys) {
    [Environment]::SetEnvironmentVariable($key, $previousEnvironment[$key], 'Process')
  }
}
