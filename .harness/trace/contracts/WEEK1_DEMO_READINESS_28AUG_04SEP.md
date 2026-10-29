# CONTRACT: Week 1 Demo Readiness (28 Aug — 4 Sep 2026)

**Status**: ✅ ACTIVE — Phase 1 Starting Today  
**Created**: 2026-08-28 16:30 UTC  
**Ejecutor**: Kiro AI (autonomous) + Manual QA  
**Previa**: P0-1 a P0-6 completados, Staging deployed, Device agent tests pending  
**Objetivo**: Garantizar que demo del 31/08 sea flawless + setup para Fase 2 compliance

---

## 🎯 Success Criteria (Demo Day: 31 Aug 10am)

- ✅ Device registration works (UI → backend → DB)
- ✅ Heartbeat flow: device → server → Supabase (< 500ms latency)
- ✅ RLS enforced: User A cannot see User B's devices
- ✅ Storage mode configurable: local/cloud/hybrid
- ✅ Zero crashes, errors logged cleanly
- ✅ Live walkthrough 10-15 min flawless
- ✅ Dashboard renders device list correctly

---

## 📅 TIMELINE (7 Days)

### **DÍA 1 — Thursday 28 Aug (TODAY)**

#### T1.0: DELETE .env.backup files + Secrets Audit

- **What**: Purge any .env.backup or hardcoded credentials from repo
- **Files to check**:
  - `.env*` (confirm in .gitignore)
  - `/backups` folder (check for .env copies)
  - `/scripts` (search for hardcoded DATABASE_URL, etc.)
  - Git history (confirm no leaked secrets)
- **Success**: No .env backups exist outside .gitignore
- **Time**: 30 min
- **Status**: [ ] TODO

#### T1.1: Confirm Railway Prod Credentials

- **What**: Verify all secrets configured in Railway dashboard
- **Checklist**:
  - [ ] SUPABASE_URL (prod)
  - [ ] SUPABASE_SERVICE_ROLE_KEY (prod)
  - [ ] SUPABASE_ANON_KEY (prod)
  - [ ] DEVICE_JWT_SECRET (64+ chars, different from JWT_SECRET)
  - [ ] REDIS_URL (Railway addon)
  - [ ] JWT_SECRET, SESSION_SECRET, ENCRYPTION_KEY
  - [ ] NODE_ENV=production
- **Verification**: `railway logs --service byebut-remix` shows no "MISSING KEY" errors
- **Time**: 20 min
- **Status**: [ ] TODO

#### T1.2: Test Mercado Pago Webhook (Staging)

- **What**: Verify webhook duplicate detection works end-to-end
- **Steps**:
  1. Generate test payment event in Mercado Pago sandbox
  2. Send webhook to staging `/api/webhooks/mercado-pago`
  3. Verify: webhook processed (idempotency token stored)
  4. Resend same webhook → should be idempotent (no double-charge)
  5. Check Rails logs: `[Webhook] Idempotency key: <key>`
- **Success**: Webhook processed once, duplicate rejected
- **Time**: 45 min
- **Status**: [ ] TODO

**Day 1 Total**: 95 min

---

### **DÍA 2-3 — Friday 29 Aug & Saturday 30 Aug**

#### T2.0: Stress Test 100 Concurrent Devices

- **What**: Simulate 100 devices registering + sending heartbeat in parallel
- **Implementation**:
  - Script: `tests/stress-test-100-devices.sh` (or Node/Python equivalent)
  - Concurrency: 10 parallel requests (to avoid overwhelming DB)
  - Duration: 5 minutes
  - Metrics: measure latency p50/p95/p99, error rate
- **Success Criteria**:
  - All 100 devices registered successfully
  - Latency p99 < 3 seconds
  - Error rate < 1%
  - Zero data corruption (COUNT in DB = 100)
- **Time**: 2 hours (setup + execution + analysis)
- **Status**: [ ] TODO

#### T2.1: RLS Security Matrix Test

- **What**: Exhaustive RLS policy verification (all edge cases)
- **Test Cases**:
  1. ✅ User A can SELECT own devices
  2. ✅ User A can UPDATE own device (storage_mode)
  3. ✅ User A can DELETE own device
  4. ✅ User A CANNOT SELECT User B devices
  5. ✅ User A CANNOT UPDATE User B device
  6. ✅ User A CANNOT DELETE User B device
  7. ✅ Service role (no RLS) can SELECT all devices
  8. ✅ Anon key (unauthenticated) CANNOT access any devices
  9. ✅ List devices endpoint respects RLS
  10. ✅ RLS bypasses work only with proper JWT
- **Execution**: `npm run test:rls:integration` (already written)
- **Success**: 10/10 tests pass
- **Time**: 1.5 hours
- **Status**: [ ] TODO

#### T2.2: Performance Baseline Establishment

- **What**: Document baseline metrics for future optimization
- **Metrics to measure**:
  - Device registration latency (p50, p95, p99)
  - Heartbeat ingestion latency
  - Device list query (10 devices, 100 devices)
  - RLS policy enforcement overhead
  - Redis operations (if applicable)
  - Database connection pool utilization
- **Output**: Create `docs/PERFORMANCE_BASELINE_28AUG2026.md`
- **Success**: Baseline documented, future PRs can reference this
- **Time**: 1 hour
- **Status**: [ ] TODO

**Days 2-3 Total**: 4.5 hours

---

### **DÍA 4 — Sunday 31 Aug (DEMO DAY)**

#### T4.0: Demo Execution — Live Walk-Through

- **What**: Live 15-minute demo for stakeholders
- **Script**:
  1. Show landing page (families.byebut.com)
  2. Register a new device via UI
  3. Device shows in dashboard with green "online" status
  4. Show storage_mode selector (local/cloud/hybrid)
  5. Send heartbeat command → device responds in < 1s
  6. Show that User B's devices are NOT visible (RLS)
  7. Explain: "Only you can see your devices"
  8. Q&A: Compliance roadmap, Ceibal timeline, pricing
- **Tech Setup**:
  - Backend running on staging (https://byebut-remix-production.up.railway.app)
  - Dashboard available (landing-next)
  - Device simulator ready (test device pre-registered)
  - Screen recording active (OBS or Zoom)
- **Success**: Demo completes without crashes, stakeholders understand product
- **Time**: 30 min execution + setup
- **Status**: [ ] TODO

#### T4.1: Recording for Marketing/Sales

- **What**: Screen recording of demo for sales team + marketing
- **Output**: MP4 file with narration explaining:
  - Device registration flow
  - Real-time heartbeat updates
  - RLS security guarantees
  - Storage mode flexibility
- **Duration**: 5-10 min polished video
- **Uses**: Sales pitch, investor deck, product walkthroughs
- **Time**: 1 hour (record + edit)
- **Status**: [ ] TODO

**Day 4 Total**: 1.5 hours (demo + video)

---

## 🚫 CONSTRAINTS (WHAT NOT TO TOUCH)

- ❌ `device-agent/` (except test additions if needed)
- ❌ `rust-sidecar/` (no changes)
- ❌ Database schema (no migrations)
- ❌ Landing page UI (no marketing changes)
- ❌ Production Supabase data (read-only)

---

## ✅ DEFINITION OF DONE

### Day 1

- [ ] .env.backup files deleted (if any)
- [ ] Railway secrets verified (no "MISSING KEY" errors)
- [ ] MP webhook idempotency tested and working
- [ ] Document: `SECURITY_AUDIT_28AUG_COMPLETE.md` created

### Days 2-3

- [ ] Stress test 100 devices: latency p99 < 3s, 0 errors
- [ ] RLS tests: 10/10 passing
- [ ] Performance baseline: documented in `docs/PERFORMANCE_BASELINE_28AUG2026.md`
- [ ] All tests passing: `npm run test:all`

### Day 4

- [ ] Demo executed successfully (no crashes)
- [ ] Screen recording saved: `demo-recording-31aug-2026.mp4`
- [ ] Stakeholder feedback collected
- [ ] Post-demo notes: `DEMO_EXECUTION_NOTES_31AUG.md`

---

## 📋 PHASE 2 (Starting Sep 1) — COMPLIANCE TRACK

These are NOT part of this week's demo, but should start immediately after to avoid delays for Ceibal piloto:

#### Sep 1-7 (Week 2): Parental Consent Email

- Time: 8 hours
- Requirement: GDPR Art. 8, COPPA, LPDP Art. 28
- Output: Working parental consent flow + email verification

#### Sep 8-14 (Week 3): LPDP Compliance Audit

- Time: 16 hours
- Requirement: Full audit report + remediation plan
- Output: Compliance dashboard + audit trail

#### Sep 15-30 (Week 4-5): Encryption Data in Transit

- Time: 4 hours
- Requirement: TLS 1.3, certificate pinning (device-agent)
- Output: Security report + implementation guide

#### Oct 1-15 (Week 6-7): Encryption Data at Rest

- Time: 20 hours
- Requirement: AES-256 for minor data, key rotation
- Output: Encrypted DB schema + migration script

---

## 🔐 SECURITY NOTES

- ✅ No .env files with credentials should be committed
- ✅ All secrets in Railway vault, not in code
- ✅ RLS policies active and tested
- ✅ Device JWT required (DEVICE_JWT_SECRET != JWT_SECRET)
- ⚠️ Encryption at rest: NOT done yet (Phase 2)
- ⚠️ Parental consent: NOT done yet (Phase 2)

---

## 📞 ESCALATION PATH

If blocker encountered:

| Issue                       | Escalate To                | Time    |
| --------------------------- | -------------------------- | ------- |
| Railway deployment issue    | DevOps / Railway support   | 30 min  |
| Supabase RLS not working    | Supabase support / Docs    | 1 hour  |
| Device registration failing | Backend team / Logs review | 1 hour  |
| Mercado Pago webhook error  | MP sandbox / Payment team  | 2 hours |

---

## 📝 DOCUMENTATION DELIVERABLES

By end of this week:

1. ✅ `SECURITY_AUDIT_28AUG_COMPLETE.md` — Secrets verification
2. ✅ `STRESS_TEST_RESULTS_28AUG.md` — 100 device test report
3. ✅ `RLS_TEST_MATRIX_28AUG.md` — Edge case verification
4. ✅ `docs/PERFORMANCE_BASELINE_28AUG2026.md` — Baseline metrics
5. ✅ `DEMO_EXECUTION_NOTES_31AUG.md` — Demo feedback + observations
6. ✅ `demo-recording-31aug-2026.mp4` — Marketing asset

---

## 🎯 REFERENCES

- Contract: `DEMO_PHASE_2026_08_29_31.md` (heartbeat testing plan)
- Contract: `ACTIVE.md` (device-agent cryptographic tests)
- Document: `P0_IMPLEMENTATION_COMPLETE.md` (P0 status)
- Document: `STAGING_DEPLOYMENT_COMPLETE_27AUG.md` (deployment status)
- Rules: `AGENTS.md` (team guidelines)

---

## 🚀 GO/NO-GO DECISION (31 Aug 09:00 UTC)

**Go criteria**:

- ✅ Stress test passed (p99 < 3s)
- ✅ RLS matrix: 10/10 tests
- ✅ No security vulnerabilities
- ✅ Backend + frontend both stable

**No-Go criteria**:

- ❌ Stress test p99 > 5s
- ❌ RLS test < 9/10 passing
- ❌ Security findings not remediated
- ❌ Backend crashes during testing

---

**Prepared by**: Kiro AI  
**Created**: 2026-08-28 16:30 UTC  
**Status**: ACTIVE — Phase 1 begins immediately  
**Next Review**: Daily standups (28-31 Aug)
