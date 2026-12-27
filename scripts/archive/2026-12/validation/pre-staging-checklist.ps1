#!/usr/bin/env pwsh

<#
.SYNOPSIS
Pre-Staging Deployment Checklist for ByeBut
.DESCRIPTION
Verifies that all P0 gaps have been addressed before staging deployment
.EXAMPLE
.\scripts\validation\pre-staging-checklist.ps1
#>

# Colors
$Colors = @{
    Green  = "`e[32m"
    Red    = "`e[31m"
    Yellow = "`e[33m"
    Blue   = "`e[34m"
    Reset  = "`e[0m"
}

# Counters
$PASSED = 0
$FAILED = 0
$WARNINGS = 0

function Log-Pass {
    param([string]$Message)
    Write-Host "$($Colors.Green)✅ $Message$($Colors.Reset)"
    $script:PASSED++
}

function Log-Fail {
    param([string]$Message)
    Write-Host "$($Colors.Red)❌ $Message$($Colors.Reset)"
    $script:FAILED++
}

function Log-Warn {
    param([string]$Message)
    Write-Host "$($Colors.Yellow)⚠️  $Message$($Colors.Reset)"
    $script:WARNINGS++
}

function Log-Check {
    param([string]$Message)
    Write-Host "$($Colors.Blue)ℹ️  $Message$($Colors.Reset)"
}

# Header
Write-Host ""
Write-Host "╔════════════════════════════════════════════════════════════════════════╗" -ForegroundColor Blue
Write-Host "║       ByeBut Pre-Staging Deployment Checklist (PowerShell)             ║" -ForegroundColor Blue
Write-Host "║       Date: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')                             ║" -ForegroundColor Blue
Write-Host "╚════════════════════════════════════════════════════════════════════════╝" -ForegroundColor Blue
Write-Host ""

# P0-1: Storage Mode Endpoint
Write-Host "📋 P0-1: Storage Mode Change Endpoint"
Log-Check "Checking server/routes/devices-unified.ts exists..."

if (Test-Path "server/routes/devices-unified.ts") {
    $content = Get-Content "server/routes/devices-unified.ts" -Raw
    if ($content -match "storage-mode" -and $content -match "local.*cloud.*hybrid") {
        Log-Pass "Storage mode endpoint implemented"
    } else {
        Log-Fail "Storage mode validation incomplete (missing mode checks)"
    }
} else {
    Log-Fail "server/routes/devices-unified.ts does not exist"
}

Write-Host ""

# P0-2: RLS Policies HTTP Tests
Write-Host "📋 P0-2: RLS Policies HTTP Tests"
Log-Check "Checking RLS test file exists..."

if (Test-Path "scripts/testing/rls-verification.ts") {
    Log-Pass "RLS verification test file created"
} else {
    Log-Fail "RLS verification test file missing"
}

Log-Check "Checking npm script for test:rls..."
$packageJson = Get-Content "package.json" -Raw
if ($packageJson -match '"test:rls"') {
    Log-Pass "test:rls npm script configured"
} else {
    Log-Fail "test:rls npm script not found"
}

Write-Host ""

# P0-3: Device JWT Validation
Write-Host "📋 P0-3: Device JWT Validation (No Hardcoded Secrets)"
Log-Check "Checking middleware/deviceAuth.ts..."

if (Test-Path "server/middleware/deviceAuth.ts") {
    $content = Get-Content "server/middleware/deviceAuth.ts" -Raw
    if ($content -match "DEVICE_JWT_SECRET" -and $content -match "process.env") {
        if ($content -notmatch "user-123" -and $content -notmatch "bypass") {
            Log-Pass "Device JWT validation uses environment variables (no hardcoding)"
        } else {
            Log-Fail "Device JWT might be hardcoded or has bypass logic"
        }
    } else {
        Log-Warn "DEVICE_JWT_SECRET not clearly found in deviceAuth middleware"
    }
} else {
    Log-Fail "server/middleware/deviceAuth.ts does not exist"
}

Write-Host ""

# P0-4: Drop Legacy Tables
Write-Host "📋 P0-4: Drop Legacy Tables"
Log-Check "Checking for migration to drop legacy tables..."

$latestMigration = Get-ChildItem "supabase/migrations/" | Sort-Object Name | Select-Object -Last 1
if ($latestMigration) {
    $content = Get-Content $latestMigration.FullName -Raw
    if ($content -match "DROP TABLE.*devices CASCADE" -or $content -match "DROP TABLE IF EXISTS devices") {
        Log-Pass "Latest migration drops legacy tables"
    } else {
        Log-Warn "Migration to drop legacy tables not found in latest migration"
    }
} else {
    Log-Fail "No migrations found"
}

Write-Host ""

# P0-5: Redis Required Check
Write-Host "📋 P0-5: Redis Required Check (Fail-Fast)"
Log-Check "Checking server startup for Redis requirement..."

if (Test-Path "server/index.ts") {
    $content = Get-Content "server/index.ts" -Raw
    if ($content -match "Redis.*required\|redis.*fail\|checkRedisHealth.*startup" -or $content -match "production.*redis") {
        Log-Pass "Redis is marked as required in server startup"
    } else {
        Log-Warn "Redis required check not clearly implemented - verify manual"
    }
} else {
    Log-Fail "server/index.ts does not exist"
}

Write-Host ""

# P0-6: DEVICE_JWT_SECRET in .env
Write-Host "📋 P0-6: DEVICE_JWT_SECRET in Environment"
Log-Check "Checking .env.example..."

if (Test-Path ".env.example") {
    $content = Get-Content ".env.example" -Raw
    if ($content -match "DEVICE_JWT_SECRET") {
        Log-Pass "DEVICE_JWT_SECRET documented in .env.example"
    } else {
        Log-Fail "DEVICE_JWT_SECRET missing from .env.example"
    }
} else {
    Log-Fail ".env.example does not exist"
}

Log-Check "Checking .env file..."
if (Test-Path ".env") {
    $content = Get-Content ".env" -Raw
    if ($content -match "DEVICE_JWT_SECRET=") {
        Log-Pass "DEVICE_JWT_SECRET set in .env"
    } else {
        Log-Fail "DEVICE_JWT_SECRET not set in .env"
    }
} else {
    Log-Warn ".env file not found - will be needed at deploy time"
}

Write-Host ""

# Docker & Compose
Write-Host "📋 Docker Configuration"
Log-Check "Checking docker-compose.yml..."

if (Test-Path "docker-compose.yml") {
    Log-Pass "docker-compose.yml exists"
    $content = Get-Content "docker-compose.yml" -Raw
    
    $services = @("db", "redis", "backend")
    foreach ($service in $services) {
        if ($content -match "^\s+$service\s*:") {
            Log-Pass "Service '$service' configured"
        } else {
            Log-Fail "Service '$service' missing from docker-compose.yml"
        }
    }
} else {
    Log-Fail "docker-compose.yml does not exist"
}

Write-Host ""

# Database
Write-Host "📋 Database Configuration"
Log-Check "Checking database migrations..."

if (Test-Path "supabase/migrations" -PathType Container) {
    $migrationCount = (Get-ChildItem "supabase/migrations" -Filter "*.sql" | Measure-Object).Count
    if ($migrationCount -gt 0) {
        Log-Pass "Found $migrationCount migrations"
    } else {
        Log-Fail "No migrations found in supabase/migrations/"
    }
} else {
    Log-Fail "supabase/migrations directory does not exist"
}

Log-Check "Checking devices_unified schema..."
$latestMigration = Get-ChildItem "supabase/migrations/" | Sort-Object Name | Select-Object -Last 1
if ($latestMigration) {
    $content = Get-Content $latestMigration.FullName -Raw
    if ($content -match "devices_unified") {
        Log-Pass "devices_unified table referenced in migrations"
    } else {
        Log-Warn "devices_unified not found in latest migration - check other migrations"
    }
}

Write-Host ""

# Test Scripts
Write-Host "📋 Test Suite"
Log-Check "Checking heartbeat E2E test..."
if (Test-Path "scripts/testing/heartbeat-e2e.ts") {
    Log-Pass "Heartbeat E2E test exists"
} else {
    Log-Fail "Heartbeat E2E test missing"
}

Log-Check "Checking smoke test..."
if (Test-Path "scripts/testing/smoke-test.ts") {
    Log-Pass "Smoke test exists"
} else {
    Log-Fail "Smoke test missing"
}

Write-Host ""

# Documentation
Write-Host "📋 Documentation"
Log-Check "Checking deployment plan..."

if (Test-Path "docs/STAGING_DEPLOYMENT_PLAN.md") {
    Log-Pass "Staging deployment plan created"
} else {
    Log-Fail "Staging deployment plan missing"
}

Write-Host ""

# Summary
Write-Host "╔════════════════════════════════════════════════════════════════════════╗" -ForegroundColor Blue
Write-Host "║                         CHECKLIST SUMMARY                              ║" -ForegroundColor Blue
Write-Host "╚════════════════════════════════════════════════════════════════════════╝" -ForegroundColor Blue
Write-Host ""
Write-Host "   ✅ Passed:   $PASSED"
Write-Host "   ❌ Failed:   $FAILED"
Write-Host "   ⚠️  Warnings: $WARNINGS"
Write-Host ""

if ($FAILED -eq 0) {
    if ($WARNINGS -eq 0) {
        Write-Host "🎉 All checks passed! Ready for staging deployment." -ForegroundColor Green
        exit 0
    } else {
        Write-Host "⚠️  Checks passed with warnings. Review above before proceeding." -ForegroundColor Yellow
        exit 0
    }
} else {
    Write-Host "❌ Some checks failed. Please fix the issues above before staging." -ForegroundColor Red
    exit 1
}
