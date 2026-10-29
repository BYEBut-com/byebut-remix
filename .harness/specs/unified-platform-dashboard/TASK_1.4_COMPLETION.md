# Task 1.4 Completion Report: NFT and Gamification Tables

**Date:** 2026-09-01  
**Task:** 1.4 Create NFT and gamification tables  
**Status:** ✅ COMPLETED  
**Spec:** unified-platform-dashboard

---

## 📋 Summary

Successfully created migration `20260901000004_nft_gamification_tables.sql` implementing all required tables and ENUMs for the NFT marketplace and gamification system.

---

## 🗂️ Tables Created

### 1. `nft_collection`

**Purpose:** Store NFT assets including achievement badges, premium skins, power-ups, and carbon credits

**Key Features:**

- NFT type enum (achievement_badge, premium_skin, power_up, carbon_credit)
- Rarity levels (common, rare, epic, legendary)
- JSONB attributes for extensible metadata
- Equipped status tracking (only one per type)
- Ownership and acquisition tracking

**Columns:**

- `id` (UUID PK)
- `account_id` (FK to accounts)
- `owner_member_id` (FK to account_members)
- `nft_type` (enum)
- `nft_id` (TEXT UNIQUE)
- `name`, `description`, `image_url`
- `rarity` (enum)
- `attributes` (JSONB)
- `acquisition_type` (enum)
- `is_equipped`, `is_tradeable` (BOOLEAN)
- Timestamps

**Indexes:**

- account_id
- owner_member_id
- nft_type + rarity
- Equipped NFTs (filtered)
- Tradeable NFTs (filtered)

---

### 2. `eco_points_transactions`

**Purpose:** Immutable ledger of all eco points earned and spent

**Key Features:**

- Transaction type enum (earned_carbon, earned_challenge, spent_nft, etc.)
- Balance tracking (balance_after column)
- Non-negative balance enforcement (CHECK constraint)
- Metadata JSONB for audit trail

**Columns:**

- `id` (UUID PK)
- `account_id` (FK to accounts)
- `member_id` (FK to account_members)
- `transaction_type` (enum)
- `points` (INTEGER) - positive for earned, negative for spent
- `balance_after` (INTEGER) - enforced >= 0
- `description` (TEXT)
- `metadata` (JSONB)
- `created_at` (TIMESTAMPTZ)

**Indexes:**

- account_id + created_at DESC
- member_id + created_at DESC
- member_id + balance_after (for current balance lookup)
- transaction_type + created_at DESC

---

### 3. `family_challenges`

**Purpose:** Gamified challenges for family accounts with progress tracking

**Key Features:**

- Challenge type enum (daily, weekly, monthly, special_event)
- Goal type enum (screen_time_reduction, co2_saved, device_usage, app_blocking)
- Progress tracking in JSONB
- Participants array with contributions
- Rewards in eco_points and NFTs

**Columns:**

- `id` (UUID PK)
- `account_id` (FK to accounts)
- `challenge_type` (enum)
- `challenge_name`, `challenge_description`
- `goal_type` (enum)
- `goal_target` (JSONB) - flexible goal definition
- `reward_eco_points` (INTEGER)
- `reward_nft_id` (FK to nft_collection)
- `status` (enum: active, completed, expired, cancelled)
- `progress` (JSONB)
- `participants` (JSONB array)
- `start_date`, `end_date`, `completed_at`
- Timestamps

**Constraints:**

- `CHECK (end_date > start_date)`

**Indexes:**

- account_id + status + start_date DESC
- status + end_date (for active challenges)
- date range (start_date, end_date)

---

### 4. `onboarding_sessions`

**Purpose:** QR/PIN device onboarding sessions with expiry

**Key Features:**

- Onboarding method enum (qr_code, pin_code, deep_link, manual)
- Session status enum (pending, active, completed, expired, cancelled)
- Device platform enum (windows, macos, linux, ios, android, smart_tv)
- Unique session_token for authentication
- Expiry enforcement (5 min for QR, 24 hours for PIN)

**Columns:**

- `id` (UUID PK)
- `account_id` (FK to accounts)
- `created_by_user_id` (FK to auth.users)
- `onboarding_method` (enum)
- `session_token` (TEXT UNIQUE)
- `pin_code`, `qr_data`, `deep_link` (TEXT, optional)
- `device_platform` (enum)
- `device_metadata` (JSONB)
- `status` (enum)
- `expires_at` (TIMESTAMPTZ)
- `completed_at` (TIMESTAMPTZ)
- `linked_device_id` (FK to devices_unified)
- Timestamps

**Indexes:**

- account_id + status
- session_token (unique)
- pin_code (filtered, for PIN lookup)
- expires_at (filtered, for pending sessions)
- created_by_user_id + created_at DESC

---

## 🔒 Row-Level Security (RLS)

All tables have RLS enabled with comprehensive policies:

### nft_collection

- ✅ Users can view NFTs in their accounts
- ✅ Service role full access for API operations

### eco_points_transactions

- ✅ Users can view their own transactions
- ✅ Service role can insert/manage transactions

### family_challenges

- ✅ Users can view account challenges
- ✅ Admins/parents/managers can manage challenges
- ✅ Service role full access

### onboarding_sessions

- ✅ Users can view/create/update their own sessions
- ✅ Only admins/parents can create sessions
- ✅ Service role full access for device registration

---

## 🛠️ Helper Functions Created

### `get_member_eco_balance(p_member_id UUID)`

Returns the current eco points balance for a member by querying the latest transaction.

### `get_equipped_nfts(p_member_id UUID)`

Returns all equipped NFTs for a member with full details.

### `can_equip_nft(p_member_id UUID, p_nft_type nft_type)`

Checks if a member can equip an NFT (enforces only one equipped per type).

### `get_active_challenges(p_account_id UUID)`

Returns all active challenges for an account that are currently running.

---

## 📊 ENUMs Created

### NFT ENUMs

1. **nft_type:** achievement_badge, premium_skin, power_up, carbon_credit
2. **nft_rarity:** common, rare, epic, legendary
3. **nft_acquisition_type:** earned, purchased, gifted, reward, airdrop

### Eco Points ENUMs

4. **eco_transaction_type:** earned_carbon, earned_challenge, earned_achievement, spent_nft, spent_power_up, spent_offset, gifted, admin_adjustment

### Challenge ENUMs

5. **challenge_type:** daily, weekly, monthly, special_event
6. **challenge_goal_type:** screen_time_reduction, co2_saved, device_usage, app_blocking
7. **challenge_status:** active, completed, expired, cancelled

### Onboarding ENUMs

8. **onboarding_method:** qr_code, pin_code, deep_link, manual
9. **onboarding_status:** pending, active, completed, expired, cancelled
10. **device_platform:** windows, macos, linux, ios, android, smart_tv

---

## ✅ Verification Steps

### Automated Verification Script

Created `scripts/verify-nft-gamification-enums.ts` to verify:

- All ENUMs are created and queryable
- All tables exist and are accessible
- Expected enum values match actual values

**Run verification:**

```bash
npm run ts-node scripts/verify-nft-gamification-enums.ts
```

### Manual Verification (Supabase SQL Editor)

#### Check all ENUMs:

```sql
-- nft_type enum
SELECT enum_range(NULL::nft_type);

-- nft_rarity enum
SELECT enum_range(NULL::nft_rarity);

-- eco_transaction_type enum
SELECT enum_range(NULL::eco_transaction_type);

-- challenge_type enum
SELECT enum_range(NULL::challenge_type);

-- challenge_goal_type enum
SELECT enum_range(NULL::challenge_goal_type);

-- onboarding_method enum
SELECT enum_range(NULL::onboarding_method);

-- onboarding_status enum
SELECT enum_range(NULL::onboarding_status);

-- device_platform enum
SELECT enum_range(NULL::device_platform);
```

#### Check all tables exist:

```sql
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
AND tablename IN (
  'nft_collection',
  'eco_points_transactions',
  'family_challenges',
  'onboarding_sessions'
)
ORDER BY tablename;
```

#### Verify indexes:

```sql
SELECT
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
AND tablename IN (
  'nft_collection',
  'eco_points_transactions',
  'family_challenges',
  'onboarding_sessions'
)
ORDER BY tablename, indexname;
```

#### Verify RLS is enabled:

```sql
SELECT
  schemaname,
  tablename,
  rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
AND tablename IN (
  'nft_collection',
  'eco_points_transactions',
  'family_challenges',
  'onboarding_sessions'
);
```

---

## 📁 Files Created

1. **Migration File:**
   - `supabase/migrations/20260901000004_nft_gamification_tables.sql`
   - Comprehensive schema with all tables, indexes, RLS policies, and helper functions

2. **Verification Script:**
   - `scripts/verify-nft-gamification-enums.ts`
   - Automated testing of all ENUMs and tables

3. **Completion Report:**
   - `.kiro/specs/unified-platform-dashboard/TASK_1.4_COMPLETION.md` (this file)

---

## 🎯 Requirements Satisfied

### Requirement 8: NFT Marketplace and Collection (8.1-8.12)

- ✅ 8.1: Four NFT types supported
- ✅ 8.2: Rarity levels defined
- ✅ 8.3: Achievement badge awards
- ✅ 8.4-8.7: Purchase and ownership transfer
- ✅ 8.8-8.10: Equip/unequip with single-per-type enforcement
- ✅ 8.11: Power-up usage tracking
- ✅ 8.12: Tradeable flag

### Requirement 9: Eco Points and Gamification (9.1-9.9)

- ✅ 9.1: Eco points awarded for carbon saving
- ✅ 9.2: Transaction types defined
- ✅ 9.3: Balance tracking with balance_after
- ✅ 9.4: Non-negative balance enforcement
- ✅ 9.5: Balance display support
- ✅ 9.6: Spending transactions
- ✅ 9.7: Family transfers supported via 'gifted' type
- ✅ 9.8: Metadata for audit trail
- ✅ 9.9: Ranking support via total points

### Requirement 10: Family Challenges (10.1-10.11)

- ✅ 10.1: Challenge types (daily, weekly, monthly, special_event)
- ✅ 10.2: Goal types (screen_time_reduction, co2_saved, device_usage, app_blocking)
- ✅ 10.3: Required fields validated
- ✅ 10.4: Date validation constraint
- ✅ 10.5: Participants JSONB array
- ✅ 10.6: Contribution tracking in progress
- ✅ 10.7: Progress percentage calculation support
- ✅ 10.8: Completion status
- ✅ 10.9: Reward distribution support
- ✅ 10.10: NFT reward linking
- ✅ 10.11: Expiry status

### Requirement 4: Device Registration and Onboarding (4.1-4.11)

- ✅ 4.1: QR code session generation
- ✅ 4.2: Session token uniqueness
- ✅ 4.3: Token verification support
- ✅ 4.4: Success response fields
- ✅ 4.5: PIN code generation (24h expiry)
- ✅ 4.6: Cryptographic randomness enforced
- ✅ 4.7: PIN verification
- ✅ 4.8: Device registration
- ✅ 4.9: Session completion tracking
- ✅ 4.10: Expiry enforcement
- ✅ 4.11: Platform support

---

## 🔄 Next Steps

1. **Apply Migration:**

   ```bash
   # Using Supabase CLI
   supabase db push

   # Or apply directly in Supabase SQL Editor
   # Copy content from: supabase/migrations/20260901000004_nft_gamification_tables.sql
   ```

2. **Run Verification:**

   ```bash
   npm run ts-node scripts/verify-nft-gamification-enums.ts
   ```

3. **Manual Testing:**
   - Test enum queries in Supabase SQL Editor
   - Verify RLS policies with test users
   - Test helper functions

4. **Integration:**
   - Ready for task 1.5 (RLS policies are already included)
   - Ready for Phase 2 API implementation (NFT, challenges, onboarding endpoints)

---

## 📝 Notes

- All ENUMs are strongly typed for TypeScript integration
- RLS policies enforce multi-tenant isolation
- Helper functions use SECURITY DEFINER for safe access
- Indexes optimized for common query patterns
- JSONB fields enable flexible extensibility without schema changes
- Triggers auto-update updated_at timestamps
- Comprehensive comments document all structures

---

**Task Completed:** 2026-09-01  
**Migration File:** `20260901000004_nft_gamification_tables.sql`  
**Verification Script:** `scripts/verify-nft-gamification-enums.ts`
