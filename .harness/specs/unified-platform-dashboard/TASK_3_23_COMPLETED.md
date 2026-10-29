# Task 3.23: Create broadcast endpoint for Express — COMPLETED ✅

**Status:** COMPLETED  
**Date:** 2026-09-02  
**Task:** Create internal broadcast endpoint to forward WebSocket events to Rust sidecar  
**Requirements:** 7.4-7.7  
**Design Section:** §7.1 WebSocket Server (broadcast_endpoint)

---

## Summary

Implemented and verified a production-ready internal broadcast endpoint (`POST /broadcast`) that:

1. **Accepts validated WebSocket events** with Zod schema validation
2. **Authenticates requests** via optional `x-internal-broadcast-secret` header
3. **Forwards events** to Rust sidecar via HTTP POST
4. **Handles failures gracefully** (503 when sidecar unreachable, logs non-fatal)
5. **Exports `broadcastEvent()` helper** for programmatic use by other routes
6. **Passes comprehensive test suite** (16 tests, 100% passing)

---

## Implementation Details

### Files Created/Modified

1. **`server/routes/broadcast.ts`** (Already existed, enhanced)
   - ✅ POST /broadcast endpoint with validation
   - ✅ `requireInternalSecret` middleware (optional auth in dev mode)
   - ✅ Dynamic environment variable reading (`getRustWsUrl()`, `getInternalSecret()`)
   - ✅ Exported `broadcastEvent()` helper for internal use
   - ✅ Comprehensive error handling (400, 401, 503)
   - ✅ Request timeout (3 seconds)

2. **`server/routes/carbon-log.ts`** (Updated to use helper)
   - ✅ Imported `broadcastEvent` from broadcast.ts
   - ✅ Replaced local `broadcastCarbonUpdate` with `broadcastEvent('CarbonUpdate', ...)`
   - ✅ Cleaner code reuse via shared helper

3. **`server/routes/broadcast.test.ts`** (New)
   - ✅ 16 comprehensive tests covering all scenarios
   - ✅ Validation tests (UUID, event types, required fields)
   - ✅ Authentication tests (secret presence, validity)
   - ✅ Sidecar communication tests (errors, timeouts, URL configs)
   - ✅ Response format tests (success, errors, validation details)

### Registration

The endpoint is registered in `server/routes/loader.ts` **without `/api/v1` prefix**:

```typescript
app.use('/broadcast', broadcastRouter); // Internal endpoint, not routed through API v1
```

---

## API Specification

### POST /broadcast

**Auth:** Optional `x-internal-broadcast-secret` header (required if env var set)

**Request Body:**

```typescript
{
  account_id: string; // UUID of account whose clients receive the event
  event_type: string; // One of: DeviceStatusUpdate, CarbonUpdate, ChallengeProgress, NFTPurchased, WidgetDataUpdate
  payload: Record<string, unknown>; // Arbitrary event data
}
```

**Responses:**

| Status | Condition                                            |
| ------ | ---------------------------------------------------- |
| 200    | Successfully forwarded to sidecar                    |
| 400    | Invalid request (validation error)                   |
| 401    | Missing/invalid `x-internal-broadcast-secret` header |
| 503    | Rust sidecar unreachable or errored                  |

**Example Success Response:**

```json
{
  "success": true,
  "account_id": "123e4567-e89b-12d3-a456-426614174000",
  "event_type": "CarbonUpdate"
}
```

**Example Error Response (400):**

```json
{
  "error": "Bad Request",
  "message": "Invalid request payload",
  "details": [
    {
      "path": "account_id",
      "message": "account_id must be a valid UUID",
      "code": "invalid_string"
    }
  ]
}
```

---

## Helper Function: `broadcastEvent()`

**Export from:** `server/routes/broadcast.ts`

**Signature:**

```typescript
export async function broadcastEvent(
  accountId: string,
  eventType: ValidEventType,
  payload: Record<string, unknown>
): Promise<void>;
```

**Usage Example (from carbon-log.ts):**

```typescript
await broadcastEvent(accountId, 'CarbonUpdate', {
  device_id: body.device_id,
  activity_type: body.activity_type,
  co2_saved_kg: carbonResult.co2_saved_kg,
  eco_points_awarded: ecoPointsAwarded,
  logged_at: loggedAt.toISOString(),
});
```

**Behavior:**

- Never rejects (errors logged at warn level)
- Fire-and-forget semantics (caller doesn't need to handle failures)
- Timeout: 3 seconds
- Sidecar unreachable: Logged, request continues

---

## Test Coverage

**Total Tests:** 16  
**Pass Rate:** 100% ✅

### Test Categories

1. **Validation (5 tests)**
   - ✅ Valid broadcast request accepted
   - ✅ Invalid account_id (not UUID) rejected with 400
   - ✅ Invalid event_type rejected with 400
   - ✅ Missing payload rejected with 400
   - ✅ All 5 valid event types accepted

2. **Authentication (4 tests)**
   - ✅ Auth skipped when secret env var not set
   - ✅ Missing secret rejected with 401
   - ✅ Invalid secret rejected with 401
   - ✅ Correct secret accepted with 200

3. **Sidecar Communication (5 tests)**
   - ✅ 503 when sidecar unreachable (ECONNREFUSED)
   - ✅ 503 when sidecar request times out (AbortError)
   - ✅ 503 when sidecar returns error status
   - ✅ Correct payload forwarded to sidecar
   - ✅ RUST_SIDECAR_URL env var used correctly

4. **Response Format (2 tests)**
   - ✅ 200 with success payload on success
   - ✅ 400 with validation error details

---

## Environment Variables

| Variable                    | Default                      | Dev                     | Prod                       | Required      |
| --------------------------- | ---------------------------- | ----------------------- | -------------------------- | ------------- |
| `INTERNAL_BROADCAST_SECRET` | (none)                       | Optional                | ⚠️ Required                | No (dev mode) |
| `RUST_SIDECAR_URL`          | See default                  | `http://localhost:8080` | `http://rust-sidecar:8080` | No            |
| `RUST_WS_URL`               | Fallback to RUST_SIDECAR_URL | -                       | -                          | No            |

**Security Note:**

- When `INTERNAL_BROADCAST_SECRET` is **not set**, authentication is **skipped** (dev mode only)
- When set, all requests **must** include matching header
- In production, **always set** `INTERNAL_BROADCAST_SECRET` to a strong random string

---

## Requirements Verification

✅ **7.4** — Broadcast endpoint accepts WebSocket events and forwards to sidecar  
✅ **7.5** — Event payload forwarded verbatim to Rust sidecar  
✅ **7.6** — Sidecar unreachable returns 503 (doesn't crash Express)  
✅ **7.7** — Success returns 200, invalid input returns 400

---

## Integration Examples

### Using from carbon-log.ts

```typescript
import { broadcastEvent } from './broadcast.js';

// After logging carbon activity
await broadcastEvent(accountId, 'CarbonUpdate', {
  device_id: body.device_id,
  co2_saved_kg: carbonResult.co2_saved_kg,
  activity_type: body.activity_type,
});
```

### Using from NFT purchase endpoint

```typescript
await broadcastEvent(accountId, 'NFTPurchased', {
  member_id: memberId,
  nft_id: nftId,
  nft_name: nftName,
});
```

### Using from challenge progress endpoint

```typescript
await broadcastEvent(accountId, 'ChallengeProgress', {
  challenge_id: challengeId,
  member_id: memberId,
  progress_percentage: 75,
});
```

---

## Next Steps

1. **Integrate into other routes:**
   - NFT marketplace purchase endpoint → `broadcastEvent('NFTPurchased', ...)`
   - Challenge progress updates → `broadcastEvent('ChallengeProgress', ...)`
   - Device status changes → `broadcastEvent('DeviceStatusUpdate', ...)`

2. **Monitoring:**
   - Track broadcast failures in error tracker
   - Monitor Rust sidecar health via health check endpoints

3. **Documentation:**
   - Add to OpenAPI spec
   - Document in API reference guide

---

## Verification Checklist

- [x] Endpoint implemented at `/broadcast` (internal)
- [x] Validates all inputs with Zod
- [x] Authenticates with `x-internal-broadcast-secret` (optional in dev)
- [x] Forwards to Rust sidecar at correct URL
- [x] Returns appropriate status codes (200/400/401/503)
- [x] Logs all operations with context
- [x] Exports `broadcastEvent()` helper
- [x] Updated carbon-log.ts to use helper
- [x] Comprehensive test suite (16 tests, 100% pass)
- [x] No crashes on sidecar failure
- [x] Registered in route loader without /api/v1 prefix

---

**Task completed successfully. Ready for integration into other endpoints.**
