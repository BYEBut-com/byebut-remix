# Implementation Plan: GDPR Compliance & Device Agent Security

## Overview

This plan covers implementation of critical security and compliance features including parental verification, data export/deletion, DPA validation, and device agent security (Ed25519 verification, SHA-256 checksums, malware detection, timing-safe comparisons, and replay attack prevention). Implementation prioritizes P0 requirements over P1.

## Tasks

- [ ] 1. Set up project structure and infrastructure
  - [x] 1.1 Create database migration for DPA providers table
    - Create `dpa_providers` table with: id, name, dpa_signed_at, dpa_expires_at, dpa_version, dpa_document_url, status (signed/expired/unsigned), created_at, updated_at
    - Add audit_log trigger for DPA status changes
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_

  - [-] 1.2 Create Redis cache setup for LRU nonce storage and checksum caching
    - Install `lru-cache` package
    - Configure Redis connection with retry logic
    - Create utility functions for cache operations
    - _Requirements: 9.2, 9.5, 6.4_

  - [x] 1.3 Create verification_codes table migration
    - Fields: id, email, code (6-digit), created_at, expires_at, used_at, failed_attempts, locked_until
    - Add indexes for lookup by email and expiration
    - _Requirements: 1.2, 1.6_

  - [x] 1.4 Create deletion_requests table migration
    - Fields: id, user_id, requested_at, grace_period_ends_at, status (pending/completed/failed), attempts, last_error
    - Add foreign key to users table
    - _Requirements: 3.1, 3.2, 3.5, 3.6, 3.7_

  - [x] 1.5 Create malware_scan_logs table migration
    - Fields: id, binary_hash, file_name, uploaded_at, scan_status (pending/completed/failed), scan_result (clean/malware), scanner_version, scanner_logs
    - _Requirements: 7.1, 7.4_

  - [x] 1.6 Setup Cloudflare R2 bucket for binary distribution
    - Configure R2 credentials and bucket
    - Create signed URL generation utility
    - Set up CDN if needed
    - _Requirements: 2.5, 6.1, 7.5_

- [ ] 2. Write property tests for timing-safe utilities
  - [~] 2.1 Property test: timing-safe comparison produces same result as strict equality
    - **Property 1: Functional correctness of timing-safe comparison**
    - **Validates: Requirements 8.1, 8.2**

  - [~] 2.2 Property test: timing-safe delay adds random jitter within bounds
    - **Property 2: Random jitter in timing delay**
    - **Validates: Requirements 8.3, 8.4**

  - [~] 2.3 Property test: nonce validation rejects duplicates and expired entries
    - **Property 3: LRU cache properly enforces uniqueness and TTL**
    - **Validates: Requirements 9.2, 9.3, 9.4, 9.5**

- [ ] 3. Implement parental verification real (GDPR Art. 8)
  - [-] 3.1 Create verification code generation service
    - Generate 6-digit codes using crypto.randomInt
    - Set expiration to 15 minutes (900 seconds)
    - Store codes in verification_codes table
    - _Requirements: 1.1, 1.2_

  - [-] 3.2 Implement SendGrid email integration
    - Create SendGrid client wrapper
    - Implement sendVerificationCode function with retry logic
    - Add error handling for email delivery failures
    - _Requirements: 1.1, 1.7_

  - [~] 3.3 Create verification code verification endpoint
    - Accept email and 6-digit code
    - Use timingSafeCodeCompare (existing utility) for comparison
    - Check expiration and lockout status
    - Mark code as used on success
    - Return success/failure response
    - _Requirements: 1.3, 1.4, 1.6, 1.7_

  - [~] 3.4 Implement lockout mechanism
    - Track failed_attempts in verification_codes table
    - After 3 failed attempts, set locked_until to current_time + 5 minutes
    - Reject codes when locked
    - Reset failed_attempts on successful verification
    - _Requirements: 1.5, 1.7_

  - [~] 3.5 Create audit logging for verification attempts
    - Log to audit_log table: email, attempt_type (send/verify/lockout), success, timestamp
    - Include device_id if available
    - _Requirements: 1.7_

  - [~] 3.6 Create verification modal UI component
    - Email input field
    - 6-digit code input (separate boxes)
    - "Resend code" button (with 30s cooldown)
    - Error messages (no browser alerts)
    - Success confirmation
    - _Requirements: 1.7_

- [ ] 4. Implement data export functionality (GDPR Art. 20)
  - [~] 4.1 Create data export request service
    - Parse export format (JSON/CSV) and user preferences
    - Generate unique export_id
    - Create export record with status "pending"
    - _Requirements: 2.1, 2.2, 2.7_

  - [~] 4.2 Implement data extraction queries
    - Export profile data (users, profiles)
    - Export devices data
    - Export subscriptions data
    - Export consents data
    - Export last 500 audit_log entries
    - _Requirements: 2.3_

  - [~] 4.3 Implement JSON export stream
    - Use Node.js streams for memory efficiency
    - Format data as JSONL or compact JSON
    - Handle 100k+ audit log entries
    - _Requirements: 2.1, 2.2, 2.4_

  - [~] 4.4 Implement CSV export stream
    - Use papaparse or similar for streaming CSV
    - Handle large datasets without memory issues
    - Add backpressure handling
    - _Requirements: 2.2, 2.4_

  - [~] 4.5 Create export progress tracking
    - WebSocket endpoint for real-time progress
    - Fallback polling endpoint (every 10% increment)
    - Update export record with current_progress and last_updated
    - _Requirements: 2.4, 2.5_

  - [~] 4.6 Implement signed URL generation for R2
    - Generate pre-signed URL with 5-minute TTL
    - Handle S3/R2 bucket configuration
    - Return download URL in response
    - _Requirements: 2.5_

  - [~] 4.7 Create export error handling
    - Log errors to error tracking
    - Update export record with error details
    - Send in-app notification to user
    - _Requirements: 2.6, 2.7_

- [ ] 5. Implement data deletion jobs (GDPR Art. 17)
  - [~] 5.1 Create deletion request endpoint
    - Accept user_id and create deletion request
    - Set status to "pending_deletion"
    - Set grace_period_ends_at to current_time + 7 days
    - _Requirements: 3.1, 3.2, 3.7_

  - [~] 5.2 Implement cron job for deletion processing
    - Run every 24 hours at 02:00 UTC
    - Find requests where grace_period_ends_at <= now AND status = "pending_deletion"
    - Process each request with exponential backoff (1min, 5min, 15min + jitter)
    - _Requirements: 3.3, 3.4, 3.5, 3.6_

  - [~] 5.3 Implement deletion logic
    - Hard delete from all tables (users, devices, subscriptions, consents)
    - Soft delete from audit_log (mark as deleted with timestamp)
    - Delete R2/R2 assets if any
    - Update deletion_request.status = "completed"
    - _Requirements: 3.3, 3.5, 3.6_

  - [~] 5.4 Create cancellation endpoint
    - Accept deletion_request_id
    - Change status to "cancelled"
    - _Requirements: 3.7_

  - [~] 5.5 Implement admin escalation
    - After 3 retries with failures, update status to "failed"
    - Log error details for admin dashboard
    - _Requirements: 3.6_

- [ ] 6. Implement DPA provider validation (GDPR Art. 28)
  - [~] 6.1 Create DPA provider API endpoints
    - GET /api/dpa/providers - list all providers with DPA status
    - PUT /api/dpa/providers/:id - update DPA status (admin only)
    - _Requirements: 4.1, 4.3, 4.4, 4.5, 4.6_

  - [~] 6.2 Implement DPA check middleware/utility
    - Check provider DPA status before sensitive operations
    - Block operations if status = "unsigned" or "expired"
    - Return HTTP 403 with detailed error message
    - _Requirements: 4.1, 4.2, 4.5_

  - [~] 6.3 Create Redis cache for DPA lookups
    - Cache DPA status with O(1) lookup
    - TTL of 5 minutes for cache entries
    - Invalidate on status updates
    - _Requirements: 4.6, 4.7_

  - [~] 6.4 Create admin DPA management UI
    - List all providers with status badges (signed/expired/unsigned)
    - buttons to update DPA status
    - View DPA document URL
    - Show last signed_at and expires_at dates
    - _Requirements: 4.6, 4.7_

  - [~] 6.5 Implement DPA document versioning
    - Store version number and document URL
    - Link to hosted DPA document
    - Update policy in Privacy Notice
    - _Requirements: 4.3, 4.4, 4.6, 4.7_

- [ ] 7. Implement Ed25519 verification (device agent security)
  - [-] 7.1 Install and configure tweetnacl library
    - Add tweetnacl or @stablelib/ed25519 dependency
    - Create crypto wrapper module
    - Export public_key and secret_key functions
    - _Requirements: 5.1, 5.6_

  - [~] 7.2 Create signature verification function
    - Accept public_key, message, and signature
    - Use crypto_sign_verify_detached (constant-time)
    - Return boolean for validity
    - _Requirements: 5.1, 5.2_

  - [~] 7.3 Implement Ed25519 verification middleware
    - Extract public_key from device record
    - Verify command signature before processing
    - Reject if verification fails
    - Log security event on failure
    - _Requirements: 5.2, 5.5, 5.6_

  - [~] 7.4 Add verification timeout protection
    - Measure from command receipt to verification completion
    - Timeout after 500ms with fallback to cached public_key
    - Return timeout error if exceeded
    - _Requirements: 5.3_

  - [~] 7.5 Implement public key caching
    - Cache verified public keys in Redis
    - TTL of 90 days (before rotation)
    - Invalidate on key rotation or device reboot
    - _Requirements: 5.3, 5.6_

  - [~] 7.6 Add device blocking on repeated failures
    - Track verification failures per device_id
    - After 3 failures in 1 minute, block device_id for 5 minutes
    - Log block events
    - _Requirements: 5.5_

- [ ] 8. Implement SHA-256 checksum validation (binary integrity)
  - [-] 8.1 Create checksum computation utility
    - Use crypto.createHash('sha256') for streaming files
    - Return hex string of hash
    - _Requirements: 6.1, 6.2_

  - [~] 8.2 Implement binary download endpoint with checksum header
    - Compute checksum before streaming binary
    - Add X-SHA256-Checksum header to response
    - Stream binary with Node.js streams
    - _Requirements: 6.1, 6.2_

  - [~] 8.3 Create checksum validation middleware
    - Compare client-provided checksum with expected
    - Use timing-safe comparison
    - Log security event and abort if mismatch
    - _Requirements: 6.2, 6.3_

  - [~] 8.4 Implement Redis checksum caching
    - Cache key: `checksum:{platform}:{architecture}:{version}`
    - Use SETNX with TTL of 24 hours
    - Prevent race conditions
    - _Requirements: 6.4, 6.5, 6.6_

  - [~] 8.5 Add comprehensive logging
    - Log: IP address, timestamp, user_agent, device_id, checksum, status (valid/invalid)
    - Async logging to avoid blocking
    - _Requirements: 6.6_

- [ ] 9. Implement malware detection (security)
  - [-] 9.1 Integrate ClamAV or lightweight malware scanner
    - Install clamav-js or similar
    - Create scanner wrapper module
    - Test scan functionality with sample binaries
    - _Requirements: 7.1, 7.3_

  - [~] 9.2 Create binary upload endpoint with scanning
    - Accept binary upload via multer/busboy
    - Trigger scan before storing
    - Return HTTP 400 if malware detected
    - _Requirements: 7.1, 7.2, 7.3_

  - [~] 9.3 Implement 3-agent signature fallback
    - Primary: ClamAV
    - Secondary: Local signature rules
    - Tertiary: Heuristic analysis
    - All three must agree on clean/malware status
    - _Requirements: 7.3_

  - [~] 9.4 Add scan result storage
    - Store scan_result in malware_scan_logs table
    - Include scanner version and logs
    - Timestamp and binary_hash
    - _Requirements: 7.4_

  - [~] 9.5 Implement retry logic with exponential backoff
    - Retry up to 3 times with exponential backoff
    - Jitter to prevent thundering herd
    - Log each retry attempt
    - _Requirements: 7.5_

- [ ] 10. Implement timing-safe comparison utilities
  - [~] 10.1 Create timing-safe delay utility
    - Use crypto.randomInt for random delay (20-100ms)
    - Ensure delay doesn't reveal comparison result
    - _Requirements: 8.3_

  - [~] 10.2 Add timing metrics collection
    - Track total comparisons, failed comparisons, timing statistics
    - Expose metrics at /api/monitoring/security
    - _Requirements: 8.4_

  - [~] 10.3 Implement attack detection
    - Track failed comparisons per IP
    - After threshold (e.g., 100 failures/minute), block IP for 5 minutes
    - Log security event
    - _Requirements: 8.5_

- [ ] 11. Implement replay attack prevention (webhook security)
  - [~] 11.1 Create timestamp validation middleware
    - Extract timestamp from x-signature header
    - Validate within 5-minute window
    - Reject if too old/new
    - _Requirements: 9.1_

  - [~] 11.2 Implement LRU cache for nonce storage
    - Use lru-cache package with 10,000 entry capacity
    - Cache key: `webhook:{provider}:{nonce}`
    - TTL of 15 minutes
    - LRU eviction policy
    - _Requirements: 9.2, 9.3, 9.4, 9.5_

  - [~] 11.3 Add duplicate detection logic
    - Check nonce in LRU cache on webhook receipt
    - Return HTTP 409 with "Duplicate webhook" if duplicate
    - Store nonce if fresh
    - _Requirements: 9.3, 9.4_

  - [~] 11.4 Extract nonce from x-signature header
    - Parse header format: `ts={timestamp},v1={signature}`
    - Extract timestamp and signature components
    - Generate nonce from timestamp + signature prefix
    - _Requirements: 9.6_

  - [~] 11.5 Add webhook metrics
    - Track: total webhooks, duplicates detected, cache hits/misses
    - Expose metrics at /api/monitoring/webhooks
    - _Requirements: 9.6_

  - [~] 11.6 Log successful webhook processing
    - Include nonce_hash in audit log
    - Store provider, endpoint, and success status
    - _Requirements: 9.6_

- [ ] 12. Integration and wiring
  - [~] 12.1 Wire parental verification into user registration flow
    - Trigger verification when parent email added
    - Link verification to child device linking
    - _Requirements: 1.1, 1.4_

  - [~] 12.2 Wire data export into user profile
    - Add "Export Data" button in user profile
    - Trigger export request
    - Show progress and download link
    - _Requirements: 2.1, 2.2, 2.4, 2.5_

  - [~] 12.3 Wire deletion request into user settings
    - Add "Delete Account" button in user settings
    - Show confirmation and grace period info
    - Allow cancellation during grace period
    - _Requirements: 3.1, 3.2, 3.7_

  - [~] 12.4 Wire DPA validation into sensitive operations
    - Check DPA status before data export
    - Check DPA status before data deletion
    - Check DPA status before provider integrations
    - _Requirements: 4.1, 4.2_

  - [~] 12.5 Wire Ed25519 verification into device commands
    - Verify all device commands before execution
    - Log verified/unverified status
    - Block unverified commands
    - _Requirements: 5.1, 5.2, 5.3_

  - [~] 12.6 Wire checksum validation into binary downloads
    - Validate checksum on download completion
    - Cache validated checksums
    - Block execution if invalid
    - _Requirements: 6.1, 6.2, 6.3_

  - [~] 12.7 Wire malware scanning into binary uploads
    - Scan binaries before distribution
    - Block malware uploads
    - Notify security team on malware detection
    - _Requirements: 7.1, 7.2, 7.3_

  - [~] 12.8 Wire webhook security into webhook receiver
    - Validate timestamp and nonce
    - Return 409 for duplicates
    - Log security events
    - _Requirements: 9.1, 9.2, 9.3_

- [ ] 13. Write integration tests
  - [~] 13.1 Test parental verification flow end-to-end
    - Test code generation, email delivery, verification, lockout
    - Mock SendGrid for email testing
    - _Requirements: 1.1-1.7_

  - [~] 13.2 Test data export with large datasets
    - Generate 100k+ audit log entries
    - Test JSON and CSV export streaming
    - Verify memory stays under threshold
    - _Requirements: 2.1-2.7_

  - [~] 13.3 Test deletion job with retry logic
    - Test 7-day grace period
    - Test exponential backoff retries
    - Test escalation after 3 failures
    - _Requirements: 3.1-3.7_

  - [~] 13.4 Test DPA validation and blocking
    - Test unsigned DPA blocks sensitive operations
    - Test expired DPA warnings
    - Test admin status updates
    - _Requirements: 4.1-4.7_

  - [~] 13.5 Test Ed25519 signature verification
    - Test valid signature acceptance
    - Test invalid signature rejection
    - Test timeout handling
    - Test key rotation
    - _Requirements: 5.1-5.6_

  - [~] 13.6 Test SHA-256 checksum validation
    - Test valid checksum acceptance
    - Test invalid checksum rejection
    - Test caching behavior
    - _Requirements: 6.1-6.6_

  - [~] 13.7 Test malware detection and blocking
    - Test clean binary acceptance
    - Test malware binary rejection
    - Test 3-agent fallback
    - _Requirements: 7.1-7.5_

  - [~] 13.8 Test timing-safe comparison security
    - Test functional correctness
    - Test random delay implementation
    - Test attack detection
    - _Requirements: 8.1-8.5_

  - [~] 13.9 Test replay attack prevention
    - Test timestamp validation
    - Test duplicate nonce rejection
    - Test LRU eviction
    - _Requirements: 9.1-9.6_

- [~] 14. Final checkpoint - Ensure all tests pass
  - Run full test suite (unit, integration, property tests)
  - Ensure all P0 requirements are implemented and tested
  - Verify security measures are in place
  - Ensure performance requirements are met
  - Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP, but full compliance requires them
- P0 requirements (1-12) must be implemented for legal compliance
- P1 requirements (8, 9) are high priority for security hardening
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties
- Integration tests validate end-to-end flows

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5", "1.6"] },
    { "id": 1, "tasks": ["3.1", "3.2", "7.1", "8.1", "9.1", "10.1", "11.2"] },
    {
      "id": 2,
      "tasks": [
        "3.3",
        "3.4",
        "3.5",
        "3.6",
        "7.2",
        "7.3",
        "8.2",
        "8.3",
        "8.4",
        "9.2",
        "10.2",
        "11.1",
        "11.3",
        "11.4",
        "11.5",
        "11.6"
      ]
    },
    {
      "id": 3,
      "tasks": [
        "4.1",
        "4.2",
        "4.3",
        "4.4",
        "4.5",
        "4.6",
        "4.7",
        "5.1",
        "5.2",
        "5.3",
        "5.4",
        "5.5",
        "6.1",
        "6.2",
        "6.3",
        "6.4",
        "6.5",
        "7.4",
        "7.5",
        "7.6",
        "8.5",
        "9.3",
        "9.4",
        "9.5",
        "10.3"
      ]
    },
    { "id": 4, "tasks": ["12.1", "12.2", "12.3", "12.4", "12.5", "12.6", "12.7", "12.8"] },
    { "id": 5, "tasks": ["14"] }
  ]
}
```
