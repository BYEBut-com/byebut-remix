#!/bin/bash
# 
# Verification Script: Confirm Legacy Device Tables Have Been Dropped
# Purpose: Verify that devices, child_devices, and smart_tv_devices are gone
# Usage: ./scripts/validation/verify-legacy-tables-dropped.sh
#

set -e

echo ""
echo "🔍 Verifying Legacy Device Tables Have Been Dropped..."
echo "========================================================="
echo ""

# Check if Supabase connection is configured
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
  echo "❌ ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required"
  echo "   Set these environment variables before running this script"
  exit 1
fi

# Function to check if table exists
check_table_exists() {
  local table_name="$1"
  
  # Using psql through Supabase (or local psql if DATABASE_URL is set)
  if [ -n "$DATABASE_URL" ]; then
    # Local psql connection
    psql "$DATABASE_URL" -c "SELECT 1 FROM information_schema.tables WHERE table_name='$table_name' AND table_schema='public';" 2>/dev/null | grep -q "1" && echo "exists" || echo "not_found"
  else
    echo "⚠️  DATABASE_URL not set, cannot verify directly"
    echo "   (This script requires direct DB access for verification)"
    exit 1
  fi
}

echo "📋 Checking table status:"
echo ""

# Check each legacy table
TABLES=("devices" "child_devices" "smart_tv_devices" "devices_unified")
ALL_PASSED=true

for table in "${TABLES[@]}"; do
  echo -n "  Checking '$table'... "
  
  if [ "$table" = "devices_unified" ]; then
    # Should EXIST
    status=$(check_table_exists "$table")
    if [ "$status" = "exists" ]; then
      echo "✅ EXISTS (good)"
    else
      echo "❌ MISSING (ERROR)"
      ALL_PASSED=false
    fi
  else
    # Should NOT EXIST
    status=$(check_table_exists "$table")
    if [ "$status" = "not_found" ]; then
      echo "✅ DROPPED (good)"
    else
      echo "❌ STILL EXISTS (ERROR)"
      ALL_PASSED=false
    fi
  fi
done

echo ""
echo "========================================================="

if [ "$ALL_PASSED" = true ]; then
  echo "✅ SUCCESS: Legacy tables have been dropped!"
  echo "   - devices ..................... DROPPED ✅"
  echo "   - child_devices ............... DROPPED ✅"
  echo "   - smart_tv_devices ............ DROPPED ✅"
  echo "   - devices_unified ............ EXISTS ✅"
  echo ""
  echo "🎉 Migration completed successfully!"
  exit 0
else
  echo "❌ FAILURE: Some tables still exist or devices_unified is missing!"
  echo ""
  echo "💡 Troubleshooting:"
  echo "   1. Ensure migration 20260827000002_drop_legacy_tables.sql has been applied"
  echo "   2. Check Supabase database logs for any errors"
  echo "   3. Verify DATABASE_URL is pointing to the correct database"
  echo ""
  exit 1
fi
