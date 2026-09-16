param([switch]$Quiet)

$ErrorActionPreference = 'SilentlyContinue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtimeDir = Join-Path $root '.local-runtime'
$statePath = Join-Path $runtimeDir 'services.json'

function Stop-ProcessTree([int]$processId) {
  $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $processId"
  foreach ($child in $children) {
    Stop-ProcessTree -processId ([int]$child.ProcessId)
  }
  Stop-Process -Id $processId -Force
}

if (-not (Test-Path $statePath)) {
  if (-not $Quiet) { Write-Host 'No hay servicios ByeBut registrados para detener.' }
  exit 0
}

$services = Get-Content $statePath -Raw | ConvertFrom-Json
foreach ($service in @($services)) {
  if (Get-Process -Id ([int]$service.pid) -ErrorAction SilentlyContinue) {
    Stop-ProcessTree -processId ([int]$service.pid)
    if (-not $Quiet) { Write-Host "Detenido: $($service.name) (PID $($service.pid))" }
  }
}

Remove-Item $statePath -Force
if (-not $Quiet) { Write-Host 'Servicios ByeBut detenidos; no se tocaron otros puertos.' -ForegroundColor Green }