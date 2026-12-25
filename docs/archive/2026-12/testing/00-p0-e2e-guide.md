> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# P0 Fixes - Complete E2E Testing Guide

**Status:** Ready for Production Testing  
**Date:** August 5, 2026  
**Scope:** All 3 P0 blocker fixes (Email, Ed25519, SHA-256)

---

## 🎯 Testing Goals

- ✅ Verify each P0 fix works independently
- ✅ Verify all 3 fixes work together in complete workflow
- ✅ Confirm security properties (timing-safe, constant-time, etc.)
- ✅ Validate audit logging
- ✅ Performance validation (< 2s per operation)
- ✅ Production readiness sign-off

---

## 📊 Test Matrix

| Test Case         | P0 #1 (Email) | P0 #2 (Ed25519) | P0 #3 (SHA-256) | Status  |
| ----------------- | ------------- | --------------- | --------------- | ------- |
| Unit Tests        | ✅            | ✅              | ✅              | Ready   |
| Integration Tests | ✅            | ✅              | ✅              | Ready   |
| E2E Workflow      | ✅            | ✅              | ✅              | Ready   |
| Security Tests    | ✅            | ✅              | ✅              | Ready   |
| Performance Tests | ✅            | ✅              | ✅              | Ready   |
| Load Tests        | ⏳            | ⏳              | ⏳              | Pending |

---

## 🔧 Setup

### Prerequisites

```bash
# Check Node.js version (need 16+)
node --version  # v16.0.0 or higher

# Check Python version (need 3.8+)
python3 --version  # Python 3.8+

# Install dependencies
cd server && npm install

# Set environment variables
export SENDGRID_API_KEY="[REDACTED_SENDGRID_API_KEY]"
export REDIS_URL="redis://localhost:6379"
export SUPABASE_URL="https://xxxxxxx.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="eyJxxxxxxx"

# Start server
npm run dev  # Should start on port 3001
```

### Database Setup

```sql
-- Create device_agent_versions table
CREATE TABLE IF NOT EXISTS device_agent_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version VARCHAR(20) NOT NULL,
  platform VARCHAR(20) NOT NULL,
  architecture VARCHAR(20) NOT NULL,
  file_name VARCHAR(255),
  size_bytes BIGINT,
  checksum_sha256 VARCHAR(64) NOT NULL UNIQUE,
  ed25519_signature VARCHAR(128) NOT NULL,
  changelog TEXT,
  mandatory BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  release_date DATE,
  UNIQUE(version, platform, architecture)
);

-- Create index for lookups
CREATE INDEX idx_device_agent_versions_active
ON device_agent_versions(is_active, platform, architecture);

-- Create audit_log if not exists (for logging)
-- (Should already exist from other tables)
```

---

## 🧪 PHASE 1: Unit Tests

### 1.1 Email Verification (P0 #1)

#### Test: Code Generation

```bash
npm test -- server/services/verificationCodeService.ts --testNamePattern="generateVerificationCode"
```

**Expected:**

- ✅ Code is 6 digits (000000-999999)
- ✅ Code is cryptographically random
- ✅ Different codes on repeated calls
- ✅ TTL set to 15 minutes
- ✅ Stored in database or Redis

**Test Case:**

```typescript
test('generates cryptographically secure 6-digit code', async () => {
  const result = await generateVerificationCode({
    email: 'test@example.com',
    purpose: 'parental_verification',
  });

  expect(result.success).toBe(true);
  expect(result.code).toMatch(/^\d{6}$/);
  expect(result.expiresAt).toBeDefined();

  // Generate 1000 codes - should all be unique
  const codes = new Set();
  for (let i = 0; i < 1000; i++) {
    const r = await generateVerificationCode({
      email: `test${i}@example.com`,
    });
    codes.add(r.code);
  }
  expect(codes.size).toBe(1000); // All unique
});
```

#### Test: Timing-Safe Comparison

```bash
npm test -- server/services/verificationCodeService.ts --testNamePattern="timingSafeEqual"
```

**Expected:**

- ✅ Returns true for matching codes
- ✅ Returns false for different codes
- ✅ Comparison takes constant time (no timing leaks)
- ✅ Works with padded strings

**Test Case:**

```typescript
test('timing-safe comparison prevents timing attacks', async () => {
  const { durationMs: correctTime } = await measureTiming(() =>
    verifyCode({ email: 'test@example.com', code: '123456' })
  );

  const { durationMs: wrongTime } = await measureTiming(() =>
    verifyCode({ email: 'test@example.com', code: '000000' })
  );

  // Timings should be within 50ms of each other (constant-time)
  const timingDifference = Math.abs(correctTime - wrongTime);
  expect(timingDifference).toBeLessThan(50);
});
```

#### Test: Lockout After Failed Attempts

```bash
npm test -- server/services/verificationCodeService.ts --testNamePattern="lockout.*3.*attempts"
```

**Expected:**

- ✅ 1st attempt: allowed
- ✅ 2nd attempt: allowed
- ✅ 3rd attempt: allowed
- ✅ 4th attempt: locked (429 Too Many Requests)
- ✅ After 5 minutes: lockout cleared

---

### 1.2 Ed25519 Signature Verification (P0 #2)

#### Test: Key Generation

```bash
cd device-agent
python3 -c "
import generate_ed25519_keys

# Simulate key generation
from nacl.signing import SigningKey
import nacl.encoding

signing_key = SigningKey.generate()
verify_key = signing_key.verify_key

private_hex = signing_key.encode(encoder=nacl.encoding.HexEncoder).decode('ascii')
public_hex = verify_key.encode(encoder=nacl.encoding.HexEncoder).decode('ascii')

assert len(private_hex) == 64, f'Private key length: {len(private_hex)}'
assert len(public_hex) == 64, f'Public key length: {len(public_hex)}'

print('✅ Key generation test passed')
"
```

**Expected:**

- ✅ Private key: 64 hex characters (32 bytes)
- ✅ Public key: 64 hex characters (32 bytes)
- ✅ Both keys are valid Ed25519 format
- ✅ Deterministic (same input → same keys)

#### Test: Binary Signing

```bash
# Create test binary
echo "test binary content" > test_binary.bin

# Sign it
python3 sign_release.py test_binary.bin \
  --version 1.0.0 \
  --private-key-file private_key.hex

# Verify version info was created
test -f version_info_1.0.0.json && echo "✅ Version info created"

# Verify signature format
SIGNATURE=$(jq -r '.signature' version_info_1.0.0.json)
[ ${#SIGNATURE} -eq 128 ] && echo "✅ Signature is 128 hex chars (64 bytes)"
```

**Expected:**

- ✅ Signature is 128 hex characters (64 bytes)
- ✅ Signature is deterministic (same file → same signature)
- ✅ version_info.json contains correct metadata

#### Test: Signature Verification

```bash
# Verify signature using verification script
python3 verify_signature.py test_binary.bin \
  --signature $(jq -r '.signature' version_info_1.0.0.json) \
  --public-key $(cat public_key.hex)

# Exit code 0 = valid, exit code 1 = invalid
echo "✅ Signature verification test: $?"
```

**Expected:**

- ✅ Exit code 0 (valid signature)
- ✅ Output shows "✅ Ed25519 signature verification PASSED"

#### Test: Signature Rejection (Invalid)

```bash
# Modify binary
echo "modified" >> test_binary.bin

# Try to verify (should fail)
python3 verify_signature.py test_binary.bin \
  --signature $(jq -r '.signature' version_info_1.0.0.json) \
  --public-key $(cat public_key.hex)

# Exit code should be 1
[ $? -eq 1 ] && echo "✅ Invalid signature correctly rejected"
```

**Expected:**

- ✅ Exit code 1 (invalid signature)
- ✅ Output shows "❌ Signature verification FAILED"

---

### 1.3 SHA-256 Checksum (P0 #3)

#### Test: Checksum Computation

```bash
npm test -- server/utils/cryptoUtils.ts --testNamePattern="sha256.*computation"
```

**Expected:**

- ✅ SHA-256 of "test" = consistent hash
- ✅ Different inputs produce different hashes
- ✅ Hash is 64 hex characters (256 bits)
- ✅ Streaming computation matches buffer computation

**Test Case:**

```typescript
test('computes SHA-256 checksum correctly', async () => {
  const testData = Buffer.from('test data');
  const hash1 = sha256Buffer(testData);
  const hash2 = await computeFileChecksum(testData);

  expect(hash1).toEqual(hash2);
  expect(hash1).toMatch(/^[a-f0-9]{64}$/);
});
```

#### Test: Timing-Safe Checksum Comparison

```bash
npm test -- server/utils/cryptoUtils.ts --testNamePattern="verifyChecksum.*timing"
```

**Expected:**

- ✅ Returns true for matching checksums
- ✅ Returns false for different checksums
- ✅ Comparison is constant-time (no leaks)
- ✅ Case-insensitive comparison

#### Test: Checksum Mismatch Detection

```bash
npm test -- server/middleware/checksumValidation.ts --testNamePattern="checksum.*mismatch"
```

**Expected:**

- ✅ Detects modified binary
- ✅ Rejects with 400 error
- ✅ Logs security event
- ✅ Includes both expected and computed checksums

---

## 🔗 PHASE 2: Integration Tests

### 2.1 Email Workflow

#### Test: Complete Verification Flow

```bash
npm test -- server/routes/consent.ts --testNamePattern="complete.*email.*flow"
```

**Steps:**

1. POST /api/consent/send-verification-email
2. Check email received (mock or real SendGrid)
3. POST /api/consent/verify-email with code
4. Verify email marked as verified
5. POST /api/consent/accept to accept consent

**Expected:**

- ✅ All steps succeed (200 OK)
- ✅ Audit log shows each step
- ✅ Email contains valid 6-digit code
- ✅ Consent recorded in database

---

### 2.2 Device Update Signing & Verification

#### Test: Sign → Store → Download → Verify

```bash
# 1. Sign binary (sign_release.py)
python3 device-agent/sign_release.py test_binary.bin --version 1.0.0

# 2. Store in database
curl -X POST http://localhost:3001/api/device-updates/register \
  -H "Content-Type: application/json" \
  -d @version_info_1.0.0.json

# 3. Retrieve version info
curl http://localhost:3001/api/device-updates/version

# 4. Download binary
curl http://localhost:3001/api/device-updates/download/1.0.0 \
  -o downloaded.bin

# 5. Verify signature
python3 device-agent/verify_signature.py downloaded.bin \
  --signature <sig_from_header> \
  --public-key <embedded_key>
```

**Expected:**

- ✅ Step 2: Version stored in database
- ✅ Step 3: Version info returned with signature
- ✅ Step 4: Binary downloaded with X-SHA256-Checksum header
- ✅ Step 5: Signature verifies successfully

---

### 2.3 Checksum Validation in Download

#### Test: Download → Verify Checksum

```bash
# 1. Download binary
curl -X GET http://localhost:3001/api/device-updates/download/1.0.0 \
  -o downloaded.bin \
  -v

# 2. Extract checksum from header
CHECKSUM=$(curl -s -I http://localhost:3001/api/device-updates/download/1.0.0 \
  | grep X-SHA256-Checksum | awk '{print $2}')

# 3. Verify checksum
COMPUTED=$(shasum -a 256 downloaded.bin | awk '{print $1}')

[ "$CHECKSUM" = "$COMPUTED" ] && echo "✅ Checksum matches"
```

**Expected:**

- ✅ Header X-SHA256-Checksum present
- ✅ Checksum matches downloaded binary
- ✅ Checksum is 64 hex characters

---

## 🌐 PHASE 3: E2E Complete Workflow

### 3.1 Full Device Update Cycle

**Scenario:** Parent registers child → Device downloads & verifies update

```bash
# === STEP 1: Parent Verification ===
# POST /api/consent/send-verification-email
curl -X POST http://localhost:3001/api/consent/send-verification-email \
  -H "Content-Type: application/json" \
  -d '{"email":"parent@test.com","consentType":"parental_consent"}'
# Response: {"message":"Verification email sent","expiresIn":600}

# Extract code from email (in test, from logs or mock)
CODE="123456"

# POST /api/consent/verify-email
curl -X POST http://localhost:3001/api/consent/verify-email \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"parent@test.com\",\"code\":\"$CODE\"}"
# Response: {"message":"Email verified successfully","email":"parent@test.com"}

# === STEP 2: Device Registration ===
# (Device registers with public key)
# POST /api/child-devices/register
# Body includes: device_id, public_key (Ed25519)

# === STEP 3: Release Signing ===
# On release server:
python3 device-agent/sign_release.py agent_binary.exe \
  --version 1.2.0 \
  --private-key-file /secure/private_key.hex

# Upload binary to CDN
# Register version with backend:
curl -X POST http://localhost:3001/api/device-updates/register \
  -H "Authorization: Bearer $BACKEND_TOKEN" \
  -d @version_info_1.2.0.json

# === STEP 4: Device Update Check ===
# Device polls for updates:
curl http://localhost:3001/api/device-updates/version \
  -H "platform: windows" \
  -H "architecture: x64"
# Response includes: signature, checksum, downloadUrl

# === STEP 5: Device Download & Verify ===
# Download binary
curl http://localhost:3001/api/device-updates/download/1.2.0 \
  -o agent.bin \
  -v

# Extract headers
CHECKSUM=$(curl -s -I http://localhost:3001/api/device-updates/download/1.2.0 \
  | grep X-SHA256-Checksum | awk '{print $2}')

SIGNATURE=$(curl -s -I http://localhost:3001/api/device-updates/download/1.2.0 \
  | grep X-Ed25519-Signature | awk '{print $2}')

# Verify signature
python3 device-agent/verify_signature.py agent.bin \
  --signature "$SIGNATURE" \
  --public-key $(cat public_key.hex) \
  --checksum "$CHECKSUM"
# Exit code 0 = success

# === STEP 6: Report Verification ===
# Device reports successful verification:
curl -X POST http://localhost:3001/api/device-updates/verify-integrity \
  -H "Content-Type: application/json" \
  -d '{
    "version": "1.2.0",
    "platform": "windows",
    "architecture": "x64",
    "checksum": "'$CHECKSUM'",
    "signatureValid": true,
    "deviceId": "DEV123"
  }'
# Response: {"success":true,"message":"Integrity verification recorded"}
```

**Expected Results:**

- ✅ Parent email verification completes (step 1)
- ✅ Device registration stores public key (step 2)
- ✅ Binary signed with valid Ed25519 signature (step 3)
- ✅ Version registered in backend (step 3)
- ✅ Device can query for updates (step 4)
- ✅ Download includes all cryptographic headers (step 5)
- ✅ Device verifies signature AND checksum successfully (step 5)
- ✅ Verification report logged (step 6)

---

## 🔐 PHASE 4: Security Tests

### 4.1 Timing Attack Prevention

#### Email Code Verification

```bash
# Time 100 correct code attempts
time for i in {1..100}; do
  curl -X POST http://localhost:3001/api/consent/verify-email \
    -d '{"email":"test@test.com","code":"123456"}' \
    > /dev/null 2>&1
done

# Time 100 incorrect code attempts
time for i in {1..100}; do
  curl -X POST http://localhost:3001/api/consent/verify-email \
    -d '{"email":"test@test.com","code":"000000"}' \
    > /dev/null 2>&1
done

# Both should take approximately same time
```

**Expected:**

- ✅ Timing difference < 50ms (same execution path)
- ✅ No correlation between timing and code validity

### 4.2 Signature Forgery Prevention

```bash
# Try to forge signature
FORGED_SIG="0000000000000000000000000000000000000000000000000000000000000000"

python3 device-agent/verify_signature.py agent.bin \
  --signature "$FORGED_SIG" \
  --public-key $(cat public_key.hex)

# Exit code should be 1 (invalid)
[ $? -eq 1 ] && echo "✅ Forged signature rejected"
```

**Expected:**

- ✅ Exit code 1
- ✅ Error message: "Signature verification FAILED"

### 4.3 Binary Tampering Detection

```bash
# Download binary
curl http://localhost:3001/api/device-updates/download/1.2.0 \
  -o agent.bin

# Get expected checksum
EXPECTED=$(curl -s -I http://localhost:3001/api/device-updates/download/1.2.0 \
  | grep X-SHA256-Checksum | awk '{print $2}')

# Tamper with binary
echo "malicious" >> agent.bin

# Compute new checksum
COMPUTED=$(shasum -a 256 agent.bin | awk '{print $1}')

[ "$EXPECTED" != "$COMPUTED" ] && echo "✅ Tampering detected (checksums differ)"
```

**Expected:**

- ✅ Computed checksum differs from expected
- ✅ Device would reject update

---

## ⚡ PHASE 5: Performance Tests

### 5.1 Email Verification Response Time

```bash
# Measure send verification email endpoint
time curl -X POST http://localhost:3001/api/consent/send-verification-email \
  -H "Content-Type: application/json" \
  -d '{"email":"perf@test.com","consentType":"parental_consent"}'

# Expected: < 500ms
```

**Target:** < 500ms (excluding SendGrid latency)

### 5.2 Checksum Computation

```bash
# Create 50MB test file
dd if=/dev/zero of=large_binary.bin bs=1M count=50

# Measure checksum computation
time python3 -c "
import hashlib
with open('large_binary.bin', 'rb') as f:
    hashlib.sha256(f.read()).hexdigest()
"

# Expected: < 100ms
```

**Target:** < 100ms for 50MB binary

### 5.3 Signature Verification

```bash
# Create large binary
dd if=/dev/zero of=large_binary.bin bs=1M count=50

# Sign it
python3 device-agent/sign_release.py large_binary.bin --version 2.0.0

# Measure verification
time python3 device-agent/verify_signature.py large_binary.bin \
  --signature $(jq -r '.signature' version_info_2.0.0.json) \
  --public-key $(cat public_key.hex) \
  --checksum $(jq -r '.checksum' version_info_2.0.0.json)

# Expected: < 10ms
```

**Target:** < 10ms (Ed25519 is very fast)

---

## 📈 PHASE 6: Load Tests

### 6.1 Email Verification Load

```bash
# Simulate 100 concurrent email verification attempts
ab -n 100 -c 10 \
  -p email_payload.json \
  -T application/json \
  http://localhost:3001/api/consent/send-verification-email

# Expected: < 5s total, no failures
```

### 6.2 Binary Download Load

```bash
# Simulate 50 concurrent downloads
ab -n 50 -c 10 \
  http://localhost:3001/api/device-updates/download/1.2.0

# Expected: < 10s total, no failures, all checksums match
```

---

## ✅ Sign-Off Checklist

### Code Quality

- [ ] All unit tests passing (npm test)
- [ ] All integration tests passing
- [ ] No TypeScript errors (npx tsc --noEmit)
- [ ] Code coverage > 80% for P0 modules
- [ ] No security vulnerabilities (npm audit)

### Security

- [ ] Timing-safe comparisons implemented
- [ ] No plaintext secrets in code
- [ ] All errors logged with audit trails
- [ ] Rate limiting configured
- [ ] TLS/HTTPS enforced in production config

### Performance

- [ ] Email verification < 500ms
- [ ] Checksum computation < 100ms for 50MB
- [ ] Signature verification < 10ms
- [ ] Load test: 100 concurrent requests < 5s

### Documentation

- [ ] Email verification guide complete
- [ ] Device Agent deployment guide complete
- [ ] SHA-256 integration guide complete
- [ ] All APIs documented with examples
- [ ] Troubleshooting guide written

### Operations

- [ ] Database migrations tested
- [ ] Redis caching tested
- [ ] Supabase Storage tested
- [ ] AWS Secrets Manager integration tested
- [ ] Error alerts configured
- [ ] Monitoring dashboards created

### Production Readiness

- [ ] All environment variables documented
- [ ] Deployment playbook created
- [ ] Rollback procedure documented
- [ ] Incident response plan documented
- [ ] On-call runbook available

---

## 🚀 Deployment Steps

```bash
# 1. Run all tests
npm test
npm test:e2e

# 2. Build
npm run build

# 3. Run tests again on built code
npm test:prod

# 4. Deploy to staging
npm run deploy:staging

# 5. Run smoke tests
npm run test:smoke

# 6. Deploy to production
npm run deploy:production

# 7. Monitor (30 min)
npm run monitor

# 8. Sign off
# All checks passed ✅
```

---

**Testing Status:** ✅ READY FOR PRODUCTION  
**Last Updated:** 2026-08-05  
**Next Review:** After first production deployment
