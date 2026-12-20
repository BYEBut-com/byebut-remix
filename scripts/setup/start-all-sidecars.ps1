  $ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$runtimeDir = Join-Path $root '.local-runtime'
$sessionId = [guid]::NewGuid().ToString('N')
$statePath = Join-Path $runtimeDir "sidecars-$sessionId.json"
$lockPath = Join-Path $runtimeDir "supervisor-sidecars-$sessionId.lock"
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

New-Item -ItemType File -Path $lockPath -Force -ErrorAction Stop | Out-Null
Set-Content -Path $lockPath -Value $PID -Encoding ASCII

$sidecars = @(
  @{
    # Monolito rust-sidecar: mirror + Blockchain L1. Ocupa :8080 — el core
    # NO puede usar ese puerto en el stack completo (ver AGENTS.md §0.3).
    Name = 'byebut-sidecar'
    Directory = Join-Path $root 'rust-sidecar'
    Binary = 'byebut-sidecar'
    HealthUrl = 'http://127.0.0.1:8080/health'
    Port = 8080
    Environment = @{
      # HOST loopback + NODE_ENV dev + RAILWAY_ENVIRONMENT vacío: el monolito
      # carga ../.env (raíz) vía dotenvy, que trae RAILWAY_ENVIRONMENT=production.
      # Sin estos overrides entra en modo producción → bindea 0.0.0.0 y NO monta
      # /api/v1/autonomous/* (solo en dev). Espejo de start-local.ps1.
      HOST = '127.0.0.1'
      NODE_ENV = 'development'
      RAILWAY_ENVIRONMENT = ''
      RUST_SIDECAR_PORT = '8080'
      RUST_LOG = 'info'
    }
  },
  @{
    # WebSocket server Rust (axum): /ws broadcast por account_id +
    # /landing/ws + POST /broadcast para Express. Binario propio del
    # crate rust-sidecar; puerto dedicado 8085 (8080 es del monolito HTTP,
    # 8082 es el WS de family-chat de Express).
    Name = 'rust-ws-server'
    Directory = Join-Path $root 'rust-sidecar'
    Binary = 'ws-server'
    HealthUrl = 'http://127.0.0.1:8085/health'
    Port = 8085
    Environment = @{
      WS_PORT = '8085'
      WS_HOST = '127.0.0.1'
      RUST_LOG = 'info'
    }
  },
  @{
    Name = 'rust-media-sidecar'
    Directory = Join-Path $root 'rust-media-sidecar'
    Binary = 'rust-media-sidecar'
    HealthUrl = 'http://127.0.0.1:8083/health'
    Port = 8083
    Environment = @{
      RUST_MEDIA_SIDECAR_HOST = '127.0.0.1'
      RUST_MEDIA_SIDECAR_PORT = '8083'
      RUST_LOG = 'info'
    }
  },
  @{
    Name = 'rust-autonomous-sidecar'
    Directory = Join-Path $root 'rust-autonomous-sidecar'
    Binary = 'rust-autonomous-sidecar'
    HealthUrl = 'http://127.0.0.1:8084/health'
    Port = 8084
    Environment = @{
      HOST = '127.0.0.1'
      RUST_AUTONOMOUS_SIDECAR_PORT = '8084'
      RUST_LOG = 'info'
      BATTERY_VERIFIER_INTERVAL_SECS = '600'
      # Los agentes escritores (PatchAgent, WorkspaceWriterAgent,
      # CodeGenerationAgent, DocumentWriterAgent) son process_control en
      # repair_policy: con 'off' corren sin aprobación humana por task.
      # 'destructive' (disk_cleanup, etc.) SIEMPRE pide aprobación igual.
      BYEBUT_REPAIR_REQUIRE_APPROVAL = 'off'
    }
  },
  @{
    Name = 'rust-prediction-sidecar'
    Directory = Join-Path $root 'rust-prediction-sidecar'
    Binary = 'rust-prediction-sidecar'
    HealthUrl = 'http://127.0.0.1:8087/health'
    Port = 8087
    Environment = @{
      HOST = '127.0.0.1'
      RUST_PREDICTION_SIDECAR_PORT = '8087'
      RUST_LOG = 'info'
    }
  },
  @{
    Name = 'rust-sidecar-core'
    Directory = Join-Path $root 'rust-sidecar-core'
    Binary = 'rust-sidecar-core'
    HealthUrl = 'http://127.0.0.1:8091/health'
    Port = 8091
    Environment = @{
      HOST = '127.0.0.1'
      # 8091 canónico: 8080 es del monolito byebut-sidecar (mirror + L1).
      RUST_SIDECAR_CORE_PORT = '8091'
      RUST_MEDIA_SIDECAR_URL = 'http://127.0.0.1:8083'
      RUST_LOG = 'info'
    }
  },
  @{
    Name = 'rust-game-dev-sidecar'
    Directory = Join-Path $root 'rust-game-dev-sidecar'
    Binary = 'rust-game-dev-sidecar'
    HealthUrl = 'http://127.0.0.1:8090/health'
    Port = 8090
    Environment = @{}
  },
  @{
    Name = 'rust-dev-core-gateway'
    Directory = Join-Path $root 'rust-dev-core-gateway'
    Binary = 'rust-dev-core-gateway'
    HealthUrl = 'http://127.0.0.1:4040/health'
    Port = 4040
    Environment = @{
      GATEWAY_HOST = '127.0.0.1'
      GATEWAY_PORT = '4040'
      RUST_LOG = 'info'
      # Upstreams reales del stack (3100/3102/8091 — el gateway no carga .env).
      EXPRESS_BACKEND_URL = 'http://127.0.0.1:3102'
      NEXT_FRONTEND_URL = 'http://127.0.0.1:3100'
      RUST_SIDECAR_CORE_URL = 'http://127.0.0.1:8091'
    }
  },
  @{
    # ByeBut Engine: inferencia llama.cpp + embeddings + billing + Fusion.
    # RunDirectory=$root a propósito (espejo PM2): su DB viva es
    # ./llm_sidecar.db en la raíz — desde rust-llm-sidecar/ crearía una vacía.
    Name = 'rust-llm-sidecar'
    Directory = Join-Path $root 'rust-llm-sidecar'
    RunDirectory = $root
    Binary = 'rust-llm-sidecar'
    HealthUrl = 'http://127.0.0.1:8092/health'
    Port = 8092
    Environment = @{
      BYEBUT_LLM_SIDECAR_HOST = '127.0.0.1'
      BYEBUT_LLM_SIDECAR_PORT = '8092'
      RUST_LOG = 'info'
    }
  }
  @{
    # SuperARITA: gemelo digital robótico 3D (Bevy + Actix Web).
    # Puerto 8096 (8095 = stt_server.py whisper).
    Name = 'rust-superarita-sidecar'
    Directory = Join-Path $root 'rust-superarita-sidecar'
    Binary = 'rust-superarita-sidecar'
    HealthUrl = 'http://127.0.0.1:8096/health'
    Port = 8096
    Environment = @{
      HOST = '127.0.0.1'
      SUPERARITA_SIDECAR_PORT = '8096'
      RUST_LOG = 'info'
    }
  }
)

$services = @()
$existingServices = @()

function Save-ServiceState {
  if ($services.Count -gt 0) {
    @($services) | ConvertTo-Json -Depth 4 | Set-Content -Path $statePath -Encoding UTF8
  }
}

function Test-HealthyService($url) {
  try {
    # -SkipHttpErrorCheck no existe en PS 5.1; Invoke-WebRequest ya devuelve
    # la respuesta en 2xx y tira exception en 4xx/5xx.
    $response = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 2 -UseBasicParsing
    if ($response.StatusCode -ne 200) {
      return $false
    }

    $health = $response.Content | ConvertFrom-Json -ErrorAction Stop
    # 'healthy' es el shape de la mayoría; rust-llm-sidecar devuelve 'ok'.
    return ($health.status -eq 'healthy' -or $health.status -eq 'ok')
  } catch {
    return $false
  }
}

function Write-ServiceLogs($service) {
  foreach ($logPath in @($service.stderr, $service.stdout)) {
    if (Test-Path -LiteralPath $logPath) {
      Write-Host "--- Últimas líneas de $logPath ---" -ForegroundColor Yellow
      Get-Content -Path $logPath -Tail 40
    }
  }
}

function Start-LocalService($sidecar) {
  # Workspace members comparten el target/ de la raíz del workspace.
  $rootTargetDebug = Join-Path $root 'target\debug'
  $binaryPath = Join-Path $rootTargetDebug "$($sidecar.Binary).exe"
  if (-not (Test-Path -LiteralPath $binaryPath)) {
    $binaryPath = Join-Path $sidecar.Directory "target\debug\$($sidecar.Binary).exe"
  }
  if (-not (Test-Path -LiteralPath $binaryPath)) {
    $binaryPath = Join-Path $sidecar.Directory "target\debug\$($sidecar.Binary)"
  }
  if (-not (Test-Path -LiteralPath $binaryPath)) {
    throw "No se encontró el binario compilado para $($sidecar.Name): $binaryPath"
  }

  $stdout = Join-Path $runtimeDir "$($sidecar.Name)-$sessionId.out.log"
  $stderr = Join-Path $runtimeDir "$($sidecar.Name)-$sessionId.err.log"
  $previousEnvironment = @{}

  foreach ($key in $sidecar.Environment.Keys) {
    $previousEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
    [Environment]::SetEnvironmentVariable($key, [string]$sidecar.Environment[$key], 'Process')
  }

  try {
    $runDir = if ($sidecar.RunDirectory) { $sidecar.RunDirectory } else { $sidecar.Directory }
    $process = Start-Process -FilePath $binaryPath -WorkingDirectory $runDir `
      -NoNewWindow -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr

    return [pscustomobject]@{
      name = $sidecar.Name
      pid = $process.Id
      startedAtUtcTicks = $process.StartTime.ToUniversalTime().Ticks
      stdout = $stdout
      stderr = $stderr
      healthUrl = $sidecar.HealthUrl
    }
  } finally {
    foreach ($key in $previousEnvironment.Keys) {
      [Environment]::SetEnvironmentVariable($key, $previousEnvironment[$key], 'Process')
    }
  }
}

try {
  Write-Host ''
  Write-Host '========================================' -ForegroundColor Cyan
  Write-Host 'Iniciando los sidecars Rust' -ForegroundColor Cyan
  Write-Host '========================================' -ForegroundColor Cyan
  Write-Host ''

  $cargoWrapper = Join-Path $env:USERPROFILE '.cargo\bin\cargo-serial.ps1'
  if (-not (Test-Path -LiteralPath $cargoWrapper)) {
    # Fallback: wrapper canónico del repo (misma interfaz -CargoArguments).
    $cargoWrapper = Join-Path $PSScriptRoot 'cargo-serial.ps1'
  }
  if (-not (Test-Path -LiteralPath $cargoWrapper)) {
    throw "No se encontró el wrapper serial de Cargo requerido: $cargoWrapper"
  }

  $jwtSecretConfigured = [bool]$env:JWT_SECRET
  if (-not $jwtSecretConfigured) {
    $rootEnvFile = Join-Path $root '.env'
    $coreEnvFile = Join-Path $root 'rust-sidecar-core\.env'
    $envFile = if (Test-Path -LiteralPath $rootEnvFile) { $rootEnvFile } else { $coreEnvFile }
    if (Test-Path -LiteralPath $envFile) {
      $jwtSecretConfigured = Select-String -Path $envFile `
        -Pattern '^\s*JWT_SECRET\s*=\s*\S' -Quiet
    }
  }
  if (-not $jwtSecretConfigured) {
    throw 'rust-sidecar-core requiere JWT_SECRET en el entorno o en un archivo .env local.'
  }

  foreach ($sidecar in $sidecars) {
    if (-not (Test-Path -LiteralPath $sidecar.Directory)) {
      throw "No se encontró el proyecto de $($sidecar.Name): $($sidecar.Directory)"
    }

    Write-Host "Compilando $($sidecar.Name)..." -ForegroundColor Cyan
    $manifestPath = Join-Path $sidecar.Directory 'Cargo.toml'
    & $cargoWrapper -CargoArguments @(
      'build',
      '--manifest-path', $manifestPath,
      '--bin', $sidecar.Binary
    )
    if ($LASTEXITCODE -ne 0) {
      throw "La compilación de $($sidecar.Name) falló con código $LASTEXITCODE."
    }
  }

  foreach ($sidecar in $sidecars) {
    if (Test-HealthyService $sidecar.HealthUrl) {
      Write-Host "$($sidecar.Name) ya está saludable en el puerto $($sidecar.Port); se reutiliza." `
        -ForegroundColor Green
      $existingServices += $sidecar.Name
      continue
    }

    Write-Host "Iniciando $($sidecar.Name) en el puerto $($sidecar.Port)..." -ForegroundColor Cyan
    $services += Start-LocalService $sidecar
    Save-ServiceState
  }

  $pendingServices = @($services)
  $deadline = (Get-Date).AddSeconds(120)
  while ($pendingServices.Count -gt 0 -and (Get-Date) -lt $deadline) {
    $stillPending = @()
    foreach ($service in $pendingServices) {
      $process = Get-Process -Id $service.pid -ErrorAction SilentlyContinue
      if (-not $process) {
        Write-ServiceLogs $service
        throw "$($service.name) terminó antes de responder en $($service.healthUrl)."
      }

      if (Test-HealthyService $service.healthUrl) {
        Write-Host "$($service.name) saludable: $($service.healthUrl)" -ForegroundColor Green
      } else {
        $stillPending += $service
      }
    }

    $pendingServices = $stillPending
    if ($pendingServices.Count -gt 0) {
      Start-Sleep -Seconds 1
    }
  }

  if ($pendingServices.Count -gt 0) {
    foreach ($service in $pendingServices) {
      Write-ServiceLogs $service
    }
    $names = ($pendingServices | ForEach-Object { $_.name }) -join ', '
    throw "Sidecars sin health check HTTP 200 saludable después de 120s: $names"
  }

  Write-Host ''
  Write-Host 'Sidecars listos:' -ForegroundColor Green
  Write-Host '  byebut-sidecar (monolito): http://127.0.0.1:8080/health  (mirror + L1)'
  Write-Host '  rust-ws-server:           http://127.0.0.1:8085/health  (/ws + /landing/ws)'
  Write-Host '  rust-media-sidecar:       http://127.0.0.1:8083/health'
  Write-Host '  rust-autonomous-sidecar:  http://127.0.0.1:8084/health'
  Write-Host '  rust-prediction-sidecar:  http://127.0.0.1:8087/health'
  Write-Host '  rust-game-dev-sidecar:    http://127.0.0.1:8090/health'
  Write-Host '  rust-sidecar-core:        http://127.0.0.1:8091/health'
  if ($existingServices.Count -gt 0) {
    Write-Host "Reutilizados: $($existingServices -join ', ')" -ForegroundColor Gray
  }
  Write-Host ''
  Write-Host "Logs y estado: $runtimeDir" -ForegroundColor Gray
  Write-Host 'Mantené esta terminal abierta. Ctrl+C detiene solo los procesos iniciados por esta sesión.' `
    -ForegroundColor Yellow

  while (($services | Where-Object { Get-Process -Id $_.pid -ErrorAction SilentlyContinue }).Count -gt 0) {
    Start-Sleep -Seconds 2
  }
} finally {
  & (Join-Path $PSScriptRoot 'stop-local.ps1') -Quiet -StateFile $statePath
  if ((Test-Path -LiteralPath $lockPath) -and ((Get-Content $lockPath -Raw).Trim() -eq [string]$PID)) {
    Remove-Item -LiteralPath $lockPath -Force
  }
}
