# ============================================================================
# Verify Commits Script — Validación de 73 Cambios
# ============================================================================
# 
# Uso:
#   .\scripts\verify-commits.ps1
#   .\scripts\verify-commits.ps1 -Pila 1
#   .\scripts\verify-commits.ps1 -Pila "all"
#
# ============================================================================

param(
    [string]$Pila = "all",
    [switch]$Verbose = $false
)

$ErrorActionPreference = "Stop"
$ScriptPath = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootPath = Split-Path -Parent $ScriptPath

Set-Location $RootPath

# Colores para output
$Green = [System.ConsoleColor]::Green
$Red = [System.ConsoleColor]::Red
$Yellow = [System.ConsoleColor]::Yellow
$Blue = [System.ConsoleColor]::Blue
$Gray = [System.ConsoleColor]::Gray

function Write-Header {
    param([string]$Text)
    Write-Host "`n$([char]27)[1;36m$Text$([char]27)[0m`n" -ForegroundColor Cyan
}

function Write-Success {
    param([string]$Text)
    Write-Host "✅ $Text" -ForegroundColor $Green
}

function Write-Error {
    param([string]$Text)
    Write-Host "❌ $Text" -ForegroundColor $Red
}

function Write-Warning {
    param([string]$Text)
    Write-Host "⚠️ $Text" -ForegroundColor $Yellow
}

function Write-Info {
    param([string]$Text)
    Write-Host "ℹ️ $Text" -ForegroundColor $Blue
}

# ============================================================================
# Pila 1: Core P0
# ============================================================================

function Test-Pila1 {
    Write-Header "Validando Pila 1: Core P0 — Device Registration & JWT"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: device.ts exists and has device_type
    Write-Info "Verificando server/schemas/device.ts..."
    if (Test-Path "server/schemas/device.ts") {
        Write-Success "Archivo existe"
        if (Select-String -Path "server/schemas/device.ts" -Pattern "device_type" -Quiet) {
            Write-Success "device_type enum presente"
        } else {
            Write-Error "device_type enum NO encontrado"
            $Errors++
        }
        if (Select-String -Path "server/schemas/device.ts" -Pattern "storage_mode" -Quiet) {
            Write-Success "storage_mode presente"
        } else {
            Write-Warning "storage_mode NO encontrado"
            $Warnings++
        }
    } else {
        Write-Error "Archivo NO existe"
        $Errors++
    }
    
    # Check 2: devices-unified routes
    Write-Info "Verificando server/routes/devices-unified.ts..."
    if (Test-Path "server/routes/devices-unified.ts") {
        Write-Success "Archivo existe"
        if (Select-String -Path "server/routes/devices-unified.ts" -Pattern "/devices/register" -Quiet) {
            Write-Success "POST /devices/register presente"
        } else {
            Write-Error "POST /devices/register NO encontrado"
            $Errors++
        }
    } else {
        Write-Error "Archivo NO existe"
        $Errors++
    }
    
    # Check 3: deviceRegistration service
    Write-Info "Verificando server/services/deviceRegistration.ts..."
    if (Test-Path "server/services/deviceRegistration.ts") {
        Write-Success "Archivo existe (nuevo)"
    } else {
        Write-Warning "Archivo NO encontrado (puede estar no staged)"
    }
    
    # Check 4: Tests
    Write-Info "Verificando tests de P0..."
    if (Test-Path "server/tests/integration/p0-devices.test.ts") {
        $Lines = @(Get-Content "server/tests/integration/p0-devices.test.ts" | Measure-Object -Line).Lines
        Write-Success "p0-devices.test.ts existe ($Lines líneas)"
        
        if (Select-String -Path "server/tests/integration/p0-devices.test.ts" -Pattern "localhost:3002" -Quiet) {
            Write-Warning "Alerta: Aún usa localhost:3002 (debe ser in-process)"
            $Warnings++
        } else {
            Write-Success "No usa localhost:3002 (in-process OK)"
        }
    } else {
        Write-Error "p0-devices.test.ts NO existe"
        $Errors++
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 1 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 2: P1.2 Carbon Double-Spending
# ============================================================================

function Test-Pila2 {
    Write-Header "Validando Pila 2: P1.2 — Carbon Double-Spending Prevention"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: Migration exists
    Write-Info "Verificando migración de carbon double-spending..."
    $MigrationFile = Get-Item "supabase/migrations/20260829000001_*.sql" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($MigrationFile) {
        Write-Success "Migración existe: $($MigrationFile.Name)"
        $Content = Get-Content $MigrationFile.FullName -Raw
        if ($Content -match "UNIQUE.*device_id.*timestamp") {
            Write-Success "UNIQUE constraint en (device_id, timestamp) presente"
        } else {
            Write-Warning "UNIQUE constraint no encontrado"
            $Warnings++
        }
        if ($Content -match "CREATE POLICY\|CREATE RULE" -or $Content -match "RLS") {
            Write-Success "RLS o policies presentes"
        }
    } else {
        Write-Error "Migración de carbon NO encontrada"
        $Errors++
    }
    
    # Check 2: Test file
    Write-Info "Verificando test de carbon..."
    if (Test-Path "supabase/test_p1_2_carbon_double_spending.sql") {
        Write-Success "Test SQL existe"
    } else {
        Write-Warning "Test SQL no encontrado"
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 2 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 3: Rust Sidecar
# ============================================================================

function Test-Pila3 {
    Write-Header "Validando Pila 3: Rust Sidecar — WebSocket + CO₂ Relay"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: Cargo.toml exists
    Write-Info "Verificando rust-sidecar/Cargo.toml..."
    if (Test-Path "rust-sidecar/Cargo.toml") {
        Write-Success "Cargo.toml existe"
        $Content = Get-Content "rust-sidecar/Cargo.toml" -Raw
        if ($Content -match "axum|tokio") {
            Write-Success "Dependencias axum/tokio presentes"
        }
    } else {
        Write-Error "Cargo.toml NO existe"
        $Errors++
    }
    
    # Check 2: Rust source files
    Write-Info "Verificando archivos Rust..."
    @("rust-sidecar/src/main.rs", "rust-sidecar/src/api/heartbeat.rs", "rust-sidecar/src/api/co2.rs") | ForEach-Object {
        if (Test-Path $_) {
            Write-Success "$_ existe"
        } else {
            Write-Warning "$_ NO encontrado"
        }
    }
    
    # Check 3: rustBridge service
    Write-Info "Verificando server/services/rustBridge.ts..."
    if (Test-Path "server/services/rustBridge.ts") {
        Write-Success "rustBridge.ts existe"
    } else {
        Write-Warning "rustBridge.ts NO encontrado"
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 3 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 4: Device Agent
# ============================================================================

function Test-Pila4 {
    Write-Header "Validando Pila 4: Device Agent — Python + Testing"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: main.py
    Write-Info "Verificando device-agent/main.py..."
    if (Test-Path "device-agent/main.py") {
        $Lines = @(Get-Content "device-agent/main.py" | Measure-Object -Line).Lines
        Write-Success "main.py existe ($Lines líneas)"
        
        $Content = Get-Content "device-agent/main.py" -Raw
        if ($Content -match "register_device|heartbeat") {
            Write-Success "Funciones register_device/heartbeat presentes"
        }
    } else {
        Write-Error "main.py NO existe"
        $Errors++
    }
    
    # Check 2: Tests
    Write-Info "Verificando device-agent/tests/..."
    $TestFiles = @(Get-ChildItem "device-agent/tests/*.py" -ErrorAction SilentlyContinue).Count
    if ($TestFiles -gt 0) {
        Write-Success "Se encontraron $TestFiles archivos de test"
    } else {
        Write-Warning "No se encontraron tests"
        $Warnings++
    }
    
    # Check 3: conftest.py
    if (Test-Path "device-agent/conftest.py") {
        Write-Success "conftest.py existe"
    } else {
        Write-Warning "conftest.py NO encontrado"
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 4 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 5: Valoración
# ============================================================================

function Test-Pila5 {
    Write-Header "Validando Pila 5: Spec Valoración Técnico-Financiera"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: Config
    Write-Info "Verificando valuation config..."
    if (Test-Path ".kiro/specs/byebut-technical-financial-valuation/config/valuation_config.yaml") {
        Write-Success "Config YAML existe"
    } else {
        Write-Warning "Config YAML NO encontrado"
        $Warnings++
    }
    
    # Check 2: Components
    Write-Info "Verificando componentes de valoración..."
    $ComponentPath = ".kiro/specs/byebut-technical-financial-valuation/src/components"
    $Components = @(Get-ChildItem "$ComponentPath/*.ts" -ErrorAction SilentlyContinue).Count
    if ($Components -gt 0) {
        Write-Success "Se encontraron $Components archivos de componentes"
    }
    
    # Check 3: Orchestrator
    if ((Test-Path "$ComponentPath/orchestrator.ts") -or (Test-Path "$ComponentPath/../orchestrator.ts")) {
        Write-Success "orchestrator.ts existe"
    } else {
        Write-Warning "orchestrator.ts NO encontrado"
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 5 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 6: Tests & Security
# ============================================================================

function Test-Pila6 {
    Write-Header "Validando Pila 6: Tests & Security Integration"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: Integration tests
    Write-Info "Verificando server/tests/integration/..."
    @("p0-devices.test.ts", "co2-telemetry-pipeline.test.ts") | ForEach-Object {
        if (Test-Path "server/tests/integration/$_") {
            Write-Success "$_ existe"
        } else {
            Write-Warning "$_ NO encontrado"
        }
    }
    
    # Check 2: RLS integration (no process.exit)
    Write-Info "Verificando server/tests/rls-integration.test.ts..."
    if (Test-Path "server/tests/rls-integration.test.ts") {
        $Content = Get-Content "server/tests/rls-integration.test.ts" -Raw
        if ($Content -match "process\.exit") {
            Write-Error "⚠️ ALERTA: process.exit presente (debe removerse)"
            $Errors++
        } else {
            Write-Success "No contiene process.exit"
        }
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 6 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 7: Documentation
# ============================================================================

function Test-Pila7 {
    Write-Header "Validando Pila 7: Documentación & Configuración"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: docs/
    Write-Info "Verificando docs/..."
    $DocFiles = @(Get-ChildItem "docs/*.md" -ErrorAction SilentlyContinue).Count
    if ($DocFiles -gt 20) {
        Write-Success "Se encontraron $DocFiles archivos de docs"
    } else {
        Write-Warning "Solo $DocFiles archivos encontrados (esperados 30+)"
        $Warnings++
    }
    
    # Check 2: steering/
    Write-Info "Verificando .kiro/steering/..."
    $SteeringFiles = @(Get-ChildItem ".kiro/steering/*.md" -ErrorAction SilentlyContinue).Count
    if ($SteeringFiles -ge 3) {
        Write-Success "Se encontraron $SteeringFiles steering files"
    } else {
        Write-Warning "Solo $SteeringFiles steering files (esperados 3+)"
    }
    
    # Check 3: README
    Write-Info "Verificando README.md..."
    if (Test-Path "README.md") {
        $Lines = @(Get-Content "README.md" | Measure-Object -Line).Lines
        Write-Success "README.md existe ($Lines líneas)"
    }
    
    # Check 4: AGENTS.md
    Write-Info "Verificando AGENTS.md..."
    if (Test-Path "AGENTS.md") {
        $Lines = @(Get-Content "AGENTS.md" | Measure-Object -Line).Lines
        Write-Success "AGENTS.md existe ($Lines líneas)"
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 7 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 8: Landing & Web3
# ============================================================================

function Test-Pila8 {
    Write-Header "Validando Pila 8: Landing & Web3 (byebut.com)"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: byebut.com exists
    Write-Info "Verificando byebut.com/..."
    if (Test-Path "byebut.com") {
        $Files = @(Get-ChildItem "byebut.com" -Recurse -File).Count
        Write-Success "byebut.com/ existe ($Files archivos)"
    } else {
        Write-Warning "byebut.com/ NO encontrado"
        $Warnings++
    }
    
    # Check 2: next.config.ts
    Write-Info "Verificando next.config.ts..."
    if (Test-Path "byebut.com/next.config.ts") {
        Write-Success "next.config.ts existe"
    } else {
        Write-Warning "next.config.ts NO encontrado"
    }
    
    # Check 3: Wallet Connect config
    Write-Info "Verificando Wallet Connect config..."
    if (Test-Path "byebut.com/src/config/index.ts") {
        Write-Success "src/config/index.ts existe"
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 8 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Pila 9: Harness & Tooling
# ============================================================================

function Test-Pila9 {
    Write-Header "Validando Pila 9: Harness & Tooling"
    
    $Errors = 0
    $Warnings = 0
    
    # Check 1: .kiro/hooks/
    Write-Info "Verificando .kiro/hooks/..."
    $HookFiles = @(Get-ChildItem ".kiro/hooks/*.json" -ErrorAction SilentlyContinue).Count
    if ($HookFiles -ge 5) {
        Write-Success "Se encontraron $HookFiles hook files"
    } else {
        Write-Warning "Solo $HookFiles hooks (esperados 5+)"
        $Warnings++
    }
    
    # Check 2: .kiro/skills/
    Write-Info "Verificando .kiro/skills/..."
    $SkillFiles = @(Get-ChildItem ".kiro/skills/*.md" -ErrorAction SilentlyContinue).Count
    if ($SkillFiles -ge 3) {
        Write-Success "Se encontraron $SkillFiles skill files"
    }
    
    # Check 3: .kiro/agents/
    Write-Info "Verificando .kiro/agents/..."
    if (Test-Path ".kiro/agents/reviewer.json") {
        Write-Success ".kiro/agents/reviewer.json existe"
    }
    
    # Check 4: SWARM_HARNESS/
    Write-Info "Verificando SWARM_HARNESS/..."
    if (Test-Path "SWARM_HARNESS/crates/swarm-harness") {
        Write-Success "SWARM_HARNESS Rust crate existe"
    } else {
        Write-Warning "SWARM_HARNESS NO encontrado"
    }
    
    # Summary
    Write-Host "`n—— Resumen Pila 9 ——"
    Write-Host "Errores: $Errors | Warnings: $Warnings"
    
    return $Errors -eq 0
}

# ============================================================================
# Main
# ============================================================================

Write-Header "🔍 Verificador de 73 Cambios — ByeBut"
Write-Info "Fecha: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Write-Info "Status Git: $(git status --porcelain | Measure-Object -Line).Lines archivos pendientes"

$Results = @{}

if ($Pila -eq "all" -or $Pila -eq "1") {
    $Results["Pila 1"] = Test-Pila1
}

if ($Pila -eq "all" -or $Pila -eq "2") {
    $Results["Pila 2"] = Test-Pila2
}

if ($Pila -eq "all" -or $Pila -eq "3") {
    $Results["Pila 3"] = Test-Pila3
}

if ($Pila -eq "all" -or $Pila -eq "4") {
    $Results["Pila 4"] = Test-Pila4
}

if ($Pila -eq "all" -or $Pila -eq "5") {
    $Results["Pila 5"] = Test-Pila5
}

if ($Pila -eq "all" -or $Pila -eq "6") {
    $Results["Pila 6"] = Test-Pila6
}

if ($Pila -eq "all" -or $Pila -eq "7") {
    $Results["Pila 7"] = Test-Pila7
}

if ($Pila -eq "all" -or $Pila -eq "8") {
    $Results["Pila 8"] = Test-Pila8
}

if ($Pila -eq "all" -or $Pila -eq "9") {
    $Results["Pila 9"] = Test-Pila9
}

# Summary
Write-Header "📊 Resumen Final"

$Results.GetEnumerator() | ForEach-Object {
    $Status = if ($_.Value) { "✅" } else { "❌" }
    Write-Host "$Status $($_.Key)"
}

$AllPass = $Results.Values | Where-Object { $_ -eq $false }
if ($AllPass.Count -gt 0) {
    Write-Host "`n⚠️ $($AllPass.Count) pilas con problemas"
    exit 1
} else {
    Write-Host "`n✅ Todas las pilas validadas correctamente"
    exit 0
}
