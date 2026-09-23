$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtimeDir = Join-Path $root '.local-runtime'
$statePath = Join-Path $runtimeDir 'services.json'
$lockPath = Join-Path $runtimeDir 'supervisor.lock'
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

if (Test-Path $lockPath) {
  $existingSupervisorId = [int](Get-Content $lockPath -Raw)
  if (Get-Process -Id $existingSupervisorId -ErrorAction SilentlyContinue) {
    throw "Ya existe un administrador de runtimes locales ByeBut activo (PID $existingSupervisorId). Usá npm run local:stop:win antes de iniciar otro."
  }
  Remove-Item $lockPath -Force
}
New-Item -ItemType File -Path $lockPath -Force -ErrorAction Stop | Out-Null
Set-Content -Path $lockPath -Value $PID -Encoding ASCII

function Wait-ForHttp($url, $name, $timeoutSeconds = 900) {
  $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  do {
    try {
      $response = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 3 -SkipHttpErrorCheck
      if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 500) {
        Write-Host "  $name listo: $url" -ForegroundColor Green
        return
      }
    } catch {
      # The process may still be compiling or booting.
    }
    Wait-Event -Timeout 1 | Remove-Event -ErrorAction SilentlyContinue
  } while ((Get-Date) -lt $deadline)

  throw "$name no estuvo disponible en $url dentro de ${timeoutSeconds}s"
}

function Start-LocalService($name, $filePath, $arguments, $workingDirectory, $healthUrl) {
  $stdout = Join-Path $runtimeDir "$name.out.log"
  $stderr = Join-Path $runtimeDir "$name.err.log"
  $process = Start-Process -FilePath $filePath -ArgumentList $arguments `
    -WorkingDirectory $workingDirectory -NoNewWindow -PassThru `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr

  return [pscustomobject]@{
    name = $name
    pid = $process.Id
    healthUrl = $healthUrl
    stdout = $stdout
    stderr = $stderr
  }
}

function Save-ServiceState {
  if ($services.Count -gt 0) {
    @($services) | ConvertTo-Json -Depth 4 | Set-Content -Path $statePath -Encoding UTF8
  }
}

& (Join-Path $PSScriptRoot 'stop-local.ps1') -Quiet

$services = @()
try {
  Write-Host 'Iniciando runtimes locales de ByeBut...' -ForegroundColor Cyan

  $rustDirectory = Join-Path $root 'rust-sidecar'
  $rustRelease = Join-Path $rustDirectory 'target/release/byebut-sidecar.exe'
  if (Test-Path $rustRelease) {
    $services += Start-LocalService 'rust-sidecar' $rustRelease @() $rustDirectory 'http://localhost:8080/health'
  } else {
    Write-Host 'No existe el binario release del sidecar; compilando Rust por primera vez...' -ForegroundColor Yellow
    $services += Start-LocalService 'rust-sidecar' 'cargo.exe' @('run', '--release') $rustDirectory 'http://localhost:8080/health'
  }
  Save-ServiceState
  Wait-ForHttp 'http://localhost:8080/health' 'Rust sidecar'

  $services += Start-LocalService 'backend' 'npm.cmd' @('run', 'dev:server') $root 'http://localhost:3002/api/ping'
  Save-ServiceState
  Wait-ForHttp 'http://localhost:3002/api/ping' 'Backend'

  $services += Start-LocalService 'frontend' 'npm.cmd' @('run', 'dev') $root 'http://localhost:3000'
  Save-ServiceState
  Wait-ForHttp 'http://localhost:3000' 'Frontend'

  Save-ServiceState

  Write-Host ''
  Write-Host 'ByeBut local listo.' -ForegroundColor Green
  Write-Host '  Frontend:    http://localhost:3000'
  Write-Host '  Backend API: http://localhost:3002'
  Write-Host '  Rust:        http://localhost:8080/health'
  Write-Host ''
  Write-Host 'Mantené esta terminal abierta. Ctrl+C detiene solo estos tres procesos locales.' -ForegroundColor Yellow

  while (($services | Where-Object { Get-Process -Id $_.pid -ErrorAction SilentlyContinue }).Count -gt 0) {
    Wait-Event -Timeout 2 | Remove-Event -ErrorAction SilentlyContinue
  }
} finally {
  & (Join-Path $PSScriptRoot 'stop-local.ps1') -Quiet
  if ((Test-Path $lockPath) -and ((Get-Content $lockPath -Raw).Trim() -eq [string]$PID)) {
    Remove-Item $lockPath -Force
  }
}