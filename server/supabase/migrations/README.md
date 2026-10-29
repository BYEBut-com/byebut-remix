# ByeBut Carbon Hashrate - Database Migrations

## 📋 Overview

This directory contains SQL migrations for the ByeBut Carbon Hashrate system, including:

- Carbon transaction tracking
- Carbon credentials and credits management
- ESG scoring system
- Carbon certifications
- Marketplace transactions
- Sponsored challenges support

## 🚀 Quick Start

### Option 1: Manual Execution (Recommended)

1. **Print migrations to console:**

   ```bash
   cd "c:\Users\byebu\Desktop\ByeBut Remix"
   npx tsx server/scripts/printMigrations.ts
   ```

2. **Copy the SQL output**

3. **Go to Supabase Dashboard:**
   - Navigate to your project at <https://supabase.com>
   - Click on "SQL Editor" in the left sidebar
   - Click "New query"
   - Paste the migration SQL
   - Click "Run" to execute

### Option 2: Using Supabase CLI (Alternative)

If you have Supabase CLI installed:

```bash
supabase db push
```

## 📦 Migration Files

### `20260822_carbon_hashrate_system.sql`

Creates the complete Carbon Hashrate infrastructure:

**Tables Created:**

1. `carbon_transactions` - All carbon credit transactions
2. `carbon_credentials` - Organization carbon balances & certifications
3. `carbon_credits` - Individual tradeable carbon credit tokens
4. `carbon_credit_transactions` - Marketplace buy/sell transactions
5. `esg_scores` - Environmental, Social, Governance scores
6. `carbon_certifications` - Official ESG certifications
7. `carbon_metrics` - Raw device carbon footprint data
8. `carbon_metrics_aggregated` - Pre-aggregated metrics for reporting

**Features:**

- ✅ Row Level Security (RLS) policies
- ✅ Indexes for performance
- ✅ Automatic `updated_at` triggers
- ✅ Data validation constraints
- ✅ Foreign key relationships

## 🔒 Security

All tables have Row Level Security (RLS) enabled with policies that ensure:

- Users can only access their own organization's data
- Marketplace transactions are visible to both parties
- Admin access is controlled via service role

## 📊 Schema Diagram

```text
organizations (existing)
    ├── carbon_credentials (1:1)
    ├── carbon_transactions (1:many)
    ├── carbon_credits (1:many)
    ├── esg_scores (1:many)
    ├── carbon_certifications (1:many)
    └── carbon_metrics_aggregated (1:many)

users (existing - auth.users)
    └── carbon_metrics (1:many)

carbon_credits
    └── carbon_credit_transactions (1:many)
```

## 🧪 Testing After Migration

After running the migration, test the tables:

```sql
-- Check if tables were created
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name LIKE 'carbon%';

-- Check RLS is enabled
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
AND tablename LIKE 'carbon%';

-- Check indexes
SELECT indexname, tablename
FROM pg_indexes
WHERE schemaname = 'public'
AND tablename LIKE 'carbon%';
```

## 🐛 Troubleshooting

### "Table already exists" error

- The migration uses `IF NOT EXISTS` clauses, so it's safe to re-run
- If you need to reset, drop the tables manually first

### "Permission denied" error

- Make sure you're using the service role key
- Check that RLS policies aren't blocking your admin user

### "Foreign key violation" error

- Ensure the `organizations` table exists
- Run previous migrations first if they haven't been applied

## 📚 Related Documentation

- [Carbon Hashrate Concept](../../../PROPUESTA_ANNI_75K.md#carbon-hashrate)
- [Backend API Routes](../../routes/mobileBridge.ts)
- [Carbon Calculator Library](../../../landing-next/src/lib/carbonCalculator.ts)

## 🔄 Rollback (if needed)

To rollback this migration, run:

```sql
BEGIN;

-- Drop tables in reverse order (respecting foreign keys)
DROP TABLE IF EXISTS carbon_metrics CASCADE;
DROP TABLE IF EXISTS carbon_metrics_aggregated CASCADE;
DROP TABLE IF EXISTS carbon_credit_transactions CASCADE;
DROP TABLE IF EXISTS carbon_certifications CASCADE;
DROP TABLE IF EXISTS esg_scores CASCADE;
DROP TABLE IF EXISTS carbon_credits CASCADE;
DROP TABLE IF EXISTS carbon_credentials CASCADE;
DROP TABLE IF EXISTS carbon_transactions CASCADE;

-- Remove metadata column from organizations if it was added
-- (Only if you want to completely remove it)
-- ALTER TABLE organizations DROP COLUMN IF EXISTS metadata;

COMMIT;
```

## 📞 Support

If you encounter issues:

1. Check the Supabase logs in Dashboard > Logs
2. Verify your Supabase project is on the latest version
3. Ensure you have sufficient database resources
4. Contact the ByeBut development team

---

**Last Updated:** 2026-08-22  
**Migration Version:** 20260822_carbon_hashrate_system  
**Status:** ✅ Ready for production
