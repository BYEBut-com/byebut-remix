# Supabase Migrations

This directory contains all database migrations for ByeBut Remix using Supabase CLI format.

## Overview

- **48 migrations** from 2026-07-24 to 2026-08-24
- **Timestamped format** following Supabase CLI conventions
- **Consolidated schema** including all tables, RLS policies, functions, and indices

## Migration Stages

### Stage 1: Foundation (20260724-20260725)

- Unify existing schemas
- Fix RLS and security issues
- Initialize auth trigger for profiles table

### Stage 2: Performance & Security (20260727)

- Security Definer functions
- Covering indices for FK optimization
- RLS policy validation

### Stage 3: Organizations & Enterprise (20260728)

- Organizations table and members
- Organization metrics
- ESG reporting

### Stage 4: Payments & Reconciliation (20260730)

- Payment events tracking
- Subscriptions reconciliation
- Auth users schema fixes

### Stage 5: Device Commands (20260801)

- Device command queue
- Device enforcement system

### Stage 6: Consolidated Schema (20260802)

- Complete schema consolidation
- All tables and relations
- RLS policies (1000+ lines)
- Utility functions

### Stage 7: GDPR & Compliance (20260804-20260805)

- Retention jobs (GDPR Art. 17)
- DPA providers (Art. 28)
- Verification codes (parental consent)
- Deletion requests
- Malware scan logs
- Data exports
- Security linter fixes

### Stage 8: Family Management & Communication (20260807-20260808)

- RLS child devices relationships
- Family management phase 5
- Calendar participants fix
- Family communication phase 6
- Enterprise analytics phase 7

### Stage 9: Next.js Migration & API Keys (20260809-20260811)

- Next.js migration schema updates
- API keys management
- Minor data compliance updates

### Stage 10: Carbon NFT & Smart TV (20260819-20260824)

- Carbon NFT enterprise ESG
- Carbon NFTs marketplace
- Smart TV ecosystem (Samsung, LG, Android TV, Fire TV, tvOS, Roku)
- Subscription fixes for signup API
- Duplicate index fixes

## How to Run

### Development

```bash
# Connect to local Supabase
supabase start

# View migration status
supabase migration list

# Apply pending migrations
supabase migration up

# Pull current schema from production
supabase db pull
```

### Production

Migrations are automatically deployed via GitHub Actions:

- Triggered on: `push` to `main` branch
- Workflow: `.github/workflows/ci.yml`
- Action: Supabase Deploy

## Creating New Migrations

```bash
# Create new migration with descriptive name
supabase migration new add_feature_name

# Edit the generated file
# migration_timestamp_add_feature_name.sql

# Test locally
supabase migration up

# Deploy via CI/CD (push to main)
git add .
git commit -m "Add feature migration"
git push origin main
```

## Important Notes

1. **Never Modify** already-applied migrations (use new migrations to fix issues)
2. **Always Test** locally before pushing
3. **Document** significant schema changes in `/docs/`
4. **Include RLS** policies for new tables (security-first)
5. **Add Indices** for foreign keys and frequently-filtered columns

## Legacy Migrations

**Deprecated:** See `migrations/MIGRATION_CONSOLIDATION.md`

All legacy migrations (001-069) are archived in `migrations/.DEPRECATED/` for reference only.

## Troubleshooting

### Migration Failed

```bash
# Check migration status
supabase migration list --linked

# Rollback if needed (local only)
supabase db reset

# Check logs
supabase logs
```

### Schema Out of Sync

```bash
# Pull latest schema
supabase db pull

# Reset to known state
supabase db reset
supabase migration up
```

## References

- Supabase CLI: https://supabase.com/docs/guides/cli
- Migrations Guide: https://supabase.com/docs/guides/cli/managing-databases
- RLS Documentation: https://supabase.com/docs/guides/auth/row-level-security
- Schema Consolidation: `../ARCHITECTURE_DECISION_USERS_VS_PROFILES.md`
