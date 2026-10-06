# GDPR Compliance & Device Agent Security Requirements

## Introduction

This specification defines the requirements for implementing critical security and compliance features to meet GDPR (EU) and LGPD (Brazil) regulatory requirements, plus harden device agent security against tampering and replay attacks.

## Requirements

### Requirement 1: Parental Verification Real (Art. 8 Compliance)

**User Story:** As a parent, I need to verify my identity through real email verification, so that my children's accounts are properly protected under GDPR Art. 8.

#### Acceptance Criteria

1. WHEN a parent initiates parental verification THEN the system SHALL send a 6-digit verification code to their email address via real SMTP (SendGrid)
2. WHEN a verification code is sent THEN it SHALL expire after 15 minutes (900 seconds)
3. WHEN a verification code is entered THEN the system SHALL use timing-safe comparison to prevent timing attacks
4. WHEN verification succeeds THEN the system SHALL mark the parent email as verified and allow child device linking
5. WHEN verification fails 3 times THEN the system SHALL lock the verification attempt for 5 minutes
6. WHEN a code expires or is used THEN the system SHALL invalidate it to prevent replay
7. WHEN verification fails THEN the system SHALL show custom modal UI (no browser alerts) with retry option

#### Non-Functional Requirements

- Email delivery must complete within 30 seconds
- Verification flow must be accessible in both web and mobile contexts
- All verification attempts must be logged to audit_log table
- Rate limit: max 3 codes per email per minute

---

### Requirement 2: Data Export (Art. 20 - Data Portability)

**User Story:** As a user, I need to export all my data in structured formats, so that I can migrate to another service or verify what data ByeBut stores.

#### Acceptance Criteria

1. WHEN a user requests data export THEN the system SHALL provide JSON format (GDPR compliant structure)
2. WHEN a user requests CSV export THEN the system SHALL stream large datasets to avoid memory issues
3. WHEN export is requested THEN the system SHALL include: profile, devices, subscriptions, consents, audit_log entries (last 500)
4. WHEN export is in progress THEN the system SHALL provide progress indicator via WebSocket or polling
5. WHEN export completes THEN the system SHALL return download URL with signed S3/R2 URL
6. WHEN export fails THEN the system SHALL log error and notify user via in-app notification
7. WHEN export contains sensitive data THEN the system SHALL redact or encrypt based on user preferences

#### Non-Functional Requirements

- Export must handle 100k+ audit log entries without memory issues
- Streaming must use Node.js streams with backpressure handling
- Progress updates must occur every 10% increment
- Maximum export generation time: 30 seconds
- Signed URL TTL: 5 minutes

---

### Requirement 3: Data Deletion Jobs (Art. 17 - Right to Erasure)

**User Story:** As a user, I need to request account deletion, so that I can exercise my GDPR right to be forgotten.

#### Acceptance Criteria

1. WHEN a user requests deletion THEN the system SHALL create a deletion request with 7-day grace period
2. WHEN deletion request is created THEN the system SHALL mark user account as "pending_deletion"
3. WHEN 7-day grace period expires THEN the system SHALL run deletion job to remove all user data
4. WHEN deletion job runs THEN it SHALL attempt up to 3 retries with exponential backoff (1min, 5min, 15min)
5. WHEN deletion completes successfully THEN the system SHALL update deletion_request.status = "completed"
6. WHEN deletion fails after 3 retries THEN the system SHALL escalate to admin dashboard with error details
7. WHEN a deletion request is pending THEN the user SHALL be able to cancel it via API

#### Non-Functional Requirements

- Cron job must run every 24 hours at a fixed time (e.g., 02:00 UTC)
- Exponential backoff must use jitter to prevent thundering herd
- Deletion must be hard delete from database and soft delete from audit_log (marked as deleted)
- All deletion operations must be logged to audit_log with success/failure

---

### Requirement 4: DPA Provider Validation (Art. 28 - Processor Obligations)

**User Story:** As a system administrator, I need to verify that all third-party providers have signed DPAs, so that we remain GDPR compliant when processing EU citizen data.

#### Acceptance Criteria

1. WHEN a DPA-aware operation is initiated THEN the system SHALL check if provider has signed DPA
2. WHEN provider DPA status is "unsigned" THEN the system SHALL block sensitive operations (data export, deletion, sharing)
3. WHEN a DPA is signed or renewed THEN the system SHALL update provider DPA record with signed_at timestamp
4. WHEN provider DPA expires THEN the system SHALL set status to "expired" and warn admin
5. WHEN DPA validation fails THEN the system SHALL log security event and return HTTP 403 with detailed error
6. WHEN admin updates DPA status THEN the system SHALL audit-log the change with admin_id and timestamp

#### Non-Functional Requirements

- DPA check must be O(1) lookup (cache in Redis or in-memory map)
- Admin UI must show all providers with DPA status (signed/expired/unsigned)
- DPA document must be versioned and linkable
- Policy must be documented in Privacy Notice

---

### Requirement 5: Ed25519 Verification (Art. 32 - Security of Processing)

**User Story:** As a device agent, I need to verify parent signatures using Ed25519, so that only authorized parents can control child devices.

#### Acceptance Criteria

1. WHEN a device receives a signed command THEN the system SHALL verify the Ed25519 signature using public key
2. WHEN signature verification fails THEN the system SHALL reject command and log security event
3. WHEN verification takes longer than 500ms THEN the system SHALL timeout and reject (with fallback to cached public key)
4. WHEN verification succeeds THEN the system SHALL mark command as "verified" in audit_log
5. WHEN signature verification fails 3 times in 1 minute THEN the system SHALL temporarily block device_id
6. WHEN device reboots or key rotation happens THEN the system SHALL invalidate all cached signatures

#### Non-Functional Requirements

- Signature verification must use tweetnacl/crypto.js library (constant-time)
- Timeout must be measured from command receipt to verification completion
- Failure logging must include device_id, timestamp, and error code
- Public key must be rotated every 90 days with automatic rollback

---

### Requirement 6: SHA-256 Checksum (Binary Integrity)

**User Story:** As a security engineer, I need to verify binary checksums before execution, so that we prevent tampered or corrupted agent binaries.

#### Acceptance Criteria

1. WHEN a binary is downloaded THEN the system SHALL return SHA-256 checksum in response header
2. WHEN client receives binary THEN the system SHALL validate checksum matches expected value
3. WHEN checksum validation fails THEN the system SHALL log security event and abort execution
4. WHEN binary is verified THEN the system SHALL cache checksum in Redis/memcache with TTL of 24 hours
5. WHEN checksum cache expires THEN the system SHALL re-verify on next download
6. WHEN metadata is logged THEN the system SHALL include: IP address, timestamp, user_agent, device_id

#### Non-Functional Requirements

- Checksum validation must use crypto.createHash('sha256') with timing-safe comparison
- Redis cache must use SETNX with TTL to prevent race conditions
- Cache key format: `checksum:{platform}:{architecture}:{version}`
- Logging must be async to avoid blocking binary download

---

### Requirement 7: Malware Detection (Security)

**User Story:** As a security team member, I need to scan device agent binaries for malware, so that we protect users from malicious code.

#### Acceptance Criteria

1. WHEN a binary is uploaded to distribution endpoint THEN the system SHALL scan it with ClamAV or lightweight signature library
2. WHEN malware is detected THEN the system SHALL abort upload and return HTTP 400 with error details
3. WHEN malware is detected THEN the system SHALL trigger 3-agent signature fallback (ClamAV + local rules + heuristic)
4. WHEN scan completes successfully THEN the system SHALL store scan result with timestamp and scanner version
5. WHEN a scan fails THEN the system SHALL retry up to 3 times with exponential backoff

#### Non-Functional Requirements

- Scan must complete within 2 seconds for binaries < 10MB
- Lightweight fallback library must be embedded (no external dependencies during runtime)
- Scan results must be stored in malware_scan_logs table
- Alert must be sent to security team if malware is detected

---

### Requirement 8: Timing-Safe Comparison (Timing Attack Prevention)

**User Story:** As a security engineer, I need to ensure all signature comparisons are timing-safe, so that we prevent timing attacks on webhook signatures.

#### Acceptance Criteria

1. WHEN comparing webhook signatures THEN the system SHALL use crypto.timingSafeEqual (constant-time)
2. WHEN comparing buffers of different lengths THEN the system SHALL still perform constant-time comparison
3. WHEN signature validation fails THEN the system SHALL add random delay (20-100ms) to prevent timing leaks
4. WHEN metrics are collected THEN the system SHALL track: total comparisons, failed comparisons, timing statistics
5. WHEN an attack is detected THEN the system SHALL log security event and block IP for 5 minutes

#### Non-Functional Requirements

- All HMAC comparisons must use timing-safe methods (no `===` or `==`)
- Delay must use crypto.randomInt for unpredictability
- Metrics must be available in `/api/monitoring/security` endpoint
- Blocklist must be stored in Redis with TTL

---

### Requirement 9: Replay Attack Prevention (Art. 32)

**User Story:** As a webhook consumer, I need to prevent replay attacks, so that duplicate webhook events don't cause double-processing.

#### Acceptance Criteria

1. WHEN a webhook is received THEN the system SHALL validate timestamp is within 5-minute window
2. WHEN timestamp is valid THEN the system SHALL check nonce in LRU cache (10,000 entries)
3. WHEN duplicate nonce is detected THEN the system SHALL return HTTP 409 (Conflict) with "Duplicate webhook"
4. WHEN nonce is fresh THEN the system SHALL store it in cache with 15-minute TTL
5. WHEN cache reaches capacity THEN the system SHALL evict oldest entries (LRU policy)
6. WHEN webhook is processed successfully THEN the system SHALL log success with nonce_hash

#### Non-Functional Requirements

- LRU cache must use Map with doubly-linked list (or lru-cache npm package)
- Cache key format: `webhook:{provider}:{nonce}`
- Nonce must be extracted from x-signature header (format: `ts={timestamp},v1={signature}`)
- Metrics must include: total webhooks, duplicates detected, cache hits/misses

---

## Compliance Mapping

| Requirement              | GDPR Article | LGPD Article | Status        |
| ------------------------ | ------------ | ------------ | ------------- |
| Parental Verification    | Art. 8       | -            | P0 - CRITICAL |
| Data Export              | Art. 20      | Art. 29      | P0 - CRITICAL |
| Data Deletion            | Art. 17      | Art. 28      | P0 - CRITICAL |
| DPA Validation           | Art. 28      | -            | P0 - CRITICAL |
| Ed25519 Verification     | Art. 32      | Art. 46      | P0 - CRITICAL |
| Replay Attack Prevention | Art. 32      | Art. 46      | P1 - HIGH     |
| Timing-Safe Comparison   | Art. 32      | Art. 46      | P1 - HIGH     |

---

## Technical Dependencies

### Backend Infrastructure

- Node.js 18+ with TypeScript
- PostgreSQL with Supabase
- Redis for caching (optional but recommended)
- Cloudflare R2 for binary distribution
- SendGrid for email delivery
- External service: Malware scanning (ClamAV or similar)

### Security Libraries

- `tweetnacl` or `@stablelib/ed25519` for Ed25519 signatures
- `crypto-browserify` or Node.js built-in `crypto` module
- `lru-cache` for nonce storage
- `multer` or `busboy` for binary upload streaming

### Testing Requirements

- Property-based tests for pure functions (verification, hashing, timing-safe)
- Integration tests for external services (SendGrid, Redis, R2)
- Example tests for specific scenarios (error cases, edge conditions)

---

## Out of Scope

- Physical security of data centers (Cloudflare/R2 responsibility)
- Employee background checks (HR responsibility)
- Periodic security audits (external consultant responsibility)
- Certifications (ISO 27001, SOC 2 - future roadmap)
