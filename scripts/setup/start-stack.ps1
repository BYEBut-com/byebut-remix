# start-stack.ps1 — Rearme completo del stack ByeBut (infra + sidecars).
#
# Orden: Docker Desktop → Supabase local (Postgres :54322) → Ollama (:11434)
# → sidecars Rust (binarios de target/debug del workspace).
#
# Puertos canónicos (ver AGENTS.md §0.3):
#   8080 monolito rust-sidecar (mirror + Blockchain L1)   — NO confundir con core
#   8083 rust-media-sidecar   8084 rust-autonomous-sidecar
#   8087 rust-prediction-sidecar   8088 bicc-http-service (manual)
#   8090 rust-game-dev-sidecar    8091 rust-sidecar-core   4040 gateway
#   54322 Supabase Postgres   11434 Ollama
#
# Uso:  powershell -ExecutionPolicy Bypass -File scripts/setup/start-stack.ps1
# Idempotente: reutiliza servicios ya saludables; compila solo si falta binario.

$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$targetDebug = Join-Path $root 'target\debug'

function Write-Step($msg) { Write-Host "`n=== $msg ===" -ForegroundColor Cyan }

function Test-Http200($url) {
  # OJO: -SkipHttpErrorCheck NO existe en Windows PowerShell 5.1 (solo PS7+).
  # Sin él, Invoke-WebRequest tira exception en 4xx/5xx → catch → false.
  try {
    $r = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 3 -UseBasicParsing
    return $r.StatusCode -eq 200
  } catch { return $false }
}

function Wait-Http($url, $name, $seconds = 180) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-Http200 $url) { Write-Host "  $name OK: $url" -ForegroundColor Green; return $true }
    Start-Sleep -Seconds 3
  }
  Write-Host "  $name NO respondió en ${seconds}s: $url" -ForegroundColor Yellow
  return $false
}

# ── 1. Docker Desktop ────────────────────────────────────────────────────────
Write-Step 'Docker Desktop'
$dockerOk = $false
try { docker version --format '{{.Server.Version}}' | Out-Null; $dockerOk = $true } catch {}
if (-not $dockerOk) {
  $dockerExe = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'
  if (Test-Path $dockerExe) {
    Write-Host '  Levantando Docker Desktop...' -ForegroundColor Yellow
    Start-Process $dockerExe
    $deadline = (Get-Date).AddMinutes(5)
    while ((Get-Date) -lt $deadline) {
      try { docker version --format '{{.Server.Version}}' | Out-Null; $dockerOk = $true; break } catch {}
      Start-Sleep -Seconds 10
    }
  }
}
if ($dockerOk) { Write-Host '  Docker OK' -ForegroundColor Green }
else { Write-Host '  Docker NO disponible — Supabase no va a poder levantarse' -ForegroundColor Yellow }

# ── 2. Supabase local (Postgres :54322 + API :54321) ─────────────────────────
Write-Step 'Supabase local'
if ($dockerOk) {
  Push-Location $root
  try {
    # `supabase start` es idempotente: si ya corre devuelve el estado.
    npx supabase start 2>&1 | Select-Object -Last 5
  } finally { Pop-Location }
  Wait-Http 'http://127.0.0.1:54321/rest/v1/' 'Supabase API'
}

# ── 3. Ollama ────────────────────────────────────────────────────────────────
Write-Step 'Ollama'
if (-not (Test-Http200 'http://localhost:11434/api/tags')) {
  $ollama = Get-Command ollama -ErrorAction SilentlyContinue
  if ($ollama) {
    Write-Host '  Levantando ollama serve...' -ForegroundColor Yellow
    Start-Process -FilePath $ollama.Source -ArgumentList 'serve' -WindowStyle Hidden
    Wait-Http 'http://localhost:11434/api/tags' 'Ollama' 60 | Out-Null
  } else {
    Write-Host '  ollama no está en PATH — saltando' -ForegroundColor Yellow
  }
} else { Write-Host '  Ollama ya corre' -ForegroundColor Green }

# ── 4. Sidecars Rust ─────────────────────────────────────────────────────────
# Cada entrada: nombre del binario en target/debug + puerto health + env extra.
$sidecars = @(
  @{ Bin = 'byebut-sidecar';            Dir = 'rust-sidecar';            Port = 8080; Env = @{ HOST = '127.0.0.1'; NODE_ENV = 'development'; RAILWAY_ENVIRONMENT = ''; RUST_SIDECAR_PORT = '8080' } },
  @{ Bin = 'rust-media-sidecar';        Dir = 'rust-media-sidecar';      Port = 8083 },
  @{ Bin = 'rust-autonomous-sidecar';   Dir = 'rust-autonomous-sidecar'; Port = 8084 },
  @{ Bin = 'rust-prediction-sidecar';   Dir = 'rust-prediction-sidecar'; Port = 8087 },
  @{ Bin = 'rust-game-dev-sidecar';     Dir = 'rust-game-dev-sidecar';   Port = 8090 },
  @{ Bin = 'rust-sidecar-core';         Dir = 'rust-sidecar-core';       Port = 8091; Env = @{ RUST_SIDECAR_CORE_PORT = '8091'; RUST_MEDIA_SIDECAR_URL = 'http://127.0.0.1:8083' } },
  @{ Bin = 'rust-dev-core-gateway';     Dir = 'rust-dev-core-gateway';   Port = 4040 }
)

Write-Step 'Sidecars Rust'
$missing = $sidecars | Where-Object { -not (Test-Path (Join-Path $targetDebug "$($_.Bin).exe")) }
if ($missing.Count -gt 0) {
  Write-Host "  Compilando $($missing.Count) binarios faltantes..." -ForegroundColor Yellow
  foreach ($s in $missing) {
    $manifest = Join-Path $root "$($s.Dir)\Cargo.toml"
    Write-Host "    cargo build --bin $($s.Bin) ($($s.Dir))"
    cargo build --manifest-path $manifest --bin $s.Bin 2>&1 | Select-Object -Last 3
  }
}

foreach ($s in $sidecars) {
  $health = "http://127.0.0.1:$($s.Port)/health"
  if (Test-Http200 $health) { Write-Host "  $($s.Bin) ya sano en :$($s.Port)" -ForegroundColor Green; continue }

  $exe = Join-Path $targetDebug "$($s.Bin).exe"
  if (-not (Test-Path $exe)) { Write-Host "  $($s.Bin): binario no encontrado, salteado" -ForegroundColor Red; continue }

  Write-Host "  Iniciando $($s.Bin) en :$($s.Port)..." -ForegroundColor Yellow
  $workDir = Join-Path $root $s.Dir
  $logDir = Join-Path $root '.local-runtime'
  New-Item -ItemType Directory -Path $logDir -Force | Out-Null
  $outLog = Join-Path $logDir "$($s.Bin)-stack.out.log"
  $errLog = Join-Path $logDir "$($s.Bin)-stack.err.log"

  # Env por proceso: el hijo hereda el entorno del script; se setea y
  # restaura alrededor de cada Start-Process (mismo patrón que
  # start-all-sidecars.ps1).
  $previousEnv = @{}
  if ($s.Env) {
    foreach ($key in $s.Env.Keys) {
      $previousEnv[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
      [Environment]::SetEnvironmentVariable($key, [string]$s.Env[$key], 'Process')
    }
  }
  try {
    Start-Process -FilePath $exe -WorkingDirectory $workDir -WindowStyle Hidden `
      -RedirectStandardOutput $outLog -RedirectStandardError $errLog | Out-Null
  } finally {
    foreach ($key in $previousEnv.Keys) {
      [Environment]::SetEnvironmentVariable($key, $previousEnv[$key], 'Process')
    }
  }
  # Monolito es el más pesado (~2-3min en frío: Postgres + DRP smoke tests).
  $scTimeout = if ($s.Bin -eq 'byebut-sidecar') { 300 } else { 150 }
  Wait-Http $health $s.Bin $scTimeout | Out-Null
}

Write-Step 'Resumen'
foreach ($s in $sidecars) {
  $ok = Test-Http200 "http://127.0.0.1:$($s.Port)/health"
  $color = if ($ok) { 'Green' } else { 'Red' }
  Write-Host ("  {0,-28} :{1,-5} {2}" -f $s.Bin, $s.Port, ($(if ($ok) { 'UP' } else { 'DOWN' }))) -ForegroundColor $color
}
Write-Host ''
Write-Host 'Logs en .local-runtime/. Los procesos quedan corriendo al cerrar esta terminal' -ForegroundColor Gray
Write-Host '(Windows los mata al cerrar sesión salvo que uses pm2/nssm/Task Scheduler).' -ForegroundColor Gray
