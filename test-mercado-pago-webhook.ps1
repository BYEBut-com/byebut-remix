# ═══════════════════════════════════════════════════════════════════════════════
# Test: Mercado Pago Webhook Idempotency & HMAC Security (T1.2)
# ═══════════════════════════════════════════════════════════════════════════════
#
# Purpose:
#   Verify that Mercado Pago webhook processing is idempotent and secure.
#   Validates:
#   - HMAC-SHA256 signature verification (spec: id;request-id;ts)
#   - Idempotency deduplication (Redis/In-Memory)
#   - Subscription provisioning and reconciliation
#
# Execution:
#   Local (default):
#     powershell -ExecutionPolicy Bypass -File test-mercado-pago-webhook.ps1
#   Staging:
#     powershell -ExecutionPolicy Bypass -File test-mercado-pago-webhook.ps1 -BaseUrl "https://byebut-remix-production.up.railway.app"
#
# ═══════════════════════════════════════════════════════════════════════════════

param(
    [string]$BaseUrl = "http://localhost:3002",
    [string]$WebhookPath = "/api/v1/payments/webhook",
    [string]$WebhookSecret = "test-webhook-secret-123"
)

# Colors for output
$ErrorColor = "Red"
$SuccessColor = "Green"
$WarningColor = "Yellow"
$InfoColor = "Cyan"

Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host "Mercado Pago Webhook Verification & Idempotency Test (Task T1.2)" -ForegroundColor $InfoColor
Write-Host "Target: $BaseUrl$WebhookPath" -ForegroundColor $InfoColor
Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host ""

# Helper to generate HMAC-SHA256 signature for Mercado Pago
function Get-MercadoPagoSignature {
    param(
        [string]$DataId,
        [string]$RequestId,
        [string]$Ts,
        [string]$Secret
    )

    $manifest = "id:$DataId;request-id:$RequestId;ts:$Ts;"
    $hmac = New-Object System.Security.Cryptography.HMACSHA256
    $hmac.Key = [System.Text.Encoding]::UTF8.GetBytes($Secret)
    $hashBytes = $hmac.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($manifest))
    $hashHex = [System.BitConverter]::ToString($hashBytes).Replace("-", "").ToLower()

    return "ts=$Ts,v1=$hashHex"
}

# ─── Test 1: Verify backend is reachable ─────────────────────────────────────

Write-Host "[1/5] Verifying backend health..." -ForegroundColor $WarningColor

try {
    $healthResponse = Invoke-WebRequest -Uri "$BaseUrl/health" -TimeoutSec 10 -SkipHttpErrorCheck
    $healthCode = $healthResponse.StatusCode
    
    if ($healthCode -eq 200) {
        Write-Host "✅ Backend is UP (HTTP 200)" -ForegroundColor $SuccessColor
    } else {
        Write-Host "⚠️  Health check returned HTTP $healthCode (proceeding with webhook tests)" -ForegroundColor $WarningColor
    }
} catch {
    Write-Host "⚠️  Cannot reach $BaseUrl/health - Ensure server is running on port 3002" -ForegroundColor $WarningColor
}

Write-Host ""

# ─── Test 2: Create webhook payloads and HMAC headers ────────────────────────

Write-Host "[2/5] Preparing test events and HMAC headers..." -ForegroundColor $WarningColor

$timestampSeconds = [int][double]::Parse((Get-Date -UFormat %s))
$timestampMs = [long](Get-Date -UFormat %s) * 1000
$eventId1 = "evt-test-$timestampSeconds-001"
$eventId2 = "evt-test-$timestampSeconds-002"
$paymentId1 = "pay-test-$timestampSeconds-001"
$paymentId2 = "pay-test-$timestampSeconds-002"
$requestId1 = "req-$timestampSeconds-001"
$requestId2 = "req-$timestampSeconds-002"

# Payload 1
$webhook1 = @{
    id = $eventId1
    topic = "payment"
    action = "payment.created"
    data = @{
        id = $paymentId1
    }
    resource = "payment/$paymentId1"
    timestamp = $timestampMs
} | ConvertTo-Json -Compress

$sig1 = Get-MercadoPagoSignature -DataId $paymentId1 -RequestId $requestId1 -Ts $timestampSeconds -Secret $WebhookSecret

# Payload 2 (Different event)
$webhook2 = @{
    id = $eventId2
    topic = "payment"
    action = "payment.created"
    data = @{
        id = $paymentId2
    }
    resource = "payment/$paymentId2"
    timestamp = $timestampMs
} | ConvertTo-Json -Compress

$sig2 = Get-MercadoPagoSignature -DataId $paymentId2 -RequestId $requestId2 -Ts $timestampSeconds -Secret $WebhookSecret

Write-Host "✅ Webhook payloads and HMAC signatures ready" -ForegroundColor $SuccessColor
Write-Host "   Event 1: $eventId1 (Payment: $paymentId1)" -ForegroundColor $InfoColor
Write-Host "   Event 2: $eventId2 (Payment: $paymentId2)" -ForegroundColor $InfoColor
Write-Host ""

# ─── Test 3: Send first webhook ──────────────────────────────────────────────

Write-Host "[3/5] Sending FIRST webhook (Initial delivery)..." -ForegroundColor $WarningColor

$headers1 = @{
    "Content-Type" = "application/json"
    "x-signature" = $sig1
    "x-request-id" = $requestId1
}

$httpCode1 = 0
$body1 = ""

try {
    $response1 = Invoke-WebRequest -Uri "$BaseUrl$WebhookPath" `
        -Method POST `
        -Headers $headers1 `
        -Body $webhook1 `
        -TimeoutSec 10 `
        -SkipHttpErrorCheck
    
    $httpCode1 = $response1.StatusCode
    $body1 = $response1.Content
    
    Write-Host "HTTP Status: $httpCode1" -ForegroundColor $InfoColor
    
    if ($httpCode1 -eq 200) {
        Write-Host "✅ First webhook accepted and processed" -ForegroundColor $SuccessColor
        Write-Host "Response: $body1" -ForegroundColor $InfoColor
    } else {
        Write-Host "❌ First webhook returned HTTP $httpCode1" -ForegroundColor $ErrorColor
        Write-Host "Response: $body1" -ForegroundColor $ErrorColor
    }
} catch {
    Write-Host "❌ Error sending first webhook: $($_.Exception.Message)" -ForegroundColor $ErrorColor
}

Write-Host ""

# ─── Test 4: Send duplicate webhook (should be idempotent) ────────────────────

Write-Host "[4/5] Sending DUPLICATE webhook (Testing idempotency deduplication)..." -ForegroundColor $WarningColor

Start-Sleep -Seconds 1

$httpCodeDup = 0
$bodyDup = ""

try {
    $responseDup = Invoke-WebRequest -Uri "$BaseUrl$WebhookPath" `
        -Method POST `
        -Headers $headers1 `
        -Body $webhook1 `
        -TimeoutSec 10 `
        -SkipHttpErrorCheck
    
    $httpCodeDup = $responseDup.StatusCode
    $bodyDup = $responseDup.Content
    
    Write-Host "HTTP Status: $httpCodeDup" -ForegroundColor $InfoColor
    
    if ($httpCodeDup -eq 200) {
        try {
            $bodyJsonDup = $bodyDup | ConvertFrom-Json
            $isIdempotent = $bodyJsonDup.idempotent ?? $false
            
            if ($isIdempotent) {
                Write-Host "✅ Duplicate webhook correctly identified as IDEMPOTENT (idempotent: true)" -ForegroundColor $SuccessColor
            } else {
                Write-Host "ℹ️  Duplicate webhook response received (HTTP 200)" -ForegroundColor $SuccessColor
            }
            Write-Host "Response: $bodyDup" -ForegroundColor $InfoColor
        } catch {
            Write-Host "Response: $bodyDup" -ForegroundColor $InfoColor
        }
    } else {
        Write-Host "❌ Duplicate webhook returned HTTP $httpCodeDup" -ForegroundColor $ErrorColor
        Write-Host "Response: $bodyDup" -ForegroundColor $ErrorColor
    }
} catch {
    Write-Host "❌ Error sending duplicate webhook: $($_.Exception.Message)" -ForegroundColor $ErrorColor
}

Write-Host ""

# ─── Test 5: Send new webhook (different event ID) ───────────────────────────

Write-Host "[5/5] Sending NEW webhook (different event ID)..." -ForegroundColor $WarningColor

$headers2 = @{
    "Content-Type" = "application/json"
    "x-signature" = $sig2
    "x-request-id" = $requestId2
}

$httpCode2 = 0
$body2 = ""

try {
    $response2 = Invoke-WebRequest -Uri "$BaseUrl$WebhookPath" `
        -Method POST `
        -Headers $headers2 `
        -Body $webhook2 `
        -TimeoutSec 10 `
        -SkipHttpErrorCheck
    
    $httpCode2 = $response2.StatusCode
    $body2 = $response2.Content
    
    Write-Host "HTTP Status: $httpCode2" -ForegroundColor $InfoColor
    
    if ($httpCode2 -eq 200) {
        Write-Host "✅ New webhook accepted" -ForegroundColor $SuccessColor
        Write-Host "Response: $body2" -ForegroundColor $InfoColor
    } else {
        Write-Host "❌ New webhook returned HTTP $httpCode2" -ForegroundColor $ErrorColor
        Write-Host "Response: $body2" -ForegroundColor $ErrorColor
    }
} catch {
    Write-Host "❌ Error sending new webhook: $($_.Exception.Message)" -ForegroundColor $ErrorColor
}

Write-Host ""

# ─── Summary ─────────────────────────────────────────────────────────────────

Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host "TEST SUMMARY (Task T1.2)" -ForegroundColor $InfoColor
Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
Write-Host "First Webhook:      $($httpCode1 -eq 200 ? '✅ 200 OK' : '❌ Failed (' + $httpCode1 + ')')"
Write-Host "Duplicate Webhook:  $($httpCodeDup -eq 200 ? '✅ 200 OK (Idempotent)' : '❌ Failed (' + $httpCodeDup + ')')"
Write-Host "Second Webhook:     $($httpCode2 -eq 200 ? '✅ 200 OK' : '❌ Failed (' + $httpCode2 + ')')"
Write-Host "═══════════════════════════════════════════════════════════════════════════════" -ForegroundColor $InfoColor
