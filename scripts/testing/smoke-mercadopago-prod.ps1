# Mercado Pago Production Smoke

$ErrorActionPreference = "Stop"

function Get-BackendUrl {
    if ($env:RAILWAY_BACKEND_URL) {
        return $env:RAILWAY_BACKEND_URL
    }

    if (Get-Command railway -ErrorAction SilentlyContinue) {
        try {
            $domain = (& railway domain --service byebut-remix 2>$null).Trim()
            if ($domain) {
                return $domain
            }
        } catch {
        }
    }

    return "https://byebut-remix-production.up.railway.app"
}

$BackendUrl = Get-BackendUrl
$WebhookUrl = if ($env:MERCADOPAGO_WEBHOOK_URL) { $env:MERCADOPAGO_WEBHOOK_URL } else { "https://www.byebut.com/api/mercado-pago/webhook" }
$AuthHeader = if ($env:MP_SMOKE_AUTH_TOKEN) { @{ Authorization = "Bearer $($env:MP_SMOKE_AUTH_TOKEN)" } } else { @{} }

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Mercado Pago Production Smoke" -ForegroundColor Cyan
Write-Host "Backend: $BackendUrl" -ForegroundColor Cyan
Write-Host "Webhook: $WebhookUrl" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

function Invoke-SmokeGet {
    param(
        [string]$Label,
        [string]$Url,
        [hashtable]$Headers = @{}
    )

    Write-Host $Label -ForegroundColor Cyan
    Write-Host "-----------------------------------------" -ForegroundColor Gray

    try {
        $response = Invoke-WebRequest -Uri $Url -Method Get -Headers $Headers -UseBasicParsing
        Write-Host "✓ HTTP $($response.StatusCode)" -ForegroundColor Green
        Write-Host $response.Content -ForegroundColor Gray
        Write-Host ""
        return $response.StatusCode
    } catch {
        $statusCode = if ($_.Exception.Response) { $_.Exception.Response.StatusCode.value__ } else { 0 }
        Write-Host "✗ HTTP $statusCode" -ForegroundColor Red
        Write-Host "$($_.Exception.Message)" -ForegroundColor Gray
        Write-Host ""
        return $statusCode
    }
}

$code1 = Invoke-SmokeGet -Label "TEST 1: /api/payments/config" -Url "$BackendUrl/api/payments/config"
$code2 = Invoke-SmokeGet -Label "TEST 2: /api/payments/subscription/status (dummy ref)" -Url "$BackendUrl/api/payments/subscription/status?external_reference=SMOKE-REFERENCE-001"
$code3 = Invoke-SmokeGet -Label "TEST 3: /api/payments/metrics/approval-rate" -Url "$BackendUrl/api/payments/metrics/approval-rate?startDate=2026-08-01&endDate=2026-08-14"

if ($env:MP_SMOKE_AUTH_TOKEN) {
    $code4 = Invoke-SmokeGet -Label "TEST 4: /api/payments/search (auth)" -Url "$BackendUrl/api/payments/search?beginDate=2026-08-01&endDate=2026-08-14&limit=5" -Headers $AuthHeader
    $code5 = Invoke-SmokeGet -Label "TEST 5: /api/reports/financial/export/account-money (auth)" -Url "$BackendUrl/api/reports/financial/export/account-money?beginDate=2026-08-01&endDate=2026-08-14" -Headers $AuthHeader
} else {
    $code4 = "SKIPPED"
    $code5 = "SKIPPED"
    Write-Host "AUTH SKIP: MP_SMOKE_AUTH_TOKEN not set, admin endpoints skipped." -ForegroundColor Yellow
    Write-Host ""
}

$code6 = Invoke-SmokeGet -Label "TEST 6: Webhook proxy GET" -Url $WebhookUrl

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Resumen" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "config: $code1"
Write-Host "subscription/status: $code2"
Write-Host "approval-rate: $code3"
Write-Host "search: $code4"
Write-Host "reports export: $code5"
Write-Host "webhook proxy: $code6"
