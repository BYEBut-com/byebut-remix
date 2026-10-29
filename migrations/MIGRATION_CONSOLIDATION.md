# Migration Consolidation - August 2026

## Overview

ByeBut Remix previously used **two parallel migration systems**:

- `migrations/` - Legacy system with 69 manual-numbered SQL files
- `supabase/migrations/` - Standard Supabase CLI format with 36 timestamped files

**Decision: Consolidate to `supabase/migrations/` only** (Supabase CLI standard)

## Status

✅ **COMPLETED**: All legacy migrations backed up to `migrations/.DEPRECATED/`

## What Changed

### Before (DEPRECATED)

```
migrations/
├── 001_initial_schema.sql
├── 002_extensions.sql
├── 003_screen_time_tracking.sql
├── ... (69 files total)
└── 069_add_simulator_tables_to_consolidated.sql
```

### After (CURRENT)

```
supabase/migrations/
├── 20260724000001_unify_schemas.sql
├── 20260724000002_fix_rls_simulator.sql
├── ... (36 files total, timestamped)
└── 20260805000001_remove_insecure_users_view.sql
```

## Migration Flow

### Development

```bash
# Use Supabase CLI
supabase migration new [migration_name]
supabase migration up
```

### Production

```bash
# Migrations are automatically applied when deploying to Supabase
# via GitHub Actions workflow (.github/workflows/ci.yml)
```

## Legacy Migration Reference

All legacy migrations are archived in `migrations/.DEPRECATED/` for:

- **Historical reference**
- **Schema audit trails**
- **Troubleshooting**

Do NOT run these migrations directly - they are superseded by the consolidated schema in `supabase/migrations/`.

## Important Notes

1. **No Action Required**: The consolidated schema in `supabase/migrations/` includes all tables, RLS policies, and functions from the legacy system.

2. **Backward Compatibility**: All existing data structures are preserved. The migration consolidation is purely organizational.

3. **Future Migrations**: All new migrations should be created using:

   ```bash
   supabase migration new [descriptive_name]
   ```

4. **Deployment**: Migrations are version-controlled and deployed automatically via CI/CD pipelines.

## Verification

To verify migration status:

```bash
supabase migration list
supabase db pull  # Sync local schema with production
```

## Documentation Updates

References to old `migrations/` system have been updated to point to `supabase/migrations/`.

For migration questions, see:

- `/docs/DEPLOYMENT_AND_OPERATIONS.md`
- `/supabase/migrations/README.md` (when created)
