$ErrorActionPreference = 'Stop'

if ($env:BYEBUT_LOCAL_ENV_PREPARED -ne 'true') {
  throw 'Iniciá el entorno con node scripts/setup/start-local.mjs para aislar las integraciones externas.'
}

$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtimeDir = Join-Path $root '.local-runtime'
$sessionId = [guid]::NewGuid().ToString('N')
$statePath = Join-Path $runtimeDir "services-$sessionId.json"
$lockPath = Join-Path $runtimeDir "supervisor-$sessionId.lock"
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

New-Item -ItemType File -Path $lockPath -Force -ErrorAction Stop | Out-Null
Set-Content -Path $lockPath -Value $PID -Encoding ASCII

function Wait-ForHttp($url, $name, $timeoutSeconds = 900) {
  $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  do {
    try {
      $response = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 3 -SkipHttpErrorCheck
      if ($response.StatusCode -eq 200) {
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

function Start-LocalService($name, $filePath, $arguments, $workingDirectory, $environment) {
  $stdout = Join-Path $runtimeDir "$name-$sessionId.out.log"
  $stderr = Join-Path $runtimeDir "$name-$sessionId.err.log"
  $previousEnvironment = @{}

  foreach ($key in $environment.Keys) {
    $previousEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
    if ($null -eq $environment[$key]) {
      [Environment]::SetEnvironmentVariable($key, $null, 'Process')
    } else {
      [Environment]::SetEnvironmentVariable($key, [string]$environment[$key], 'Process')
    }
  }

  try {
    $process = Start-Process -FilePath $filePath -ArgumentList $arguments `
      -WorkingDirectory $workingDirectory -NoNewWindow -PassThru `
      -RedirectStandardOutput $stdout -RedirectStandardError $stderr

    return [pscustomobject]@{
      name = $name
      pid = $process.Id
      startedAtUtcTicks = $process.StartTime.ToUniversalTime().Ticks
      stdout = $stdout
      stderr = $stderr
    }
  } finally {
    foreach ($key in $previousEnvironment.Keys) {
      [Environment]::SetEnvironmentVariable($key, $previousEnvironment[$key], 'Process')
    }
  }
}

function Save-ServiceState {
  if ($services.Count -gt 0) {
    @($services) | ConvertTo-Json -Depth 4 | Set-Content -Path $statePath -Encoding UTF8
  }
}

$services = @()
try {
  $mercadoPagoSimulation = 'true'
  if ($env:BYEBUT_MERCADOPAGO_MODE -eq 'test') {
    if (
      $env:BYEBUT_LOCAL_ENV_PREPARED -ne 'true' -or
      $env:MERCADOPAGO_ACCESS_TOKEN -notmatch '^TEST-' -or
      $env:MERCADOPAGO_PUBLIC_KEY -notmatch '^TEST-' -or
      [string]::IsNullOrWhiteSpace($env:MERCADOPAGO_WEBHOOK_SECRET)
    ) {
      throw 'Mercado Pago test mode requires the validated local launcher and TEST- credentials.'
    }

    $mercadoPagoSimulation = 'false'
  } elseif ($env:BYEBUT_MERCADOPAGO_MODE -and $env:BYEBUT_MERCADOPAGO_MODE -ne 'simulation') {
    throw 'BYEBUT_MERCADOPAGO_MODE must be "simulation" or "test" for local runs.'
  }

  $portPlan = (& node (Join-Path $PSScriptRoot 'local-ports.mjs')) | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo asignar puertos loopback para el entorno local.' }

  $frontendPort = [int]$portPlan.frontend
  $backendPort = [int]$portPlan.backend
  $rustPort = [int]$portPlan.rust
  $backendUrl = "http://127.0.0.1:$backendPort"
  $rustUrl = "http://127.0.0.1:$rustPort"
  $frontendOrigins = "http://localhost:$frontendPort,http://127.0.0.1:$frontendPort"

  Write-Host "Iniciando ByeBut en puertos aislados: frontend=$frontendPort backend=$backendPort rust=$rustPort" -ForegroundColor Cyan

  $rustDirectory = Join-Path $root 'rust-sidecar'
  $cargoWrapper = Join-Path $env:USERPROFILE '.cargo/bin/cargo-serial.ps1'
  if (-not (Test-Path $cargoWrapper)) {
    # Fallback: wrapper canónico del repo (misma interfaz -CargoArguments).
    $cargoWrapper = Join-Path $PSScriptRoot 'cargo-serial.ps1'
  }
  if (-not (Test-Path $cargoWrapper)) { throw "No se encontró el wrapper serial de Cargo: $cargoWrapper" }
  Push-Location $rustDirectory
  & $cargoWrapper -CargoArguments @('build', '--bin', 'byebut-sidecar')
  $cargoExitCode = $LASTEXITCODE
  Pop-Location
  if ($cargoExitCode -ne 0) { throw "La compilación del Rust Sidecar falló con código $cargoExitCode." }

  $rustBinary = Join-Path $rustDirectory 'target/debug/byebut-sidecar.exe'
  if (-not (Test-Path $rustBinary)) {
    # Workspace Cargo: el target dir compartido vive en la raíz del repo.
    $rustBinary = Join-Path $root 'target/debug/byebut-sidecar.exe'
  }
  if (-not (Test-Path $rustBinary)) { throw "No se encontró el binario del Rust Sidecar: $rustBinary" }
  $services += Start-LocalService 'rust-sidecar' $rustBinary @() $rustDirectory @{
    NODE_ENV = 'development'
    RAILWAY_ENVIRONMENT = ''
    HOST = '127.0.0.1'
    RUST_SIDECAR_PORT = [string]$rustPort
    LLM_PROVIDER = 'auto'
    DEEPSEEK_LOCAL_ENABLED = 'false'
    CORS_ALLOWED_ORIGINS = $frontendOrigins
    ENABLE_AUTONOMOUS_BACKGROUND_TASKS = 'false'
  }
  Save-ServiceState
  Wait-ForHttp "$rustUrl/health" 'Rust sidecar'

  # Sidecars del enjambre (:8084 autónomo, :8087 prediction, :8090 game-dev,
  # :8083 media, :8091 core, gateway :4040): start-all-sidecars reutiliza
  # los que ya están sanos y levanta los que falten. Corre como proceso
  # aparte — si muere o se lo mata, los sidecars que ya arrancó quedan
  # vivos y el próximo arranque los reutiliza. Best-effort: si falla, el
  # stack web sigue funcionando (los agentes degradan).
  $sidecarsScript = Join-Path $PSScriptRoot 'start-all-sidecars.ps1'
  if (Test-Path $sidecarsScript) {
    try {
      $services += Start-LocalService 'sidecars-supervisor' 'pwsh' @(
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $sidecarsScript
      ) $root @{ RUST_LOG = 'info' }
      Save-ServiceState
      Write-Host '  Supervisor de sidecars lanzado (puertos fijos :8084/:8087/etc; logs en .local-runtime\sidecars-supervisor-*.log)' -ForegroundColor DarkGray
    } catch {
      Write-Warning "No se pudo lanzar el supervisor de sidecars: $_"
    }
  }

  # BICC cache service — best effort: el frontend degrada a cache normal de
  # Next.js si el servicio no está disponible (ver bicc-cache-handler.mjs).
  $biccServiceScript = Join-Path $PSScriptRoot 'bicc\bicc-service.ps1'
  if (Test-Path $biccServiceScript) {
    try {
      & pwsh -NoProfile -ExecutionPolicy Bypass -File $biccServiceScript -Action start -Port 8088
    } catch {
      Write-Warning "BICC service no disponible; el frontend seguirá sin cache BICC. $_"
    }
  }

  $services += Start-LocalService 'backend' 'npm.cmd' @('run', 'dev:server') $root @{
    NODE_ENV = 'development'
    RAILWAY_ENVIRONMENT = ''
    HOST = '127.0.0.1'
    PORT = [string]$backendPort
    RUST_SIDECAR_URL = $rustUrl
    REDIS_URL = ''
    FORCE_SIMULATION_MODE = $mercadoPagoSimulation
    ENABLE_BACKGROUND_JOBS = 'false'
    ENABLE_AUXILIARY_JOBS = 'false'
  }
  Save-ServiceState
  Wait-ForHttp "$backendUrl/ready" 'Backend' 60

  $landingDirectory = Join-Path $root 'landing-next'
  $services += Start-LocalService 'frontend' 'node.exe' @(
    'node_modules/next/dist/bin/next',
    'dev',
    '--hostname',
    '127.0.0.1'
  ) $landingDirectory @{
    NODE_ENV = 'development'
    RAILWAY_ENVIRONMENT = ''
    PORT = [string]$frontendPort
    HOSTNAME = '127.0.0.1'
    NEXT_DIST_DIR = ".next-local-$frontendPort"
    NEXT_PRIVATE_DISABLE_TURBOPACK = '1'
    BACKEND_URL = $backendUrl
    NEXT_PUBLIC_API_URL = $backendUrl
    NEXT_PUBLIC_BACKEND_URL = $backendUrl
    NEXT_PUBLIC_BACKEND_WS_URL = "ws://127.0.0.1:$backendPort"
    RUST_SIDECAR_URL = $rustUrl
    NEXT_PUBLIC_RUST_SIDECAR_URL = $rustUrl
    NEXT_PUBLIC_SWARM_API_URL = "$rustUrl/api/swarm"
    NEXT_PUBLIC_RUST_SIDECAR_WS_URL = "ws://127.0.0.1:$rustPort"
    NEXT_PUBLIC_WS_URL = "ws://127.0.0.1:$rustPort/ws"
    FRONTEND_URL = "http://127.0.0.1:$frontendPort"
  }
  Save-ServiceState
  Wait-ForHttp "http://127.0.0.1:$frontendPort" 'Frontend'

  Save-ServiceState

  Write-Host ''
  Write-Host 'ByeBut local listo.' -ForegroundColor Green
  Write-Warning 'Supabase Auth local no está configurado; signup y onboarding no están disponibles en este entorno.'
  Write-Host "  Frontend:    http://127.0.0.1:$frontendPort"
  Write-Host "  Backend API: $backendUrl"
  Write-Host "  Rust:        $rustUrl/health"
  Write-Host ''
  Write-Host 'Mantené esta terminal abierta. Ctrl+C detiene el stack web; los sidecars (:8084/:8087/etc) pueden quedar corriendo — el próximo arranque los reutiliza.' -ForegroundColor Yellow

  while (($services | Where-Object { Get-Process -Id $_.pid -ErrorAction SilentlyContinue }).Count -gt 0) {
    Wait-Event -Timeout 2 | Remove-Event -ErrorAction SilentlyContinue
  }
} finally {
  & (Join-Path $PSScriptRoot 'stop-local.ps1') -Quiet -StateFile $statePath
  if ((Test-Path $lockPath) -and ((Get-Content $lockPath -Raw).Trim() -eq [string]$PID)) {
    Remove-Item $lockPath -Force
  }
}