> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# P0 Fixes - Testing Guide

**Status:** Ready for Testing  
**Date:** August 5, 2026

---

## 🧪 Testing Checklist

### P0 #1: Email Verification (Parental Consent - GDPR Art. 8)

#### Step 1: Generate Verification Code

```bash
curl -X POST http://localhost:3001/api/consent/send-verification-email \
  -H "Content-Type: application/json" \
  -d '{
    "email": "parent@example.com",
    "consentType": "parental_consent"
  }'

# Expected Response (200 OK):
{
  "message": "Verification email sent",
  "expiresIn": 600
}
```

**What to check:**

- ✅ Response contains `message` field
- ✅ `expiresIn` = 600 seconds (10 minutes)
- ✅ Email should arrive in parent@example.com (check spam folder)
- ✅ Email contains 6-digit code
- ✅ Email has expiration warning

#### Step 2: Test Email Retry Logic

```bash
# Temporarily break SendGrid (remove API key from .env)
# Re-run Step 1
# Expected: Should retry 3 times with exponential backoff
# Check logs:
tail -f .logs/app.log | grep "Email send failed"
# Should see: "attempt: 1", "attempt: 2", "attempt: 3"
```

#### Step 3: Verify Email Code

```bash
# Extract 6-digit code from email
CODE="123456"

curl -X POST http://localhost:3001/api/consent/verify-email \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"parent@example.com\",
    \"code\": \"$CODE\"
  }"

# Expected Response (200 OK):
{
  "message": "Email verified successfully",
  "email": "parent@example.com"
}
```

**What to check:**

- ✅ Verification succeeds with correct code
- ✅ Returns email in response
- ✅ Try with wrong code → Should return 400 error

#### Step 4: Test Lockout (3 Failed Attempts)

```bash
# Try with wrong code 3 times
for i in {1..3}; do
  curl -X POST http://localhost:3001/api/consent/verify-email \
    -H "Content-Type: application/json" \
    -d '{
      "email": "parent@example.com",
      "code": "000000"
    }'
done

# On 3rd attempt, should get lockout message
# Expected: 429 Too Many Requests or 400 with lockout info

# Wait 5 minutes (or check if Redis deletes after lockout period)
sleep 300

# Should now accept correct code again
```

**Audit Log Check:**

```sql
SELECT * FROM audit_log
WHERE event_type LIKE '%consent%'
ORDER BY created_at DESC LIMIT 10;

-- Should see:
-- - consent_verification_attempt (failed)
-- - consent_verification_attempt (locked)
-- - consent_verification_attempt (success)
```

---

### P0 #2: Device Agent Ed25519 Signature

#### Step 1: Verify Script Works

```bash
cd device-agent

# Check if Python scripts exist
ls -la generate_ed25519_keys.py
ls -la sign_release.py

# Generate test keys
python3 generate_ed25519_keys.py
# Should create: private_key.hex, public_key.hex

# Expected output:
# ✅ Generated Ed25519 key pair
# ✅ private_key.hex created
# ✅ public_key.hex created
```

**What to check:**

- ✅ `private_key.hex` = 64 hex characters (32 bytes)
- ✅ `public_key.hex` = 64 hex characters (32 bytes)

#### Step 2: Sign Test Binary

```bash
# Create a small test binary
echo "test_binary_content" > test_agent_1.0.0.bin

# Sign it
python3 sign_release.py test_agent_1.0.0.bin \
  --version 1.0.0 \
  --download-url "http://localhost:3001/api/device-updates/download/1.0.0" \
  --changelog "Test release"

# Expected output:
# ✅ Private key loaded
# ✅ Checksum: abc123...
# ✅ Signature: def456...
# ✅ version_info_1.0.0.json created

# Check generated file
cat version_info_1.0.0.json
# Should contain:
# {
#   "version": "1.0.0",
#   "checksum": "...",
#   "signature": "...",
#   "size_bytes": 19,
#   "mandatory": false
# }
```

**What to check:**

- ✅ Signature is 128 hex characters (64 bytes)
- ✅ Checksum is 64 hex characters (32 bytes)
- ✅ version_info JSON is valid
- ✅ All fields present

#### Step 3: Verify Signature Cannot Be Forged

```bash
# Modify the binary
echo "modified" >> test_agent_1.0.0.bin

# Try to verify with old signature (should fail)
python3 verify_signature.py test_agent_1.0.0.bin \
  --signature $(grep signature version_info_1.0.0.json | cut -d'"' -f4) \
  --public-key $(cat public_key.hex)

# Expected: ❌ Signature verification FAILED
```

---

### P0 #3: SHA-256 Checksum Validation

#### Step 1: Test Endpoint Registration

```bash
# Verify route is registered
curl -X GET http://localhost:3001/api/device-updates/version \
  -H "platform: windows" \
  -H "architecture: x64"

# Expected Response (200 OK):
{
  "success": true,
  "data": {
    "version": "1.0.0",
    "releaseDate": "2026-08-05",
    "checksum": "abc123...",
    "signature": "def456...",
    "downloadUrl": "/api/device-updates/download/1.0.0",
    "sizeMb": 0.00018,
    "mandatory": false
  }
}
```

**What to check:**

- ✅ Endpoint responds with 200 OK
- ✅ Checksum is 64 hex chars
- ✅ Signature is 128 hex chars

#### Step 2: Download Binary with Checksum Headers

```bash
curl -X GET "http://localhost:3001/api/device-updates/download/1.0.0?platform=windows&architecture=x64" \
  -o downloaded_agent.bin \
  -v

# Check response headers:
# Expected headers:
# X-SHA256-Checksum: abc123...
# X-Ed25519-Signature: def456...
# X-Download-Size: 19
# Content-Type: application/octet-stream
```

**What to check:**

- ✅ Status code 200
- ✅ All crypto headers present
- ✅ Binary data received

#### Step 3: Verify Checksum Client-Side

```bash
# Compute checksum of downloaded file
COMPUTED=$(shasum -a 256 downloaded_agent.bin | cut -d' ' -f1)
echo "Computed: $COMPUTED"

# Extract from header (from previous curl output)
EXPECTED="abc123..."
echo "Expected: $EXPECTED"

# Verify they match
if [ "$COMPUTED" = "$EXPECTED" ]; then
  echo "✅ Checksum matches!"
else
  echo "❌ Checksum mismatch!"
fi
```

**What to check:**

- ✅ Computed checksum matches header value
- ✅ File was not corrupted in transit

#### Step 4: Test Checksum Mismatch Detection

```bash
# Simulate network corruption - modify binary after download
echo "corrupted" >> downloaded_agent.bin

# Try to verify integrity on backend
curl -X POST http://localhost:3001/api/device-updates/verify-integrity \
  -H "Content-Type: application/json" \
  -d '{
    "version": "1.0.0",
    "platform": "windows",
    "architecture": "x64",
    "checksum": "computed_corrupted_hash_here",
    "signatureValid": false,
    "deviceId": "TEST123"
  }'

# Expected Response (400):
{
  "error": "SIGNATURE_INVALID",
  "message": "Binary signature verification failed"
}
```

**What to check:**

- ✅ Backend rejects corrupted binary
- ✅ Audit log records failed checksum

---

## 🔍 Audit Log Verification

### Check all security events

```sql
-- All device update events
SELECT event_type, count(*) as count
FROM audit_log
WHERE event_type LIKE '%binary%' OR event_type LIKE '%checksum%'
GROUP BY event_type
ORDER BY created_at DESC;

-- All consent events
SELECT event_type, actor_type, count(*) as count
FROM audit_log
WHERE event_type LIKE '%consent%'
GROUP BY event_type, actor_type
ORDER BY created_at DESC;
```

### Expected audit entries:

- ✅ `binary_downloaded` - when device downloads binary
- ✅ `binary_checksum_mismatch` - if checksum fails
- ✅ `binary_integrity_verified` - when device confirms verification
- ✅ `consent_verification_attempt` - each code verification attempt
- ✅ `email_send_failed` - if SendGrid fails

---

## 🚀 End-to-End Flow Test

### Complete Device Update Workflow

```bash
# 1. Generate/sign binary (done in P0 #2)

# 2. Check for updates (P0 #3 Step 1)
curl -X GET "http://localhost:3001/api/device-updates/version?platform=windows&architecture=x64&deviceId=TEST123"

# 3. Download binary (P0 #3 Step 2)
curl -X GET "http://localhost:3001/api/device-updates/download/1.0.0?platform=windows&architecture=x64&deviceId=TEST123" \
  -o agent.bin

# 4. Verify checksum locally (P0 #3 Step 3)
shasum -a 256 agent.bin

# 5. Report back to server (P0 #3 Step 4)
curl -X POST http://localhost:3001/api/device-updates/verify-integrity \
  -H "Content-Type: application/json" \
  -d '{
    "version": "1.0.0",
    "platform": "windows",
    "architecture": "x64",
    "checksum": "computed_hash",
    "signatureValid": true,
    "deviceId": "TEST123"
  }'

# Expected: All steps succeed (200 OK)
```

---

## 🔐 Security Test Cases

### Test: Timing Attack Resistance

```bash
# Try to guess verification code through timing differences
time curl -X POST http://localhost:3001/api/consent/verify-email \
  -d '{"email":"parent@example.com","code":"000000"}' &
time curl -X POST http://localhost:3001/api/consent/verify-email \
  -d '{"email":"parent@example.com","code":"123456"}' &

# Both should take ~same time (constant-time comparison)
```

### Test: Replay Attack Prevention

```bash
# Fetch version info twice with same parameters
curl -X GET "http://localhost:3001/api/device-updates/version?platform=windows&architecture=x64&deviceId=TEST123"
curl -X GET "http://localhost:3001/api/device-updates/version?platform=windows&architecture=x64&deviceId=TEST123"

# Both should return same version but with fresh timestamp
```

### Test: Man-in-Middle Prevention

```bash
# If HTTPS not enforced in dev, manually verify:
# 1. All sensitive endpoints require HTTPS in production
# 2. Checksum validation prevents binary tampering
# 3. Signature validation prevents malware injection
```

---

## 📊 Performance Tests

### Email Send Latency (With Retry)

```bash
time curl -X POST http://localhost:3001/api/consent/send-verification-email \
  -H "Content-Type: application/json" \
  -d '{"email":"performance@example.com","consentType":"parental_consent"}'

# Expected: <500ms (without SendGrid retries)
# With retries: <5000ms
```

### Binary Download Performance

```bash
# Download 50MB binary
time curl -X GET "http://localhost:3001/api/device-updates/download/1.0.0" \
  -o big_binary.bin

# Expected: <2s for checksum verification
# Measured via X-Response-Time header (if added)
```

---

## 📋 Pre-Production Checklist

Before deploying to production:

- [ ] All 3 P0 fixes pass manual testing above
- [ ] Email verification working with real SendGrid account
- [ ] Device update endpoints have rate limiting
- [ ] Database migrations applied (device_agent_versions table)
- [ ] Supabase Storage bucket created (device-agent-binaries)
- [ ] Ed25519 private key stored in AWS Secrets Manager
- [ ] Public key embedded in device agent binary
- [ ] HTTPS enforced on all endpoints
- [ ] Security headers configured (HSTS, CSP)
- [ ] Audit logging verified working
- [ ] Monitoring alerts configured for failed checksums
- [ ] Load test passed (1000 devices downloading simultaneously)
- [ ] Penetration test passed (basic security review)

---

## ❌ Troubleshooting

### Email not being sent

```bash
# 1. Check SendGrid API key configured
echo $SENDGRID_API_KEY

# 2. Check logs for SendGrid errors
tail -f .logs/app.log | grep -i sendgrid

# 3. Verify email address is valid (not blacklisted)
# 4. Check spam folder in email
```

### Checksum mismatch on download

```bash
# 1. Verify binary not corrupted in storage
# 2. Ensure SHA-256 computed consistently
# 3. Check Redis caching not returning stale checksum
# 4. Verify file permissions allow reading from Supabase Storage
```

### Signature verification failing

```bash
# 1. Verify public key embedded in binary matches actual key
# 2. Ensure private key used for signing is same as public key
# 3. Check binary not modified after signing
# 4. Verify Ed25519 library versions match (PyNaCl server, dalek client)
```

---

## 📞 Support

For issues during testing:

- Backend: Check `server/routes/deviceUpdates.ts`
- Email: Check `server/routes/consent.ts`
- Signing: Check `device-agent/sign_release.py`
- Integration: See `DEVICE_AGENT_SECURITY_INTEGRATION.md`
