# Smoke Test: Storage Modes Implementation
# Created: 2026-08-31
# Purpose: Verificar que storage modes funcionan correctamente

Write-Host "🧪 ByeBut Storage Modes - Smoke Test" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan
Write-Host ""

$PASSED = 0
$FAILED = 0

function Pass {
    param($Message)
    Write-Host "✓ $Message" -ForegroundColor Green
    $script:PASSED++
}

function Fail {
    param($Message)
    Write-Host "✗ $Message" -ForegroundColor Red
    $script:FAILED++
}

function Warn {
    param($Message)
    Write-Host "⚠ $Message" -ForegroundColor Yellow
}

# Test 1: Verify storageService.ts exists
Write-Host "Test 1: Backend StorageService"
if (Test-Path "server/services/storageService.ts") {
    Pass "storageService.ts exists"
} else {
    Fail "storageService.ts not found"
}

# Test 2: Verify storage_manager.py exists
Write-Host "Test 2: Device Agent StorageManager"
if (Test-Path "device-agent/storage_manager.py") {
    Pass "storage_manager.py exists"
} else {
    Fail "storage_manager.py not found"
}

# Test 3: Verify device_telemetry migration exists
Write-Host "Test 3: Database Migration"
if (Test-Path "supabase/migrations/20260831000001_device_telemetry.sql") {
    Pass "device_telemetry.sql migration exists"
} else {
    Fail "device_telemetry migration not found"
}

# Test 4: Check .env.example has storage mode vars
Write-Host "Test 4: Environment Variables Documentation"
if (Select-String -Path ".env.example" -Pattern "BYEBUT_STORAGE_MODE" -Quiet) {
    Pass "BYEBUT_STORAGE_MODE documented in .env.example"
} else {
    Fail "BYEBUT_STORAGE_MODE not in .env.example"
}

if (Select-String -Path ".env.example" -Pattern "SYNC_INTERVAL_MS" -Quiet) {
    Pass "SYNC_INTERVAL_MS documented in .env.example"
} else {
    Fail "SYNC_INTERVAL_MS not in .env.example"
}

# Test 5: Verify E2E encryption service exists
Write-Host "Test 5: E2E Encryption Service"
if (Test-Path "server/services/encryptionService.ts") {
    Pass "encryptionService.ts exists"
} else {
    Fail "encryptionService.ts not found"
}

if (Test-Path "device-agent/encryption.py") {
    Pass "encryption.py exists"
} else {
    Fail "encryption.py not found"
}

# Test 6: Check E2E env vars
Write-Host "Test 6: E2E Environment Variables"
if (Select-String -Path ".env.example" -Pattern "E2E_ENABLED" -Quiet) {
    Pass "E2E_ENABLED documented"
} else {
    Fail "E2E_ENABLED not in .env.example"
}

# Test 7: Verify blockchain flag in landing
Write-Host "Test 7: Blockchain Feature Flag"
if (Select-String -Path ".env.example" -Pattern "NEXT_PUBLIC_BLOCKCHAIN_ENABLED" -Quiet) {
    Pass "NEXT_PUBLIC_BLOCKCHAIN_ENABLED documented"
} else {
    Fail "NEXT_PUBLIC_BLOCKCHAIN_ENABLED not in .env.example"
}

if (Select-String -Path "landing-next/src/app/dashboard/nft/page.tsx" -Pattern "NEXT_PUBLIC_BLOCKCHAIN_ENABLED" -Quiet) {
    Pass "Blockchain flag used in NFT dashboard"
} else {
    Fail "Blockchain flag not in NFT dashboard"
}

# Test 8: Verify main.py has storage argument
Write-Host "Test 8: Device Agent CLI Integration"
if (Select-String -Path "device-agent/main.py" -Pattern "--storage" -Quiet) {
    Pass "--storage argument exists in main.py"
} else {
    Fail "--storage argument not found"
}

# Test 9: Check storageManager import in main.py
Write-Host "Test 9: StorageManager Integration"
if (Select-String -Path "device-agent/main.py" -Pattern "from storage_manager import StorageManager" -Quiet) {
    Pass "StorageManager imported in main.py"
} else {
    Fail "StorageManager not imported"
}

# Test 10: Verify docs updated
Write-Host "Test 10: Documentation"
if (Test-Path "docs/DEPLOYMENT-GUIDE-2026-08-31.md") {
    Pass "Deployment guide created"
} else {
    Warn "Deployment guide not found (optional)"
}

# Test 11: Check product-truth.md updated
Write-Host "Test 11: Product Truth Update"
if (Select-String -Path ".kiro/steering/product-truth.md" -Pattern "IMPLEMENTADO" -Quiet) {
    Pass "product-truth.md shows IMPLEMENTADO status"
} else {
    Fail "product-truth.md not updated"
}

# Summary
Write-Host ""
Write-Host "====================================" -ForegroundColor Cyan
Write-Host "Test Summary" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan
Write-Host "Passed: $PASSED" -ForegroundColor Green
Write-Host "Failed: $FAILED" -ForegroundColor Red
Write-Host ""

if ($FAILED -eq 0) {
    Write-Host "✓ All tests passed!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Next steps:"
    Write-Host "1. Run: supabase db push"
    Write-Host "2. Test device agent: python device-agent/main.py --storage=local"
    Write-Host "3. Verify telemetry in Supabase Dashboard"
    exit 0
} else {
    Write-Host "✗ Some tests failed. Review implementation." -ForegroundColor Red
    exit 1
}
