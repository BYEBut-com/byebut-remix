$ErrorActionPreference = 'SilentlyContinue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$statePath = Join-Path $root '.local-runtime/services.json'

function Test-ProcessTree([int]$processId) {
  if (Get-Process -Id $processId -ErrorAction SilentlyContinue) { return $true }
  $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $processId"
  foreach ($child in $children) {
    if (Test-ProcessTree -processId ([int]$child.ProcessId)) { return $true }
  }
  return $false
}

if (-not (Test-Path $statePath)) {
  Write-Host 'ByeBut local no está administrado por el supervisor.'
  exit 0
}

$services = Get-Content $statePath -Raw | ConvertFrom-Json
foreach ($service in @($services)) {
  $state = if (Test-ProcessTree -processId ([int]$service.pid)) { 'running' } else { 'stopped' }
  [pscustomobject]@{ service = $service.name; pid = $service.pid; state = $state; stdout = $service.stdout; stderr = $service.stderr }
}