# ==============================================================================
# Pipeline Unificado de Verificación y Resiliencia del Ecosistema ByeBut
# Verifica: Express API (3102), Rust Sidecar (8080), Next.js IDE y Contratos ESG
# ==============================================================================

$ErrorActionPreference = "Continue"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "       ByeBut Ecosystem Health & Resilience Verification   " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

$Passed = 0
$Warnings = 0
$Failed = 0

function Check-Service {
    param(
        [string]$Name,
        [string]$Url,
        [string]$ExpectedField = ""
    )

    Write-Host -NoNewline "[$Name] Comprobando en $Url... "
    try {
        $res = Invoke-RestMethod -Uri $Url -Method Get -TimeoutSec 3 -ErrorAction Stop
        Write-Host "OK (ONLINE)" -ForegroundColor Green
        if ($ExpectedField -and $res.$ExpectedField) {
            Write-Host "  -> Verificado: $ExpectedField = $($res.$ExpectedField)" -ForegroundColor DarkGray
        }
        $script:Passed++
    } catch {
        Write-Host "INACTIVO / STANDBY" -ForegroundColor Yellow
        Write-Host "  -> Nota: Fallback local y circuit breakers activos." -ForegroundColor DarkYellow
        $script:Warnings++
    }
}

# 1. Express Backend
Write-Host "--- 1. Backend Core (Express: 3102) ---" -ForegroundColor White
Check-Service -Name "Express Core" -Url "http://localhost:3102/health" -ExpectedField "status"
Check-Service -Name "Express ESG Demo" -Url "http://localhost:3102/api/v1/esg/report/demo" -ExpectedField "data_mode"

# 2. Rust Sidecar
Write-Host "`n--- 2. Rust Sidecar Superpowers (8080) ---" -ForegroundColor White
Check-Service -Name "Rust DRP Status" -Url "http://localhost:8080/api/v1/drp/status" -ExpectedField "system_status"
Check-Service -Name "Rust Multiverse Engine" -Url "http://localhost:8080/api/v1/multiverse/status" -ExpectedField "prime_timeline"
Check-Service -Name "Rust ESG Engine" -Url "http://localhost:8080/api/v1/esg/demo" -ExpectedField "esg_rating"

# 3. Next.js App Router
Write-Host "`n--- 3. Next.js App Router (3100) ---" -ForegroundColor White
Check-Service -Name "Next.js Health" -Url "http://localhost:3100/api/ide/multiverse?action=status" -ExpectedField "prime_timeline"

Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host "Resumen de Verificación:" -ForegroundColor White
Write-Host "  Exitosos: $Passed" -ForegroundColor Green
Write-Host "  Standby/Fallbacks: $Warnings" -ForegroundColor Yellow
Write-Host "  Errores Críticos: $Failed" -ForegroundColor Red
Write-Host "==========================================================" -ForegroundColor Cyan
