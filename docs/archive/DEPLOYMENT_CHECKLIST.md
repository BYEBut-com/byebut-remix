# ByeBut Staging Deployment - Master Checklist

**Status**: Ready for Implementation  
**Demo Date**: 2026-08-31 (4 days)  
**Time to Deploy**: ~30-45 minutes

---

## 📋 Pre-Implementation Checklist

- [ ] Review `docs/IMPLEMENTATION_SUMMARY.md` (executive overview)
- [ ] Assign P0 tasks to team members
- [ ] Create feature branches for each P0 fix
- [ ] Verify `.env` file is present and complete

---

## 🔧 Implementation Phase (2-4 hours)

### P0-1: Storage Mode Endpoint (30 min)

**Task**: Implement `PATCH /api/devices/:id/storage-mode`

- [ ] Create `server/routes/storage.ts` or update existing
- [ ] Add endpoint for storage mode switching
- [ ] Validate storage_mode: local, cloud, hybrid
- [ ] Verify ownership check (JWT user == device owner)
- [ ] Update Supabase `devices_unified` table
- [ ] Return { ok: true, storage_mode } response
- [ ] Test manually with curl

**Test**:

```bash
curl -X PATCH http://localhost:3002/api/devices/test-device/storage-mode \
  -H "Content-Type: application/json" \
  -d '{"storage_mode": "local"}'
```

### P0-2: RLS HTTP Tests (45 min)

**Task**: Add RLS verification to test suite

- [ ] Review `scripts/testing/rls-verification.ts` (already created)
- [ ] Create `server/tests/rls-integration.test.ts`
- [ ] Test User A cannot see User B's devices
- [ ] Test direct device access denied
- [ ] Test update/delete operations denied
- [ ] Test own-device operations work
- [ ] Add to test suite in `package.json`

**Test**:

```bash
npm run test:rls
# Expected: ✅ All 10 RLS tests passed
```

### P0-3: Verify Device JWT (10 min)

**Task**: Audit device JWT validation

- [ ] Review `server/middleware/deviceAuth.ts`
- [ ] Verify uses `process.env.DEVICE_JWT_SECRET`
- [ ] Confirm no hardcoded values
- [ ] Verify no `user-123` bypass
- [ ] Check error handling if secret not set
- [ ] ✅ Verify signature validation active

**Verification**:

```bash
grep -n "DEVICE_JWT_SECRET\|user-123\|bypass" server/middleware/deviceAuth.ts
# Should show: DEVICE_JWT_SECRET references only, no hardcoding
```

### P0-4: Drop Legacy Tables (60 min)

**Task**: Create migration to drop legacy tables

- [ ] Create file: `supabase/migrations/20260827000002_drop_legacy_tables.sql`
- [ ] Add DROP TABLE statements:
  - [ ] DROP TABLE IF EXISTS devices CASCADE
  - [ ] DROP TABLE IF EXISTS child_devices CASCADE
  - [ ] DROP TABLE IF EXISTS smart_tv_devices CASCADE
- [ ] Add verification query
- [ ] Test migration locally
- [ ] Verify no foreign key violations

**Migration Template**:

```sql
-- Drop deprecated tables (all data consolidated in devices_unified)
DROP TABLE IF EXISTS devices CASCADE;
DROP TABLE IF EXISTS child_devices CASCADE;
DROP TABLE IF EXISTS smart_tv_devices CASCADE;
```

### P0-5: Redis Required Check (20 min)

**Task**: Make Redis startup requirement explicit

- [ ] Add Redis health check in `server/index.ts`
- [ ] Verify Redis connection at startup
- [ ] Throw error if Redis unavailable
- [ ] NO fallback to memory storage
- [ ] Test by stopping Redis and checking startup failure

**Implementation**:

```typescript
const redis = createRedisClient(process.env.REDIS_URL);
try {
  await redis.ping();
} catch (err) {
  console.error('Redis unavailable - cannot start');
  process.exit(1);
}
```

### P0-6: Add DEVICE_JWT_SECRET (5 min)

**Task**: Document and configure device JWT secret

- [ ] Add to `.env.example`:
  ```bash
  DEVICE_JWT_SECRET=your_64_character_secret_here
  ```
- [ ] Add to `.env` (actual deployment):
  ```bash
  DEVICE_JWT_SECRET=<generate with: openssl rand -base64 48>
  ```
- [ ] Verify length >= 64 characters
- [ ] Verify different from regular JWT_SECRET

**Verification**:

```bash
echo $DEVICE_JWT_SECRET | wc -c
# Should output: 65 or higher (includes newline)
```

---

## ✅ Validation Phase (15 minutes)

### Pre-Staging Checklist

```bash
chmod +x scripts/validation/pre-staging-checklist.sh
./scripts/validation/pre-staging-checklist.sh
```

**Expected**: ✅ All checks passed

All these should show green:

- [ ] P0-1: Storage mode endpoint ✅
- [ ] P0-2: RLS HTTP tests ✅
- [ ] P0-3: Device JWT validation ✅
- [ ] P0-4: Legacy tables dropped ✅
- [ ] P0-5: Redis required check ✅
- [ ] P0-6: DEVICE_JWT_SECRET set ✅
- [ ] Docker Compose valid ✅
- [ ] Migrations exist ✅
- [ ] RLS policies configured ✅
- [ ] Test suite present ✅

---

## 🚀 Deployment Phase (20-30 minutes)

### Deploy to Staging

```bash
chmod +x scripts/deployment/staging-deploy.sh
./scripts/deployment/staging-deploy.sh --build
```

**What happens**:

1. Validates prerequisites (2 min)
2. Validates configuration (1 min)
3. Builds Docker images (5-10 min)
4. Starts services (1 min)
5. Waits for health (1-2 min)
6. Runs health checks (1 min)
7. Runs smoke tests (1 min)

**Expected**: ✅ Deployment completed successfully

Check services:

```bash
docker-compose ps
# All containers should show: Up X minutes (healthy or running)
```

---

## 🧪 Testing Phase (10-15 minutes)

### Test 1: Heartbeat E2E (2 min)

```bash
npm run test:heartbeat
# Expected: ✅ All 10 heartbeat E2E tests passed
```

Tests verify:

- [ ] Device registration
- [ ] JWT generation
- [ ] Heartbeat submission
- [ ] Offline status handling
- [ ] Storage mode switching
- [ ] JWT validation failures
- [ ] Authorization checks
- [ ] Timestamp progression

### Test 2: RLS Verification (2 min)

```bash
npm run test:rls
# Expected: ✅ All RLS tests passed! Device isolation working correctly
```

Tests verify:

- [ ] User A cannot see User B's devices
- [ ] Cross-user device access denied
- [ ] Update operations denied
- [ ] Delete operations denied
- [ ] Own-device operations work

### Test 3: Smoke Tests (1 min)

```bash
npm run test:smoke
# Expected: ✅ All smoke tests passed! System is operational
```

Tests verify:

- [ ] Backend health
- [ ] Metrics endpoint
- [ ] Rust sidecar health
- [ ] Swarm status
- [ ] Frontend accessible
- [ ] API endpoints responsive

**All Tests Summary**:

```
✅ Heartbeat tests: 10/10 passed
✅ RLS tests: 10/10 passed
✅ Smoke tests: 7/7 passed
✅ Total: 27/27 tests passed
```

---

## 📊 Monitoring Phase (10 minutes)

### Set Up Prometheus & Grafana

See `docs/MONITORING_SETUP.md` for detailed setup

Quick setup:

- [ ] Update docker-compose.yml with Prometheus service
- [ ] Update docker-compose.yml with Grafana service
- [ ] Create `monitoring/prometheus.yml` config
- [ ] Create `monitoring/grafana-datasources.yml`
- [ ] Create `monitoring/alert-rules.yml`
- [ ] Restart docker-compose
- [ ] Access Grafana: http://localhost:3001
- [ ] Login: admin / admin
- [ ] Add Prometheus datasource
- [ ] Import dashboards

**Dashboards to Create**:

- [ ] Dashboard 1: Heartbeat Overview
- [ ] Dashboard 2: Auth & Security
- [ ] Dashboard 3: Infrastructure Health

---

## 🎉 Demo Preparation (Day 31)

### Final Pre-Demo Checklist

- [ ] All services running: `docker-compose ps`
- [ ] All health checks pass: curl endpoints
- [ ] Recent logs clean (no errors): `docker-compose logs`
- [ ] Metrics available: http://localhost:3002/api/monitoring/metrics
- [ ] Grafana dashboards populated with data
- [ ] Device JWT secret loaded
- [ ] RLS policies verified in Supabase UI
- [ ] Performance targets met (see targets below)

### Demo Script

1. **Device Registration** (30 sec)
   - Show device created in Supabase
   - Check storage_mode = "hybrid"

2. **Send Heartbeat** (30 sec)
   - Device sends heartbeat via API
   - Show last_heartbeat updated in DB
   - Show response time < 500ms

3. **Switch Storage Mode** (30 sec)
   - PATCH to change storage_mode: local → cloud
   - Verify update in Supabase

4. **Verify RLS** (30 sec)
   - Show User A can see their devices
   - Show User B cannot see User A's device
   - Explain security isolation

5. **Monitor** (30 sec)
   - Show Grafana dashboard
   - Show heartbeat latency graph
   - Show success rate > 99%

---

## 📈 Performance Targets

Verify these metrics before demo:

| Metric                    | Target  | Pass/Fail |
| ------------------------- | ------- | --------- |
| Heartbeat latency (p95)   | < 500ms | [ ]       |
| Heartbeat success rate    | > 99%   | [ ]       |
| JWT validation time       | < 10ms  | [ ]       |
| RLS evaluation time (p95) | < 50ms  | [ ]       |
| Auth failure rate         | < 0.1%  | [ ]       |
| Redis response time       | < 10ms  | [ ]       |
| Backend uptime            | > 99.5% | [ ]       |
| Service startup time      | < 30s   | [ ]       |

---

## 🔒 Security Verification

Before demo, verify:

- [ ] DEVICE_JWT_SECRET is set and > 64 chars
- [ ] DEVICE_JWT_SECRET ≠ JWT_SECRET
- [ ] No hardcoded secrets in code
- [ ] RLS policies enabled on devices_unified
- [ ] No user can access another user's device
- [ ] No legacy tables remain (devices, child_devices, smart_tv_devices)
- [ ] Redis password configured
- [ ] HTTPS ready for production

---

## 📚 Documentation Quick Links

| Document                          | Use Case                        |
| --------------------------------- | ------------------------------- |
| `docs/IMPLEMENTATION_SUMMARY.md`  | Overall plan & tasks            |
| `docs/STAGING_DEPLOYMENT_PLAN.md` | Detailed architecture & roadmap |
| `docs/DEPLOYMENT_QUICK_START.md`  | Step-by-step deployment guide   |
| `docs/MONITORING_SETUP.md`        | Prometheus/Grafana setup        |
| `docs/SOURCE_OF_TRUTH.md`         | Architecture overview           |
| `docs/TROUBLESHOOTING.md`         | Common issues & solutions       |

---

## ⏰ Timeline Summary

```
Today (Day 27):
  ✅ Completed: Architecture review & gap analysis
  ✅ Completed: Deployment scripts & plans
  📋 TODO: Implement P0 fixes

Tomorrow (Day 28):
  📋 TODO: Implement P0-1 through P0-6
  📋 TODO: Run validation checklist
  📋 TODO: Deploy to staging
  📋 TODO: Run E2E tests

Day 29:
  📋 TODO: Verify all tests pass
  📋 TODO: Performance testing
  📋 TODO: Set up monitoring

Day 30:
  📋 TODO: Documentation review
  📋 TODO: Practice demo
  📋 TODO: Final checks

Day 31 (DEMO):
  📋 TODO: Final pre-flight checks
  📋 TODO: Live demo to stakeholders
  📋 TODO: Real device heartbeat flow
```

---

## 📞 If Deployment Fails

1. **Check logs**: `docker-compose logs -f`
2. **Verify .env**: All required variables present
3. **Run checklist**: `./scripts/validation/pre-staging-checklist.sh`
4. **Check Docker**: `docker ps`, `docker-compose config`
5. **See docs**: `docs/TROUBLESHOOTING.md`

---

## ✨ Success Indicators

When complete, you should have:

- ✅ All docker containers running (healthy)
- ✅ All 27 E2E tests passing
- ✅ Pre-staging checklist shows "All checks passed"
- ✅ Heartbeat latency < 500ms (p95)
- ✅ RLS policies preventing cross-user access
- ✅ Storage mode configurable (local/cloud/hybrid)
- ✅ Monitoring dashboards populated
- ✅ No error logs in past 5 minutes
- ✅ Ready for live demo on Day 31

---

**Last Updated**: 2026-08-27  
**Next Review**: 2026-08-28 09:00 UTC  
**Demo Date**: 2026-08-31
