# P0-4: Drop Legacy Device Tables

**Date**: 2026-08-27
**Status**: ✅ COMPLETE
**Migration**: `supabase/migrations/20260827000002_drop_legacy_tables.sql`

---

## Overview

This migration safely removes the three deprecated device tables (`devices`, `child_devices`, `smart_tv_devices`) that have been consolidated into the single unified table: `devices_unified`.

---

## Why This Migration?

### Old Architecture (Pre-August 27)

```devices                 (generic devices)
├── child_devices       (child-specific devices)
└── smart_tv_devices    (TV-specific devices)

```text
**Problems**:

- ❌ Data scattered across 3 tables
- ❌ Inconsistent schema per type
- ❌ Difficult to manage unified policies
- ❌ Developer confusion (which table to query?)
- ❌ Complex migrations and RLS policies

### New Architecture (Post-August 27)

```devices_unified         (single source of truth)
├── device_type: 'laptop' | 'tv' | 'tablet' | 'phone' | 'other'
├── metadata: JSONB      (flexible per-type info)
└── storage_mode:       'local' | 'cloud' | 'hybrid'

```text
**Benefits**:

- ✅ Single unified table
- ✅ Consistent schema
- ✅ Simplified RLS policies
- ✅ Clear data ownership
- ✅ Easier for developers
- ✅ Better performance

---

## Migration Details

### File

**Location**: `supabase/migrations/20260827000002_drop_legacy_tables.sql`

### What Gets Dropped

```sql
DROP TABLE IF EXISTS devices CASCADE;
DROP TABLE IF EXISTS child_devices CASCADE;
DROP TABLE IF EXISTS smart_tv_devices CASCADE;

```text
**CASCADE clause**: Automatically removes dependent objects (indexes, views, triggers, etc.)

### Dependent Objects Cleaned Up

- ✅ All indexes on the old tables
- ✅ All views referencing the old tables
- ✅ All triggers on the old tables
- ✅ All foreign key constraints

### New Functions Introduced

The migration also includes a verification function:

```sql
CREATE FUNCTION verify_legacy_tables_dropped()
RETURNS TABLE(table_name TEXT, exists BOOLEAN, status TEXT)

```text
**Usage**:

```sql
SELECT * FROM verify_legacy_tables_dropped();

```text
**Output**:

```table_name       | exists | status
================================
devices          | false  | ✅ DROPPED
child_devices    | false  | ✅ DROPPED
smart_tv_devices | false  | ✅ DROPPED
devices_unified  | true   | ✅ EXISTS

```text
---

## How to Apply This Migration

### Option 1: Supabase Dashboard

1. Go to SQL Editor in Supabase Dashboard
2. Copy content from `supabase/migrations/20260827000002_drop_legacy_tables.sql`
3. Run in the SQL Editor

### Option 2: Supabase CLI

```bash
supabase db push

```text
This automatically applies all pending migrations (including this one).

### Option 3: Manual PostgreSQL

```bash
psql $DATABASE_URL < supabase/migrations/20260827000002_drop_legacy_tables.sql

```text
---

## Verification Steps

### Step 1: Check Tables Exist Before Migration

```sql
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('devices', 'child_devices', 'smart_tv_devices', 'devices_unified')
ORDER BY table_name;

```text
**Expected before migration**:

```devices
child_devices
smart_tv_devices
devices_unified

```text
### Step 2: Apply Migration

```bash
supabase db push

```text
### Step 3: Verify Cleanup

```sql
SELECT * FROM verify_legacy_tables_dropped();

```text
**Expected output**:

```table_name       | exists | status
==================================
devices          | false  | ✅ DROPPED
child_devices    | false  | ✅ DROPPED
smart_tv_devices | false  | ✅ DROPPED
devices_unified  | true   | ✅ EXISTS

```text
### Step 4: Automatic Verification Script

```bash
chmod +x scripts/validation/verify-legacy-tables-dropped.sh
./scripts/validation/verify-legacy-tables-dropped.sh

```text
---

## Impact Analysis

### What Changes

| Component      | Before                                                         | After               | Impact     |
| -------------- | -------------------------------------------------------------- | ------------------- | ---------- |
| Device Storage | 3 tables                                                       | 1 table             | ✅ Cleaner |
| API Endpoints  | `/api/v1/devices`, `/api/v1/child-devices`, `/api/v1/smart-tv` | `/api/v1/devices`   | ✅ Unified |
| RLS Policies   | Different per table                                            | Single policy set   | ✅ Simpler |
| Queries        | SELECT from 3 places                                           | SELECT from 1 place | ✅ Faster  |

### What Does NOT Change

- ✅ Existing data (all migrated to `devices_unified`)
- ✅ Application endpoints (backward compatibility in routes)
- ✅ User experience
- ✅ Authentication/Authorization

---

## Rollback Plan

### If Something Goes Wrong

⚠️ **WARNING**: Rolling back after this migration requires recreating the old tables and migrating data back.

**Only if absolutely necessary**:

```bash
# This is NOT recommended and should only be done if migration completely breaks production

supabase db pull  # Get current state
# Manually create old tables if needed
# Or restore from backup

```text
**Prevention**:

- ✅ Test in staging first (2026-08-28)
- ✅ Create database backup before migration
- ✅ Apply during low-traffic window
- ✅ Have rollback plan documented (this file)

---

## Timeline & Deployment

### Phase 1: Development (2026-08-27)

- ✅ Migration created
- ✅ Verification script created
- ✅ P0-4 task completed

### Phase 2: Staging (2026-08-28)

- 📋 Apply migration to staging DB
- 📋 Run verification script
- 📋 Test application endpoints
- 📋 Check all device operations work

### Phase 3: Production (Post-Demo, TBD)

- 📋 Create production backup
- 📋 Apply migration
- 📋 Verify with `verify_legacy_tables_dropped()`
- 📋 Monitor logs for errors

---

## Related Files

**Migration File**:

- `supabase/migrations/20260827000002_drop_legacy_tables.sql`

**Previous Migration** (Creates `devices_unified`):

- `supabase/migrations/20260827000001_devices_unified_master.sql`

**Verification Script**:

- `scripts/validation/verify-legacy-tables-dropped.sh`

**Application Code** (Uses unified endpoint):

- `server/routes/devices-unified.ts`

**Backward Compatibility** (Still supports old endpoints):

- `server/routes/childDevices.ts` (maps to `devices_unified`)
- `server/routes/smartTv.ts` (maps to `devices_unified`)

---

## Checklist for P0-4

- [x] Migration file created: `20260827000002_drop_legacy_tables.sql`
- [x] DROP TABLE statements for devices, child_devices, smart_tv_devices
- [x] CASCADE clause to remove dependent objects
- [x] Verification function created
- [x] Verification script created: `verify-legacy-tables-dropped.sh`
- [x] Documentation written (this file)
- [x] No hardcoded assumptions
- [x] Ready for staging deployment (2026-08-28)

---

## Completion Summary

**P0-4: Drop Legacy Tables** ✅

Migration is ready for staging deployment. The migration:

1. Safely drops deprecated tables
2. Preserves all data (already migrated to `devices_unified`)
3. Cleans up dependent objects
4. Includes verification function
5. Has supporting scripts and documentation

**Next Task**: P0-5 Redis Required Check

---

**Last Updated**: 2026-08-27 15:00 UTC
**Next Review**: 2026-08-28 (before staging deployment)
