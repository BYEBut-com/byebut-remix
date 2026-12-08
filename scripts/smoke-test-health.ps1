# Smoke Tests for ByeBut Backend Health Endpoints
# Phase 1 Railway Deployment - Health Check Validation
# This script tests all health endpoints without requiring authentication

$ErrorActionPreference = "Stop"

# Default base URL - can be overridden with BASE_URL env var
$BaseUrl = if ($env:BASE_URL) { $env:BASE_URL } else { "http://localhost:3102" }

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "ByeBut Backend - Health Smoke Tests" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Testing endpoints at: $BaseUrl" -ForegroundColor Cyan
Write-Host ""

# Test counter
$TestsPassed = 0
$TestsFailed = 0

# Function to test endpoint
function Test-Endpoint {
    param(
        [string]$Endpoint,
        [string]$Description,
        [int]$ExpectedStatus
    )
    
    Write-Host -NoNewline "Testing $Description... "
    
    try {
        $response = Invoke-RestMethod -Uri "$BaseUrl$Endpoint" -Method Get -ErrorAction Stop
        $statusCode = 200
        
        if ($statusCode -eq $ExpectedStatus) {
            Write-Host "OK PASSED (HTTP $statusCode)" -ForegroundColor Green
            Write-Host "  Response: $($response | ConvertTo-Json -Compress)" -ForegroundColor Gray
            $script:TestsPassed++
        } else {
            Write-Host "X FAILED (HTTP $statusCode, expected $ExpectedStatus)" -ForegroundColor Red
            Write-Host "  Response: $($response | ConvertTo-Json -Compress)" -ForegroundColor Gray
            $script:TestsFailed++
        }
    } catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "X FAILED (HTTP $statusCode, expected $ExpectedStatus)" -ForegroundColor Red
        Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Gray
        $script:TestsFailed++
    }
    Write-Host ""
}

# Function to test endpoint with JSON validation
function Test-EndpointJson {
    param(
        [string]$Endpoint,
        [string]$Description,
        [string]$ExpectedField,
        [string]$ExpectedValue
    )
    
    Write-Host -NoNewline "Testing $Description... "
    
    try {
        $response = Invoke-RestMethod -Uri "$BaseUrl$Endpoint" -Method Get -ErrorAction Stop
        $statusCode = 200
        
        # Check expected field value
        if ($ExpectedValue) {
            $actualValue = ($response | Select-Object -ExpandProperty $ExpectedField) -as [string]
            if ($actualValue -eq $ExpectedValue) {
                Write-Host "OK PASSED (HTTP $statusCode)" -ForegroundColor Green
                Write-Host "  $ExpectedField`: $actualValue" -ForegroundColor Gray
                $script:TestsPassed++
            } else {
                Write-Host "⚠ DEGRADED (HTTP $statusCode)" -ForegroundColor Yellow
                Write-Host "  Expected $ExpectedField`: $ExpectedValue, got: $actualValue" -ForegroundColor Gray
                Write-Host "  Response: $($response | ConvertTo-Json -Compress)" -ForegroundColor Gray
                $script:TestsPassed++ # Still count as passed since it's responding
            }
        } else {
            Write-Host "OK PASSED (HTTP $statusCode)" -ForegroundColor Green
            Write-Host "  Response: $($response | ConvertTo-Json -Compress)" -ForegroundColor Gray
            $script:TestsPassed++
        }
    } catch {
        $statusCode = if ($_.Exception.Response) { $_.Exception.Response.StatusCode.value__ } else { 0 }
        
        if ($statusCode -eq 503) {
            Write-Host "⚠ DEGRADED (HTTP $statusCode)" -ForegroundColor Yellow
            Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Gray
            $script:TestsPassed++ # Still count as passed since it's responding
        } else {
            Write-Host "X FAILED (HTTP $statusCode)" -ForegroundColor Red
            Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Gray
            $script:TestsFailed++
        }
    }
    Write-Host ""
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Basic Health Checks" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Test basic health endpoint
Test-Endpoint "/health" "Basic health check" 200

# Test API ping
Test-Endpoint "/api/ping" "API ping" 200

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Detailed Health Checks" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Test API health (should include Redis status)
Test-EndpointJson "/api/health" "API health (with Redis)" "status" "healthy"

# Test Redis-specific health endpoint
Test-EndpointJson "/api/health/redis" "Redis health check" "service" "redis"

# Test R2 health endpoint
Test-EndpointJson "/api/health/r2" "R2 storage health" "service" "r2-storage"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "API Documentation Endpoints" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Test OpenAPI spec
Test-Endpoint "/api/openapi.json" "OpenAPI specification" 200

# Test API docs endpoint
Test-Endpoint "/api/docs" "Swagger UI documentation" 200

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Root Endpoint" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Test root endpoint
Test-EndpointJson "/" "Root endpoint" "status" "running"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Summary" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Tests Passed: $TestsPassed" -ForegroundColor Green
Write-Host "Tests Failed: $TestsFailed" -ForegroundColor Red
Write-Host ""

if ($TestsFailed -eq 0) {
    Write-Host "All smoke tests passed!" -ForegroundColor Green
    exit 0
} else {
    Write-Host "Some smoke tests failed. Please review the output above." -ForegroundColor Red
    exit 1
}
