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

function Test-Health($url) {
  if ([string]::IsNullOrWhiteSpace($url)) { return 'unknown' }
  try {
    $response = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 3 -SkipHttpErrorCheck
    return "http-$($response.StatusCode)"
  } catch {
    return 'unreachable'
  }
}

function Get-HealthUrl($service) {
  if (-not [string]::IsNullOrWhiteSpace($service.healthUrl)) { return $service.healthUrl }
  switch ($service.name) {
    'rust-sidecar' { return 'http://localhost:8080/health' }
    'backend' { return 'http://localhost:3002/api/ping' }
    'frontend' { return 'http://localhost:3000' }
    default { return $null }
  }
}

if (-not (Test-Path $statePath)) {
  Write-Host 'ByeBut local no está administrado por el supervisor.'
  exit 0
}

$services = Get-Content $statePath -Raw | ConvertFrom-Json
$hasFailure = $false
foreach ($service in @($services)) {
  $healthUrl = Get-HealthUrl $service
  $processState = if (Test-ProcessTree -processId ([int]$service.pid)) { 'running' } else { 'stopped' }
  $health = if ($processState -eq 'running') { Test-Health $healthUrl } else { 'not-checked' }
  if ($processState -ne 'running' -or $health -eq 'unreachable') { $hasFailure = $true }
  [pscustomobject]@{ service = $service.name; pid = $service.pid; process = $processState; health = $health; endpoint = $healthUrl; stdout = $service.stdout; stderr = $service.stderr }
}

if ($hasFailure) { exit 1 }