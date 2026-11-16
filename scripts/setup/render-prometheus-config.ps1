# Renderiza monitoring/prometheus.yml desde prometheus.yml.tpl.
# La API key NUNCA se commitea: el .yml renderizado está en .gitignore.
# Correr antes de `docker compose -f docker-compose.logging.yml up -d prometheus`.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path $root '.env'
$tpl = Join-Path $root 'monitoring\prometheus.yml.tpl'
$out = Join-Path $root 'monitoring\prometheus.yml'

$key = $null
foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*SIDECAR_API_KEY\s*=\s*(.+?)\s*$') { $key = $Matches[1].Trim('"', "'", ' '); break }
}
if (-not $key) { throw "SIDECAR_API_KEY no encontrada en $envFile" }

$rendered = (Get-Content $tpl -Raw) -replace '__SIDECAR_API_KEY__', $key
# UTF8 sin BOM — el parser YAML de Prometheus no tolera BOM.
[System.IO.File]::WriteAllText($out, $rendered, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "prometheus.yml renderizado (key len=$($key.Length), no impresa)"
