# Smoke Tests para Railway Producción - Post Fase 1 Deploy
# Ejecutar después de completar los pasos en RAILWAY_PHASE1_DEPLOY_STEPS.md

$ErrorActionPreference = "Stop"

function Get-BackendUrl {
    if ($env:RAILWAY_BACKEND_URL) {
        return $env:RAILWAY_BACKEND_URL
    }

    if (Get-Command railway -ErrorAction SilentlyContinue) {
        try {
            $domain = (& railway domain --service backend 2>$null).Trim()
            if ($domain) {
                return $domain
            }
        } catch {
        }
    }

    return "https://byebut-remix-production.up.railway.app"
}

$RailwayUrl = Get-BackendUrl

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Railway Production - Smoke Tests Post Fase 1" -ForegroundColor Cyan
Write-Host "Backend service URL: $RailwayUrl" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "📋 TEST 1: Health básico (/health)" -ForegroundColor Cyan
Write-Host "-----------------------------------------" -ForegroundColor Gray
try {
    $response1 = Invoke-RestMethod -Uri "$RailwayUrl/health" -Method Get
    Write-Host "✓ HTTP 200" -ForegroundColor Green
    Write-Host "Response: $($response1 | ConvertTo-Json -Compress)" -ForegroundColor Gray
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "✗ HTTP $statusCode" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Gray
}
Write-Host ""

Write-Host "📋 TEST 2: Health completo (/api/health)" -ForegroundColor Cyan
Write-Host "-----------------------------------------" -ForegroundColor Gray
try {
    $response2 = Invoke-RestMethod -Uri "$RailwayUrl/api/health" -Method Get
    Write-Host "✓ HTTP 200" -ForegroundColor Green
    Write-Host "Response: $($response2 | ConvertTo-Json -Compress)" -ForegroundColor Gray
    
    Write-Host ""
    Write-Host "🔍 Análisis de servicios:" -ForegroundColor Yellow
    if ($response2.services) {
        $response2.services.PSObject.Properties | ForEach-Object {
            $status = if ($_.Value.status) { $_.Value.status } else { $_.Value }
            Write-Host "  $($_.Name): $status" -ForegroundColor Gray
        }
    }
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "✗ HTTP $statusCode" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Gray
}
Write-Host ""

Write-Host "📋 TEST 3: Redis health específico (/api/health/redis) - CRÍTICO" -ForegroundColor Cyan
Write-Host "-----------------------------------------" -ForegroundColor Gray
try {
    $response3 = Invoke-RestMethod -Uri "$RailwayUrl/api/health/redis" -Method Get
    Write-Host "✓ HTTP 200 - Endpoint existe en el backend" -ForegroundColor Green
    Write-Host "Response: $($response3 | ConvertTo-Json -Compress)" -ForegroundColor Gray
    
    Write-Host ""
    Write-Host "🔍 Análisis de Redis:" -ForegroundColor Yellow
    $redisStatus = $response3.status
    $redisConfigured = $response3.configured
    
    if ($redisStatus -eq "healthy" -and $redisConfigured -eq $true) {
        Write-Host "  ✓ Redis: HEALTHY y CONFIGURED" -ForegroundColor Green
    } elseif ($redisStatus -eq "not_configured" -or $redisConfigured -eq $false) {
        Write-Host "  ⚠ Redis: NOT_CONFIGURED - Falta addon Redis" -ForegroundColor Yellow
    } elseif ($redisStatus -eq "degraded") {
        Write-Host "  ⚠ Redis: DEGRADED - Redis existe pero con problemas" -ForegroundColor Yellow
    } else {
        Write-Host "  ⚠ Redis: $redisStatus (configured: $redisConfigured)" -ForegroundColor Yellow
    }
} catch {
    $statusCode = if ($_.Exception.Response) { $_.Exception.Response.StatusCode.value__ } else { 0 }
    
    if ($statusCode -eq 404) {
        Write-Host "✗ HTTP 404 - Backend antiguo o servicio equivocado" -ForegroundColor Red
        Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Gray
        Write-Host "⚠ Acción requerida: verificar que el request vaya al servicio backend correcto" -ForegroundColor Yellow
    } else {
        Write-Host "✗ HTTP $statusCode" -ForegroundColor Red
        Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Gray
    }
}
Write-Host ""

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "📊 RESUMEN" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Test 1 (/health): Completado"
Write-Host "Test 2 (/api/health): Completado"
Write-Host "Test 3 (/api/health/redis): Completado contra el backend"
Write-Host ""

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "📋 Copiar estos resultados para diagnóstico" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
