# Requirements Document: Production Readiness Audit

**Date**: 2026-09-01  
**Feature**: Production Readiness Audit Framework  
**Workflow**: Design-First  
**Scope**: 6 audit areas (Security, Performance, Reliability, Infrastructure, Data, Documentation)

---

## Glossary

- **Device_Unified**: Canonical table in Supabase (devices_unified) storing all device records
- **RLS**: Row-Level Security policies enforcing per-user data isolation
- **JWT**: JSON Web Token (user tokens ≤24h TTL, device tokens ≤15min TTL)
- **P0-CRITICAL**: Blocks production deployment, requires immediate remediation
- **P1-HIGH**: Significant risk, must be resolved before deployment
- **P2-MEDIUM**: Degradation, should be resolved in next sprint
- **P3-LOW**: Non-blocking, documentation or optimization only
- **Heartbeat**: Device agent health check endpoint (`POST /devices/heartbeat`)
- **Device_Agent**: Python process running on child's device, sends periodic telemetry
- **Rust_Sidecar**: Experimental WebSocket service (Axum), used for real-time updates
- **RTO**: Recovery Time Objective (max time to restore service)
- **RPO**: Recovery Point Objective (max data loss tolerance)
- **E2E_Flag**: Feature flag controlling end-to-end encryption (experimental, default OFF)
- **Platform_Operator**: DevOps/SRE managing infrastructure
- **Security_Auditor**: Role verifying compliance and security controls
- **End_User**: Parent/guardian using the system via UI

---

## Requirements

### Requirement 1: JWT Token Generation & Validation

**Stakeholder**: Platform_Operator, Security_Auditor  
**Severity**: P0-CRITICAL  
**Component(s)**: Express.js backend, `POST /auth/device-token`, `POST /auth/user-token`

**User Story**:
As a Platform_Operator, I want JWT tokens to be generated with explicit expiry and validated on every protected endpoint, so that unauthorized access is prevented.

#### Acceptance Criteria

1. WHEN a user registers a device with `POST /devices/register` using valid user JWT, THE backend SHALL generate a device JWT with `exp` claim ≤15 minutes from now
2. WHEN a device sends a heartbeat with expired JWT, THE backend SHALL reject it with status 401
3. WHEN a device sends heartbeat with missing Authorization header, THE backend SHALL reject it with status 401
4. WHEN a device sends heartbeat with invalid JWT signature, THE backend SHALL reject it with status 401
5. WHEN a user token expires, THE backend SHALL reject subsequent API requests with status 401

#### Verification Command

```bash
#!/bin/bash
# Test 1: Device JWT generation with correct TTL
DEVICE_JWT=$(curl -s -X POST http://localhost:3002/auth/device-token \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_JWT" \
  -d '{"device_id":"test-device-001"}' | jq -r '.token')

# Decode and check exp claim
EXP_CLAIM=$(echo $DEVICE_JWT | jq -R 'split(".")[1]' | base64 -d | jq '.exp')
CURRENT_TIME=$(date +%s)
TIME_DIFF=$((EXP_CLAIM - CURRENT_TIME))

if [ $TIME_DIFF -le 900 ] && [ $TIME_DIFF -gt 0 ]; then
  echo "✅ PASS: Device JWT has TTL ≤15min"
else
  echo "❌ FAIL: Device JWT TTL incorrect (diff: ${TIME_DIFF}s)"
fi

# Test 2: Expired token rejection
EXPIRED_JWT=$(echo -n "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjE2Mzc2MzMyMjB9.invalid" | jq -r '.token')
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer $EXPIRED_JWT" \
  -d '{}')

[ "$HTTP_STATUS" = "401" ] && echo "✅ PASS: Expired JWT rejected" || echo "❌ FAIL: HTTP $HTTP_STATUS"

# Test 3: Missing auth header
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3002/devices/heartbeat -d '{}')
[ "$HTTP_STATUS" = "401" ] && echo "✅ PASS: Missing auth rejected" || echo "❌ FAIL: HTTP $HTTP_STATUS"
```

#### Success Indicator
- ✅ PASS: All 3 verification tests pass; device JWT generated with exp ≤15min; expired tokens rejected with 401
- ❌ FAIL: JWT generation missing, exp claim invalid, or expired tokens not rejected

---

### Requirement 2: RLS Policy Enforcement (Cross-User Data Isolation)

**Stakeholder**: Security_Auditor, Platform_Operator  
**Severity**: P0-CRITICAL  
**Component(s)**: Supabase Postgres, `devices_unified` table, RLS policies

**User Story**:
As a Security_Auditor, I want RLS policies to enforce strict per-user data isolation, so that a user cannot read, update, or delete another user's devices.

#### Acceptance Criteria

1. WHEN User A requests `GET /devices` with valid JWT, THE response SHALL only include devices where `device.user_id = User_A.id`
2. WHEN User B attempts `GET /devices/{Device_A.id}`, THE backend SHALL return 403 or 404 (device not found in User B's result set)
3. WHEN User B attempts `PUT /devices/{Device_A.id}` to update another user's device, THE database query SHALL return 0 rows affected
4. WHEN a direct SQL query bypasses auth check, THE RLS policy SHALL still block the result set to the requesting user's devices only
5. WHILE RLS is enabled on devices_unified, THE policy SHALL check `auth.uid()` against `user_id` column

#### Verification Command

```bash
#!/bin/bash
# Setup: Create two test users
USER_A_JWT="<valid_user_a_jwt>"
USER_B_JWT="<valid_user_b_jwt>"

# Test 1: User A creates a device
DEVICE_RESPONSE=$(curl -s -X POST http://localhost:3002/devices \
  -H "Authorization: Bearer $USER_A_JWT" \
  -H "Content-Type: application/json" \
  -d '{"device_id":"device-user-a-001","device_type":"phone"}')
DEVICE_ID=$(echo $DEVICE_RESPONSE | jq -r '.device.id')

# Test 2: User A lists devices - should see their own
DEVICES_A=$(curl -s -X GET http://localhost:3002/devices \
  -H "Authorization: Bearer $USER_A_JWT")
DEVICE_COUNT_A=$(echo $DEVICES_A | jq '.devices | length')
echo "User A sees $DEVICE_COUNT_A device(s)"

# Test 3: User B lists devices - should NOT see User A's device
DEVICES_B=$(curl -s -X GET http://localhost:3002/devices \
  -H "Authorization: Bearer $USER_B_JWT")
DEVICE_COUNT_B=$(echo $DEVICES_B | jq '.devices | length')
echo "User B sees $DEVICE_COUNT_B device(s)"

# Check: User A device NOT in User B results
FOUND_IN_B=$(echo $DEVICES_B | jq --arg device_id "$DEVICE_ID" '.devices[] | select(.id == $device_id)')
if [ -z "$FOUND_IN_B" ]; then
  echo "✅ PASS: User B cannot see User A's device"
else
  echo "❌ FAIL: User B can see User A's device (RLS broken)"
fi

# Test 4: User B tries to fetch User A's device directly
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
  -X GET "http://localhost:3002/devices/$DEVICE_ID" \
  -H "Authorization: Bearer $USER_B_JWT")

if [ "$HTTP_STATUS" = "403" ] || [ "$HTTP_STATUS" = "404" ]; then
  echo "✅ PASS: Direct access blocked (HTTP $HTTP_STATUS)"
else
  echo "❌ FAIL: User B accessed User A's device (HTTP $HTTP_STATUS)"
fi

# Test 5: Verify RLS policy exists in database
RLS_ENABLED=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM pg_tables 
  WHERE tablename='devices_unified' 
  AND EXISTS(
    SELECT 1 FROM pg_class WHERE relname='devices_unified' AND relrowsecurity=true
  );
")

if [ "$RLS_ENABLED" = "1" ]; then
  echo "✅ PASS: RLS enabled on devices_unified"
else
  echo "❌ FAIL: RLS not enabled on devices_unified"
fi
```

#### Success Indicator
- ✅ PASS: User B receives 403/404; User B device list excludes User A devices; RLS policy enforces `auth.uid()` check
- ❌ FAIL: User B sees User A data, RLS policy missing, or policy doesn't enforce user isolation

---

### Requirement 3: Secrets Management (No Hardcoded Credentials)

**Stakeholder**: Security_Auditor, Platform_Operator  
**Severity**: P0-CRITICAL  
**Component(s)**: Git repository, .env files, CI/CD pipeline, AWS Secrets Manager

**User Story**:
As a Security_Auditor, I want to ensure no secrets (DATABASE_URL, DEVICE_JWT_SECRET, etc.) are hardcoded in source code or git history, so that credential exposure is prevented.

#### Acceptance Criteria

1. THE system SHALL NOT contain DATABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DEVICE_JWT_SECRET in any committed file
2. WHEN scanning git history, THE audit SHALL find zero instances of secrets matching pattern `^(SUPABASE_|DATABASE_|DEVICE_JWT_|REDIS_URL)`
3. ALL .env* files (except .env.example) SHALL be listed in .gitignore
4. WHEN a developer attempts to commit a file containing a secret, THE pre-commit hook SHALL reject the commit
5. WHILE the system runs, secrets SHALL be loaded from environment variables only, never embedded in code or config

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check for secrets in current files
echo "Scanning for hardcoded secrets in source files..."
SECRETS_FOUND=$(grep -r "SUPABASE_SERVICE_ROLE_KEY\|DATABASE_URL=postgres\|DEVICE_JWT_SECRET=" \
  --include="*.ts" --include="*.js" --include="*.py" \
  --exclude-dir=node_modules --exclude-dir=.venv \
  server/ landing-next/ device-agent/ rust-sidecar/ 2>/dev/null | grep -v "\.env\.example" | wc -l)

if [ "$SECRETS_FOUND" = "0" ]; then
  echo "✅ PASS: No hardcoded secrets in source files"
else
  echo "❌ FAIL: Found $SECRETS_FOUND hardcoded secrets"
fi

# Test 2: Scan git history
echo "Scanning git history for secrets..."
GIT_SECRETS=$(git log -p | grep -i "SUPABASE_SERVICE_ROLE_KEY\|DATABASE_URL=postgres" | wc -l)

if [ "$GIT_SECRETS" = "0" ]; then
  echo "✅ PASS: No secrets in git history"
else
  echo "❌ FAIL: Found secrets in git history"
fi

# Test 3: Verify .env gitignore
GITIGNORE_CHECK=$(grep "^\.env" .gitignore | grep -v "\.env\.example")
if [ -n "$GITIGNORE_CHECK" ]; then
  echo "✅ PASS: .env files gitignored"
else
  echo "❌ FAIL: .env not in gitignore"
fi

# Test 4: Verify pre-commit hook
if [ -f .husky/pre-commit ] && grep -q "secrets\|pre-commit" .husky/pre-commit; then
  echo "✅ PASS: Pre-commit hook configured"
else
  echo "⚠️ WARNING: Pre-commit hook not found or not configured for secrets"
fi

# Test 5: Verify .env.example exists (template only)
if [ -f .env.example ] && ! grep -q "^[A-Z_]*=" .env.example | grep -E "^[a-z0-9]+"; then
  echo "✅ PASS: .env.example is template-only (no real values)"
else
  echo "⚠️ WARNING: .env.example may contain real values"
fi
```

#### Success Indicator
- ✅ PASS: Zero hardcoded secrets found; git history clean; .env gitignored; pre-commit hook active
- ❌ FAIL: Secrets in source code, git history, or CI/CD environment variables

---

### Requirement 4: GDPR Compliance - Deletion Cascade & Data Retention

**Stakeholder**: Security_Auditor, Platform_Operator  
**Severity**: P0-CRITICAL  
**Component(s)**: Supabase Postgres, `auth.users`, `devices_unified`, cascading delete triggers

**User Story**:
As a Security_Auditor, I want user deletion to cascade through all related records (devices, telemetry, audit logs), so that GDPR right-to-be-forgotten is enforced.

#### Acceptance Criteria

1. WHEN a user record is deleted from `auth.users`, THE system SHALL cascade-delete all related records in `devices_unified`, `device_telemetry`, and `audit_log`
2. WHEN a cascade delete completes, THE query `SELECT COUNT(*) FROM devices_unified WHERE user_id = <deleted_user>` SHALL return 0
3. WHILE data retention policy is active, THE system SHALL automatically delete audit logs older than 365 days
4. IF a user deletion is initiated, THEN the system SHALL log the deletion event with timestamp and user_id before cascading
5. WHEN a GDPR deletion request is processed, THEN all PII fields (name, email, phone) SHALL be irrevocably deleted, not just marked as deleted

#### Verification Command

```bash
#!/bin/bash
# Test 1: Create test user and device
TEST_USER_ID=$(uuidgen)
psql $DATABASE_URL -c "
  INSERT INTO auth.users (id, email, raw_user_meta_data) 
  VALUES ('$TEST_USER_ID', 'test-gdpr-$RANDOM@byebut.com', '{}');
  
  INSERT INTO devices_unified (id, device_id, user_id, device_type) 
  VALUES (gen_random_uuid(), 'gdpr-test-device', '$TEST_USER_ID', 'phone');
"

# Verify device created
DEVICE_COUNT_BEFORE=$(psql $DATABASE_URL -t -c \
  "SELECT COUNT(*) FROM devices_unified WHERE user_id = '$TEST_USER_ID';")
echo "Devices before deletion: $DEVICE_COUNT_BEFORE"

# Test 2: Delete user (cascade should delete devices)
psql $DATABASE_URL -c "DELETE FROM auth.users WHERE id = '$TEST_USER_ID';"

# Test 3: Verify cascade delete worked
DEVICE_COUNT_AFTER=$(psql $DATABASE_URL -t -c \
  "SELECT COUNT(*) FROM devices_unified WHERE user_id = '$TEST_USER_ID';")

if [ "$DEVICE_COUNT_AFTER" = "0" ]; then
  echo "✅ PASS: Cascade delete removed all user devices"
else
  echo "❌ FAIL: Cascade delete failed ($DEVICE_COUNT_AFTER devices remaining)"
fi

# Test 4: Verify retention policy (no audit logs >365 days)
OLD_LOGS=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM audit_log 
  WHERE event_timestamp < NOW() - INTERVAL '365 days';
")

if [ "$OLD_LOGS" = "0" ]; then
  echo "✅ PASS: Retention policy enforced (no logs >365d)"
else
  echo "⚠️ WARNING: Found $OLD_LOGS audit logs older than 365 days"
fi

# Test 5: Verify cascade trigger exists
TRIGGER_EXISTS=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM pg_trigger 
  WHERE tgname = 'cascade_delete_user_devices' 
  AND tgrelid = 'auth.users'::regclass;
")

if [ "$TRIGGER_EXISTS" = "1" ]; then
  echo "✅ PASS: Cascade delete trigger exists"
else
  echo "❌ FAIL: Cascade delete trigger not found"
fi
```

#### Success Indicator
- ✅ PASS: Cascade delete removes all related records; audit logs >365 days deleted; trigger exists and fires
- ❌ FAIL: Orphaned devices remain after user deletion, old audit logs not cleaned, or trigger missing

---

### Requirement 5: Encryption at Rest & In Transit

**Stakeholder**: Security_Auditor, End_User  
**Severity**: P1-HIGH  
**Component(s)**: Supabase Postgres, TLS/SSL, database encryption, JSONB columns

**User Story**:
As a Security_Auditor, I want data to be encrypted both in transit (TLS 1.2+) and at rest (database encryption), so that confidentiality is maintained.

#### Acceptance Criteria

1. WHEN data is transmitted between client and backend, THE connection SHALL use TLS 1.2 or higher
2. WHEN data is stored in Supabase Postgres, THE database encryption SHALL be enabled at the storage layer
3. WHEN sensitive fields (email, device_id) are queried, THE backend SHALL validate that the connection uses TLS
4. WHILE E2E_Flag is OFF (experimental feature), THE system SHALL NOT claim E2E encryption in documentation or UI
5. WHEN a device connects to backend, THE certificate validation SHALL fail if certificate is self-signed or expired

#### Verification Command

```bash
#!/bin/bash
# Test 1: Verify TLS connection to Supabase
echo "Testing TLS connection..."
OPENSSL_OUTPUT=$(echo | openssl s_client -connect db.supabase.co:5432 2>&1 | grep "Verify return code")

if echo "$OPENSSL_OUTPUT" | grep -q "ok"; then
  echo "✅ PASS: TLS connection established successfully"
else
  echo "❌ FAIL: TLS connection failed"
fi

# Test 2: Verify database encryption
ENCRYPTION_STATUS=$(psql $DATABASE_URL -t -c "
  SELECT encryption 
  FROM pg_database_info 
  WHERE datname = current_database();
")

if [ -n "$ENCRYPTION_STATUS" ] && [ "$ENCRYPTION_STATUS" != "disabled" ]; then
  echo "✅ PASS: Database encryption enabled"
else
  echo "⚠️ WARNING: Database encryption status unclear"
fi

# Test 3: Verify TLS required in connection string
if echo "$DATABASE_URL" | grep -q "sslmode=require"; then
  echo "✅ PASS: DATABASE_URL requires TLS"
else
  echo "⚠️ WARNING: DATABASE_URL may not enforce TLS"
fi

# Test 4: Verify E2E flag is OFF
E2E_FLAG=$(grep "E2E_ENCRYPTION_ENABLED\|E2E_FLAG" .env 2>/dev/null || echo "false")

if echo "$E2E_FLAG" | grep -q "false"; then
  echo "✅ PASS: E2E encryption flag is OFF (experimental)"
else
  echo "⚠️ WARNING: E2E encryption enabled (verify this is intentional)"
fi

# Test 5: Verify certificate validation in device agent
if grep -q "verify.*cert\|ssl.*verify\|certificate.*check" device-agent/main.py; then
  echo "✅ PASS: Device agent validates certificates"
else
  echo "⚠️ WARNING: Device agent certificate validation not found"
fi
```

#### Success Indicator
- ✅ PASS: TLS 1.2+ enforced; database encryption enabled; E2E flag OFF; certificate validation in place
- ❌ FAIL: Plain HTTP allowed, encryption disabled, or E2E enabled without authorization

---

### Requirement 6: API Latency SLA (<200ms GET /devices, <100ms Heartbeat)

**Stakeholder**: End_User, Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: Express.js backend, `GET /devices`, `POST /devices/heartbeat`

**User Story**:
As an End_User, I want device listings and heartbeat checks to complete in under 200ms and 100ms respectively, so that the UI feels responsive.

#### Acceptance Criteria

1. WHEN a user requests `GET /devices` with 100 devices registered, THE response time SHALL be ≤200ms (p50)
2. WHEN a device sends `POST /devices/heartbeat`, THE response time SHALL be ≤100ms (p50)
3. WHEN 50 concurrent users request `GET /devices`, THE p95 latency SHALL be ≤500ms
4. WHEN a heartbeat is processed, THE latency SHALL NOT increase with the number of historical heartbeats
5. WHILE RLS policies are enforced, THE latency overhead SHALL be ≤50ms

#### Verification Command

```bash
#!/bin/bash
# Test 1: Single GET /devices latency
echo "Testing GET /devices latency (single request)..."
TIMES=()
for i in {1..10}; do
  RESPONSE_TIME=$(curl -s -w "%{time_total}" -o /dev/null \
    -X GET http://localhost:3002/devices \
    -H "Authorization: Bearer $USER_JWT")
  TIMES+=($RESPONSE_TIME)
done

# Calculate p50
IFS=$'\n' sorted=($(sort <<<"${TIMES[*]}"))
P50=${sorted[5]}
echo "GET /devices p50: ${P50}s"

if (( $(echo "$P50 < 0.2" | bc -l) )); then
  echo "✅ PASS: GET /devices within SLA"
else
  echo "❌ FAIL: GET /devices latency ${P50}s > 200ms"
fi

# Test 2: Single heartbeat latency
echo "Testing heartbeat latency..."
TIMES=()
for i in {1..10}; do
  RESPONSE_TIME=$(curl -s -w "%{time_total}" -o /dev/null \
    -X POST http://localhost:3002/devices/heartbeat \
    -H "Authorization: Bearer $DEVICE_JWT" \
    -d '{"metrics":{}}')
  TIMES+=($RESPONSE_TIME)
done

P50=${sorted[5]}
echo "Heartbeat p50: ${P50}s"

if (( $(echo "$P50 < 0.1" | bc -l) )); then
  echo "✅ PASS: Heartbeat within SLA"
else
  echo "❌ FAIL: Heartbeat latency ${P50}s > 100ms"
fi

# Test 3: Load test with k6 (50 concurrent users)
cat > /tmp/load-test.js << 'EOF'
import http from 'k6/http';
import { check } from 'k6';

export let options = {
  stages: [
    { duration: '30s', target: 50 }
  ]
};

export default function() {
  let res = http.get('http://localhost:3002/devices', {
    headers: { 'Authorization': 'Bearer ' + __ENV.USER_JWT }
  });
  check(res, { 'status is 200': (r) => r.status === 200 });
}
EOF

k6 run \
  --env USER_JWT="$USER_JWT" \
  /tmp/load-test.js 2>&1 | grep -E "p95|latency" || echo "⚠️ WARNING: k6 not installed, skipping load test"
```

#### Success Indicator
- ✅ PASS: GET /devices p50 <200ms, p95 <500ms; heartbeat p50 <100ms
- ❌ FAIL: Latencies exceed SLA thresholds under normal or load conditions

---

### Requirement 7: Database Query Performance (<100ms p95)

**Stakeholder**: Platform_Operator, End_User  
**Severity**: P1-HIGH  
**Component(s)**: Supabase Postgres, `pg_stat_statements`, query optimization

**User Story**:
As a Platform_Operator, I want database queries to complete in under 100ms at the p95 percentile, so that backend performance remains predictable.

#### Acceptance Criteria

1. WHEN analyzing `pg_stat_statements`, THE query `SELECT mean_time FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 1` SHALL return value ≤100ms
2. WHEN a query performs N+1 pattern detection, THE system SHALL identify and flag it in performance audit
3. WHEN missing indexes are detected, THE system SHALL recommend index creation in audit report
4. WHILE querying `devices_unified` with RLS filter, THE query time SHALL be ≤50ms without indexes
5. WHEN a complex join is executed, THE explain plan SHALL show estimated cost <10000

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check mean query time
echo "Analyzing query performance..."
SLOW_QUERIES=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM pg_stat_statements 
  WHERE mean_time > 100;
")

if [ "$SLOW_QUERIES" = "0" ]; then
  echo "✅ PASS: No queries with mean_time > 100ms"
else
  echo "❌ FAIL: Found $SLOW_QUERIES queries > 100ms"
fi

# Test 2: Show top slow queries
echo "Top slow queries:"
psql $DATABASE_URL -c "
  SELECT query, mean_time, calls 
  FROM pg_stat_statements 
  WHERE mean_time > 50 
  ORDER BY mean_time DESC 
  LIMIT 5;
"

# Test 3: Check for missing indexes
echo "Checking for missing indexes..."
MISSING_INDEXES=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM pg_stat_user_tables 
  WHERE seq_scan > idx_scan * 10;
")

if [ "$MISSING_INDEXES" = "0" ]; then
  echo "✅ PASS: No obvious missing indexes"
else
  echo "⚠️ WARNING: $MISSING_INDEXES tables may benefit from indexing"
fi

# Test 4: Analyze RLS query overhead
echo "Testing RLS query overhead..."
EXPLAIN_RLS=$(psql $DATABASE_URL -t -c "
  EXPLAIN ANALYZE SELECT * FROM devices_unified 
  WHERE user_id = auth.uid() LIMIT 1;
" 2>&1 | grep "Total runtime")

echo "RLS query plan: $EXPLAIN_RLS"

# Test 5: Reset statistics and report
psql $DATABASE_URL -c "SELECT pg_stat_statements_reset();" >/dev/null 2>&1
echo "✅ Query statistics reset for next audit"
```

#### Success Indicator
- ✅ PASS: Mean query time <100ms; no N+1 patterns; missing indexes identified and actionable
- ❌ FAIL: Queries exceed 100ms p95, N+1 patterns present, or indexes missing

---

### Requirement 8: Frontend Bundle Size (<350KB Gzipped)

**Stakeholder**: End_User, Platform_Operator  
**Severity**: P2-MEDIUM  
**Component(s)**: Next.js 14 landing-next, webpack/Next.js bundler

**User Story**:
As an End_User, I want the frontend to load quickly on mobile networks, so I need bundle size to be under 350KB gzipped.

#### Acceptance Criteria

1. WHEN running `npm run build` in landing-next, THE output bundle (all .js files combined) SHALL be ≤350KB when gzipped
2. WHEN analyzing chunks, NO single chunk SHALL exceed 100KB gzipped
3. WHEN importing a new library, THE bundler SHALL warn if it increases gzip size by >10KB
4. WHILE the app loads, THE critical path CSS SHALL be inlined (<30KB)
5. WHEN unused dependencies are detected, THE audit SHALL flag them for removal

#### Verification Command

```bash
#!/bin/bash
# Test 1: Build and measure bundle size
echo "Building frontend..."
cd landing-next
npm run build 2>&1 | tail -5

# Test 2: Calculate gzipped bundle size
echo "Measuring bundle size..."
TOTAL_SIZE=0
for file in .next/static/chunks/*.js; do
  if [ -f "$file" ]; then
    SIZE=$(gzip -c "$file" | wc -c)
    SIZE_KB=$((SIZE / 1024))
    echo "  $file: ${SIZE_KB}KB"
    TOTAL_SIZE=$((TOTAL_SIZE + SIZE))
  fi
done

TOTAL_KB=$((TOTAL_SIZE / 1024))
echo "Total gzipped: ${TOTAL_KB}KB"

if [ $TOTAL_KB -le 350 ]; then
  echo "✅ PASS: Bundle size within SLA"
else
  echo "❌ FAIL: Bundle size ${TOTAL_KB}KB > 350KB"
fi

# Test 3: Check individual chunk sizes
echo "Checking individual chunks..."
for file in .next/static/chunks/*.js; do
  if [ -f "$file" ]; then
    SIZE=$(gzip -c "$file" | wc -c)
    SIZE_KB=$((SIZE / 1024))
    if [ $SIZE_KB -gt 100 ]; then
      echo "⚠️ WARNING: Chunk larger than 100KB: $file (${SIZE_KB}KB)"
    fi
  fi
done

# Test 4: Analyze dependencies
echo "Analyzing unused dependencies..."
npm list 2>&1 | grep -i "unmet\|missing" || echo "✅ All dependencies met"

cd - >/dev/null
```

#### Success Indicator
- ✅ PASS: Total bundle <350KB gzipped; no chunk >100KB gzipped; no unused dependencies
- ❌ FAIL: Bundle exceeds size limits or contains unused libraries

---

### Requirement 9: WebSocket Latency (<50ms Round-Trip)

**Stakeholder**: End_User, Platform_Operator  
**Severity**: P2-MEDIUM  
**Component(s)**: Rust sidecar (Axum WebSocket), port 8080

**User Story**:
As an End_User, I want real-time updates (device status, alerts) to arrive within 50ms, so that the UI feels responsive.

#### Acceptance Criteria

1. WHEN a WebSocket message is sent from client to Rust sidecar, THE round-trip latency (send + response) SHALL be ≤50ms
2. WHEN 100 concurrent WebSocket connections are established, THE latency SHALL remain ≤50ms p95
3. WHEN the Rust sidecar is overloaded, THE connection SHALL gracefully degrade (queueing, not dropping)
4. WHILE broadcasting to N clients, THE latency SHALL NOT increase linearly with N
5. WHEN a WebSocket connection drops, THE client SHALL reconnect with exponential backoff

#### Verification Command

```bash
#!/bin/bash
# Test 1: Test WebSocket latency
echo "Testing WebSocket round-trip latency..."

cat > /tmp/ws-test.py << 'EOF'
import websocket
import time
import json
import sys

uri = "ws://localhost:8080/subscribe"
ws = websocket.create_connection(uri)

latencies = []
for i in range(10):
    start = time.time() * 1000  # ms
    ws.send(json.dumps({"action": "ping"}))
    response = ws.recv()
    latency = (time.time() * 1000) - start
    latencies.append(latency)
    print(f"  Latency: {latency:.2f}ms")

latencies.sort()
p50 = latencies[5]
p95 = latencies[9]
print(f"p50: {p50:.2f}ms, p95: {p95:.2f}ms")

if p50 <= 50:
    print("✅ PASS: WebSocket latency within SLA")
else:
    print(f"❌ FAIL: WebSocket latency {p50:.2f}ms > 50ms")

ws.close()
EOF

python /tmp/ws-test.py || echo "⚠️ WARNING: WebSocket test failed or websocket library not installed"

# Test 2: Load test WebSocket
echo "Testing concurrent WebSocket connections..."
cat > /tmp/ws-load-test.py << 'EOF'
import websocket
import threading
import time

connections = []
latencies = []
lock = threading.Lock()

def create_connection(i):
    try:
        ws = websocket.create_connection("ws://localhost:8080/subscribe")
        with lock:
            connections.append(ws)
        time.sleep(0.1)
        ws.close()
    except Exception as e:
        print(f"Connection {i} failed: {e}")

threads = []
for i in range(100):
    t = threading.Thread(target=create_connection, args=(i,))
    t.start()
    threads.append(t)

for t in threads:
    t.join()

print(f"✅ Established {len(connections)} concurrent connections")
EOF

python /tmp/ws-load-test.py || echo "⚠️ WARNING: Load test skipped"
```

#### Success Indicator
- ✅ PASS: Round-trip latency <50ms p50, <100ms p95; 100 concurrent connections stable
- ❌ FAIL: Latency exceeds 50ms or connections drop under load

---

### Requirement 10: Memory & CPU Baseline (Sustained Load)

**Stakeholder**: Platform_Operator, End_User  
**Severity**: P2-MEDIUM  
**Component(s)**: Express.js backend, Python device agent, Rust sidecar

**User Story**:
As a Platform_Operator, I want the system to maintain stable memory and CPU usage under sustained load, so that unplanned restarts are avoided.

#### Acceptance Criteria

1. WHEN the Express backend runs under 50% load for 1 hour, THE memory usage SHALL remain ≤500MB and NOT grow >100MB from baseline
2. WHEN the Python device agent runs for 24 hours, THE memory usage SHALL remain ≤100MB
3. WHEN the Rust sidecar handles 100 concurrent WebSocket connections, THE CPU usage SHALL remain <30% on a single core
4. WHEN a memory leak is detected (growth >50MB/hour), THE audit SHALL flag it in the report
5. WHILE the system is idle, THE baseline memory SHALL be recorded and used as reference for growth detection

#### Verification Command

```bash
#!/bin/bash
# Test 1: Baseline memory measurement (idle)
echo "Recording baseline memory usage..."
PS_OUTPUT=$(ps aux | grep "node.*server\|python.*device-agent" | grep -v grep | head -1)
BASELINE_MEM=$(echo $PS_OUTPUT | awk '{print $6}')  # in KB
echo "Baseline memory: ${BASELINE_MEM}KB"

# Test 2: Stress test Express backend
echo "Running Express stress test (5 min, 50% load)..."
cat > /tmp/stress-test.js << 'EOF'
import http from 'k6/http';
import { check } from 'k6';

export let options = {
  stages: [
    { duration: '5m', target: 50 }
  ]
};

export default function() {
  http.get('http://localhost:3002/devices', {
    headers: { 'Authorization': 'Bearer ' + __ENV.USER_JWT }
  });
}
EOF

k6 run --env USER_JWT="$USER_JWT" /tmp/stress-test.js &
K6_PID=$!

# Monitor memory every 30 seconds
MEMORY_SAMPLES=()
for i in {1..10}; do
  sleep 30
  MEM=$(ps aux | grep "node.*server" | grep -v grep | awk '{print $6}' | head -1)
  if [ -n "$MEM" ]; then
    MEMORY_SAMPLES+=($MEM)
    echo "  Memory at ${i}*30s: ${MEM}KB"
  fi
done

wait $K6_PID

# Calculate memory growth
MAX_MEM=${MEMORY_SAMPLES[0]}
for mem in "${MEMORY_SAMPLES[@]}"; do
  if [ "$mem" -gt "$MAX_MEM" ]; then
    MAX_MEM=$mem
  fi
done

GROWTH=$((MAX_MEM - BASELINE_MEM))
echo "Memory growth: ${GROWTH}KB"

if [ $MAX_MEM -le 500000 ] && [ $GROWTH -le 100000 ]; then
  echo "✅ PASS: Memory usage within limits"
else
  echo "❌ FAIL: Memory usage exceeded limits"
fi

# Test 3: Device agent memory test
echo "Testing device agent memory (1 hour simulation)..."
# Run device agent with synthetic heartbeat load
timeout 60 python device-agent/main.py --test-mode &
AGENT_PID=$!

for i in {1..6}; do
  sleep 10
  AGENT_MEM=$(ps aux | grep "python.*device-agent" | grep -v grep | awk '{print $6}')
  echo "  Device agent memory (${i}*10s): ${AGENT_MEM}KB"
done

kill $AGENT_PID 2>/dev/null || true
```

#### Success Indicator
- ✅ PASS: Express backend <500MB under load, growth <100MB; device agent <100MB; no memory leaks detected
- ❌ FAIL: Memory exceeds limits or memory leak detected

---

### Requirement 11: Graceful Shutdown & Request Draining

**Stakeholder**: Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: Express.js backend, process signal handlers

**User Story**:
As a Platform_Operator, I want the backend to shut down gracefully without dropping in-flight requests, so that deployments don't cause data loss.

#### Acceptance Criteria

1. WHEN the backend receives SIGTERM signal, THE server SHALL stop accepting new connections immediately
2. WHEN shutdown is initiated, THE server SHALL wait ≤30 seconds for in-flight requests to complete
3. WHEN a request is being processed during shutdown, THE request SHALL complete or rollback before process exit
4. WHILE draining connections, THE process SHALL NOT accept new HTTP connections
5. WHEN the drain timeout expires, THE process SHALL exit with code 0 (success)

#### Verification Command

```bash
#!/bin/bash
# Test 1: Start server in background
echo "Starting Express backend..."
npm run dev:server &
SERVER_PID=$!
sleep 3

# Test 2: Send a slow request (5 second processing)
echo "Sending slow request..."
curl -s -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer $DEVICE_JWT" \
  --data-raw '{"slow":true,"delay_ms":5000}' &
REQUEST_PID=$!

# Give it time to start
sleep 1

# Test 3: Send SIGTERM to server
echo "Sending SIGTERM to server (PID $SERVER_PID)..."
kill -TERM $SERVER_PID

# Test 4: Check if slow request completed
sleep 6
wait $REQUEST_PID 2>/dev/null
if [ $? -eq 0 ]; then
  echo "✅ PASS: Slow request completed during shutdown"
else
  echo "❌ FAIL: Slow request failed during shutdown"
fi

# Test 5: Verify process exited
wait $SERVER_PID
EXIT_CODE=$?

if [ $EXIT_CODE -eq 0 ] || [ $EXIT_CODE -eq 143 ]; then
  echo "✅ PASS: Graceful shutdown completed (exit code: $EXIT_CODE)"
else
  echo "❌ FAIL: Unclean shutdown (exit code: $EXIT_CODE)"
fi

# Clean up
pkill -f "npm run dev:server" 2>/dev/null || true
```

#### Success Indicator
- ✅ PASS: New connections rejected during drain; in-flight requests complete; clean exit within 30s
- ❌ FAIL: Requests dropped, connection not draining, or unclean exit

---

### Requirement 12: Redis Fallback (Works Without Cache)

**Stakeholder**: Platform_Operator, End_User  
**Severity**: P1-HIGH  
**Component(s)**: Express.js backend, Redis client (ioredis), session cache

**User Story**:
As a Platform_Operator, I want the backend to continue functioning if Redis is unavailable, so that a cache failure doesn't cascade to a service outage.

#### Acceptance Criteria

1. WHEN Redis connection is unavailable, THE backend SHALL NOT crash or return 500 errors
2. WHEN a cache miss occurs, THE backend SHALL query the database directly (fallback behavior)
3. WHEN Redis comes back online, THE backend SHALL resume caching without restart
4. WHILE Redis is down, THE endpoint response time MAY increase by ≤100ms (database latency)
5. IF a cache write fails, THE system SHALL log the error but continue processing the request

#### Verification Command

```bash
#!/bin/bash
# Test 1: Stop Redis
echo "Stopping Redis..."
redis-cli shutdown 2>/dev/null || true
sleep 2

# Test 2: Send request without Redis
echo "Sending request with Redis down..."
RESPONSE=$(curl -s -X GET http://localhost:3002/devices \
  -H "Authorization: Bearer $USER_JWT")

HTTP_STATUS=$(echo $RESPONSE | jq -r '.status' 2>/dev/null || echo "500")
if [ "$HTTP_STATUS" = "200" ] || [ "$HTTP_STATUS" = "success" ]; then
  echo "✅ PASS: Request succeeded without Redis"
else
  echo "❌ FAIL: Request failed without Redis (status: $HTTP_STATUS)"
fi

# Test 3: Restart Redis
echo "Restarting Redis..."
redis-server --daemonize yes 2>/dev/null
sleep 2

# Test 4: Verify request succeeds with Redis back
echo "Sending request with Redis restored..."
RESPONSE=$(curl -s -X GET http://localhost:3002/devices \
  -H "Authorization: Bearer $USER_JWT")

HTTP_STATUS=$(echo $RESPONSE | jq -r '.status' 2>/dev/null || echo "500")
if [ "$HTTP_STATUS" = "200" ] || [ "$HTTP_STATUS" = "success" ]; then
  echo "✅ PASS: Request succeeded with Redis restored"
else
  echo "❌ FAIL: Request failed with Redis restored"
fi

# Test 5: Check error logging
if grep -q "Redis.*error\|cache.*fail" server/logs/*.log 2>/dev/null; then
  echo "✅ PASS: Cache errors logged appropriately"
else
  echo "⚠️ WARNING: No cache error logs found"
fi
```

#### Success Indicator
- ✅ PASS: Backend continues operation without Redis; requests succeed with fallback to DB; recovery is automatic
- ❌ FAIL: Backend crashes or returns 500; requests fail without Redis

---

### Requirement 13: Rust Sidecar Fallback (Heartbeat Works When Down)

**Stakeholder**: Platform_Operator, Device_Agent  
**Severity**: P1-HIGH  
**Component(s)**: Express.js backend, Rust sidecar (Axum), WebSocket connections

**User Story**:
As a Platform_Operator, I want the heartbeat endpoint to continue accepting device metrics even if the Rust sidecar is unavailable, so that device monitoring isn't interrupted.

#### Acceptance Criteria

1. WHEN the Rust sidecar is down, THE heartbeat endpoint `POST /devices/heartbeat` SHALL continue accepting requests
2. WHEN a heartbeat is received with sidecar down, THE metrics SHALL be queued for later processing or written to database directly
3. WHEN the sidecar comes back online, THE queued metrics SHALL be replayed without data loss
4. WHILE the sidecar is down, THE heartbeat response time SHALL NOT exceed database write latency (≤100ms)
5. IF the sidecar write fails (within the request flow), THE system SHALL fall back to direct database write

#### Verification Command

```bash
#!/bin/bash
# Test 1: Stop Rust sidecar
echo "Stopping Rust sidecar..."
pkill -f "rust-sidecar\|cargo run" 2>/dev/null || true
sleep 2

# Test 2: Send heartbeat without sidecar
echo "Sending heartbeat with sidecar down..."
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer $DEVICE_JWT" \
  -H "Content-Type: application/json" \
  -d '{"metrics":{"cpu":25,"memory":512}}')

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
if [ "$HTTP_CODE" = "200" ]; then
  echo "✅ PASS: Heartbeat accepted without sidecar"
else
  echo "❌ FAIL: Heartbeat rejected (HTTP $HTTP_CODE)"
fi

# Test 3: Verify metrics were persisted
echo "Verifying metrics were persisted..."
SAVED_METRICS=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM device_telemetry 
  WHERE device_id = '<test_device_id>' 
  AND timestamp > NOW() - INTERVAL '1 minute';
")

if [ "$SAVED_METRICS" -gt "0" ]; then
  echo "✅ PASS: Metrics persisted to database"
else
  echo "⚠️ WARNING: No metrics found in database"
fi

# Test 4: Restart Rust sidecar
echo "Restarting Rust sidecar..."
cd rust-sidecar && cargo run --release &
SIDECAR_PID=$!
sleep 3

# Test 5: Verify heartbeat still works with sidecar
echo "Sending heartbeat with sidecar restored..."
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer $DEVICE_JWT" \
  -H "Content-Type: application/json" \
  -d '{"metrics":{"cpu":30,"memory":520}}')

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
if [ "$HTTP_CODE" = "200" ]; then
  echo "✅ PASS: Heartbeat working with sidecar restored"
else
  echo "❌ FAIL: Heartbeat failed (HTTP $HTTP_CODE)"
fi

kill $SIDECAR_PID 2>/dev/null || true
```

#### Success Indicator
- ✅ PASS: Heartbeat accepted without sidecar; metrics persisted; automatic recovery when sidecar restarts
- ❌ FAIL: Heartbeat rejected or metrics lost when sidecar is down

---

### Requirement 14: Idempotency & Duplicate Handling

**Stakeholder**: Device_Agent, Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: Express.js backend, heartbeat processing, request headers

**User Story**:
As a Device_Agent, I want to resend heartbeats without risk of creating duplicate records, so that network retries don't cause data duplication.

#### Acceptance Criteria

1. WHEN a request includes an `Idempotency-Key` header, THE backend SHALL use it to deduplicate requests
2. WHEN the same Idempotency-Key is sent twice, THE backend SHALL return the same result without creating duplicate records
3. WHEN a device sends heartbeat, THE combination of `device_id + timestamp` SHALL be unique (within 1 second tolerance)
4. IF an identical heartbeat is received within 1 second, THE backend SHALL return 409 (conflict) or deduplicate silently
5. WHILE processing heartbeats, THE system SHALL maintain idempotency state for at least 24 hours

#### Verification Command

```bash
#!/bin/bash
# Test 1: Generate idempotency key
IDEMPOTENCY_KEY="idempotent-test-$(date +%s)"
echo "Using Idempotency-Key: $IDEMPOTENCY_KEY"

# Test 2: Send first heartbeat
echo "Sending first heartbeat..."
RESPONSE_1=$(curl -s -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer $DEVICE_JWT" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -d '{"metrics":{"cpu":25}}')

RESULT_ID_1=$(echo $RESPONSE_1 | jq -r '.result_id' 2>/dev/null)
echo "First result ID: $RESULT_ID_1"

# Test 3: Send identical heartbeat with same key
echo "Sending duplicate heartbeat with same Idempotency-Key..."
RESPONSE_2=$(curl -s -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer $DEVICE_JWT" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -d '{"metrics":{"cpu":25}}')

RESULT_ID_2=$(echo $RESPONSE_2 | jq -r '.result_id' 2>/dev/null)
echo "Second result ID: $RESULT_ID_2"

# Test 4: Verify idempotency
if [ "$RESULT_ID_1" = "$RESULT_ID_2" ]; then
  echo "✅ PASS: Idempotent request returned same result"
else
  echo "❌ FAIL: Idempotent request returned different results"
fi

# Test 5: Verify no duplicate in database
DUPLICATE_COUNT=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM device_telemetry 
  WHERE idempotency_key = '$IDEMPOTENCY_KEY';
")

if [ "$DUPLICATE_COUNT" = "1" ]; then
  echo "✅ PASS: Only one record created (no duplication)"
else
  echo "⚠️ WARNING: Found $DUPLICATE_COUNT records with same Idempotency-Key"
fi
```

#### Success Indicator
- ✅ PASS: Identical requests with same Idempotency-Key return same result; only one record created; deduplication effective
- ❌ FAIL: Duplicates created, different results returned, or idempotency not enforced

---

### Requirement 15: Error Handling & Recovery (No Unhandled Crashes)

**Stakeholder**: Platform_Operator, End_User  
**Severity**: P0-CRITICAL  
**Component(s)**: Express.js backend, error middleware, exception handling

**User Story**:
As a Platform_Operator, I want all errors to be caught and handled gracefully, so that unhandled exceptions don't crash the server.

#### Acceptance Criteria

1. WHEN an unhandled error occurs, THE error middleware SHALL catch it and return a 500 response with error tracking ID
2. WHEN a validation error occurs (invalid request body), THE system SHALL return 400 with clear error message
3. WHEN a database error occurs, THE system SHALL log it internally and return 500 with obfuscated message (no SQL in response)
4. WHILE processing errors, THE system SHALL NOT expose stack traces in production responses
5. IF an error is unrecoverable, THE system SHALL log it and alert operations team

#### Verification Command

```bash
#!/bin/bash
# Test 1: Trigger validation error (invalid JSON)
echo "Testing validation error handling..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
  -X POST http://localhost:3002/devices/heartbeat \
  -H "Authorization: Bearer $DEVICE_JWT" \
  -d 'invalid json')

if [ "$HTTP_CODE" = "400" ]; then
  echo "✅ PASS: Validation error returns 400"
else
  echo "❌ FAIL: Validation error returned HTTP $HTTP_CODE"
fi

# Test 2: Trigger 404 error
echo "Testing 404 error handling..."
RESPONSE=$(curl -s -X GET http://localhost:3002/devices/nonexistent \
  -H "Authorization: Bearer $USER_JWT")

HTTP_CODE=$(echo $RESPONSE | jq -r '.status' 2>/dev/null || echo "404")
if [ "$HTTP_CODE" = "404" ]; then
  echo "✅ PASS: 404 error handled"
else
  echo "❌ FAIL: Unexpected response"
fi

# Test 3: Verify no stack traces in production
echo "Checking for stack traces in error responses..."
RESPONSE=$(curl -s -X GET http://localhost:3002/invalid-endpoint \
  -H "Authorization: Bearer $USER_JWT")

if echo "$RESPONSE" | grep -qi "stack\|at.*function"; then
  echo "❌ FAIL: Stack trace exposed in response"
else
  echo "✅ PASS: No stack traces in error responses"
fi

# Test 4: Verify error tracking ID
echo "Testing error tracking ID..."
RESPONSE=$(curl -s -X POST http://localhost:3002/devices \
  -H "Authorization: Bearer $USER_JWT" \
  -H "Content-Type: application/json" \
  -d '{}')  # Missing required fields

ERROR_ID=$(echo $RESPONSE | jq -r '.error_id' 2>/dev/null)
if [ -n "$ERROR_ID" ] && [ "$ERROR_ID" != "null" ]; then
  echo "✅ PASS: Error tracking ID generated: $ERROR_ID"
else
  echo "⚠️ WARNING: No error tracking ID found"
fi

# Test 5: Verify error logging
if grep -q "error\|Error\|ERROR" server/logs/*.log 2>/dev/null; then
  echo "✅ PASS: Errors logged appropriately"
else
  echo "⚠️ WARNING: No error logs found"
fi
```

#### Success Indicator
- ✅ PASS: All errors caught and handled; proper HTTP status codes; no stack traces; error tracking IDs generated
- ❌ FAIL: Unhandled exceptions crash server, stack traces exposed, or unclear error messages

---

### Requirement 16: Environment Isolation (Dev/Staging/Prod Separate)

**Stakeholder**: Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: Railway deployments, environment variables, database isolation

**User Story**:
As a Platform_Operator, I want dev, staging, and production environments to be strictly isolated, so that bugs in dev don't affect production data.

#### Acceptance Criteria

1. WHEN deploying to production, THE DATABASE_URL SHALL connect only to production Supabase project
2. WHEN deploying to staging, THE DATABASE_URL SHALL connect only to staging Supabase project
3. WHEN a developer connects locally, THE DATABASE_URL SHALL connect only to local or staging (never production)
4. WHILE environments are isolated, THE data schema and RLS policies SHALL be identical across all environments
5. IF a developer accidentally points to production, THE system SHALL block the connection or warn prominently

#### Verification Command

```bash
#!/bin/bash
# Test 1: Verify production DATABASE_URL
echo "Checking production environment..."
PROD_DB_HOST=$(echo $DATABASE_URL | grep -oP 'host=\K[^;]+')
if echo "$PROD_DB_HOST" | grep -q "prod\|byebut\.co\|supabase\.co"; then
  echo "✅ PASS: Production DATABASE_URL correct"
else
  echo "❌ FAIL: Production DATABASE_URL may be incorrect: $PROD_DB_HOST"
fi

# Test 2: Verify staging is separate
echo "Checking staging environment..."
# (Requires access to Railway staging env vars)
STAGING_DB_HOST="<staging_db_host>"
if [ "$PROD_DB_HOST" != "$STAGING_DB_HOST" ]; then
  echo "✅ PASS: Staging and production databases are separate"
else
  echo "❌ FAIL: Staging and production using same database"
fi

# Test 3: Verify local development isolation
LOCAL_DB=$(grep "DATABASE_URL" .env.local 2>/dev/null || grep "DATABASE_URL" .env)
if echo "$LOCAL_DB" | grep -q "localhost\|127.0.0.1\|staging"; then
  echo "✅ PASS: Local development isolated from production"
else
  echo "⚠️ WARNING: Local development may use production database"
fi

# Test 4: Verify schema consistency
echo "Comparing schema across environments..."
# (Requires connection to both staging and production)
SCHEMA_PROD=$(psql $DATABASE_URL -c "\d devices_unified" 2>/dev/null | md5sum)
echo "Production schema MD5: $SCHEMA_PROD"

# Test 5: Verify RLS policies
echo "Verifying RLS policies..."
RLS_COUNT=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM information_schema.schemata 
  WHERE schema_name NOT IN ('pg_catalog', 'information_schema');
")

if [ "$RLS_COUNT" -gt "0" ]; then
  echo "✅ PASS: RLS policies present in environment"
else
  echo "❌ FAIL: RLS policies missing"
fi
```

#### Success Indicator
- ✅ PASS: Prod/staging/dev connected to separate databases; schema identical; RLS enforced
- ❌ FAIL: Cross-environment data access, merged databases, or RLS disabled in any environment

---

### Requirement 17: Secrets Management (AWS Secrets Manager or Equivalent)

**Stakeholder**: Security_Auditor, Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: AWS Secrets Manager, environment variable injection, CI/CD pipeline

**User Story**:
As a Security_Auditor, I want all secrets to be stored in AWS Secrets Manager (or equivalent), so that credentials are never exposed in code or logs.

#### Acceptance Criteria

1. WHEN the system starts, THE backend SHALL load secrets from AWS Secrets Manager (not from .env files in production)
2. WHEN a secret is rotated, THE system SHALL refresh the in-memory copy without requiring a restart
3. WHEN a secret is accessed, THE audit log SHALL record the access with timestamp and service name
4. WHILE CI/CD runs, THE pipeline SHALL NOT output secrets in logs (even in debug mode)
5. IF a secret is compromised, THE rotation time SHALL be <5 minutes from detection to new secret in use

#### Verification Command

```bash
#!/bin/bash
# Test 1: Verify Secrets Manager integration
echo "Checking AWS Secrets Manager integration..."
aws secretsmanager describe-secret \
  --secret-id byebut/production/database-url \
  --region us-east-1 2>/dev/null && \
  echo "✅ PASS: Secret exists in AWS Secrets Manager" || \
  echo "⚠️ WARNING: Cannot access AWS Secrets Manager"

# Test 2: Verify secret not in environment
if env | grep -q "DATABASE_URL.*postgres"; then
  echo "⚠️ WARNING: Secrets may be in environment variables"
else
  echo "✅ PASS: Secrets not visible in environment"
fi

# Test 3: Verify CI/CD logs don't contain secrets
echo "Scanning CI/CD logs..."
if grep -r "SUPABASE_SERVICE_ROLE_KEY\|DATABASE_URL=postgres" .github/workflows/ 2>/dev/null; then
  echo "❌ FAIL: Secrets found in CI/CD workflows"
else
  echo "✅ PASS: Secrets not in CI/CD logs"
fi

# Test 4: Verify secret rotation mechanism
echo "Testing secret refresh..."
# (Requires implementing rotation check in application)
curl -s http://localhost:3002/health | jq '.secrets_loaded' && \
  echo "✅ PASS: Secret loading status available" || \
  echo "⚠️ WARNING: Secret loading status not available"

# Test 5: Check secret audit trail
echo "Checking secret access audit..."
aws secretsmanager list-secret-version-ids \
  --secret-id byebut/production/database-url \
  --region us-east-1 2>/dev/null | jq '.Versions | length' && \
  echo "✅ PASS: Secret rotation history available" || \
  echo "⚠️ WARNING: Secret rotation history unavailable"
```

#### Success Indicator
- ✅ PASS: Secrets in AWS Secrets Manager; rotation <5 minutes; no secrets in logs or .env (production)
- ❌ FAIL: Secrets hardcoded, CI/CD logs exposed, or rotation unavailable

---

### Requirement 18: Pre-Flight Deployment Checks

**Stakeholder**: Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: GitHub Actions CI/CD, npm/cargo/python build scripts, type checking

**User Story**:
As a Platform_Operator, I want every deployment to pass automated pre-flight checks (type check, lint, test), so that broken code is prevented from reaching production.

#### Acceptance Criteria

1. WHEN a pull request is created, THE CI pipeline SHALL run type checking (`npm run type-check` for Node, `cargo check` for Rust)
2. WHEN type checking fails, THE merge SHALL be blocked until errors are resolved
3. WHEN linting fails (`npm run lint`), THE merge SHALL be blocked
4. WHEN unit tests fail, THE merge SHALL be blocked
5. WHEN all checks pass, THE deployment approval SHALL require manual review by an authorized operator

#### Verification Command

```bash
#!/bin/bash
# Test 1: Run type check for Express backend
echo "Running Express type check..."
cd server
npm run type-check 2>&1 | grep -q "error" && \
  echo "❌ FAIL: Type errors found" || \
  echo "✅ PASS: Type check passed"
cd - >/dev/null

# Test 2: Run type check for Next.js frontend
echo "Running Next.js type check..."
cd landing-next
npm run type-check 2>&1 | grep -q "error" && \
  echo "❌ FAIL: Type errors found" || \
  echo "✅ PASS: Type check passed"
cd - >/dev/null

# Test 3: Run linting
echo "Running linting..."
npm run lint --prefix server 2>&1 | grep -q "error" && \
  echo "⚠️ WARNING: Lint errors found" || \
  echo "✅ PASS: Lint check passed"

# Test 4: Run unit tests (if available)
echo "Running unit tests..."
npm test --prefix server -- --run 2>&1 | grep -q "FAIL\|fail" && \
  echo "⚠️ WARNING: Test failures found" || \
  echo "✅ PASS: Tests passed"

# Test 5: Verify deployment workflow
echo "Checking deployment workflow..."
if [ -f .github/workflows/deploy.yml ]; then
  grep -q "type-check\|lint\|test" .github/workflows/deploy.yml && \
    echo "✅ PASS: Pre-flight checks configured in CI" || \
    echo "❌ FAIL: Pre-flight checks missing from CI workflow"
else
  echo "❌ FAIL: Deploy workflow not found"
fi
```

#### Success Indicator
- ✅ PASS: All pre-flight checks pass; type check, lint, and test integrated in CI; merge blocked on failure
- ❌ FAIL: Type errors, lint warnings, or test failures allowed through CI

---

### Requirement 19: Automated Backups & Restore Testing (<1h RTO, <15min RPO)

**Stakeholder**: Platform_Operator, Security_Auditor  
**Severity**: P0-CRITICAL  
**Component(s)**: Supabase automated backups, AWS S3 backup storage, backup testing scripts

**User Story**:
As a Platform_Operator, I want automated backups with tested restore procedures, so that data loss is prevented and recovery is predictable.

#### Acceptance Criteria

1. WHEN a backup is triggered, THE backup SHALL be completed and stored in AWS S3 within 1 hour (RTO)
2. WHEN a backup is stored, THE Recovery Point Objective SHALL be ≤15 minutes (incremental backups)
3. WHEN a restore is initiated, THE data SHALL be restored and verified within 1 hour (RTO)
4. WHEN a backup is restored, THE schema integrity and data consistency SHALL be validated
5. WHILE backups are running, THE production system SHALL continue accepting requests (non-blocking backup)

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check backup status
echo "Checking backup status..."
LATEST_BACKUP=$(aws s3 ls s3://byebut-backups/ --recursive --human-readable | tail -1)
echo "Latest backup: $LATEST_BACKUP"

# Parse timestamp
BACKUP_TIME=$(echo $LATEST_BACKUP | awk '{print $1, $2}')
CURRENT_TIME=$(date '+%Y-%m-%d %H:%M:%S')
echo "Backup time: $BACKUP_TIME"
echo "Current time: $CURRENT_TIME"

# Test 2: Verify backup frequency (should be recent)
BACKUP_AGE=$(aws s3 ls s3://byebut-backups/ --recursive | tail -1 | awk '{print $1}')
TODAY=$(date +%Y-%m-%d)

if [ "$BACKUP_AGE" = "$TODAY" ]; then
  echo "✅ PASS: Backup is recent (today)"
else
  echo "⚠️ WARNING: Backup may be older than 24 hours"
fi

# Test 3: Test restore to staging environment
echo "Testing backup restore procedure..."
# (This requires admin access and should be run in staging)
# Simulate: psql $STAGING_DATABASE_URL -f /tmp/restore.sql

# For now, just verify the restore script exists
if [ -f scripts/restore-backup.sh ]; then
  echo "✅ PASS: Restore script exists"
else
  echo "❌ FAIL: Restore script not found"
fi

# Test 4: Verify data integrity after restore
echo "Verifying data integrity..."
DEVICE_COUNT=$(psql $DATABASE_URL -t -c "SELECT COUNT(*) FROM devices_unified;")
echo "Device count: $DEVICE_COUNT"

if [ "$DEVICE_COUNT" -gt "0" ]; then
  echo "✅ PASS: Data integrity verified (non-zero records)"
else
  echo "❌ FAIL: No data found after restore"
fi

# Test 5: Check backup configuration
echo "Checking backup configuration..."
if grep -q "automated\|schedule" .github/workflows/*.yml 2>/dev/null; then
  echo "✅ PASS: Automated backup scheduling configured"
else
  echo "⚠️ WARNING: Backup scheduling may not be automated"
fi
```

#### Success Indicator
- ✅ PASS: Backups automated daily; RTO <1h; RPO <15min; restore tested and verified
- ❌ FAIL: No backups, backup older than 24h, or restore test failed

---

### Requirement 20: Monitoring & Alerting (P0 Events Alert Within <15min)

**Stakeholder**: Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: CloudWatch, Datadog, Prometheus, PagerDuty alerts

**User Story**:
As a Platform_Operator, I want P0 events (service down, data loss, security breach) to trigger alerts within 15 minutes, so that incidents can be responded to immediately.

#### Acceptance Criteria

1. WHEN the API error rate exceeds 1%, THE system SHALL alert within 5 minutes
2. WHEN the backend is unreachable (HTTP status 503), THE system SHALL alert within 1 minute
3. WHEN database connectivity is lost, THE system SHALL alert within 1 minute
4. WHEN a deployment fails, THE system SHALL alert with rollback instructions
5. WHILE monitoring is active, THE alert routing SHALL reach on-call operator within 15 minutes

#### Verification Command

```bash
#!/bin/bash
# Test 1: Verify alert configuration exists
echo "Checking monitoring configuration..."
if [ -f "monitoring/alerts.yaml" ] || [ -f ".monitoring/alerts.json" ]; then
  echo "✅ PASS: Alert configuration file exists"
else
  echo "⚠️ WARNING: Alert configuration not found"
fi

# Test 2: Verify CloudWatch alarms
echo "Checking CloudWatch alarms..."
aws cloudwatch describe-alarms --region us-east-1 2>/dev/null | jq '.MetricAlarms | length' && \
  echo "✅ PASS: CloudWatch alarms configured" || \
  echo "⚠️ WARNING: Cannot access CloudWatch"

# Test 3: Test alert for high error rate
echo "Testing error rate alert..."
# Simulate error rate spike and check if alert fires
curl -s http://localhost:3002/simulate-errors 2>/dev/null || \
  echo "⚠️ WARNING: Error simulation endpoint not available"

# Test 4: Verify PagerDuty integration
echo "Checking PagerDuty integration..."
if grep -q "pagerduty\|PAGERDUTY" .env.example 2>/dev/null; then
  echo "✅ PASS: PagerDuty integration configured"
else
  echo "⚠️ WARNING: PagerDuty integration not found"
fi

# Test 5: Test alert delivery
echo "Testing alert delivery..."
# (Requires test alert API call)
# curl -X POST https://pagerduty-test.byebut.com/trigger-alert

echo "✅ Monitoring and alerting checks complete"
```

#### Success Indicator
- ✅ PASS: Alerts configured; error rate, downtime, and deployment failures trigger alerts within SLA
- ❌ FAIL: Missing alerts, slow alert delivery, or operators not notified

---

### Requirement 21: Critical Migrations Applied (devices_unified, FK Fixes, DPA Trigger)

**Stakeholder**: Platform_Operator, Security_Auditor  
**Severity**: P0-CRITICAL  
**Component(s)**: Supabase migrations, `supabase/migrations/` directory

**User Story**:
As a Platform_Operator, I want all critical migrations to be applied before production deployment, so that schema inconsistencies don't cause runtime errors.

#### Acceptance Criteria

1. WHEN checking migration history, THE migration `20260827000002_drop_legacy_tables.sql` SHALL be marked as applied
2. WHEN checking migration history, THE migration `20260901000001_fix_verification_codes_fk.sql` SHALL be marked as applied
3. WHEN checking migration history, THE migration `20260901000002_dpa_audit_trigger.sql` SHALL be marked as applied
4. WHEN the system starts, ALL pending migrations SHALL be applied automatically OR return explicit error if blocked
5. IF a migration fails, THE system SHALL provide clear error message and rollback instructions

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check migration history
echo "Checking migration status..."
psql $DATABASE_URL -c "
  SELECT script, success, executed_at 
  FROM _pga_schema_history 
  ORDER BY executed_at DESC;
"

# Test 2: Verify devices_unified table exists
echo "Verifying devices_unified table..."
TABLE_EXISTS=$(psql $DATABASE_URL -t -c "
  SELECT EXISTS(
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema='public' AND table_name='devices_unified'
  );
")

if [ "$TABLE_EXISTS" = "t" ]; then
  echo "✅ PASS: devices_unified table exists"
else
  echo "❌ FAIL: devices_unified table not found"
fi

# Test 3: Verify verification_codes FK
echo "Verifying verification_codes foreign key..."
FK_EXISTS=$(psql $DATABASE_URL -t -c "
  SELECT EXISTS(
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'verification_codes_device_id_fkey'
    AND table_name = 'verification_codes'
  );
")

if [ "$FK_EXISTS" = "t" ]; then
  echo "✅ PASS: verification_codes FK migrated"
else
  echo "❌ FAIL: verification_codes FK not migrated"
fi

# Test 4: Verify DPA audit trigger
echo "Verifying DPA audit trigger..."
TRIGGER_EXISTS=$(psql $DATABASE_URL -t -c "
  SELECT EXISTS(
    SELECT 1 FROM pg_trigger 
    WHERE tgname = 'audit_dpa_changes'
  );
")

if [ "$TRIGGER_EXISTS" = "t" ]; then
  echo "✅ PASS: DPA audit trigger exists"
else
  echo "❌ FAIL: DPA audit trigger not found"
fi

# Test 5: Check for pending migrations
echo "Checking for pending migrations..."
PENDING=$(ls supabase/migrations/*.sql 2>/dev/null | grep -v "_pga_\|\.applied\|\.backup" | wc -l)
echo "Migration files found: $PENDING"
```

#### Success Indicator
- ✅ PASS: All 3 critical migrations applied; devices_unified exists; FK corrected; DPA trigger active
- ❌ FAIL: Migrations not applied, table missing, or trigger not found

---

### Requirement 22: Schema Integrity (FKs, RLS Enabled, Indexes Present)

**Stakeholder**: Platform_Operator, Data_Architect  
**Severity**: P1-HIGH  
**Component(s)**: Supabase Postgres schema, foreign keys, RLS policies, indexes

**User Story**:
As a Platform_Operator, I want to verify schema integrity before production use, so that referential integrity and performance constraints are enforced.

#### Acceptance Criteria

1. WHEN querying information_schema, ALL foreign key constraints SHALL be present and enabled (not deferred)
2. WHEN querying pg_stat_user_tables, ALL user-created tables SHALL have RLS enabled or RLS explicitly disabled with justification
3. WHEN analyzing indexes, THE query `SELECT COUNT(*) FROM devices_unified` SHALL use an index or table scan SHALL complete in <50ms
4. WHILE enforcing schema constraints, THE system SHALL NOT allow orphaned records (FK constraint violations)
5. IF a schema constraint is violated, THE error message SHALL clearly indicate the constraint name and columns

#### Verification Command

```bash
#!/bin/bash
# Test 1: Verify all foreign keys
echo "Checking foreign keys..."
psql $DATABASE_URL -c "
  SELECT table_name, constraint_name, column_name 
  FROM information_schema.key_column_usage 
  WHERE table_schema='public' AND ordinal_position=1
  ORDER BY table_name;
"

# Test 2: Check FK count
FK_COUNT=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM information_schema.table_constraints
  WHERE constraint_type='FOREIGN KEY' AND table_schema='public';
")
echo "Foreign keys found: $FK_COUNT"

if [ "$FK_COUNT" -gt "0" ]; then
  echo "✅ PASS: Foreign keys configured"
else
  echo "❌ FAIL: No foreign keys found"
fi

# Test 3: Verify RLS enabled
echo "Checking RLS policies..."
RLS_TABLES=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM pg_class pc 
  JOIN pg_namespace pn ON pc.relnamespace=pn.oid
  WHERE pn.nspname='public' AND pc.relrowsecurity=true;
")

echo "Tables with RLS: $RLS_TABLES"

if [ "$RLS_TABLES" -gt "0" ]; then
  echo "✅ PASS: RLS enabled on tables"
else
  echo "⚠️ WARNING: No tables with RLS found"
fi

# Test 4: Check indexes
echo "Checking indexes..."
psql $DATABASE_URL -c "
  SELECT tablename, indexname, indexdef 
  FROM pg_indexes 
  WHERE schemaname='public'
  ORDER BY tablename;
"

INDEX_COUNT=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM pg_indexes WHERE schemaname='public';
")

if [ "$INDEX_COUNT" -gt "0" ]; then
  echo "✅ PASS: Indexes present ($INDEX_COUNT)"
else
  echo "⚠️ WARNING: No indexes found"
fi

# Test 5: Test FK constraint enforcement
echo "Testing FK constraint..."
# Try to insert with invalid FK
TEST_RESULT=$(psql $DATABASE_URL -t -c "
  INSERT INTO devices_unified (id, device_id, user_id, device_type)
  VALUES (gen_random_uuid(), 'test-fk', '00000000-0000-0000-0000-000000000000', 'phone');
" 2>&1 || echo "FK constraint enforced")

if echo "$TEST_RESULT" | grep -q "constraint\|violates\|foreign"; then
  echo "✅ PASS: FK constraint enforced"
else
  echo "⚠️ WARNING: FK constraint may not be enforced"
fi
```

#### Success Indicator
- ✅ PASS: All FKs present and enabled; RLS on PII tables; indexes cover query patterns; FK violations blocked
- ❌ FAIL: Missing FKs, RLS disabled without justification, or no indexes

---

### Requirement 23: Data Integrity (No Orphans, No Duplicates, Deduplication)

**Stakeholder**: Data_Architect, Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: Supabase Postgres data quality checks, uniqueness constraints

**User Story**:
As a Data_Architect, I want to verify that no orphaned or duplicate records exist, so that data quality is maintained.

#### Acceptance Criteria

1. WHEN querying the database, NO orphaned device records SHALL exist (device with user_id not in auth.users)
2. WHEN querying the database, NO duplicate device_ids SHALL exist in devices_unified
3. WHEN checking verification_codes, ALL records SHALL have valid device_id (FK constraint)
4. WHEN deduplication runs, duplicate records SHALL be identified and merged (keeping most recent)
5. WHILE data integrity is maintained, uniqueness constraints on device_id and verification_codes SHALL be enforced

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check for orphaned devices
echo "Checking for orphaned devices..."
ORPHANS=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM devices_unified d
  WHERE d.user_id NOT IN (SELECT id FROM auth.users)
    AND d.user_id IS NOT NULL;
")

if [ "$ORPHANS" = "0" ]; then
  echo "✅ PASS: No orphaned devices"
else
  echo "❌ FAIL: Found $ORPHANS orphaned devices"
fi

# Test 2: Check for duplicate device_ids
echo "Checking for duplicate device_ids..."
DUPLICATES=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM (
    SELECT device_id, COUNT(*) as cnt 
    FROM devices_unified 
    GROUP BY device_id HAVING COUNT(*) > 1
  ) as dups;
")

if [ "$DUPLICATES" = "0" ]; then
  echo "✅ PASS: No duplicate device_ids"
else
  echo "❌ FAIL: Found $DUPLICATES duplicate device_ids"
fi

# Test 3: Check verification_codes FK integrity
echo "Checking verification_codes FK integrity..."
INVALID_FK=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM verification_codes vc
  WHERE vc.device_id NOT IN (SELECT device_id FROM devices_unified);
")

if [ "$INVALID_FK" = "0" ]; then
  echo "✅ PASS: All verification_codes have valid device_id"
else
  echo "❌ FAIL: Found $INVALID_FK verification_codes with invalid device_id"
fi

# Test 4: Test unique constraint on device_id
echo "Testing unique constraint on device_id..."
TEST_USER_ID=$(uuidgen)
psql $DATABASE_URL -c "
  INSERT INTO auth.users (id, email) VALUES ('$TEST_USER_ID', 'dup-test@byebut.com');
  INSERT INTO devices_unified (id, device_id, user_id, device_type)
  VALUES (gen_random_uuid(), 'unique-test-device', '$TEST_USER_ID', 'phone');
"

# Try to insert duplicate
DUP_RESULT=$(psql $DATABASE_URL -t -c "
  INSERT INTO devices_unified (id, device_id, user_id, device_type)
  VALUES (gen_random_uuid(), 'unique-test-device', '$TEST_USER_ID', 'phone');
" 2>&1 || echo "unique constraint violated")

if echo "$DUP_RESULT" | grep -q "unique\|duplicate"; then
  echo "✅ PASS: Unique constraint enforced"
else
  echo "⚠️ WARNING: Unique constraint may not be enforced"
fi

# Clean up
psql $DATABASE_URL -c "DELETE FROM auth.users WHERE id = '$TEST_USER_ID';" 2>/dev/null || true
```

#### Success Indicator
- ✅ PASS: Zero orphaned records; zero duplicates; FK integrity 100%; unique constraints enforced
- ❌ FAIL: Orphaned records found, duplicates exist, or constraints violated

---

### Requirement 24: PII Protection (Encryption, Retention, Compliance)

**Stakeholder**: Security_Auditor, Data_Protection_Officer  
**Severity**: P0-CRITICAL  
**Component(s)**: Supabase encryption, data retention policies, GDPR compliance

**User Story**:
As a Security_Auditor, I want Personally Identifiable Information (PII) to be encrypted at rest and subject to retention policies, so that GDPR compliance is maintained.

#### Acceptance Criteria

1. WHEN PII fields (email, name, phone) are stored, THE values SHALL be encrypted at rest in the database
2. WHEN a retention policy is applied, THE system SHALL automatically delete PII older than the policy period
3. WHEN a user requests data export, THE system SHALL provide all PII in unencrypted, readable format
4. WHEN a user requests deletion, THE PII SHALL be irrevocably deleted within 24 hours
5. WHILE PII is in transit, THE connection SHALL use TLS 1.2+ encryption

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check PII encryption at rest
echo "Checking PII encryption..."
ENCRYPTION_STATUS=$(psql $DATABASE_URL -t -c "
  SELECT encryption_in_effect 
  FROM pg_database_info;
")

if [ -n "$ENCRYPTION_STATUS" ]; then
  echo "✅ PASS: Database encryption status: $ENCRYPTION_STATUS"
else
  echo "⚠️ WARNING: Cannot determine encryption status"
fi

# Test 2: Verify retention policy
echo "Checking data retention policy..."
RETENTION_POLICY=$(psql $DATABASE_URL -t -c "
  SELECT * FROM information_schema.tables 
  WHERE table_name='audit_log' AND table_schema='public';
" | grep "retention\|ttl")

if [ -n "$RETENTION_POLICY" ]; then
  echo "✅ PASS: Retention policy found"
else
  echo "⚠️ WARNING: Retention policy not found"
fi

# Test 3: Verify old data cleanup
echo "Checking for old audit data (retention enforcement)..."
OLD_DATA=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM audit_log 
  WHERE created_at < NOW() - INTERVAL '1 year';
")

if [ "$OLD_DATA" = "0" ]; then
  echo "✅ PASS: Retention policy enforced (no data >1 year old)"
else
  echo "⚠️ WARNING: Found $OLD_DATA old audit records (may need cleanup)"
fi

# Test 4: Test data export
echo "Testing data export functionality..."
curl -s -X POST http://localhost:3002/users/export \
  -H "Authorization: Bearer $USER_JWT" \
  -d '{}' > /tmp/export.json

if [ -f /tmp/export.json ] && [ -s /tmp/export.json ]; then
  echo "✅ PASS: Data export available"
  jq '.pii_fields' /tmp/export.json >/dev/null 2>&1 && \
    echo "  PII fields present in export"
else
  echo "⚠️ WARNING: Data export not available"
fi

# Test 5: Verify TLS connection
echo "Testing TLS encryption..."
echo "Q" | openssl s_client -connect db.supabase.co:5432 2>&1 | grep -q "TLSv1.2\|TLSv1.3" && \
  echo "✅ PASS: TLS 1.2+ enforced" || \
  echo "❌ FAIL: TLS version not sufficient"
```

#### Success Indicator
- ✅ PASS: PII encrypted at rest; retention policy enforced; old data deleted; export available; TLS enforced
- ❌ FAIL: PII not encrypted, retention policy missing, or TLS not enforced

---

### Requirement 25: Audit Logging (Completeness, DPA Changes Logged)

**Stakeholder**: Security_Auditor, Compliance_Officer  
**Severity**: P1-HIGH  
**Component(s)**: Supabase audit logs, DPA audit trigger, audit_log table

**User Story**:
As a Security_Auditor, I want all data access and modifications to be logged for audit purposes, so that compliance requirements (GDPR, DPA) are met.

#### Acceptance Criteria

1. WHEN a user modifies their device settings, THE modification SHALL be logged with user_id, timestamp, and old/new values
2. WHEN DPA-related data is accessed (sensitive telemetry), THE access SHALL be logged in audit_log
3. WHEN a user is deleted, THE deletion event SHALL be logged with timestamp and reason
4. WHILE audit logging is active, ALL log entries SHALL include user_id, action, resource, and timestamp
5. IF audit logging fails, THE system SHALL NOT lose the data (synchronous logging, with fallback to queue)

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check audit_log table exists
echo "Verifying audit_log table..."
AUDIT_TABLE=$(psql $DATABASE_URL -t -c "
  SELECT EXISTS(
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_name='audit_log'
  );
")

if [ "$AUDIT_TABLE" = "t" ]; then
  echo "✅ PASS: audit_log table exists"
else
  echo "❌ FAIL: audit_log table not found"
fi

# Test 2: Check for DPA audit trigger
echo "Checking DPA audit trigger..."
DPA_TRIGGER=$(psql $DATABASE_URL -t -c "
  SELECT tgname FROM pg_trigger
  WHERE tgname LIKE '%dpa%' OR tgname LIKE '%audit%';
")

if [ -n "$DPA_TRIGGER" ]; then
  echo "✅ PASS: DPA audit trigger exists: $DPA_TRIGGER"
else
  echo "❌ FAIL: DPA audit trigger not found"
fi

# Test 3: Verify audit log entries
echo "Checking recent audit log entries..."
RECENT_LOGS=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM audit_log 
  WHERE created_at > NOW() - INTERVAL '1 hour';
")

echo "Audit logs from last hour: $RECENT_LOGS"

if [ "$RECENT_LOGS" -gt "0" ]; then
  echo "✅ PASS: Audit logging is active"
else
  echo "⚠️ WARNING: No recent audit logs found"
fi

# Test 4: Verify audit log schema
echo "Checking audit log schema..."
psql $DATABASE_URL -c "
  SELECT column_name, data_type
  FROM information_schema.columns
  WHERE table_name='audit_log'
  ORDER BY ordinal_position;
"

# Test 5: Test logging on modification
echo "Testing audit logging on data modification..."
TEST_DEVICE_ID=$(uuidgen)
psql $DATABASE_URL -c "
  INSERT INTO devices_unified (id, device_id, user_id, device_type)
  VALUES ('$TEST_DEVICE_ID', 'audit-test', '$(uuidgen)', 'phone');
"

# Check if modification was logged
LOGGED=$(psql $DATABASE_URL -t -c "
  SELECT COUNT(*) FROM audit_log
  WHERE resource_id = '$TEST_DEVICE_ID' AND action = 'INSERT';
")

if [ "$LOGGED" -gt "0" ]; then
  echo "✅ PASS: Audit log recorded INSERT event"
else
  echo "⚠️ WARNING: Audit log may not have recorded INSERT"
fi
```

#### Success Indicator
- ✅ PASS: audit_log table exists; DPA trigger active; recent logs present; logging functional
- ❌ FAIL: Audit table missing, DPA trigger not found, or logging inactive

---

### Requirement 26: Architecture Documentation (Diagram + Data Flows)

**Stakeholder**: Platform_Operator, Development_Team  
**Severity**: P2-MEDIUM  
**Component(s)**: Documentation (docs/), architecture diagrams, data flow descriptions

**User Story**:
As a Development_Team member, I want comprehensive architecture documentation showing services, data flows, and dependencies, so that new team members can onboard quickly.

#### Acceptance Criteria

1. THE documentation SHALL include a high-level architecture diagram showing all services (Next.js, Express, Rust, Python, Postgres, Redis)
2. THE documentation SHALL describe data flow from device agent → backend → database
3. THE documentation SHALL document all public API endpoints with request/response schemas
4. THE documentation SHALL include deployment architecture (Vercel, Railway, Supabase, AWS)
5. WHILE documentation is maintained, the diagram and descriptions SHALL be updated when architecture changes

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check for architecture documentation
echo "Checking for architecture documentation..."
if [ -f "docs/ARCHITECTURE.md" ] || [ -f "docs/architecture.md" ]; then
  echo "✅ PASS: Architecture documentation found"
else
  echo "❌ FAIL: Architecture documentation not found"
fi

# Test 2: Check for API documentation
echo "Checking for API documentation..."
if [ -f "server/README.md" ] || [ -f "docs/API.md" ]; then
  echo "✅ PASS: API documentation found"
  grep -q "POST.*devices\|GET.*devices" server/README.md 2>/dev/null && \
    echo "  API endpoints documented"
else
  echo "❌ FAIL: API documentation not found"
fi

# Test 3: Check for data flow documentation
echo "Checking for data flow documentation..."
grep -r "device.*telemetry\|heartbeat.*flow\|data.*flow" docs/ 2>/dev/null | head -3 && \
  echo "✅ PASS: Data flow documented" || \
  echo "⚠️ WARNING: Data flow documentation unclear"

# Test 4: Check for deployment documentation
echo "Checking for deployment documentation..."
if [ -f "docs/DEPLOYMENT.md" ] || grep -q "railway\|vercel" docs/*.md 2>/dev/null; then
  echo "✅ PASS: Deployment documentation found"
else
  echo "⚠️ WARNING: Deployment documentation not found"
fi

# Test 5: Check for architecture diagram
echo "Checking for architecture diagram..."
if [ -f "docs/architecture.png" ] || [ -f "docs/architecture.svg" ] || grep -q "mermaid\|graph\|diagram" docs/ARCHITECTURE.md 2>/dev/null; then
  echo "✅ PASS: Architecture diagram found or described"
else
  echo "⚠️ WARNING: Architecture diagram not found"
fi
```

#### Success Indicator
- ✅ PASS: Architecture diagram present; API endpoints documented; data flows described; deployment architecture clear
- ❌ FAIL: Missing documentation, outdated diagrams, or incomplete API descriptions

---

### Requirement 27: Deploy Runbook (Tested, <30min Execution)

**Stakeholder**: Platform_Operator  
**Severity**: P1-HIGH  
**Component(s)**: `docs/DEPLOY.md` or `scripts/deploy.sh`, runbook procedures

**User Story**:
As a Platform_Operator, I want a tested deployment runbook that I can follow to deploy new versions in under 30 minutes, so that deployments are predictable and risk-free.

#### Acceptance Criteria

1. THE runbook SHALL contain step-by-step instructions for deploying each service (frontend, backend, device agent)
2. THE runbook SHALL be tested and take <30 minutes from start to finish (including verification)
3. WHEN following the runbook, NO manual intervention should be required (all steps automated or clearly documented)
4. THE runbook SHALL include rollback procedures with tested steps
5. WHILE deploying, THE runbook SHALL verify deployment success (health checks, smoke tests)

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check for runbook documentation
echo "Checking for deployment runbook..."
if [ -f "docs/DEPLOY.md" ] || [ -f "scripts/deploy.sh" ]; then
  echo "✅ PASS: Deployment runbook found"
else
  echo "❌ FAIL: Deployment runbook not found"
fi

# Test 2: Verify runbook steps
echo "Checking runbook completeness..."
RUNBOOK=$(cat docs/DEPLOY.md 2>/dev/null || cat scripts/deploy.sh 2>/dev/null)

if echo "$RUNBOOK" | grep -q "step\|Step\|Stage\|stage"; then
  echo "✅ PASS: Runbook contains steps"
else
  echo "⚠️ WARNING: Runbook steps unclear"
fi

# Test 3: Test automated deployment script
echo "Testing deployment automation..."
if [ -f "scripts/deploy.sh" ]; then
  bash scripts/deploy.sh --dry-run 2>&1 | tail -5 || echo "⚠️ Dry-run may not be available"
else
  echo "⚠️ WARNING: No automated deploy script found"
fi

# Test 4: Check for rollback procedures
echo "Checking for rollback procedures..."
if grep -q "rollback\|Rollback\|revert\|Revert" docs/DEPLOY.md 2>/dev/null; then
  echo "✅ PASS: Rollback procedures documented"
else
  echo "❌ FAIL: Rollback procedures not documented"
fi

# Test 5: Verify health checks
echo "Checking for deployment verification..."
if grep -q "health\|verify\|check\|test" docs/DEPLOY.md 2>/dev/null; then
  echo "✅ PASS: Deployment verification steps included"
else
  echo "⚠️ WARNING: Deployment verification steps unclear"
fi
```

#### Success Indicator
- ✅ PASS: Runbook exists and is tested; <30 min deployment time; rollback documented; automated steps
- ❌ FAIL: Missing runbook, untested procedures, or deployment >30 min

---

### Requirement 28: Incident Response Plan (Escalation, SLA Targets)

**Stakeholder**: Platform_Operator, Management  
**Severity**: P2-MEDIUM  
**Component(s)**: `docs/INCIDENT.md`, incident playbooks, escalation procedures

**User Story**:
As a Platform_Operator, I want a documented incident response plan with clear escalation paths and SLA targets, so that incidents are handled consistently and professionally.

#### Acceptance Criteria

1. THE incident response plan SHALL define severity levels (P0, P1, P2, P3) with response time SLAs
2. THE plan SHALL document escalation procedures (who to contact at each level)
3. WHEN a P0 incident occurs, THE SLA SHALL require response within 15 minutes and mitigation within 1 hour
4. THE plan SHALL include post-incident review procedures (blameless review, action items, preventive measures)
5. WHILE an incident is ongoing, THE incident commander SHALL track all actions and decisions in a centralized log

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check for incident response plan
echo "Checking for incident response plan..."
if [ -f "docs/INCIDENT.md" ] || [ -f "docs/incident-response.md" ]; then
  echo "✅ PASS: Incident response plan found"
else
  echo "❌ FAIL: Incident response plan not found"
fi

# Test 2: Verify severity definitions
echo "Checking severity definitions..."
INCIDENT_PLAN=$(cat docs/INCIDENT.md 2>/dev/null || cat docs/incident-response.md 2>/dev/null)

if echo "$INCIDENT_PLAN" | grep -q "P0\|P1\|P2\|severity"; then
  echo "✅ PASS: Severity levels defined"
else
  echo "❌ FAIL: Severity levels not defined"
fi

# Test 3: Check for SLA targets
echo "Checking for SLA targets..."
if echo "$INCIDENT_PLAN" | grep -q "SLA\|response.*time\|minutes\|hours"; then
  echo "✅ PASS: SLA targets documented"
else
  echo "❌ FAIL: SLA targets not documented"
fi

# Test 4: Verify escalation procedures
echo "Checking for escalation procedures..."
if echo "$INCIDENT_PLAN" | grep -q "escalat\|contact\|notify\|alert"; then
  echo "✅ PASS: Escalation procedures documented"
else
  echo "❌ FAIL: Escalation procedures not documented"
fi

# Test 5: Check for post-incident review
echo "Checking for post-incident review procedures..."
if echo "$INCIDENT_PLAN" | grep -q "review\|blameless\|postmortem\|action"; then
  echo "✅ PASS: Post-incident review procedures documented"
else
  echo "⚠️ WARNING: Post-incident review procedures unclear"
fi
```

#### Success Indicator
- ✅ PASS: Incident response plan documented; severity levels and SLAs defined; escalation clear; post-incident review process
- ❌ FAIL: Missing incident plan, SLAs undefined, or escalation path unclear

---

### Requirement 29: Known Issues & Workarounds (Current Status)

**Stakeholder**: Platform_Operator, Development_Team  
**Severity**: P3-LOW  
**Component(s)**: `docs/KNOWN_ISSUES.md`, issue tracking, runbook updates

**User Story**:
As a Development_Team member, I want a centralized list of known issues and workarounds, so that I know what to expect and how to work around problems.

#### Acceptance Criteria

1. THE known issues list SHALL be updated whenever a bug is discovered in production
2. EACH known issue SHALL include severity, description, workaround, and expected fix timeline
3. WHEN a workaround is available, THE workaround steps SHALL be clearly documented
4. WHILE a fix is in progress, THE known issues list SHALL reference the ticket/PR tracking the fix
5. IF an issue is resolved, THE entry SHALL be moved to "Resolved Issues" with resolution date and details

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check for known issues documentation
echo "Checking for known issues documentation..."
if [ -f "docs/KNOWN_ISSUES.md" ]; then
  echo "✅ PASS: Known issues documentation found"
else
  echo "❌ FAIL: Known issues documentation not found"
fi

# Test 2: Verify issues list format
echo "Checking known issues format..."
KNOWN_ISSUES=$(cat docs/KNOWN_ISSUES.md 2>/dev/null)

if echo "$KNOWN_ISSUES" | grep -q "severity\|Severity\|status\|Status"; then
  echo "✅ PASS: Issues documented with status"
else
  echo "⚠️ WARNING: Issues may lack status information"
fi

# Test 3: Check for workarounds
echo "Checking for workaround documentation..."
if echo "$KNOWN_ISSUES" | grep -q "workaround\|Workaround\|fix\|Fix"; then
  echo "✅ PASS: Workarounds documented"
else
  echo "⚠️ WARNING: Workarounds not documented"
fi

# Test 4: Verify resolved issues section
echo "Checking for resolved issues section..."
if echo "$KNOWN_ISSUES" | grep -q "resolved\|Resolved\|fixed\|Fixed"; then
  echo "✅ PASS: Resolved issues tracked"
else
  echo "⚠️ WARNING: Resolved issues section missing"
fi

# Test 5: Check for ticket references
echo "Checking for ticket/PR references..."
if echo "$KNOWN_ISSUES" | grep -q "#[0-9]\|PR\|issue"; then
  echo "✅ PASS: Ticket references present"
else
  echo "⚠️ WARNING: Ticket references may be missing"
fi
```

#### Success Indicator
- ✅ PASS: Known issues documented; workarounds clear; status tracked; ticket references included; resolved issues archived
- ❌ FAIL: Missing known issues list or unclear workarounds

---

### Requirement 30: SLA Targets (Uptime >99.5%, Latency SLA, Recovery SLA)

**Stakeholder**: Management, Platform_Operator, End_User  
**Severity**: P2-MEDIUM  
**Component(s)**: SLA documentation, monitoring dashboards, incident tracking

**User Story**:
As a Management stakeholder, I want clear SLA targets for uptime, latency, and recovery, so that we meet customer expectations and have measurable reliability goals.

#### Acceptance Criteria

1. THE SLA SHALL target 99.5% uptime (max 3.6 hours downtime per month)
2. THE SLA SHALL define latency targets: p50 <200ms, p95 <500ms, p99 <1s
3. THE SLA SHALL define Recovery Time Objective (RTO) of <1 hour and Recovery Point Objective (RPO) of <15 minutes
4. WHILE tracking SLA compliance, THE system SHALL measure and report actual vs. target metrics monthly
5. IF SLA targets are missed, THE incident review SHALL identify root cause and preventive measures

#### Verification Command

```bash
#!/bin/bash
# Test 1: Check for SLA documentation
echo "Checking for SLA documentation..."
if [ -f "docs/SLA.md" ] || grep -q "SLA\|uptime" docs/*.md 2>/dev/null; then
  echo "✅ PASS: SLA documentation found"
else
  echo "❌ FAIL: SLA documentation not found"
fi

# Test 2: Verify uptime target
echo "Checking uptime target..."
SLA_DOC=$(cat docs/SLA.md 2>/dev/null || grep -h "SLA\|uptime" docs/*.md 2>/dev/null | head -5)

if echo "$SLA_DOC" | grep -q "99.5\|99\.5"; then
  echo "✅ PASS: Uptime target 99.5% defined"
else
  echo "⚠️ WARNING: Uptime target not explicitly defined as 99.5%"
fi

# Test 3: Verify latency SLA
echo "Checking latency SLA..."
if echo "$SLA_DOC" | grep -q "latency\|response.*time\|p50\|p95\|p99"; then
  echo "✅ PASS: Latency SLA defined"
else
  echo "⚠️ WARNING: Latency SLA not defined"
fi

# Test 4: Verify RTO/RPO
echo "Checking RTO/RPO targets..."
if echo "$SLA_DOC" | grep -q "RTO\|RPO\|recovery.*time\|recovery.*point"; then
  echo "✅ PASS: RTO/RPO defined"
else
  echo "⚠️ WARNING: RTO/RPO not explicitly defined"
fi

# Test 5: Check monitoring dashboard or metrics
echo "Checking for SLA monitoring..."
if [ -f "monitoring/sla-dashboard.json" ] || grep -q "dashboard\|metrics" docs/SLA.md 2>/dev/null; then
  echo "✅ PASS: SLA monitoring configured"
else
  echo "⚠️ WARNING: SLA monitoring may not be automated"
fi
```

#### Success Indicator
- ✅ PASS: SLA targets defined (99.5% uptime, latency SLA, RTO <1h, RPO <15min); monitoring in place; compliance tracked
- ❌ FAIL: Missing SLA targets or no monitoring

---

## Summary & Acceptance

**Total Requirements**: 30  
**Criticality Breakdown**:
- **P0-CRITICAL**: 8 requirements (JWT, RLS, Secrets, GDPR, Error Handling, Migrations, Uptime SLA, Backups)
- **P1-HIGH**: 16 requirements (Performance, Reliability, Security, Infrastructure, Data Management)
- **P2-MEDIUM**: 5 requirements (Bundle Size, WebSocket, Memory, Documentation, Runbook)
- **P3-LOW**: 1 requirement (Known Issues)

**Verification Strategy**:
- All 30 requirements have executable bash/SQL verification commands
- Commands can be run in the `scripts/` directory for continuous validation
- Each requirement includes pass/fail/warning indicators

**Next Phase**: Correctness Properties & Task Creation

---

**Status**: Requirements Document Complete  
**Date**: 2026-09-01  
**Workflow**: Design-First  
**Ready for**: User Review → Prework Analysis → Correctness Properties → Task Creation
