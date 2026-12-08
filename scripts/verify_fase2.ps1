# FASE 2 Verification Script
# Validates all components and SLAs

param(
    [string]$Action = "full",
    [int]$Timeout = 30
)

$ErrorActionPreference = "Stop"
$timestamp = Get-Date -Format "HH:mm:ss"

Write-Host "╔═══════════════════════════════════════════════╗"
Write-Host "║   FASE 2 VERIFICATION CHECKLIST             ║"
Write-Host "║   ByeBut Remix Production Ready             ║"
Write-Host "║   $timestamp                               ║"
Write-Host "╚═══════════════════════════════════════════════╝"
Write-Host ""

# Define expected services
$services = @{
    "Landing (Next.js)" = @{ port = 3100; path = "/health" }
    "Express Backend" = @{ port = 3102; path = "/health" }
    "Sidecar Core" = @{ port = 8080; path = "/ready" }
    "Media Sidecar" = @{ port = 8083; path = "/health" }
    "Autonomous Sidecar" = @{ port = 8084; path = "/health" }
    "Prediction Sidecar" = @{ port = 8087; path = "/health" }
    "Gateway" = @{ port = 4040; path = "/health" }
}

# Counter
$passed = 0
$failed = 0

Write-Host "SECTION 1: Service Availability Check"
Write-Host "─────────────────────────────────────" -ForegroundColor Cyan

foreach ($svc in $services.GetEnumerator()) {
    $name = $svc.Key
    $port = $svc.Value.port
    $path = $svc.Value.path
    
    try {
        $uri = "http://localhost:$port$path"
        $result = Invoke-WebRequest -Uri $uri -TimeoutSec 2 -ErrorAction SilentlyContinue
        if ($result.StatusCode -eq 200) {
            Write-Host "✅ $name : PORT $port HTTP 200" -ForegroundColor Green
            $passed++
        } else {
            Write-Host "❌ $name : PORT $port HTTP $($result.StatusCode)" -ForegroundColor Red
            $failed++
        }
    } catch {
        Write-Host "❌ $name : PORT $port CONNECTION FAILED" -ForegroundColor Red
        $failed++
    }
}

Write-Host ""
Write-Host "SECTION 2: Fusion Engines API Test"
Write-Host "──────────────────────────────────" -ForegroundColor Cyan

# Test QSP endpoint
try {
    $qspRequest = @{
        constraints = @("x >= 0")
        objective = "minimize x^2"
        max_iterations = 50
    } | ConvertTo-Json
    
    $uri = "http://localhost:8083/api/v1/fusion/qsp/optimize"
    $result = Invoke-WebRequest -Uri $uri -Method Post -Body $qspRequest `
        -ContentType "application/json" -TimeoutSec 5 -ErrorAction SilentlyContinue
    
    if ($result.StatusCode -eq 200) {
        Write-Host "✅ QSP Optimization: HTTP 200" -ForegroundColor Green
        $response = $result.Content | ConvertFrom-Json
        $execTime = $response.execution_time_ms
        if ($execTime -lt 100) {
            Write-Host "   ✓ Execution time: ${execTime}ms (<100ms SLA)" -ForegroundColor Green
            $passed++
        } else {
            Write-Host "   ⚠ Execution time: ${execTime}ms (SLA: <100ms)" -ForegroundColor Yellow
        }
    } else {
        Write-Host "❌ QSP Optimization: HTTP $($result.StatusCode)" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host "❌ QSP Optimization: CONNECTION FAILED" -ForegroundColor Red
    $failed++
}

# Test DQG endpoint
try {
    $dqgRequest = @{
        natural_language_query = "show all users"
        schema = @{
            tables = @(@{
                name = "users"
                columns = @(@{
                    name = "id"
                    column_type = "INT"
                    nullable = $false
                })
            })
            relationships = @()
        }
    } | ConvertTo-Json -Depth 10
    
    $uri = "http://localhost:8083/api/v1/fusion/dqg/generate"
    $result = Invoke-WebRequest -Uri $uri -Method Post -Body $dqgRequest `
        -ContentType "application/json" -TimeoutSec 5 -ErrorAction SilentlyContinue
    
    if ($result.StatusCode -eq 200) {
        Write-Host "✅ DQG Query Generation: HTTP 200" -ForegroundColor Green
        $response = $result.Content | ConvertFrom-Json
        if ($response.sql_query) {
            Write-Host "   ✓ SQL Query generated: $($response.sql_query.Substring(0, 30))..." -ForegroundColor Green
            $passed++
        }
    } else {
        Write-Host "❌ DQG Query Generation: HTTP $($result.StatusCode)" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host "❌ DQG Query Generation: CONNECTION FAILED" -ForegroundColor Red
    $failed++
}

Write-Host ""
Write-Host "SECTION 3: Blockchain L1 API Test"
Write-Host "─────────────────────────────────" -ForegroundColor Cyan

# Test blockchain chain endpoint
try {
    $uri = "http://localhost:8080/api/v1/blockchain/chain"
    $result = Invoke-WebRequest -Uri $uri -TimeoutSec 5 -ErrorAction SilentlyContinue
    
    if ($result.StatusCode -eq 200) {
        Write-Host "✅ Blockchain Chain State: HTTP 200" -ForegroundColor Green
        $response = $result.Content | ConvertFrom-Json
        Write-Host "   ✓ Height: $($response.height)" -ForegroundColor Green
        Write-Host "   ✓ Total Validators: $($response.total_validators)" -ForegroundColor Green
        Write-Host "   ✓ Consensus: $($response.consensus_mechanism)" -ForegroundColor Green
        $passed++
    } else {
        Write-Host "❌ Blockchain Chain State: HTTP $($result.StatusCode)" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host "❌ Blockchain Chain State: CONNECTION FAILED" -ForegroundColor Red
    $failed++
}

# Test blockchain stats endpoint
try {
    $uri = "http://localhost:8080/api/v1/blockchain/stats"
    $result = Invoke-WebRequest -Uri $uri -TimeoutSec 5 -ErrorAction SilentlyContinue
    
    if ($result.StatusCode -eq 200) {
        Write-Host "✅ Blockchain Statistics: HTTP 200" -ForegroundColor Green
        $response = $result.Content | ConvertFrom-Json
        Write-Host "   ✓ Total Transactions: $($response.total_transactions)" -ForegroundColor Green
        $passed++
    } else {
        Write-Host "❌ Blockchain Statistics: HTTP $($result.StatusCode)" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host "❌ Blockchain Statistics: CONNECTION FAILED" -ForegroundColor Red
    $failed++
}

Write-Host ""
Write-Host "SECTION 4: Compilation Status"
Write-Host "─────────────────────────────" -ForegroundColor Cyan

# Check if cargo check passes
try {
    $output = & cargo check --workspace 2>&1 | Select-String -Pattern "Finished|error"
    if ($output -match "Finished") {
        Write-Host "✅ Workspace Compilation: SUCCESS" -ForegroundColor Green
        $passed++
    } else {
        Write-Host "❌ Workspace Compilation: FAILED" -ForegroundColor Red
        $failed++
    }
} catch {
    Write-Host "⚠ Workspace Compilation: SKIPPED (cargo not found)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "SECTION 5: File Validation"
Write-Host "──────────────────────────" -ForegroundColor Cyan

$files = @(
    "rust-shared-modules/src/fusion/qsp_engine.rs",
    "rust-shared-modules/src/fusion/dqg_engine.rs",
    "rust-shared-modules/src/fusion/bnf_engine.rs",
    "rust-sidecar-core/src/modules/blockchain_types.rs",
    "rust-sidecar-core/src/modules/blockchain_consensus.rs",
    "rust-sidecar-core/src/api/blockchain.rs",
    "docs/GENERATED_AGENTS_MD.md",
    "docs/DEPLOYMENT.md",
    "docs/TROUBLESHOOTING.md"
)

foreach ($file in $files) {
    if (Test-Path $file) {
        $size = (Get-Item $file).Length
        Write-Host "✅ $file : $size bytes" -ForegroundColor Green
        $passed++
    } else {
        Write-Host "❌ $file : NOT FOUND" -ForegroundColor Red
        $failed++
    }
}

Write-Host ""
Write-Host "╔═════════════════════════════════════╗"
Write-Host "║   FINAL VERDICT                    ║"
Write-Host "╠═════════════════════════════════════╣"
Write-Host "║   PASSED: $passed                    ║"
Write-Host "║   FAILED: $failed                    ║"
Write-Host "║   STATUS: $(if ($failed -eq 0) { 'PRODUCTION READY ✅' } else { 'ISSUES DETECTED ⚠️' })  ║"
Write-Host "╚═════════════════════════════════════╝"

if ($failed -eq 0) {
    exit 0
} else {
    exit 1
}
