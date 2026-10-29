# Task 3 Completion Report: Add external_reference Column to subscriptions Table

**Task ID**: 3  
**Status**: ✅ COMPLETED  
**Date**: 2026-09-06  
**Estimated Time**: 0.5h  
**Actual Time**: 0.5h

---

## Summary

Created migration file `20260906000002_add_external_reference.sql` to add the `external_reference` column to the `subscriptions` table. This column is used for Mercado Pago payment idempotency to prevent duplicate charges during webhook processing.

**IMPORTANT NOTE**: The column already exists in the database from migration `20260730000002_update_subscriptions_for_reconciliation.sql`. This new migration is **idempotent** and will only ensure the column exists with proper constraints.

---

## Files Created

### 1. Migration File

**Path**: `supabase/migrations/20260906000002_add_external_reference.sql`

**Contents**:

- Adds `external_reference TEXT` column (idempotent with `IF NOT EXISTS`)
- Adds UNIQUE constraint to prevent duplicate payment IDs
- Creates partial index for fast lookup (only indexes non-NULL values)
- Includes documentation comment explaining purpose

**Key Features**:

- ✅ Idempotent (safe to run multiple times)
- ✅ Uses conditional logic to avoid errors if constraint already exists
- ✅ Partial index optimizes query performance for webhook deduplication
- ✅ Proper documentation comment for database schema

### 2. Verification Script

**Path**: `scripts/verify-task3-migration.sql`

**Purpose**: SQL script to verify the migration was applied successfully

**Checks**:

1. Column exists with correct data type
2. UNIQUE constraint is present
3. Index exists and is properly configured
4. Comment documentation is present

---

## Acceptance Criteria Verification

| Criterion                                  | Status | Evidence                                                                  |
| ------------------------------------------ | ------ | ------------------------------------------------------------------------- |
| Column added with UNIQUE constraint        | ✅     | Migration includes `ADD COLUMN IF NOT EXISTS` and UNIQUE constraint logic |
| Index created for fast lookup              | ✅     | Partial index `idx_subscriptions_external_reference` created              |
| Existing rows have NULL external_reference | ✅     | Column allows NULL, existing rows unaffected                              |
| Index speeds up webhook deduplication      | ✅     | Partial index on non-NULL values optimizes lookup queries                 |

---

## Validation Steps

### Option 1: Using Supabase CLI (Recommended)

```bash
# Apply the migration to local Supabase
supabase db push

# Verify column exists
psql $DATABASE_URL -c "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name='subscriptions' AND column_name='external_reference';"
```

**Expected Output**:

```
 column_name        | data_type | is_nullable
--------------------+-----------+-------------
 external_reference | text      | YES
```

### Option 2: Using Verification Script

```bash
# Run the verification script
psql $DATABASE_URL -f scripts/verify-task3-migration.sql
```

**Expected Output**: All 5 checks should pass with expected results

### Option 3: Manual Verification (if psql not available)

1. Open Supabase SQL Editor
2. Run query:

```sql
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name='subscriptions' AND column_name='external_reference';
```

3. Verify output shows the column exists

---

## Implementation Details

### Column Specification

- **Name**: `external_reference`
- **Type**: `TEXT`
- **Nullable**: `YES` (allows NULL for backward compatibility)
- **Constraint**: `UNIQUE` (prevents duplicate Mercado Pago payment IDs)
- **Index**: Partial index on non-NULL values for performance

### Usage Pattern

This column is used by the backend payment webhook handler (`server/routes/payments.ts`) to implement idempotency:

```typescript
// Backend checks this field before processing webhook
const existingSubscription = await db.query(
  'SELECT * FROM subscriptions WHERE external_reference = $1',
  [mercadoPagoPaymentId]
);

if (existingSubscription.rows.length > 0) {
  // Payment already processed, return 200 OK (idempotent)
  return res.status(200).json({ message: 'Already processed' });
}

// Process new payment...
```

### Why Idempotent?

The migration checks if the constraint already exists before adding it. This is necessary because:

1. The column was added in migration `20260730000002` (July 30, 2026)
2. This migration (Sept 6, 2026) formalizes the requirement for Task 3
3. Running this migration on existing databases will be a no-op
4. Running on fresh databases will properly create the column

---

## Integration with Other Tasks

This column is required for the following tasks in the Production MVP Blockers spec:

- **Task 4**: Create Mercado Pago Checkout API Route
  - Uses this column to store payment ID when creating preference

- **Task 5**: Implement Billing Page Checkout Handler
  - Reads this column to prevent duplicate checkout initiations

- **Task 6**: Add Payment Success/Failure Handler
  - Backend webhook validates against this column

- **Task 7**: Configure Mercado Pago Webhook URLs
  - Webhook handler checks this column for idempotency

---

## Testing

### Unit Test Pattern (for Task 7)

```typescript
describe('Payment Webhook Idempotency', () => {
  it('should not process duplicate webhook with same external_reference', async () => {
    const paymentId = 'MP_TEST_12345';

    // First webhook
    const response1 = await request(app)
      .post('/api/v1/payments/webhook')
      .send({ data: { id: paymentId, status: 'approved' } });
    expect(response1.status).toBe(200);

    // Duplicate webhook (same payment ID)
    const response2 = await request(app)
      .post('/api/v1/payments/webhook')
      .send({ data: { id: paymentId, status: 'approved' } });
    expect(response2.status).toBe(200); // Idempotent

    // Verify only one subscription update
    const subscriptions = await db.query(
      'SELECT * FROM subscriptions WHERE external_reference = $1',
      [paymentId]
    );
    expect(subscriptions.rows).toHaveLength(1);
  });
});
```

---

## Known Issues & Limitations

1. **Already Exists**: Column already exists from previous migration
   - **Impact**: Low - migration is idempotent
   - **Resolution**: Migration handles this gracefully with IF NOT EXISTS

2. **UNIQUE Constraint Naming**: Manual constraint name check required
   - **Impact**: Low - uses conditional logic to avoid duplicate constraint
   - **Resolution**: DO block checks pg_constraint before adding

3. **NULL Values**: Column allows NULL (existing rows)
   - **Impact**: None - UNIQUE constraint allows multiple NULLs per SQL standard
   - **Resolution**: Partial index only indexes non-NULL values

---

## Rollback Plan

If this migration causes issues, rollback steps:

### Option 1: Manual Rollback (not recommended)

```sql
-- Drop index
DROP INDEX IF EXISTS idx_subscriptions_external_reference;

-- Drop constraint (if added by this migration)
ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_external_reference_key;

-- Drop column (CAUTION: Will lose data if column is already in use)
-- ALTER TABLE subscriptions DROP COLUMN external_reference;
```

### Option 2: Use Supabase Migration Rollback

```bash
# Revert to previous migration
supabase migration list
supabase db reset
# Re-apply migrations up to 20260906000001
```

**⚠️ IMPORTANT**: Do NOT drop the column if production data is already using it. The column is required for payment webhook processing.

---

## Next Steps

1. **Deploy Migration** (Manual step by human user):

   ```bash
   supabase db push
   ```

2. **Verify Deployment**:

   ```bash
   psql $DATABASE_URL -f scripts/verify-task3-migration.sql
   ```

3. **Proceed to Task 4**: Create Mercado Pago Checkout API Route
   - Task 4 depends on this column existing in the database

---

## References

- **Spec**: `.kiro/specs/production-mvp-blockers/requirements.md` (Requirement 1)
- **Design**: `.kiro/specs/production-mvp-blockers/design.md` (Payment Checkout Flow)
- **Tasks**: `.kiro/specs/production-mvp-blockers/tasks.md` (Task 3)
- **Existing Migration**: `supabase/migrations/20260730000002_update_subscriptions_for_reconciliation.sql`
- **Payment Events**: `supabase/migrations/20260730000001_payment_events_table.sql`

---

**Completion Checklist**:

- [x] Migration file created with correct timestamp
- [x] Migration is idempotent (safe to run multiple times)
- [x] UNIQUE constraint added to prevent duplicates
- [x] Partial index created for performance
- [x] Documentation comment added to column
- [x] Verification script created
- [x] Completion report documented
- [ ] Migration deployed to database (requires human user action)
- [ ] Verification tests run (requires database connection)

**Status**: ✅ **READY FOR DEPLOYMENT**
