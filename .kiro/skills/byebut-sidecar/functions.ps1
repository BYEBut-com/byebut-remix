# ByeBut Autonomous Sidecar - PowerShell Functions
# Referencia para operaciones comunes

$SIDECAR_BASE = "http://localhost:8084/api/v1"

# ============================================================================
# 1. LISTAR AGENTES DISPONIBLES
# ============================================================================

function Get-ByeBut-Agents {
    <#
    .SYNOPSIS
    Lista todos los agentes disponibles y sus capacidades
    #>
    $uri = "$SIDECAR_BASE/autonomous/capabilities"
    
    try {
        $response = Invoke-WebRequest -Uri $uri -Method GET -TimeoutSec 5
        $json = $response.Content | ConvertFrom-Json
        
        Write-Host "📊 AGENTES DISPONIBLES" -ForegroundColor Cyan
        Write-Host "────────────────────────────────────"
        
        $json.agents | ForEach-Object {
            Write-Host "`n✅ $($_.name)" -ForegroundColor Green
            Write-Host "   Status: $($_.status)"
            Write-Host "   Capabilities: $(($_.capabilities -join ', '))"
            Write-Host "   Max concurrent: $($_.max_concurrent_tasks)"
        }
        
        Write-Host "`n📈 TOTAL: $($json.total_agents) agentes"
        Write-Host "📚 Dataset: $($json.dataset_examples) ejemplos"
    }
    catch {
        Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# ============================================================================
# 2. SUBMITIR TAREA
# ============================================================================

function Submit-ByeBut-Task {
    param(
        [string]$TaskId,
        [string]$TaskType,
        [string]$AgentName,
        [string]$Priority = "high",
        [hashtable]$Params = @{}
    )
    
    <#
    .SYNOPSIS
    Submitir una tarea al sidecar
    
    .EXAMPLE
    Submit-ByeBut-Task -TaskId "test-001" -TaskType "execute_tests" -AgentName "TestExecutionAgent" -Params @{"command"="cargo test --workspace"}
    #>
    
    $uri = "$SIDECAR_BASE/autonomous/tasks"
    
    $body = @{
        task_id = $TaskId
        task_type = $TaskType
        agent_name = $AgentName
        priority = $Priority
        params = $Params
    } | ConvertTo-Json
    
    try {
        $response = Invoke-WebRequest -Uri $uri -Method POST `
            -ContentType "application/json" `
            -Body $body `
            -TimeoutSec 5
        
        $json = $response.Content | ConvertFrom-Json
        
        Write-Host "✅ TAREA SUBMITIDA" -ForegroundColor Green
        Write-Host "   Task ID: $($json.task_id)"
        Write-Host "   Agent: $($json.agent)"
        Write-Host "   Status: $($json.status)"
        Write-Host "   Est. duration: $($json.estimated_duration_ms)ms"
        
        return $json
    }
    catch {
        Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# ============================================================================
# 3. MONITOREAR TAREA
# ============================================================================

function Get-ByeBut-TaskStatus {
    param(
        [string]$TaskId,
        [int]$Interval = 5,
        [switch]$Watch
    )
    
    <#
    .SYNOPSIS
    Obtener estado de una tarea. Con -Watch, monitorea en tiempo real.
    
    .EXAMPLE
    Get-ByeBut-TaskStatus -TaskId "test-001" -Watch
    #>
    
    $uri = "$SIDECAR_BASE/autonomous/tasks/$TaskId"
    
    if ($Watch) {
        while ($true) {
            try {
                $response = Invoke-WebRequest -Uri $uri -Method GET -TimeoutSec 5
                $json = $response.Content | ConvertFrom-Json
                
                Clear-Host
                Write-Host "📊 ESTADO: $($json.task_id)" -ForegroundColor Cyan
                Write-Host "────────────────────────────────────"
                Write-Host "Status: $($json.status)"
                Write-Host "Agent: $($json.agent)"
                Write-Host "Progress: $($json.progress)%"
                Write-Host "Started: $($json.started_at)"
                Write-Host "Est. completion: $($json.estimated_completion)"
                
                if ($json.status -eq "completed" -or $json.status -eq "failed") {
                    Write-Host "`n✅ Tarea finalizada" -ForegroundColor Green
                    break
                }
                
                Start-Sleep -Seconds $Interval
            }
            catch {
                Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
                break
            }
        }
    }
    else {
        try {
            $response = Invoke-WebRequest -Uri $uri -Method GET -TimeoutSec 5
            $json = $response.Content | ConvertFrom-Json
            return $json
        }
        catch {
            Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
        }
    }
}

# ============================================================================
# 4. LISTAR TODAS LAS TAREAS
# ============================================================================

function Get-ByeBut-AllTasks {
    $uri = "$SIDECAR_BASE/autonomous/tasks"
    
    try {
        $response = Invoke-WebRequest -Uri $uri -Method GET -TimeoutSec 5
        $json = $response.Content | ConvertFrom-Json
        
        Write-Host "📋 TODAS LAS TAREAS" -ForegroundColor Cyan
        Write-Host "────────────────────────────────────"
        Write-Host "Total: $($json.total) | Completed: $($json.completed) | Running: $($json.running) | Queued: $($json.queued)"
        Write-Host ""
        
        $json.tasks | ForEach-Object {
            $statusColor = switch ($_.status) {
                "completed" { "Green" }
                "running" { "Yellow" }
                "queued" { "Gray" }
                "failed" { "Red" }
                default { "White" }
            }
            
            Write-Host "$($_.task_id)" -ForegroundColor $statusColor
            Write-Host "  Status: $($_.status) | Agent: $($_.agent) | Progress: $($_.progress)%"
        }
        
        return $json
    }
    catch {
        Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# ============================================================================
# 5. STREAM OUTPUT EN VIVO
# ============================================================================

function Watch-ByeBut-TaskStream {
    param(
        [string]$TaskId
    )
    
    <#
    .SYNOPSIS
    Ver output en vivo de una tarea
    
    .EXAMPLE
    Watch-ByeBut-TaskStream -TaskId "test-001"
    #>
    
    $uri = "$SIDECAR_BASE/autonomous/tasks/$TaskId/stream"
    
    try {
        Write-Host "🔴 STREAMING OUTPUT: $TaskId" -ForegroundColor Red
        Write-Host "────────────────────────────────────"
        
        Invoke-WebRequest -Uri $uri -Method GET -TimeoutSec 300 | `
            Select-Object -ExpandProperty Content | `
            ForEach-Object { Write-Host $_ }
    }
    catch {
        Write-Host "❌ Error: $($_.Exception.Message)" -ForegroundColor Red
    }
}

# ============================================================================
# 6. ORQUESTRACIÓN PARALELA (3 STREAMS)
# ============================================================================

function Start-ByeBut-ParallelExecution {
    <#
    .SYNOPSIS
    Inicia 3 streams de ejecución en paralelo:
    - Stream 1: Tests
    - Stream 2: Staging validation
    - Stream 3: Production security audit
    #>
    
    Write-Host "🚀 INICIANDO EJECUCIÓN PARALELA" -ForegroundColor Cyan
    Write-Host "════════════════════════════════════"
    
    # Stream 1: Tests
    Write-Host "`n📝 Stream 1: Test Execution" -ForegroundColor Green
    $task1 = Submit-ByeBut-Task `
        -TaskId "phase-test-execution-$(Get-Date -Format 'yyyyMMddHHmmss')" `
        -TaskType "execute_tests" `
        -AgentName "TestExecutionAgent" `
        -Params @{
            command = "cargo test --workspace"
            learning_enabled = $true
        }
    
    # Stream 2: Staging Validation
    Write-Host "`n🏗️ Stream 2: Staging Validation" -ForegroundColor Yellow
    $task2 = Submit-ByeBut-Task `
        -TaskId "phase-staging-prep-$(Get-Date -Format 'yyyyMMddHHmmss')" `
        -TaskType "validate_environment" `
        -AgentName "AutoDiscoveryAgent" `
        -Params @{
            target = "staging"
            checks = @("dependencies", "config", "secrets")
        }
    
    # Stream 3: Production Security
    Write-Host "`n🔒 Stream 3: Production Security Audit" -ForegroundColor Red
    $task3 = Submit-ByeBut-Task `
        -TaskId "phase-prod-security-$(Get-Date -Format 'yyyyMMddHHmmss')" `
        -TaskType "security_audit" `
        -AgentName "SecurityAgent" `
        -Params @{
            scope = "production"
            depth = "comprehensive"
            learning_enabled = $true
        }
    
    Write-Host "`n✅ Todos los streams iniciados" -ForegroundColor Green
    Write-Host "Usa Get-ByeBut-AllTasks -Watch para monitorear"
    
    return @($task1, $task2, $task3)
}

# ============================================================================
# 7. MONITOREO INTEGRADO
# ============================================================================

function Watch-ByeBut-Dashboard {
    <#
    .SYNOPSIS
    Dashboard en vivo que muestra estado de todas las tareas
    #>
    
    while ($true) {
        Clear-Host
        Write-Host "📊 BYEBUT AUTONOMOUS SIDECAR DASHBOARD" -ForegroundColor Cyan
        Write-Host "════════════════════════════════════" -ForegroundColor Cyan
        Write-Host "Timestamp: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Gray
        Write-Host ""
        
        # Health check
        try {
            $health = Invoke-WebRequest -Uri "http://localhost:8084/health" -Method GET -TimeoutSec 2
            $healthJson = $health.Content | ConvertFrom-Json
            Write-Host "✅ Sidecar: HEALTHY | Subagents: $($healthJson.subagents_count) | Dataset: $($healthJson.dataset_examples) ejemplos" -ForegroundColor Green
        }
        catch {
            Write-Host "❌ Sidecar: OFFLINE" -ForegroundColor Red
        }
        
        Write-Host ""
        
        # Task status
        $tasks = Get-ByeBut-AllTasks
        
        Write-Host ""
        Write-Host "🔄 Presiona Ctrl+C para salir"
        
        Start-Sleep -Seconds 10
    }
}

# ============================================================================
# Exportar funciones
# ============================================================================

Export-ModuleMember -Function `
    Get-ByeBut-Agents, `
    Submit-ByeBut-Task, `
    Get-ByeBut-TaskStatus, `
    Get-ByeBut-AllTasks, `
    Watch-ByeBut-TaskStream, `
    Start-ByeBut-ParallelExecution, `
    Watch-ByeBut-Dashboard

Write-Host "✅ ByeBut Sidecar functions loaded" -ForegroundColor Green
