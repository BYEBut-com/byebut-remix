# Deprecated Migration Scripts

This directory contains legacy Node.js scripts for running migrations directly against PostgreSQL.

**STATUS: DEPRECATED as of August 2026**

## Why These Scripts Are No Longer Used

ByeBut Remix now uses the **Supabase CLI** for migration management, which provides:

- ✅ Proper version control and timestamping
- ✅ Automatic rollback detection
- ✅ Consistent deployment across environments
- ✅ Integration with GitHub Actions CI/CD

## Legacy Scripts (Do Not Use)

- `run-migrations.js` - Direct PostgreSQL connection (deprecated)
- `run-org-migrations.js` - Organization-specific migrations (deprecated)
- `run-org-migrations-supabase.js` - Supabase variant (deprecated)
- `run-via-backend.js` - Backend API-based runner (deprecated)

## Current Migration Method

### Development

```bash
cd supabase
supabase migration new [migration_name]
# Edit the created migration file
supabase migration up
```

### Production

```bash
# Migrations are automatically deployed via:
# .github/workflows/ci.yml → Supabase Deploy action
```

## If You Need to Run Legacy Migrations

**Do NOT run directly.** Instead:

1. Open `migrations/.DEPRECATED/` to find the migration you need
2. Copy the SQL content
3. Create a new migration in `supabase/migrations/`:
   ```bash
   supabase migration new [descriptive_name]
   ```
4. Paste the SQL content into the new migration file
5. Deploy via `supabase migration up` or CI/CD

## Reference

- Supabase CLI Documentation: https://supabase.com/docs/guides/cli
- ByeBut Migration Consolidation: `migrations/MIGRATION_CONSOLIDATION.md`
- Current Migrations: `supabase/migrations/`
