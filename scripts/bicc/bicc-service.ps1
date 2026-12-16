<#
.SYNOPSIS
  Manage the local BICC HTTP cache service (bicc-http-service).

.DESCRIPTION
  Actions:
    start   - Build the binary if missing and launch the service detached.
    stop    - Stop the service started by this script.
    status  - Report whether the service is healthy.
    restart - stop + start.

  The service listens on 127.0.0.1:$Port (default 8088, matching
  BICC_CACHE_URL in landing-next/.env.local) and persists its cache under
  <repo>\.bicc_http_cache (override with -CacheDir or BICC_CACHE_DIR).

.EXAMPLE
  pwsh -File scripts/bicc/bicc-service.ps1 -Action start
  pwsh -File scripts/bicc/bicc-service.ps1 -Action status
#>
param(
  [ValidateSet('start', 'stop', 'status', 'restart')]
  [string]$Action = 'status',
  [int]$Port = 8088,
  [string]$CacheDir = '',
  [ValidateSet('debug', 'release')]
  [string]$Configuration = 'debug',
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$runtimeDir = Join-Path $root '.local-runtime'
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
$pidPath = Join-Path $runtimeDir "bicc-service-$Port.pid"
$healthUrl = "http://127.0.0.1:$Port/health"

if (-not $CacheDir) {
  $CacheDir = Join-Path $root '.bicc_http_cache'
}
$CacheDir = [System.IO.Path]::GetFullPath($CacheDir)

function Test-BiccHealth {
  try {
    $response = Invoke-WebRequest -Uri $healthUrl -Method Get -TimeoutSec 3 -SkipHttpErrorCheck
    return $response.StatusCode -eq 200
  } catch {
    return $false
  }
}

function Get-BiccPid {
  if (-not (Test-Path $pidPath)) { return $null }
  $raw = (Get-Content $pidPath -Raw).Trim()
  $pidValue = 0
  if ([int]::TryParse($raw, [ref]$pidValue)) {
    $process = Get-Process -Id $pidValue -ErrorAction SilentlyContinue
    if ($process) { return $pidValue }
  }
  Remove-Item $pidPath -Force -ErrorAction SilentlyContinue
  return $null
}

function Stop-BiccService {
  $pidValue = Get-BiccPid
  if ($null -eq $pidValue) {
    Write-Host "BICC service no está corriendo (puerto $Port)." -ForegroundColor DarkGray
    return
  }
  Stop-Process -Id $pidValue -Force -ErrorAction SilentlyContinue
  Remove-Item $pidPath -Force -ErrorAction SilentlyContinue
  Write-Host "BICC service detenido (PID $pidValue)." -ForegroundColor Yellow
}

function Start-BiccService {
  if (Test-BiccHealth) {
    Write-Host "BICC service ya está saludable en $healthUrl; se reutiliza." -ForegroundColor Green
    return
  }

  $binary = Join-Path $root "target\$Configuration\bicc-http-service.exe"
  if (-not (Test-Path $binary)) {
    if ($SkipBuild) {
      throw "No se encontró $binary y se pasó -SkipBuild."
    }
    Write-Host "Compilando bicc-http-service ($Configuration)..." -ForegroundColor Cyan
    $buildArgs = @('build', '-p', 'rust-shared-modules', '--bin', 'bicc-http-service')
    if ($Configuration -eq 'release') { $buildArgs += '--release' }
    $cargoWrapper = Join-Path $env:USERPROFILE '.cargo/bin/cargo-serial.ps1'
    if (-not (Test-Path $cargoWrapper)) {
      # Fallback: wrapper canónico del repo (misma interfaz -CargoArguments).
      $cargoWrapper = Join-Path $PSScriptRoot '..\setup\cargo-serial.ps1'
    }
    Push-Location $root
    try {
      if (Test-Path $cargoWrapper) {
        & $cargoWrapper -CargoArguments $buildArgs
      } else {
        & cargo @buildArgs
      }
      if ($LASTEXITCODE -ne 0) { throw "cargo build falló con código $LASTEXITCODE." }
    } finally {
      Pop-Location
    }
    if (-not (Test-Path $binary)) {
      throw "El build terminó pero no existe $binary."
    }
  }

  $stdout = Join-Path $runtimeDir "bicc-service-$Port.out.log"
  $stderr = Join-Path $runtimeDir "bicc-service-$Port.err.log"

  $previousPort = [Environment]::GetEnvironmentVariable('BICC_PORT', 'Process')
  $previousCache = [Environment]::GetEnvironmentVariable('BICC_CACHE_DIR', 'Process')
  try {
    [Environment]::SetEnvironmentVariable('BICC_PORT', [string]$Port, 'Process')
    [Environment]::SetEnvironmentVariable('BICC_CACHE_DIR', $CacheDir, 'Process')
    $process = Start-Process -FilePath $binary -WorkingDirectory $root `
      -NoNewWindow -PassThru `
      -RedirectStandardOutput $stdout -RedirectStandardError $stderr
  } finally {
    [Environment]::SetEnvironmentVariable('BICC_PORT', $previousPort, 'Process')
    [Environment]::SetEnvironmentVariable('BICC_CACHE_DIR', $previousCache, 'Process')
  }

  Set-Content -Path $pidPath -Value $process.Id -Encoding ASCII
  Write-Host "BICC service iniciado (PID $($process.Id)) en $healthUrl" -ForegroundColor Green
  Write-Host "  Cache dir: $CacheDir" -ForegroundColor DarkGray
  Write-Host "  Logs:      $stdout / $stderr" -ForegroundColor DarkGray

  $deadline = (Get-Date).AddSeconds(60)
  do {
    if (Test-BiccHealth) {
      Write-Host 'BICC service saludable.' -ForegroundColor Green
      return
    }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $deadline)

  Write-Warning "BICC service no respondió /health en 60s. Revisá $stderr"
}

switch ($Action) {
  'start'   { Start-BiccService }
  'stop'    { Stop-BiccService }
  'restart' { Stop-BiccService; Start-BiccService }
  'status'  {
    $pidValue = Get-BiccPid
    if (Test-BiccHealth) {
      $pidLabel = if ($null -ne $pidValue) { "PID $pidValue" } else { 'externo' }
      Write-Host "BICC service: saludable en $healthUrl ($pidLabel)" -ForegroundColor Green
    } elseif ($null -ne $pidValue) {
      Write-Warning "BICC service: proceso vivo (PID $pidValue) pero /health no responde."
    } else {
      Write-Host "BICC service: detenido." -ForegroundColor DarkGray
    }
  }
}
