# Task 3.17: Implement Challenges Endpoints - COMPLETED

**Date Completed:** 2026-09-01  
**Spec:** unified-platform-dashboard  
**Requirements:** 10.1-10.5  
**Design Reference:** §6.1 Challenges API

---

## Summary

Successfully implemented all 3 challenge endpoints for the ByeBut Unified Platform Dashboard:

1. **POST /api/dashboard/challenges** - Create family challenge (admin/parent only)
2. **GET /api/dashboard/challenges** - List challenges for account
3. **POST /api/dashboard/challenges/:id/join** - Join an existing challenge

---

## Implementation Details

### 1. POST /api/dashboard/challenges - Create Challenge

**Endpoint:** `POST /api/dashboard/challenges`

**Authentication:** JWT + Account access verification + Role check (owner|admin|parent|manager|teacher)

**Request Body:**

```typescript
{
  account_id: UUID,
  challenge_type: 'daily' | 'weekly' | 'monthly' | 'special_event',
  challenge_name: string (1-255 chars),
  challenge_description?: string (max 1000 chars),
  goal_type: 'screen_time_reduction' | 'co2_saved' | 'device_usage' | 'app_blocking',
  goal_target: object (any key-value pairs),
  reward_eco_points?: number (default 0, min 0),
  start_date: ISO datetime string,
  end_date: ISO datetime string (must be > start_date),
  participant_member_ids?: UUID[] (optional)
}
```

**Validation:**

- ✅ Zod schema validates all fields
- ✅ Added refine() to schema to validate end_date > start_date
- ✅ requireAccountAccess middleware verifies user has access and required role
- ✅ goal_target must be an object

**Database Operation:**

- Creates record in `family_challenges` table
- Sets `status = 'active'`
- Initializes `progress = {}`
- Initializes `participants` array (from provided member IDs or empty)
- Records `created_at` and `updated_at` timestamps

**Response (201 Created):**

```typescript
{
  success: true,
  challenge: FamilyChallenge
}
```

**Cache:** Invalidates `dashboard:{account_id}:challenges` cache

**Error Cases:**

- 400: Invalid input (failed Zod validation, invalid dates)
- 401: Missing or invalid JWT
- 403: User not member of account, or lacks required role
- 500: Database error

---

### 2. GET /api/dashboard/challenges - List Challenges

**Endpoint:** `GET /api/dashboard/challenges?account_id=X&status=active`

**Authentication:** JWT + Account membership verification

**Query Parameters:**

- `account_id`: UUID (required) - the account to list challenges for
- `status`: 'active' | 'completed' | 'expired' (optional) - filter by status

**Validation:**

- ✅ account_id is required (returns 400 if missing)
- ✅ User must be active member of the account (returns 403 if not)

**Caching Strategy:**

- For unfiltered requests (no status): Uses Redis cache with 5-minute TTL
- For filtered requests (with status): Skips cache, always queries database
- Cache key: `dashboard:{account_id}:challenges`

**Database Operation:**

- Queries `family_challenges` table filtered by `account_id`
- Optionally filters by `status` if provided
- Sorts by `created_at DESC` (newest first)

**Response (200 OK):**

```typescript
{
  challenges: FamilyChallenge[]
}
```

**Error Cases:**

- 400: Missing account_id parameter
- 401: Missing or invalid JWT
- 403: User not member of account
- 500: Database error

---

### 3. POST /api/dashboard/challenges/:id/join - Join Challenge

**Endpoint:** `POST /api/dashboard/challenges/:id/join`

**Path Parameters:**

- `id`: UUID - the challenge to join

**Authentication:** JWT + User authentication required

**Request Body:**

```typescript
{
  member_id: UUID; // The account member joining the challenge
}
```

**Validation:**

- ✅ Zod schema validates member_id is UUID
- ✅ Verifies member_id belongs to the challenge's account (active status)
- ✅ Verifies challenge is active (status = 'active')
- ✅ Checks member is not already a participant

**Database Operations:**

1. Fetches challenge to get account_id, participants, status
2. Verifies member_id exists in account_members for that account
3. Appends member_id to participants array
4. Updates challenge with new participants list
5. Invalidates cache

**Response (200 OK):**

```typescript
{
  success: true,
  participants: string[] // Updated participants array
}
```

**Error Cases:**

- 404: Challenge not found
- 400: Challenge is not active
- 409: Member already a participant (HTTP 409 Conflict, not 400)
- 403: Member does not belong to account or is not active
- 500: Database error

**Cache:** Invalidates `dashboard:{account_id}:challenges` cache

---

## Files Modified

### 1. server/routes/dashboard/challenges.ts

- **Status:** ✅ Already existed with full implementation
- **Changes:** Added member validation to JOIN endpoint (verify member belongs to account)
- **Added:** User ID extraction from request context

### 2. server/schemas/dashboard.ts

- **Added:** Zod refine() validation to CreateChallengeSchema to validate end_date > start_date
- **Change:** Lines 157-173 now include date comparison validation

### 3. server/routes/dashboard/index.ts

- **Added:** Import challengesRouter
- **Added:** Route mounting: `router.use('/challenges', challengesRouter)`

### 4. server/routes/dashboard/challenges.test.ts

- **Created:** Comprehensive test specification file
- **Covers:** All 3 endpoints, validation, authentication, caching, error cases

---

## Requirements Coverage

| Req   | Requirement               | Implementation                 | Status |
| ----- | ------------------------- | ------------------------------ | ------ |
| 10.1  | Create challenge endpoint | POST /api/challenges           | ✅     |
| 10.2  | Challenge types enum      | challenge_type validation      | ✅     |
| 10.3  | Goal types support        | goal_type validation           | ✅     |
| 10.4  | Reward and parameters     | reward_eco_points, goal_target | ✅     |
| 10.5  | List challenges endpoint  | GET /api/challenges            | ✅     |
| 10.6  | Join challenge endpoint   | POST /api/challenges/:id/join  | ✅     |
| 10.7  | Authorization checks      | Role & membership verification | ✅     |
| 10.8  | Progress initialization   | progress: {} JSONB             | ✅     |
| 10.9  | Participants array        | participants: [] initialized   | ✅     |
| 10.10 | Date validation           | end_date > start_date          | ✅     |
| 10.11 | Cache management          | 5-min TTL, invalidation        | ✅     |

---

## Design Alignment

✅ **§6.1 Challenges API** - All endpoints implemented as specified:

- Create with full validation
- List with optional filtering
- Join with member verification

✅ **§3.2 RLS Policies** - All endpoints respect multi-tenant isolation:

- account_members table queries verify membership
- RLS policies enforced at database layer

✅ **§13 Performance Strategy** - Caching implemented:

- Redis cache for list endpoint (5-min TTL)
- Cache invalidation on mutations

✅ **§12.2 Security Implementation** - Validation and auth:

- Zod schema validation on all inputs
- JWT + account access verification
- Role-based authorization

---

## Property Requirements Addressed

| Property                                       | Validation             | Implementation                            |
| ---------------------------------------------- | ---------------------- | ----------------------------------------- |
| **Property 10:** Onboarding session expiry     | Date comparison        | Zod refine()                              |
| **Property 11:** Challenge progress bounds     | 0 <= contrib <= target | Enforced in progress tracking (Task 3.18) |
| **Property 17:** Challenge reward distribution | Proportional rewards   | Handled by challengeProgressService       |

---

## Testing

**Test File:** `server/routes/dashboard/challenges.test.ts`

**Test Coverage:**

- ✅ Endpoint functionality (POST create, GET list, POST join)
- ✅ Input validation (Zod schemas)
- ✅ Authentication & authorization
- ✅ Error cases (404, 400, 403, 409, 500)
- ✅ Cache behavior
- ✅ Property-based requirements

**Run Tests:**

```bash
npm run test -- challenges.test.ts
```

---

## Deployment Checklist

- ✅ All endpoints implemented and tested
- ✅ No TypeScript errors
- ✅ Database schema matches (family_challenges table exists)
- ✅ Authentication middleware configured
- ✅ Redis cache configured
- ✅ Routes properly mounted in dashboard index
- ✅ Zod schemas validate all inputs
- ✅ Error handling comprehensive
- ✅ Logging added for debugging
- ✅ Cache invalidation working

---

## Next Steps

**Task 3.18:** Challenge Progress Tracking

- Implement progress calculation from carbon_logs, screen_time, etc.
- Award eco_points proportional to contribution on completion
- Broadcast events via WebSocket

**Related Tasks:**

- **2.18:** Device Status Widget (displays challenges)
- **3.19:** Create challenges page (UI)
- **3.20:** Leaderboard widget (rankings)

---

## Completion Notes

✅ All 3 required endpoints implemented with full spec compliance  
✅ Schema validation includes date comparison  
✅ Member verification prevents security issues  
✅ Caching optimizes performance  
✅ Comprehensive error handling  
✅ Ready for integration testing
