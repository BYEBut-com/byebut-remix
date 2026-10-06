# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/bin/bash
# Smoke Test: Storage Modes Implementation
# Created: 2026-08-31
# Purpose: Verificar que storage modes funcionan correctamente

set -e

echo "🧪 ByeBut Storage Modes - Smoke Test"
echo "===================================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Test counters
PASSED=0
FAILED=0

# Helper functions
pass() {
    echo -e "${GREEN}✓${NC} $1"
    ((PASSED++))
}

fail() {
    echo -e "${RED}✗${NC} $1"
    ((FAILED++))
}

warn() {
    echo -e "${YELLOW}⚠${NC} $1"
}

# Test 1: Verify storageService.ts exists
echo "Test 1: Backend StorageService"
if [ -f "server/services/storageService.ts" ]; then
    pass "storageService.ts exists"
else
    fail "storageService.ts not found"
fi

# Test 2: Verify storage_manager.py exists
echo "Test 2: Device Agent StorageManager"
if [ -f "device-agent/storage_manager.py" ]; then
    pass "storage_manager.py exists"
else
    fail "storage_manager.py not found"
fi

# Test 3: Verify device_telemetry migration exists
echo "Test 3: Database Migration"
if [ -f "supabase/migrations/20260831000001_device_telemetry.sql" ]; then
    pass "device_telemetry.sql migration exists"
else
    fail "device_telemetry migration not found"
fi

# Test 4: Check .env.example has storage mode vars
echo "Test 4: Environment Variables Documentation"
if grep -q "BYEBUT_STORAGE_MODE" .env.example; then
    pass "BYEBUT_STORAGE_MODE documented in .env.example"
else
    fail "BYEBUT_STORAGE_MODE not in .env.example"
fi

if grep -q "SYNC_INTERVAL_MS" .env.example; then
    pass "SYNC_INTERVAL_MS documented in .env.example"
else
    fail "SYNC_INTERVAL_MS not in .env.example"
fi

# Test 5: Verify E2E encryption service exists
echo "Test 5: E2E Encryption Service"
if [ -f "server/services/encryptionService.ts" ]; then
    pass "encryptionService.ts exists"
else
    fail "encryptionService.ts not found"
fi

if [ -f "device-agent/encryption.py" ]; then
    pass "encryption.py exists"
else
    fail "encryption.py not found"
fi

# Test 6: Check E2E env vars
echo "Test 6: E2E Environment Variables"
if grep -q "E2E_ENABLED" .env.example; then
    pass "E2E_ENABLED documented"
else
    fail "E2E_ENABLED not in .env.example"
fi

# Test 7: Verify blockchain flag in landing
echo "Test 7: Blockchain Feature Flag"
if grep -q "NEXT_PUBLIC_BLOCKCHAIN_ENABLED" .env.example; then
    pass "NEXT_PUBLIC_BLOCKCHAIN_ENABLED documented"
else
    fail "NEXT_PUBLIC_BLOCKCHAIN_ENABLED not in .env.example"
fi

if grep -q "NEXT_PUBLIC_BLOCKCHAIN_ENABLED" landing-next/src/app/dashboard/nft/page.tsx; then
    pass "Blockchain flag used in NFT dashboard"
else
    fail "Blockchain flag not in NFT dashboard"
fi

# Test 8: Verify main.py has storage argument
echo "Test 8: Device Agent CLI Integration"
if grep -q "\-\-storage" device-agent/main.py; then
    pass "--storage argument exists in main.py"
else
    fail "--storage argument not found"
fi

# Test 9: Check storageManager import in main.py
echo "Test 9: StorageManager Integration"
if grep -q "from storage_manager import StorageManager" device-agent/main.py; then
    pass "StorageManager imported in main.py"
else
    fail "StorageManager not imported"
fi

# Test 10: Verify docs updated
echo "Test 10: Documentation"
if [ -f "docs/DEPLOYMENT-GUIDE-2026-08-31.md" ]; then
    pass "Deployment guide created"
else
    warn "Deployment guide not found (optional)"
fi

# Test 11: Check product-truth.md updated
echo "Test 11: Product Truth Update"
if grep -q "IMPLEMENTADO" .kiro/steering/product-truth.md; then
    pass "product-truth.md shows IMPLEMENTADO status"
else
    fail "product-truth.md not updated"
fi

# Summary
echo ""
echo "===================================="
echo "Test Summary"
echo "===================================="
echo -e "${GREEN}Passed:${NC} $PASSED"
echo -e "${RED}Failed:${NC} $FAILED"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✓ All tests passed!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Run: supabase db push"
    echo "2. Test device agent: python device-agent/main.py --storage=local"
    echo "3. Verify telemetry in Supabase Dashboard"
    exit 0
else
    echo -e "${RED}✗ Some tests failed. Review implementation.${NC}"
    exit 1
fi
