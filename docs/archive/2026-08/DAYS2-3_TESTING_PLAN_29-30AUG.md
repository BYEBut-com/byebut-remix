# 🧪 Days 2-3 Testing Plan (29-30 Aug 2026)

**Dates**: 2026-08-29 to 2026-08-30  
**Status**: ✅ **READY FOR EXECUTION**  
**Timeline**: 6-8 hours per day  
**Objective**: Validate system stability under load + security + performance baseline

---

## 📋 Quick Overview

| Task                             | Day   | Duration | Success Criteria   |
| -------------------------------- | ----- | -------- | ------------------ |
| **T2.0** Stress Test 100 Devices | 29    | 2-3h     | p99 < 3s, 0 errors |
| **T2.1** RLS Security Matrix     | 29-30 | 1.5-2h   | 10/10 tests pass   |
| **T2.2** Performance Baseline    | 30    | 1-2h     | Metrics documented |

**Total Time**: ~6 hours across 2 days  
**Ready for Demo**: 31 Aug ✅

---

## 📊 Task T2.0: Stress Test 100 Concurrent Devices

### Objective

Simulate 100 devices registering and sending heartbeats in parallel. Measure performance and verify zero data corruption.

### Prerequisites

- Backend running: https://byebut-remix-production.up.railway.app
- Health check passing
- Database accessible
- No stuck processes

### Execution

**Command** (PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File tests\stress-test-100-devices.ps1
```

**Command** (Bash alternative):

```bash
bash tests/stress-test-100-devices.sh
```

### What Happens

```
1. Verify backend connectivity
2. Generate 100 unique device IDs
3. Register all 100 in parallel (10 threads)
4. Measure latency for each registration
5. Calculate p50, p95, p99 latencies
6. Report success rate
7. Verify zero data corruption
```

### Success Criteria

```
✅ All 100 devices registered
✅ Latency p99 < 3 seconds (benchmark)
✅ Error rate < 1%
✅ Zero database corruption
```

### Expected Results

**Healthy System**:

- Registered: 100/100 ✅
- Success Rate: 100% ✅
- Latency P50: ~100-200ms
- Latency P95: ~500-800ms
- Latency P99: ~1-2 seconds
- Total Time: ~30-60 seconds

**Degraded System** (acceptable):

- Registered: 99-100
- Success Rate: 99%+
- Latency P99: < 3000ms
- Review: Check DB connection pool size

**Failed System** (investigate):

- Registered: < 95
- Success Rate: < 98%
- Latency P99: > 5000ms
- Action: Check backend logs, Redis status

### Output Files

- Console output with detailed metrics
- Latency histogram (in memory)
- Error log (if any failures)

### How to Debug if Issues

**If registration fails**:

```bash
# Check backend logs
railway logs --service byebut-remix -f

# Health check
curl https://byebut-remix-production.up.railway.app/health

# Database connectivity
psql $DATABASE_URL -c "SELECT COUNT(*) FROM devices_unified;"
```

**If latency is high (P99 > 5s)**:

```bash
# Check connection pool
railway logs --service byebut-remix -f | grep -i "pool"

# Check Redis
redis-cli ping

# Check DB load
psql $DATABASE_URL -c "SELECT COUNT(*) FROM pg_stat_activity;"
```

---

## 🔐 Task T2.1: RLS Security Matrix Test (10 Edge Cases)

### Objective

Verify Row Level Security policies prevent unauthorized data access. User A cannot see User B's devices in any scenario.

### Prerequisites

- Test database with fresh test data
- Supabase RLS policies enabled
- Service role key available

### Execution

**Command**:

```bash
npm run test:rls:integration
```

**Or with npm test**:

```bash
npm test -- rls-integration
```

### The 10 Test Cases

#### 1. ✅ User can SELECT own devices

```
User A → SELECT devices WHERE owner_id = user_a_id
Expected: Returns user_a's devices
Result: Device count = 1 ✅
```

#### 2. ✅ User can UPDATE own device

```
User A → UPDATE device storage_mode WHERE device_id = device_a_id
Expected: Update succeeds
Result: storage_mode = "cloud" ✅
```

#### 3. ✅ User can DELETE own device

```
User A → DELETE device WHERE device_id = device_a_id
Expected: Device deleted
Result: COUNT = 0 ✅
```

#### 4. ❌ User CANNOT SELECT other user's devices

```
User A → SELECT devices WHERE owner_id = user_b_id
Expected: Returns empty (RLS filters out)
Result: COUNT = 0 ✅
```

#### 5. ❌ User CANNOT UPDATE other user's device

```
User A → UPDATE device storage_mode WHERE device_id = device_b_id
Expected: Fails with permission error
Result: Error: "new row violates row-level security policy" ✅
```

#### 6. ❌ User CANNOT DELETE other user's device

```
User A → DELETE device WHERE device_id = device_b_id
Expected: Fails with permission error
Result: Error: "new row violates row-level security policy" ✅
```

#### 7. ✅ Service role bypasses RLS (admin)

```
Service Role → SELECT all devices
Expected: Returns all devices (bypasses RLS)
Result: COUNT = multiple ✅
```

#### 8. ❌ Anon/unauthenticated cannot access any devices

```
Anon Key (no JWT) → SELECT devices
Expected: Fails with auth error
Result: Error: "JWT malformed" or similar ✅
```

#### 9. ✅ List endpoint respects RLS

```
User A → GET /api/v1/devices
Expected: Only returns user_a's devices
Result: COUNT = 1 ✅
```

#### 10. ✅ Cleanup: RLS policies active after test

```
Verify: RLS is_active = true in schema
Expected: All policies still enabled
Result: Policy count = 3+ ✅
```

### Expected Results

```
✅ All 10/10 tests passed
✅ Test duration: < 10 seconds
✅ No timeout errors
✅ Zero data leaks between users
```

### Output Example

```
RLS Integration Tests
═══════════════════════════════════════════

✅ User A can SELECT own devices (150ms)
✅ User A can UPDATE own device (200ms)
✅ User A can DELETE own device (180ms)
✅ User A CANNOT SELECT User B devices (100ms)
✅ User A CANNOT UPDATE User B device (120ms)
✅ User A CANNOT DELETE User B device (110ms)
✅ Service role bypasses RLS (130ms)
✅ Anon cannot access devices (90ms)
✅ List endpoint respects RLS (160ms)
✅ RLS policies remain active (80ms)

TOTAL: 10/10 PASSED (1,320ms)
```

### How to Debug if Failures

**If RLS test fails**:

1. **Check RLS policies exist**:

```sql
SELECT * FROM pg_policies
WHERE schemaname = 'public'
AND tablename = 'devices_unified';
```

2. **Verify policies are enabled**:

```sql
ALTER TABLE public.devices_unified ENABLE ROW LEVEL SECURITY;
```

3. **Check user JWT claims**:

```bash
# In test logs, look for JWT decode errors
npm test -- rls-integration --verbose
```

4. **Verify test data inserted correctly**:

```sql
SELECT owner_id, COUNT(*) FROM devices_unified
GROUP BY owner_id;
```

---

## 📈 Task T2.2: Performance Baseline Establishment

### Objective

Document baseline performance metrics for future optimization and regression detection.

### Prerequisites

- Successful completion of T2.0 (stress test)
- Successful completion of T2.1 (RLS tests)
- Backend stable and responsive

### Metrics to Capture

#### 1. Device Registration

```
Metric: Time to register one device
Sample: From T2.0 stress test results
Values:
  - Min: _____ ms
  - Avg: _____ ms
  - Max: _____ ms
  - P50: _____ ms
  - P95: _____ ms
  - P99: _____ ms
```

#### 2. Heartbeat Submission

```
Metric: Time to submit heartbeat
Execution:
  1. Register device
  2. Send heartbeat (POST /api/v1/devices/heartbeat)
  3. Measure latency

Values:
  - Min: _____ ms
  - Avg: _____ ms
  - P99: _____ ms
```

#### 3. Device List Query

```
Metric: Time to fetch device list

Test A: 10 devices
  Query: GET /api/v1/devices (user has 10 devices)
  Latency P99: _____ ms

Test B: 100 devices
  Query: GET /api/v1/devices (user has 100 devices)
  Latency P99: _____ ms
```

#### 4. RLS Policy Overhead

```
Metric: Time difference with/without RLS

Without RLS (direct query):
  SELECT * FROM devices_unified: _____ ms

With RLS (user query):
  SELECT * FROM devices_unified (RLS applied): _____ ms

Overhead: _____ ms (should be < 5ms)
```

#### 5. Database Connection Pool

```
Metric: DB connection pool statistics

Max Connections: _____
Active Connections: _____
Idle Connections: _____
Waiting Clients: _____
```

#### 6. Redis Operations

```
Metric: Redis cache operations

Webhook idempotency (cache hit): _____ ms
Webhook idempotency (cache miss): _____ ms
Session cache (set): _____ ms
Session cache (get): _____ ms
```

### Execution

**Step 1: Extract metrics from T2.0**

```powershell
# Run stress test and capture output
$output = . .\tests\stress-test-100-devices.ps1
# Results automatically shown
```

**Step 2: Manual API tests**

```bash
# Test device list with 10 devices
time curl https://byebut-remix-production.up.railway.app/api/v1/devices \
  -H "Authorization: Bearer $TOKEN" 2>&1 | grep -E "(real|user|sys)"

# Test heartbeat
time curl https://byebut-remix-production.up.railway.app/api/v1/devices/heartbeat \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{"device_id":"test-123","status":"online"}' 2>&1 | grep -E "(real|user|sys)"
```

**Step 3: Database queries**

```sql
-- Connection pool stats
SELECT
  database,
  count(*) as total_connections,
  sum(case when state = 'active' then 1 else 0 end) as active,
  sum(case when state = 'idle' then 1 else 0 end) as idle
FROM pg_stat_activity
WHERE datname = 'postgres'
GROUP BY database;

-- Query performance
EXPLAIN ANALYZE SELECT * FROM devices_unified WHERE owner_id = 'user-123' LIMIT 100;
```

### Document Output

**File**: `docs/PERFORMANCE_BASELINE_28AUG2026.md`

```markdown
# Performance Baseline — 28 August 2026

Generated: 2026-08-28 18:30 UTC
Test System: Staging (Railway)

## Device Registration

- Min: _____ ms
- Avg: _____ ms
- P99: _____ ms ✅ PASS (< 3000ms)

## Heartbeat Submission

- Min: _____ ms
- Avg: _____ ms
- P99: _____ ms

## Device List Query

- 10 devices: _____ ms
- 100 devices: _____ ms

## RLS Overhead

- Direct query: _____ ms
- With RLS: _____ ms
- Overhead: _____ ms

## Database Pool

- Max: _____
- Active: _____

## Note

These are baseline metrics for 2026-08-28.
Use for regression detection in future tests.
```

### Success Criteria

```
✅ All metrics captured
✅ No data missing
✅ Device registration p99 < 3s
✅ Heartbeat latency < 500ms
✅ RLS overhead < 5ms
✅ Documentation complete
```

---

## 📅 Execution Schedule

### Day 1 (29 Aug) — Morning

- [ ] 08:00-08:30: Prepare test environment
- [ ] 08:30-10:30: Run T2.0 Stress Test (100 devices)
- [ ] 10:30-11:00: Analyze results

### Day 1 (29 Aug) — Afternoon

- [ ] 14:00-15:30: Run T2.1 RLS Security Matrix
- [ ] 15:30-16:00: Review RLS test results

### Day 2 (30 Aug) — Morning

- [ ] 09:00-10:00: Collect performance metrics
- [ ] 10:00-11:00: Compile baseline documentation

### Day 2 (30 Aug) — Afternoon

- [ ] 14:00-15:00: Final verification
- [ ] 15:00-16:00: Ready for demo review

---

## ✅ Definition of Done

- [ ] T2.0: Stress test 100 devices completed
  - [ ] 100/100 devices registered
  - [ ] Latency p99 < 3s
  - [ ] Error rate < 1%
  - [ ] Results documented

- [ ] T2.1: RLS security matrix completed
  - [ ] 10/10 tests passing
  - [ ] Zero data leaks
  - [ ] Test duration < 10s
  - [ ] Results reviewed

- [ ] T2.2: Performance baseline established
  - [ ] All metrics captured
  - [ ] Baseline documentation created
  - [ ] No regressions detected
  - [ ] Approved for demo

---

## 📊 Success Metrics Summary

By end of Days 2-3:

| Metric                    | Target     | Status |
| ------------------------- | ---------- | ------ |
| Devices Registered        | 100/100    | ⏳     |
| Registration Success Rate | 100%       | ⏳     |
| Latency P99               | < 3s       | ⏳     |
| RLS Tests Passing         | 10/10      | ⏳     |
| Performance Baseline      | Documented | ⏳     |
| **Ready for Demo**        | **31 Aug** | ⏳     |

---

## 🔗 Related Documents

- **Contract**: `.kiro/trace/contracts/WEEK1_DEMO_READINESS_28AUG_04SEP.md`
- **Day 1 Complete**: `SECURITY_AUDIT_28AUG_COMPLETE.md`
- **Stack Reference**: `docs/SOURCE_OF_TRUTH.md`
- **RLS Tests**: `server/tests/rls-integration.test.ts`

---

**Prepared by**: Kiro AI  
**Date**: 2026-08-28  
**Status**: ✅ **READY FOR EXECUTION**  
**Next Phase**: Day 4 Demo Execution (31 Aug)
