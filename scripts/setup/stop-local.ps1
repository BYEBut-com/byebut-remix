param([switch]$Quiet, [string]$StateFile, [string]$SessionId)

$ErrorActionPreference = 'SilentlyContinue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtimeDir = Join-Path $root '.local-runtime'

function Stop-ProcessTree([int]$processId) {
  $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $processId"
  foreach ($child in $children) {
    Stop-ProcessTree -processId ([int]$child.ProcessId)
  }
  Stop-Process -Id $processId -Force
}

if ($StateFile) {
  $statePaths = @($StateFile)
} elseif ($SessionId) {
  $statePaths = @(Join-Path $runtimeDir "services-$SessionId.json")
} else {
  $statePaths = @(Get-ChildItem -Path $runtimeDir -Filter 'services*.json' -File | ForEach-Object { $_.FullName })
}

if ($statePaths.Count -eq 0) {
  if (-not $Quiet) { Write-Host 'No hay servicios ByeBut registrados para detener.' }
  exit 0
}
if (-not $StateFile -and -not $SessionId -and $statePaths.Count -gt 1) {
  throw 'Hay varias sesiones locales. Usa -SessionId con el identificador mostrado por status-local.ps1.'
}

foreach ($statePath in $statePaths) {
  if (-not (Test-Path $statePath)) { continue }
  $services = Get-Content $statePath -Raw | ConvertFrom-Json
  foreach ($service in @($services)) {
    $process = Get-Process -Id ([int]$service.pid) -ErrorAction SilentlyContinue
    if ($process) {
      $startTimeMatches = -not $service.startedAtUtcTicks -or
        $process.StartTime.ToUniversalTime().Ticks -eq [long]$service.startedAtUtcTicks
      if ($startTimeMatches) {
        Stop-ProcessTree -processId ([int]$service.pid)
        if (-not $Quiet) { Write-Host "Detenido: $($service.name) (PID $($service.pid))" }
      } elseif (-not $Quiet) {
        Write-Host "Omitido PID reutilizado: $($service.name) (PID $($service.pid))" -ForegroundColor Yellow
      }
    }
  }

  $sessionId = [System.IO.Path]::GetFileNameWithoutExtension($statePath) -replace '^services-', ''
  Remove-Item $statePath -Force
  Remove-Item (Join-Path $runtimeDir "supervisor-$sessionId.lock") -Force
}

# BICC cache service: lo levanta start-local.ps1 con su propio pid file.
$biccServiceScript = Join-Path $PSScriptRoot 'bicc\bicc-service.ps1'
if (Test-Path $biccServiceScript) {
  try {
    & pwsh -NoProfile -ExecutionPolicy Bypass -File $biccServiceScript -Action stop | Out-Null
  } catch {}
}

if (-not $Quiet) { Write-Host 'Servicios ByeBut detenidos; no se tocaron otros puertos.' -ForegroundColor Green }