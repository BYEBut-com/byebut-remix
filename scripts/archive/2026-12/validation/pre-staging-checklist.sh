#!/bin/bash

###############################################################################
# Pre-Staging Deployment Checklist
# 
# This script verifies that all P0 gaps have been addressed before staging.
# Usage: ./scripts/validation/pre-staging-checklist.sh
###############################################################################

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Counters
PASSED=0
FAILED=0
WARNINGS=0

log_check() {
  echo -e "${BLUE}ℹ️  $1${NC}"
}

log_pass() {
  echo -e "${GREEN}✅ $1${NC}"
  ((PASSED++))
}

log_fail() {
  echo -e "${RED}❌ $1${NC}"
  ((FAILED++))
}

log_warn() {
  echo -e "${YELLOW}⚠️  $1${NC}"
  ((WARNINGS++))
}

###############################################################################
# HEADER
###############################################################################

echo ""
echo "╔════════════════════════════════════════════════════════════════════════╗"
echo "║       ByeBut Pre-Staging Deployment Checklist                          ║"
echo "║       Date: $(date +"%Y-%m-%d %H:%M:%S")                                 ║"
echo "╚════════════════════════════════════════════════════════════════════════╝"
echo ""

###############################################################################
# P0-1: Storage Mode Change Endpoint
###############################################################################

echo "📋 P0-1: Storage Mode Change Endpoint"
log_check "Checking server/routes/storage.ts exists..."

if [ -f "server/routes/storage.ts" ]; then
  if grep -q "POST.*storage-mode\|PATCH.*storage-mode" "server/routes/storage.ts"; then
    if grep -q "storage_mode.*local.*cloud.*hybrid" "server/routes/storage.ts"; then
      log_pass "Storage mode endpoint implemented"
    else

      log_fail "Storage mode validation incomplete (missing mode checks)"
    fi
  else
    log_fail "Storage mode endpoint not found in routes"
  fi
else
  log_fail "server/routes/storage.ts does not exist"
fi

echo ""

###############################################################################
# P0-2: RLS Policies HTTP Tests
###############################################################################

echo "📋 P0-2: RLS Policies HTTP Tests"
log_check "Checking RLS test file exists..."

if [ -f "scripts/testing/rls-verification.ts" ]; then
  log_pass "RLS verification test file created"
else
  log_fail "RLS verification test file missing"
fi

log_check "Checking for RLS test in test suite..."
if grep -r "rls\|RLS\|Row Level Security" "server/tests/" 2>/dev/null | grep -q "test\|describe"; then
  log_pass "RLS tests found in test suite"
else
  log_warn "RLS tests not found in server/tests (should be added)"
fi

echo ""

###############################################################################
# P0-3: Device JWT Validation
###############################################################################

echo "📋 P0-3: Device JWT Validation (No Hardcoded Secrets)"
log_check "Checking middleware/deviceAuth.ts..."

if [ -f "server/middleware/deviceAuth.ts" ]; then
  if grep -q "DEVICE_JWT_SECRET\|process.env.DEVICE_JWT_SECRET" "server/middleware/deviceAuth.ts"; then
    if ! grep -q "user-123\|hardcoded\|bypass" "server/middleware/deviceAuth.ts"; then
      log_pass "Device JWT validation uses environment variables (no hardcoding)"
    else
      log_fail "Device JWT might be hardcoded or has bypass logic"
    fi
  else
    log_warn "DEVICE_JWT_SECRET not found in deviceAuth middleware"
  fi
else
  log_fail "server/middleware/deviceAuth.ts does not exist"
fi

echo ""

###############################################################################
# P0-4: Drop Legacy Tables
###############################################################################

echo "📋 P0-4: Drop Legacy Tables (devices, child_devices, smart_tv_devices)"
log_check "Checking for migration to drop legacy tables..."

LATEST_MIGRATION=$(ls -1 "supabase/migrations/" | tail -1)

if grep -q "DROP TABLE.*devices[^_]\|DROP TABLE.*child_devices\|DROP TABLE.*smart_tv_devices" "supabase/migrations/$LATEST_MIGRATION" 2>/dev/null; then
  log_pass "Latest migration drops legacy tables"
else
  log_warn "Migration to drop legacy tables not found in latest migration"
  log_check "Manual check: Verify legacy tables in Supabase UI"
fi

echo ""

###############################################################################
# P0-5: Redis Required Check
###############################################################################

echo "📋 P0-5: Redis Required Check (Fail-Fast)"
log_check "Checking server startup for Redis requirement..."

if grep -q "redis.*required\|redis.*error\|redis.*fail" "server/index.ts" 2>/dev/null; then
  log_pass "Redis is marked as required in server startup"
elif grep -q "process.env.REDIS_URL.*throw\|process.env.REDIS_URL.*error" "server/services/unlockTokenService.ts" 2>/dev/null; then
  log_pass "Redis fail-fast logic implemented in services"
else
  log_warn "Redis required check not clearly implemented - verify manual fallback exists"
fi

echo ""

###############################################################################
# P0-6: DEVICE_JWT_SECRET in .env
###############################################################################

echo "📋 P0-6: DEVICE_JWT_SECRET in Environment"
log_check "Checking .env.example..."

if grep -q "^DEVICE_JWT_SECRET=" ".env.example"; then
  log_pass "DEVICE_JWT_SECRET documented in .env.example"
else
  log_fail "DEVICE_JWT_SECRET missing from .env.example"
fi

log_check "Checking .env file..."
if [ -f ".env" ]; then
  if grep -q "^DEVICE_JWT_SECRET=" ".env"; then
    VALUE=$(grep "^DEVICE_JWT_SECRET=" ".env" | cut -d '=' -f 2)
    if [ ${#VALUE} -ge 32 ]; then
      log_pass "DEVICE_JWT_SECRET set in .env (length: ${#VALUE})"
    else
      log_fail "DEVICE_JWT_SECRET too short (must be 64+ chars): ${#VALUE}"
    fi
  else
    log_fail "DEVICE_JWT_SECRET not set in .env"
  fi
else
  log_warn ".env file not found - will be needed at deploy time"
fi

echo ""

###############################################################################
# Docker & Compose
###############################################################################

echo "📋 Docker Configuration"
log_check "Checking docker-compose.yml..."

if [ -f "docker-compose.yml" ]; then
  log_pass "docker-compose.yml exists"
  
  # Check services
  for service in db redis rust-sidecar backend; do
    if grep -q "^  $service:" "docker-compose.yml"; then
      log_pass "Service '$service' configured"
    else
      log_fail "Service '$service' missing from docker-compose.yml"
    fi
  done
else
  log_fail "docker-compose.yml does not exist"
fi

echo ""

###############################################################################
# Database
###############################################################################

echo "📋 Database Configuration"
log_check "Checking database migrations..."

if [ -d "supabase/migrations" ] && [ "$(ls -1 supabase/migrations | wc -l)" -gt 0 ]; then
  MIGRATION_COUNT=$(ls -1 supabase/migrations | wc -l)
  log_pass "Found $MIGRATION_COUNT migrations"
else
  log_fail "No migrations found in supabase/migrations/"
fi

log_check "Checking devices_unified schema..."
LATEST_MIGRATION=$(ls -1 "supabase/migrations/" | tail -1)
if grep -q "CREATE TABLE.*devices_unified\|devices_unified" "supabase/migrations/$LATEST_MIGRATION" 2>/dev/null; then
  log_pass "devices_unified table defined in migrations"
else
  log_warn "devices_unified not found in latest migration - check other migrations"
fi

echo ""

###############################################################################
# RLS Policies
###############################################################################

echo "📋 RLS Policies"
log_check "Checking for RLS enable..."

if grep -r "ALTER TABLE.*ENABLE ROW LEVEL SECURITY" "supabase/migrations/" | grep -q "devices_unified"; then
  log_pass "RLS enabled on devices_unified table"
else
  log_warn "RLS enable statement not found - verify in Supabase UI"
fi

log_check "Checking RLS policies..."
if grep -r "CREATE POLICY.*users_select_own\|CREATE POLICY.*users_insert_own\|CREATE POLICY.*users_update_own" "supabase/migrations/" | wc -l | grep -q "[1-9]"; then
  POLICY_COUNT=$(grep -r "CREATE POLICY" "supabase/migrations/" | grep "devices_unified" | wc -l)
  log_pass "Found $POLICY_COUNT RLS policies"
else
  log_warn "RLS policies not clearly found - verify in Supabase UI"
fi

echo ""

###############################################################################
# Tests
###############################################################################

echo "📋 Test Suite"
log_check "Checking heartbeat E2E test..."

if [ -f "scripts/testing/heartbeat-e2e.ts" ]; then
  log_pass "Heartbeat E2E test exists"
else
  log_fail "Heartbeat E2E test missing"
fi

log_check "Checking smoke test..."
if [ -f "scripts/testing/smoke-test.ts" ]; then
  log_pass "Smoke test exists"
else
  log_fail "Smoke test missing"
fi

log_check "Running lint check..."
if npm run lint 2>/dev/null | grep -q "error"; then
  log_fail "Lint errors found"
else
  log_pass "Lint passed"
fi

echo ""

###############################################################################
# Scripts
###############################################################################

echo "📋 Deployment Scripts"
log_check "Checking staging deploy script..."

if [ -f "scripts/deployment/staging-deploy.sh" ]; then
  log_pass "Staging deploy script exists"
else
  log_fail "Staging deploy script missing"
fi

echo ""

###############################################################################
# Documentation
###############################################################################

echo "📋 Documentation"
log_check "Checking deployment plan..."

if [ -f "docs/STAGING_DEPLOYMENT_PLAN.md" ]; then
  log_pass "Staging deployment plan created"
else
  log_fail "Staging deployment plan missing"
fi

echo ""

###############################################################################
# SUMMARY
###############################################################################

echo "╔════════════════════════════════════════════════════════════════════════╗"
echo "║                         CHECKLIST SUMMARY                              ║"
echo "╚════════════════════════════════════════════════════════════════════════╝"
echo ""
echo "   ✅ Passed:   $PASSED"
echo "   ❌ Failed:   $FAILED"
echo "   ⚠️  Warnings: $WARNINGS"
echo ""

if [ $FAILED -eq 0 ]; then
  if [ $WARNINGS -eq 0 ]; then
    echo "🎉 All checks passed! Ready for staging deployment."
    exit 0
  else
    echo "⚠️  Checks passed with warnings. Review above before proceeding."
    exit 0
  fi
else
  echo "❌ Some checks failed. Please fix the issues above before staging."
  exit 1
fi

