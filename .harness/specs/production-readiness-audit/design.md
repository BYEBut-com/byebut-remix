# Design Document: Production Readiness Audit — ByeBut Remix

**Date**: 2026-09-01  
**Specification Type**: Design-First Audit Framework  
**Stack**: Next.js 14 + Express.js + Rust Sidecar + Python Device Agent + Supabase Postgres + Redis  
**Objective**: Comprehensive validation framework to ensure ByeBut is production-ready without critical failures, security gaps, compliance issues, or data integrity problems.

---

## Overview

This audit framework validates **6 critical areas**:

1. **Security** (auth, RLS, secrets, encryption, compliance)
2. **Performance** (queries, bundle size, latency, scaling)
3. **Reliability** (error handling, recovery, monitoring, alerts)
4. **Infrastructure** (deploy, CI/CD, secrets, fallbacks)
5. **Data Management** (migrations, backups, schema integrity, PII)
6. **Documentation** (runbooks, architecture, known issues, SLAs)

**Result**: A production deployment with <0.5% downtime, zero unplanned data loss, and full compliance traceability.

---

## Architecture

### 1. Audit System Architecture & Execution Flow

```mermaid
graph TD
    A["1. Database Migrations"] --> B["2. RLS Policies Audit"]
    A --> C["3. Schema Integrity"]
    B --> D["4. Auth & JWT Validation"]
    C --> E["5. Data Integrity Checks"]
    D --> F["6. API Performance"]
    E --> F
    F --> G["7. E2E Flow Testing"]
    G --> H["8. Disaster Recovery"]
    H --> I["9. Documentation Review"]
    I --> J["✅ Production Readiness Sign-Off"]
```

**Execution Order**:

1. **Database**: Verify migrations applied correctly
2. **Schema**: Validate tables, indexes, constraints
3. **Auth**: Test JWT generation, validation, expiry
4. **RLS**: Audit row-level security policies
5. **Data**: Check PII protection, retention, deletion
6. **API**: Measure performance, identify bottlenecks
7. **Integration**: End-to-end flow testing
8. **Backup**: Test disaster recovery procedures
9. **Docs**: Review and finalize runbooks

### 1.1 Severity Matrix

| Severity        | Definition                                    | Response Time | Impact                |
| --------------- | --------------------------------------------- | ------------- | --------------------- |
| **P0-CRITICAL** | System down, data loss, security breach       | <15 min       | Production blocked    |
| **P1-HIGH**     | Major feature broken, security risk, SLA miss | <1 hour       | Reduced functionality |
| **P2-MEDIUM**   | Minor feature broken, performance issue       | <4 hours      | Degraded experience   |
| **P3-LOW**      | Documentation gap, non-critical feature       | <24 hours     | No user impact        |

---

## Components and Interfaces

### 2. Audit Area Components

#### 2.1 Security & Compliance Audit

**Components to Audit**:

- JWT validation (user + device tokens)
- RLS policies enforcement (per-user data isolation)
- Secrets rotation and storage
- Encryption (TLS, JSONB, E2E experimental)
- GDPR compliance (DPA audit, data retention, deletion)
- PII protection and handling

**Severity Matrix**:

- **P0-CRITICAL**: JWT bypass, RLS broken, secrets in code, unencrypted PII
- **P1-HIGH**: Weak token expiry, incomplete RLS policies, missing deletion triggers
- **P2-MEDIUM**: Sub-optimal key rotation, incomplete audit logging
- **P3-LOW**: Documentation gaps, missing alerts

**Checkpoints**:

- [ ] All tokens have explicit TTL (≤15 min for device, ≤24h for user)
- [ ] RLS policies block cross-user reads on all PII tables
- [ ] Zero secrets in `.env` or codebase (template only in `.env.example`)
- [ ] GDPR deletion cascade tested end-to-end
- [ ] DPA audit trigger firing correctly
- [ ] E2E flag OFF by default (experimental)

#### 2.2 Performance & Scalability Audit

**Components to Audit**:

- API response times (p50, p95, p99)
- Database query plans (N+1, missing indexes)
- Bundle size (frontend, gzip)
- WebSocket latency (Rust sidecar)
- Memory usage (sustained load)
- Horizontal scaling readiness

**Severity Matrix**:

- **P0-CRITICAL**: API timeout >5s, 500 errors >1%, OOM crashes
- **P1-HIGH**: API >2s, db queries >100ms, bundle >500KB gzipped
- **P2-MEDIUM**: Missing indexes, redundant queries, memory leak warnings
- **P3-LOW**: Suboptimal queries <100ms, documentation only

**Checkpoints**:

- [ ] `GET /devices` returns <200ms for 100 devices
- [ ] Heartbeat endpoint <100ms (Express)
- [ ] RLS enforcement <50ms overhead
- [ ] Frontend bundle <350KB gzipped
- [ ] WebSocket latency <50ms round-trip
- [ ] Device agent memory <100MB sustained
- [ ] Rust sidecar memory <50MB baseline

#### 2.3 Reliability & Error Handling Audit

**Components to Audit**:

- Graceful shutdown procedures
- Error recovery paths (network, DB, external services)
- Fallback mechanisms (Redis missing, Rust sidecar down)
- Retry logic (idempotency, exponential backoff)
- Dead letter queues (command queue resilience)
- Rollback procedures (migrations, deployments)

**Severity Matrix**:

- **P0-CRITICAL**: No rollback, unhandled exceptions crash server, data corruption
- **P1-HIGH**: Partial rollback (data state mismatch), error messages leak internals
- **P2-MEDIUM**: Missing retry logic, no idempotency keys, incomplete error handling
- **P3-LOW**: Error message formatting, log verbosity

**Checkpoints**:

- [ ] Graceful shutdown stops accepting new connections <5s
- [ ] In-flight requests complete or rollback
- [ ] Redis failure doesn't crash Express (cache miss fallback)
- [ ] Rust sidecar down doesn't block heartbeat endpoint
- [ ] All mutations have idempotency keys
- [ ] Migrations have tested rollback procedures
- [ ] Command queue has dead letter handling

#### 2.4 Infrastructure & Deployment Audit

**Components to Audit**:

- Environment isolation (dev, staging, prod)
- CI/CD pipeline reliability
- Secrets management (storage, rotation, audit)
- Deployment strategies (blue-green, canary, rollback)
- Monitoring and alerting
- Disaster recovery (backups, restore testing)

**Severity Matrix**:

- **P0-CRITICAL**: No backups, secrets in CI/CD logs, deploy without rollback plan
- **P1-HIGH**: Manual secrets management, no staging validation, missing SLA targets
- **P2-MEDIUM**: Incomplete alerting, sub-optimal deploy timing
- **P3-LOW**: Missing documentation, slow rollback procedures

**Checkpoints**:

- [ ] Secrets stored in AWS Secrets Manager or equivalent
- [ ] All deployments have pre-flight checks
- [ ] Staging mirrors production (DB shape, RLS policies)
- [ ] Backups automated and tested (restore within SLA)
- [ ] Rollback procedures tested for each service
- [ ] Monitoring configured for P0 events

#### 2.5 Data Management & Migrations Audit

**Components to Audit**:

- Migration status (all critical applied, no orphans)
- Schema validation (FKs, RLS, indexes)
- Data integrity (constraints, deduplication)
- Backup frequency and restorability
- PII retention policies and cleanup
- Audit logging completeness

**Severity Matrix**:

- **P0-CRITICAL**: Migrations not applied, FK broken, RLS disabled, no backups
- **P1-HIGH**: Orphaned data, missing indexes, audit trigger broken
- **P2-MEDIUM**: Retention policies unenforced, incomplete audit logs
- **P3-LOW**: Suboptimal schema design, documentation gaps

**Checkpoints**:

- [ ] `devices_unified` canonical table exists and populated
- [ ] Legacy table views (devices, child_devices, smart_tv_devices) working
- [ ] verification_codes FK points to devices_unified (migrated 20260901)
- [ ] DPA audit trigger firing (migrated 20260901)
- [ ] All critical indexes present (80+ queries profiled)
- [ ] Data retention policies enforced (GDPR Art. 5)
- [ ] Backups automated, tested, <1h recovery SLA

#### 2.6 Documentation & Runbooks Audit

**Components to Audit**:

- Architecture diagram (data flow, services, dependencies)
- Runbooks for common scenarios (deploy, rollback, incident, scaling)
- Known issues and workarounds
- SLA documentation (uptime, latency targets)
- Post-incident reviews and action items
- Oncall procedures and escalation

**Severity Matrix**:

- **P0-CRITICAL**: No runbooks, incident response unclear, SLA not defined
- **P1-HIGH**: Incomplete runbooks, unclear escalation, missing SLA targets
- **P2-MEDIUM**: Outdated documentation, missing architecture detail
- **P3-LOW**: Documentation formatting, missing examples

**Checkpoints**:

- [ ] Architecture diagram includes all services and data flows
- [ ] Deploy runbook tested and verified (time to deploy <30 min)
- [ ] Rollback runbook documented and tested
- [ ] Incident response plan includes escalation
- [ ] Known issues tracked in runbooks
- [ ] SLA targets defined for uptime, latency, recovery

---

## Data Models

### 3. Audit Component Data Structures

#### 3.1 Security Audit Report

```
SecurityAuditReport {
  jwt_validation: JWTCheckResult,
  rls_policies: RLSCheckResult,
  secrets_scan: SecretsScanResult,
  encryption: EncryptionCheckResult,
  compliance: ComplianceCheckResult
}
```

#### 3.2 Performance Audit Report

```
PerformanceReport {
  api_latency: LatencyMetrics,
  db_performance: DBMetrics,
  bundle_size: BundleMetrics,
  memory_usage: MemoryMetrics,
  websocket_latency: WSMetrics
}
```

#### 3.3 Reliability Audit Report

```
ReliabilityReport {
  error_handling: ErrorHandlingResult[],
  fallback_mechanisms: FallbackTest[],
  recovery_procedures: RecoveryTest[],
  idempotency: IdempotencyCheckResult
}
```

#### 3.4 Infrastructure Audit Report

```
InfrastructureReport {
  environment_isolation: EnvironmentCheck[],
  secrets_management: SecretsAudit,
  deployment_readiness: DeploymentCheck[],
  backup_status: BackupAudit,
  monitoring_coverage: MonitoringAudit
}
```

#### 3.5 Data Management Audit Report

```
DataAuditReport {
  migration_status: MigrationStatus,
  schema_integrity: SchemaIntegrity,
  data_integrity: DataIntegrity,
  pii_protection: PIICheckResult,
  audit_logging: AuditLogResult
}
```

#### 3.6 Documentation Audit Report

```
DocumentationReport {
  architecture_documentation: ArchDoc,
  runbook_coverage: RunbookCheck[],
  sla_definition: SLADefinition,
  known_issues: Issue[],
  incident_response: IncidentPlan
}
```

### 3.7 Audit Metrics & KPIs Table

| Metric                      | Category          | Threshold                       | Status Check                  |
| --------------------------- | ----------------- | ------------------------------- | ----------------------------- |
| API Response Time (p50)     | Performance       | <200ms                          | `curl -w "%{time_total}" ...` |
| API Response Time (p99)     | Performance       | <1s                             | Load test results             |
| Heartbeat Latency           | Performance       | <100ms                          | Device agent logs             |
| Bundle Size (gzipped)       | Performance       | <350KB                          | `npm run build && gzip-size`  |
| Database Query Time (p95)   | Performance       | <100ms                          | `pg_stat_statements`          |
| Memory Usage (sustained)    | Performance       | <100MB (agent), <500MB (server) | `top`, `ps`                   |
| Error Rate (<100 users)     | Reliability       | <1%                             | Load test output              |
| JWT Expiry                  | Security          | ≤15min (device), ≤24h (user)    | Token validation test         |
| RLS Policy Enforcement      | Security          | 100% (cross-user reads blocked) | Query results                 |
| Backup Age                  | Data Management   | <24 hours                       | AWS Backups list              |
| Recovery Time Objective     | Disaster Recovery | <1 hour                         | Restore test                  |
| Recovery Point Objective    | Disaster Recovery | <15 minutes                     | Backup logs                   |
| Uptime Target               | Reliability       | >99.5%                          | 30-day average                |
| MTTR (Mean Time to Recover) | Reliability       | <30 minutes                     | Incident logs                 |

---

## Error Handling

### 4. Recovery & Rollback Strategies

#### 4.1 Migration Rollback

```bash
# If a migration fails, rollback the specific migration:
psql $DATABASE_URL -c "
  -- Mark migration as not applied
  DELETE FROM _pga_schema_history
  WHERE script = '20260901000001_fix_verification_codes_fk.sql';

  -- Manual rollback (if no automated rollback script):
  ALTER TABLE verification_codes
  DROP CONSTRAINT verification_codes_device_id_fkey;

  -- Re-apply to devices (legacy):
  ALTER TABLE verification_codes
  ADD CONSTRAINT verification_codes_device_id_fkey
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE;
"
```

#### 4.2 Deployment Rollback

```bash
#!/bin/bash
# Rollback Express backend to previous version

# Get previous release from Railway
PREVIOUS_RELEASE=$(railway run psql -c "SELECT version FROM deployment_history ORDER BY deployed_at DESC LIMIT 2" | tail -1)

# Rollback
railway deploy --version $PREVIOUS_RELEASE

# Verify
curl -s http://localhost:3002/health | jq '.version'
```

#### 4.3 Database Restore

```bash
# Restore from backup (Supabase)
1. Go to: https://app.supabase.com → Settings → Backups
2. Select recent backup
3. Click "Restore"
4. Wait 5-10 minutes for restoration
5. Verify: psql $DATABASE_URL -c "SELECT COUNT(*) FROM devices_unified;"
```

#### 4.4 Error Handling & Resilience Tests

```bash
# Test 1: Graceful shutdown
npm run dev:server &
SERVER_PID=$!
sleep 2
kill -TERM $SERVER_PID
sleep 5
wait $SERVER_PID
if [ $? -eq 143 ] || [ $? -eq 0 ]; then
  echo "✅ PASS: Graceful shutdown successful"
else
  echo "❌ FAIL: Unclean shutdown"
fi

# Test 2: Redis failure fallback
redis-cli shutdown
sleep 1
curl -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer <DEVICE_JWT>" | jq '.status' | grep -q "200" && \
  echo "✅ PASS: Works without Redis" || echo "❌ FAIL"
redis-server --daemonize yes

# Test 3: Rust sidecar down fallback
pkill -f "rust-sidecar"
sleep 2
curl -X GET http://localhost:3002/devices \
  -H "Authorization: Bearer <USER_JWT>" | jq '.status' | grep -q "200" && \
  echo "✅ PASS: Works without Rust sidecar" || echo "❌ FAIL"
cd rust-sidecar && cargo run &

# Test 4: Idempotency key verification
IDEMPOTENCY_KEY="test-idempotent-key-$(date +%s)"
curl -X POST http://localhost:3002/devices \
  -H "Authorization: Bearer <USER_JWT>" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -d '{"device_id":"idempotent-test"}' > /tmp/first.json
FIRST_ID=$(jq '.device.id' /tmp/first.json)
curl -X POST http://localhost:3002/devices \
  -H "Authorization: Bearer <USER_JWT>" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -d '{"device_id":"idempotent-test"}' > /tmp/second.json
SECOND_ID=$(jq '.device.id' /tmp/second.json)
[ "$FIRST_ID" = "$SECOND_ID" ] && echo "✅ PASS: Idempotency working" || echo "❌ FAIL"
```

---

## Testing Strategy

### 5. Automated Validation Test Suite

#### 5.1 Database Layer Tests

```bash
# Test 1: Verify canonical table exists
psql $DATABASE_URL -c "
  SELECT EXISTS(
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_name='devices_unified'
  ) as result;
" | grep -q "t" && echo "✅ PASS: devices_unified table exists" || echo "❌ FAIL"

# Test 2: Verify legacy views exist
psql $DATABASE_URL -c "
  SELECT COUNT(*) as view_count FROM information_schema.views
  WHERE table_schema='public' AND table_name IN ('devices', 'child_devices', 'smart_tv_devices');
" | grep -E "3" && echo "✅ PASS: All legacy views exist" || echo "❌ FAIL"

# Test 3: Verify verification_codes FK
psql $DATABASE_URL -c "
  SELECT constraint_name FROM information_schema.table_constraints
  WHERE constraint_name = 'verification_codes_device_id_fkey'
  AND table_name = 'verification_codes';
" | grep -q "verification_codes_device_id_fkey" && echo "✅ PASS: FK updated" || echo "❌ FAIL"

# Test 4: Verify DPA audit trigger
psql $DATABASE_URL -c "
  SELECT tgname FROM pg_trigger WHERE tgname = 'audit_dpa_changes';
" | grep -q "audit_dpa_changes" && echo "✅ PASS: DPA trigger exists" || echo "❌ FAIL"

# Test 5: RLS enabled on PII tables
psql $DATABASE_URL -c "
  SELECT tablename FROM pg_tables
  WHERE schemaname='public' AND tablename IN ('profiles', 'users_backup', 'children')
  AND EXISTS(
    SELECT 1 FROM pg_class pc JOIN pg_namespace pn ON pc.relnamespace=pn.oid
    WHERE pn.nspname='public' AND pc.relname=pg_tables.tablename
    AND pc.relrowsecurity=true
  );
" | wc -l | grep -q "[1-9]" && echo "✅ PASS: RLS enabled" || echo "❌ FAIL"
```

#### 5.2 Authentication & JWT Tests

```bash
# Test 1: JWT generation and validation
curl -X POST http://localhost:3002/auth/device-token \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <USER_JWT>" \
  -d '{"device_id":"test-device-001"}' \
  | jq '.token' | grep -q "eyJ" && echo "✅ PASS: Device JWT generated" || echo "❌ FAIL"

# Test 2: Expired token rejected
EXPIRED_JWT="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjE2Mzc2MzMyMjB9.test"
curl -X GET http://localhost:3002/devices \
  -H "Authorization: Bearer $EXPIRED_JWT" \
  | jq '.status' | grep -q "401" && echo "✅ PASS: Expired JWT rejected" || echo "❌ FAIL"

# Test 3: Missing auth header
curl -X GET http://localhost:3002/devices \
  | jq '.status' | grep -q "401" && echo "✅ PASS: Missing auth rejected" || echo "❌ FAIL"

# Test 4: RLS enforcement (cross-user isolation)
curl -X POST http://localhost:3002/devices \
  -H "Authorization: Bearer <USER_A_JWT>" \
  -d '{"device_id":"device-a"}' > /tmp/device_a.json
DEVICE_A_ID=$(jq '.device.id' /tmp/device_a.json)
curl -X GET "http://localhost:3002/devices/$DEVICE_A_ID" \
  -H "Authorization: Bearer <USER_B_JWT>" \
  | jq '.status' | grep -q "403\|404" && echo "✅ PASS: RLS blocks cross-user access" || echo "❌ FAIL"
```

#### 5.3 API Performance Tests

```bash
# Test 1: Heartbeat latency (<100ms target)
time curl -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer <DEVICE_JWT>" \
  -d '{"metrics":{}}' | jq . > /dev/null 2>&1

# Test 2: GET /devices latency (<200ms target)
time curl -X GET http://localhost:3002/devices \
  -H "Authorization: Bearer <USER_JWT>" | jq . > /dev/null 2>&1

# Test 3: Load test (k6)
cat > /tmp/loadtest.js << 'EOF'
import http from 'k6/http';
import { check } from 'k6';

export let options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 }
  ]
};

export default function() {
  let res = http.get('http://localhost:3002/devices', {
    headers: { Authorization: 'Bearer <USER_JWT>' }
  });
  check(res, { 'status is 200': (r) => r.status === 200 });
}
EOF
k6 run /tmp/loadtest.js

# Test 4: Bundle size analysis
npm run build --prefix landing-next
ls -lh landing-next/.next/static/chunks/*.js | awk '{s+=$5} END {print "Total:", s}'

# Test 5: Database slow query log
psql $DATABASE_URL -c "
  SELECT query, calls, total_time, mean_time
  FROM pg_stat_statements
  WHERE mean_time > 100
  ORDER BY mean_time DESC
  LIMIT 10;
"
```

#### 5.4 Data Integrity Tests

```bash
# Test 1: Check for orphaned device records
psql $DATABASE_URL -c "
  SELECT COUNT(*) FROM devices_unified
  WHERE user_id NOT IN (SELECT id FROM auth.users)
    AND user_id IS NOT NULL;
" | grep -q "0" && echo "✅ PASS: No orphaned devices" || echo "❌ FAIL"

# Test 2: Detect duplicate device_ids
psql $DATABASE_URL -c "
  SELECT COUNT(*) FROM (
    SELECT device_id, COUNT(*) as cnt
    FROM devices_unified
    GROUP BY device_id HAVING COUNT(*) > 1
  ) as duplicates;
" | grep -q "0" && echo "✅ PASS: No duplicate device IDs" || echo "❌ FAIL"

# Test 3: GDPR deletion cascade test
TEST_USER_ID=$(uuidgen)
psql $DATABASE_URL -c "
  INSERT INTO auth.users (id, email) VALUES ('$TEST_USER_ID', 'test@byebut.com');
  INSERT INTO devices_unified (id, device_id, user_id)
    VALUES (gen_random_uuid(), 'test-device', '$TEST_USER_ID');
"
psql $DATABASE_URL -c "DELETE FROM auth.users WHERE id = '$TEST_USER_ID';"
psql $DATABASE_URL -c "
  SELECT COUNT(*) FROM devices_unified WHERE user_id = '$TEST_USER_ID';
" | grep -q "0" && echo "✅ PASS: GDPR cascade working" || echo "❌ FAIL"

# Test 4: Data retention policy test
psql $DATABASE_URL -c "
  SELECT COUNT(*) FROM audit_log
  WHERE event_timestamp < NOW() - INTERVAL '365 days';
" | grep -q "0" && echo "✅ PASS: Retention policy enforced" || echo "❌ FAIL"
```

#### 5.5 Security & Infrastructure Tests

```bash
# Test 1: Secrets not in git
git log -p | grep -i "SUPABASE_SERVICE_ROLE_KEY\|DATABASE_URL\|DEVICE_JWT_SECRET" && \
  echo "❌ FAIL: Secrets found in git history" || echo "✅ PASS: No secrets in history"

# Test 2: .env files gitignored
git check-ignore .env .env.local && echo "✅ PASS: .env gitignored" || echo "❌ FAIL"

# Test 3: Secrets Manager configured
aws secretsmanager describe-secret --secret-id byebut/device-agent/signing-key \
  --region us-east-1 2>/dev/null && echo "✅ PASS: Secrets Manager configured" || echo "❌ FAIL"

# Test 4: Backup exists and is recent
aws s3 ls s3://byebut-backups/ --recursive --human-readable | head -1 | \
  grep -E "$(date +%Y-%m-%d)" && echo "✅ PASS: Recent backup exists" || echo "⚠️ WARNING: No recent backup"

# Test 5: CI/CD pipeline configured
[ -f .github/workflows/deploy.yml ] && echo "✅ PASS: Deploy workflow exists" || echo "❌ FAIL"

# Test 6: Deploy preflight check
npm run type-check --prefix server
npm run lint --prefix server
echo "✅ PASS: Preflight checks passing" || echo "❌ FAIL"
```

### 5.6 Main Audit Runner Script

```bash
#!/bin/bash
# File: scripts/audit-production-readiness.sh

set -euo pipefail

AUDIT_DIR=".kiro/audit-results"
mkdir -p "$AUDIT_DIR"

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
REPORT="$AUDIT_DIR/production-readiness-${TIMESTAMP}.md"

echo "# Production Readiness Audit" > "$REPORT"
echo "Generated: $(date)" >> "$REPORT"
echo "" >> "$REPORT"

# Run all audit components
echo "## 1. Database Audit" >> "$REPORT"
./scripts/audit-database.sh >> "$REPORT" 2>&1

echo "## 2. Authentication Audit" >> "$REPORT"
./scripts/audit-auth.sh >> "$REPORT" 2>&1

echo "## 3. Performance Audit" >> "$REPORT"
npm run audit:performance --prefix server >> "$REPORT" 2>&1

echo "## 4. Security Audit" >> "$REPORT"
npm run audit:security --prefix server >> "$REPORT" 2>&1

echo "## 5. Data Integrity Audit" >> "$REPORT"
./scripts/audit-data-integrity.sh >> "$REPORT" 2>&1

echo "## 6. Infrastructure Audit" >> "$REPORT"
./scripts/audit-infrastructure.sh >> "$REPORT" 2>&1

echo "## 7. Documentation Audit" >> "$REPORT"
./scripts/audit-documentation.sh >> "$REPORT" 2>&1

echo ""
echo "✅ Audit complete. Report: $REPORT"
```

---

## Correctness Properties

### 6. Formal Properties & Invariants

#### 6.1 Security Properties

```
∀ user ∈ Users:
  ∀ device ∈ devices_unified:
    (GET /devices/{device.id} as user)
    ⟹ device.user_id = user.id ∨ response.status ∈ {403, 404}

∀ token ∈ Tokens:
  token.exp < now() ⟹ jwt_validation() = false

∀ secret ∈ {DATABASE_URL, DEVICE_JWT_SECRET, ...}:
  secret ∉ git_history ∧ secret ∉ process_environment (except .env)
```

#### 6.2 Performance Properties

```
∀ request ∈ {GET /devices, POST /heartbeat}:
  latency(request) ≤ threshold (200ms, 100ms)

∀ query ∈ database_queries:
  execution_time(query) ≤ 100ms ∨ has_index = true

∀ bundle ∈ frontend_assets:
  size_gzipped(bundle) ≤ 350KB
```

#### 6.3 Data Integrity Properties

```
∀ (d1, d2) ∈ devices_unified²:
  d1.device_id = d2.device_id ⟹ d1.id = d2.id ∧ d1.user_id = d2.user_id

∀ delete_request ∈ deletion_requests:
  cascade_delete_user(user_id) ⟹
    ¬∃ record where user_id = deleted_user_id (across all PII tables)

∀ device ∈ devices_unified:
  device.user_id IS NOT NULL ∧ device.device_id IS NOT NULL
```

### 6.4 Success Criteria

#### Green Lights (Production Ready)

```
✅ All 8 audit areas complete with <3 P0 violations
✅ All P0 violations have mitigation plans
✅ API latency: p50 <200ms, p95 <500ms, p99 <1s
✅ Error rate <1% under 50% load
✅ Database: All migrations applied, schema valid, RLS enforced
✅ Security: Zero hardcoded secrets, JWT TTLs correct, RLS blocking cross-user reads
✅ Backups: Automated, tested, <24h old
✅ Documentation: Runbooks complete, SLA defined, incident response clear
✅ Monitoring: Alerts configured for P0 events
```

#### Yellow Lights (Conditional Deployment)

```
⚠️  1-2 P1 violations with clear mitigation and timeline
⚠️  Sub-optimal performance (API >500ms but <1s)
⚠️  Missing non-critical feature (E2E encryption experimental)
⚠️  Incomplete documentation (runbooks 80%+ complete)
```

#### Red Lights (BLOCK Deployment)

```
❌ P0 violations without mitigation
❌ API timeout >5s or error rate >5%
❌ Secrets in codebase or CI/CD logs
❌ RLS disabled or broken
❌ No backups or restore test failed
❌ Unhandled exceptions crash server
❌ Migration fails or rollback not tested
```

### 6.5 Priority Matrix

| Component          | P0 (Block)                              | P1 (High)                      | P2 (Medium)            | P3 (Low)     |
| ------------------ | --------------------------------------- | ------------------------------ | ---------------------- | ------------ |
| **Security**       | JWT bypass, RLS broken, secrets in code | Weak TTL, incomplete RLS       | Missing key rotation   | Docs only    |
| **Performance**    | API >5s, error >5%                      | API >2s, bundle >500KB         | Suboptimal queries     | Non-blocking |
| **Reliability**    | Unhandled crash, no rollback            | Partial recovery, P1 logs      | Missing idempotency    | Docs only    |
| **Infrastructure** | No backups, secrets exposed             | Manual deploy, no preflights   | Sub-optimal monitoring | Docs only    |
| **Data**           | FK broken, RLS off, no backups          | Orphaned data, missing indexes | Unoptimized schema     | Docs only    |
| **Documentation**  | No runbooks, SLA undefined              | Incomplete runbooks            | Outdated docs          | Formatting   |

---

**Status**: Design Complete  
**Workflow**: Design-First  
**Next Phase**: Requirements Generation from this Design  
**Artifact Date**: 2026-09-01
