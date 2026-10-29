#!/usr/bin/env pwsh
# BYEBUT PROPRIETARY — continuous-agent-supervisor.ps1
# Frente A: Supervisor de Automatización Continua de Agentes
#
# Ejecuta cíclicamente los pipelines autónomos del rust-autonomous-sidecar (:8084):
#   - auto_repair_loop   (salud y reparación)
#   - code_quality_loop  (calidad de código y seguridad)
#   - cicd_loop          (dependencias y testing)
#
# Parámetros configurables:
#   -IntervalSeconds  : Intervalo entre ciclos (default: 300 = 5 min)
#   -SidecarUrl       : URL base del sidecar (default: http://127.0.0.1:8084)
#   -ReportDir        : Directorio de reportes (default: .agents/reports/supervisor)
#   -MaxCycles        : Nro. máximo de ciclos. 0 = infinito (default: 0)

param(
    [int]    $IntervalSeconds = 300,
    [string] $SidecarUrl      = 'http://127.0.0.1:8084',
    [string] $ReportDir       = '.agents/reports/supervisor',
    [int]    $MaxCycles       = 0
)

$ErrorActionPreference = 'Continue'

    $pipelines = @(
        @{ name = 'auto_repair_loop';  path = '.' },
        @{ name = 'code_quality_loop'; path = 'rust-autonomous-sidecar' },
        @{ name = 'cicd_loop';         path = '.' }
    )

New-Item -ItemType Directory -Path $ReportDir -Force | Out-Null

function Invoke-Pipeline {
    param([string] $Name, [string] $Path = '.')
    $body = @{ pipeline_name = $Name; target_path = $Path } | ConvertTo-Json
    try {
        $res = Invoke-RestMethod `
            -Uri          "$SidecarUrl/api/v1/autonomous/pipeline" `
            -Method       Post `
            -ContentType  'application/json' `
            -Body         $body `
            -TimeoutSec   60
        return @{ success = $true; data = $res }
    } catch {
        return @{ success = $false; error = $_.ToString() }
    }
}

function Get-Metrics {
    try {
        return Invoke-RestMethod -Uri "$SidecarUrl/api/v1/autonomous/learning/metrics" -TimeoutSec 10
    } catch { return $null }
}

function Write-CycleReport {
    param([int] $Cycle, [hashtable[]] $Results, [object] $Metrics)
    $ts = Get-Date -Format 'yyyy-MM-ddTHH-mm-ss'
    $path = Join-Path $ReportDir "cycle-$Cycle-$ts.json"
    @{
        cycle     = $Cycle
        timestamp = (Get-Date -Format 'o')
        pipelines = $Results
        metrics   = $Metrics
    } | ConvertTo-Json -Depth 8 | Set-Content $path -Encoding UTF8
    Write-Host "[Supervisor] Reporte ciclo $Cycle → $path"
}

$cycle = 0

Write-Host ""
Write-Host "================================================================="
Write-Host "  ByeBut Continuous Agent Supervisor (Frente A)"
Write-Host "  Sidecar : $SidecarUrl"
Write-Host "  Intervalo: ${IntervalSeconds}s  |  Pipelines: auto_repair_loop, code_quality_loop, cicd_loop"
Write-Host "================================================================="
Write-Host ""

while ($true) {
    $cycle++
    Write-Host "====== Ciclo #$cycle -- $(Get-Date -Format 'HH:mm:ss') ======"

    # Verificar salud del sidecar antes de disparar
    try {
        $health = Invoke-RestMethod -Uri "$SidecarUrl/health" -TimeoutSec 5
        Write-Host "[Supervisor] Sidecar $($health.service) v$($health.version) → healthy ✓"
    } catch {
        Write-Warning "[Supervisor] Sidecar no responde, saltando ciclo #$cycle"
        Start-Sleep -Seconds $IntervalSeconds
        if ($MaxCycles -gt 0 -and $cycle -ge $MaxCycles) { break }
        continue
    }

    $results = @()
    foreach ($p in $pipelines) {
        $pName = $p.name
        $pPath = $p.path
        Write-Host "[Supervisor] -> Ejecutando pipeline: $pName (target: $pPath)"
        $res = Invoke-Pipeline -Name $pName -Path $pPath
        if ($res.success) {
            $ok  = $res.data.successful
            $tot = $res.data.total_tasks
            Write-Host "[Supervisor]   OK $pName : $ok/$tot tareas exitosas"
        } else {
            Write-Warning "[Supervisor]   FAIL $pName : $($res.error)"
        }
        $results += @{ pipeline = $pName; result = $res }
    }

    # Métricas del feedback loop
    $metrics = Get-Metrics
    if ($metrics) {
        $rate = [math]::Round($metrics.success_rate * 100, 1)
        Write-Host "[Supervisor] Métricas globales: $($metrics.total_executions) ejecuciones | Tasa de éxito: ${rate}%"
    }

    Write-CycleReport -Cycle $cycle -Results $results -Metrics $metrics

    if ($MaxCycles -gt 0 -and $cycle -ge $MaxCycles) {
        Write-Host "[Supervisor] MaxCycles ($MaxCycles) alcanzado. Finalizando."
        break
    }

    Write-Host "[Supervisor] Próximo ciclo en ${IntervalSeconds}s…"
    Start-Sleep -Seconds $IntervalSeconds
}
