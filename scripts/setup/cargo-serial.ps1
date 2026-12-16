<#
.SYNOPSIS
  cargo-serial.ps1 — Wrapper serializador de builds/tests de Cargo para Windows.

.DESCRIPTION
  Garantiza que las invocaciones de cargo corran de a una por máquina usando el
  mutex global `Global\ByeBut.CargoBuild` (los builds concurrentes sobre
  target/ se pisan en Windows). Es el equivalente PowerShell de
  scripts/setup/cargo-serial.mjs — OJO: son mecanismos independientes (mutex de
  Windows vs lockfile en tmpdir), NO se coordinan entre sí.

  Acepta los argumentos de cargo de dos formas:
    & cargo-serial.ps1 -CargoArguments @('build','--release','-p','mi-crate')
    & cargo-serial.ps1 build --release -p mi-crate   # posicionales

  Timeout de espera del mutex: env BYEBUT_CARGO_SERIAL_TIMEOUT_SEC (default 300).
  Si el proceso que tenía el mutex muere, Windows lo marca abandoned y el
  siguiente WaitOne lo adquiere igual (no queda deadlock).

  Instalación opcional (path user-level, lo que esperan los callers históricos):
    copy scripts\setup\cargo-serial.ps1 "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1"
#>
# Sin [CmdletBinding()] a propósito: es un script simple para que los args con
# guiones (`--release`, `-p`) caigan en $args sin chocar con los common
# parameters (-ProgressAction/-PipelineVariable harían ambiguo `-p`).
param(
  [string[]]$CargoArguments
)

$ErrorActionPreference = 'Stop'

# Args posicionales (uso documentado en AGENTS.md: `cargo-serial.ps1 build ...`).
# OJO: en PowerShell los nombres de variable son case-insensitive — NO usar
# `$cargoArgs` porque colisiona con `$CargoArguments` y el if/else desenvuelve
# arrays de 1 elemento a string escalar (splattea mal hacia cargo).
# El primer posicional puede bindear a $CargoArguments y el resto cae en $args;
# se mergean ambos para cubrir `build --release -p foo` y `-CargoArguments @(...)`.
$resolvedArgs = @()
if ($CargoArguments) { $resolvedArgs += @($CargoArguments) }
if ($args.Count -gt 0) { $resolvedArgs += @($args) }
if ($resolvedArgs.Count -eq 0) {
  Write-Error 'cargo-serial: no se pasaron argumentos de cargo.'
  exit 2
}

$timeoutSec = 300
if ($env:BYEBUT_CARGO_SERIAL_TIMEOUT_SEC) {
  $parsed = 0
  if ([int]::TryParse($env:BYEBUT_CARGO_SERIAL_TIMEOUT_SEC, [ref]$parsed) -and $parsed -gt 0) {
    $timeoutSec = $parsed
  }
}

# Global\ requiere privilegio en algunos contextos; caer a Local\ si falla.
$mutex = $null
foreach ($name in @('Global\ByeBut.CargoBuild', 'Local\ByeBut.CargoBuild')) {
  try {
    $mutex = New-Object System.Threading.Mutex($false, $name)
    break
  } catch {
    $mutex = $null
  }
}
if (-not $mutex) { throw 'cargo-serial: no se pudo crear el mutex ByeBut.CargoBuild.' }

$acquired = $false
$deadline = (Get-Date).AddSeconds($timeoutSec)
try {
  while (-not $acquired) {
    try {
      # WaitOne(1000): poll de 1s para poder chequear el deadline.
      $acquired = $mutex.WaitOne(1000)
    } catch [System.Threading.AbandonedMutexException] {
      # El dueño anterior murió con el mutex tomado → se hereda, no es error.
      $acquired = $true
    }
    if (-not $acquired -and (Get-Date) -ge $deadline) {
      throw "cargo-serial: timeout tras ${timeoutSec}s esperando el lock de cargo (otro build está activo). Revisá procesos cargo/rustc o subí BYEBUT_CARGO_SERIAL_TIMEOUT_SEC."
    }
  }

  if ($env:BYEBUT_CARGO_SERIAL_DEBUG) { Write-Host "resolvedArgs=[$($resolvedArgs -join '|')]" }
  & cargo @resolvedArgs
  $exitCode = $LASTEXITCODE
  exit $exitCode
} finally {
  if ($acquired) {
    try { $mutex.ReleaseMutex() | Out-Null } catch { }
  }
  $mutex.Dispose()
}
