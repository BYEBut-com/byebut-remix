# Bugfix Requirements Document

## Introduction

This bugfix addresses systematic technical debt accumulated across the ByeBut monorepo (Next.js + Express + Rust + Python) that violates the operational contracts defined in `AGENTS.md` §8.3. The debt spans 7 categories affecting production code quality, security posture, and maintainability. These issues do not change functional behavior but create risk vectors (secret leaks, auth bypass, logging gaps) and maintenance friction (undocumented env vars, incomplete work, inconsistent documentation).

**Impact**: Production security risks (TEST_MODE bypass, hardcoded secrets), operational visibility gaps (console.log instead of structured logging), and broken contracts (TODOs in critical paths, missing env documentation).

**Scope**: Backend Express server (`server/*`), integration tests, and documentation files (`AGENTS.md`, `product-truth.md`, `.env.example`). Does NOT touch Rust sidecar, Python device-agent, or Next.js frontend.

---

## Bug Analysis

### Current Behavior (Defect)

#### 1. TODOs in Production Paths

1.1 WHEN accessing GDPR data export endpoint `/api/gdpr/export/request` THEN the system returns `status: 'pending'` placeholder without extracting actual user data from `devices_unified`, `device_telemetry`, or `audit_logs` tables (file: `server/integration/gdprSecurityIntegration.ts:158`)

1.2 WHEN `sendEmail()` is called from any service THEN the system only logs the email data without sending actual emails via SendGrid or Supabase Auth (file: `server/services/emailService.ts:37`)

1.3 WHEN bulk user import service processes rows with `sendInvitations=true` flag THEN the system creates users but does not send invitation emails (file: `server/services/bulkUserImport.ts:273`)

1.4 WHEN device heartbeat arrives at `/devices/heartbeat` endpoint THEN the system writes to Postgres synchronously instead of batching Redis writes to background job for optimal performance (file: `server/routes/devices-unified.ts:143`)

#### 2. Console.log in Production

2.1 WHEN GDPR integration mounts routes (`integrateGDPRSecurity`) THEN the system uses `console.log()` instead of structured logger (file: `server/integration/gdprSecurityIntegration.ts:469-474`)

2.2 WHEN rate limiting middleware triggers THEN the system uses `console.log/warn` without structured context (file: `server/middleware/rateLimiter.ts`)

2.3 WHEN Ed25519 signature verification fails or succeeds THEN the system uses `console.log/warn` without structured logging context (file: `server/middleware/ed25519Verification.ts`)

2.4 WHEN DPA compliance validation runs THEN the system uses `console.log/warn/error` without structured logger (file: `server/middleware/dpaValidation.ts`)

2.5 WHEN webhook security middleware validates signatures THEN the system uses `console.log` without structured logger (file: `server/middleware/webhookSecurity.ts`)

#### 3. Mock Auth Bypass in Production Middleware

3.1 WHEN `requireAuth` middleware runs AND environment variables `TEST_MODE=true` OR `NODE_ENV=test` are set THEN the system bypasses Supabase JWT verification and accepts any JWT signed with `JWT_SECRET` or even unsigned decoded tokens (file: `server/middleware/auth.ts:77-119`)

3.2 WHEN production environment accidentally has `TEST_MODE=true` set THEN the system allows complete authentication bypass for all protected routes using mock JWT tokens

#### 4. Hardcoded Test Fixtures Without Comments

4.1 WHEN reading test files for `user-123` hardcoded strings THEN the system shows 50+ occurrences across test files without explicit `// Test fixture` comments (files: `consent.test.ts`, `minorDataProtection.test.ts`, `validation.test.ts`, `mercadoPago/pricing.test.ts`, `r2Storage.test.ts`, and 45+ more)

4.2 WHEN developers encounter `user-123` in tests without context comments THEN the system creates ambiguity about whether these are legitimate test fixtures or production code leakage

#### 5. Undocumented Environment Variables

5.1 WHEN reading `.env.example` for required Loki logging environment variables THEN the system does not document `LOKI_URL`, `LOKI_USERNAME`, `LOKI_PASSWORD`, `LOKI_BATCH_SIZE`, `LOKI_BATCH_INTERVAL_MS` (referenced in: `lokiLogger.ts`)

5.2 WHEN reading `.env.example` for R2 storage configuration THEN the system documents `R2_BUCKET` but code references `R2_BUCKET_NAME`, creating inconsistency

5.3 WHEN reading `.env.example` for document encryption configuration THEN the system does not document `DOCUMENT_ENCRYPTION_KEY` (referenced in: `validation.ts`)

5.4 WHEN reading `.env.example` for admin health endpoint token THEN the system does not document `ADMIN_HEALTH_TOKEN` (referenced in: `server/index.ts`)

5.5 WHEN reading `.env.example` for Stripe webhook security THEN the system does not document `STRIPE_WEBHOOK_SECRET` (referenced in: `stripe.ts`)

5.6 WHEN reading `.env.example` for Sentry configuration THEN the system does not document `HOSTNAME`, `GIT_SHA`, `SENTRY_ENVIRONMENT` (referenced in: `sentry.ts`)

5.7 WHEN reading `.env.example` for Redis fail-fast behavior THEN the system does not document `REDIS_REQUIRED` flag for production strict mode

#### 6. Insecure Secret Fallbacks

6.1 WHEN integration tests load JWT secrets THEN the system uses literal string fallbacks `'test-secret-key'` instead of failing fast or loading from `.env.test` (files: `p0-devices.test.ts:209-210`, `device-jwt-validation.test.ts:29`, `device-auth-middleware.test.ts:17`)

6.2 WHEN `DEVICE_JWT_SECRET` environment variable is missing in test environment THEN the system falls back to chained insecure defaults: `process.env.JWT_SECRET || 'test-secret-key'`, creating risk of publicly-known secrets in tests

#### 7. Documentation Drift

7.1 WHEN reading `product-truth.md` for storage mode implementation status THEN the system states "IMPLEMENTADO ✅" for all three modes (`local`, `cloud`, `hybrid`)

7.2 WHEN reading `AGENTS.md` §4.3 for storage mode implementation status THEN the system states "Lógica de storage diferencial NO implementada aún (2026-08-31)"

7.3 WHEN comparing both documentation files THEN the system presents contradictory information about the same technical invariant

---

### Expected Behavior (Correct)

#### 1. TODOs Resolved or Removed

2.1 WHEN accessing GDPR data export endpoint `/api/gdpr/export/request` THEN the system SHALL extract user data from `devices_unified`, `device_telemetry`, and `audit_logs` tables, serialize to JSON/CSV, upload to R2 storage, and return export ID with download URL OR document why extraction is deferred (architectural decision)

2.2 WHEN `sendEmail()` is called from any service THEN the system SHALL integrate with SendGrid API using `SENDGRID_API_KEY` from env OR document that email sending is intentionally stubbed for current phase with fail-fast flag check

2.3 WHEN bulk user import service processes rows with `sendInvitations=true` flag THEN the system SHALL call `sendEmail()` with invitation template OR explicitly skip if email service is not yet integrated with clear comment

2.4 WHEN device heartbeat arrives at `/devices/heartbeat` endpoint THEN the system SHALL continue synchronous Postgres write for MVP AND remove misleading TODO comment OR implement background job queue if performance requires it

#### 2. Structured Logging Throughout

2.5 WHEN GDPR integration mounts routes THEN the system SHALL use `logger.info()` with structured context `{ routes: [...], middleware: [...] }` instead of `console.log`

2.6 WHEN rate limiting middleware triggers THEN the system SHALL use `logger.warn()` with context `{ clientIp, path, limit, remaining }` instead of `console.log/warn`

2.7 WHEN Ed25519 signature verification runs THEN the system SHALL use `logger.info/warn/error()` with context `{ deviceId, signatureValid, publicKey }` instead of `console.log/warn`

2.8 WHEN DPA compliance validation runs THEN the system SHALL use `logger.info/warn/error()` with context `{ providerName, complianceStatus }` instead of `console.log`

2.9 WHEN webhook security middleware validates signatures THEN the system SHALL use `logger.info/warn()` with context `{ webhookSource, signatureValid }` instead of `console.log`

#### 3. Mock Auth Isolated to Test Files

2.10 WHEN `requireAuth` middleware runs in production THEN the system SHALL ONLY verify Supabase JWT tokens using `verifySupabaseToken()` without any `TEST_MODE` or `NODE_ENV` conditional bypass logic

2.11 WHEN test files need mock authentication THEN the system SHALL use dedicated test helper functions in `server/tests/helpers/mockAuth.ts` that are NEVER imported into production middleware

2.12 WHEN `TEST_MODE=true` is accidentally set in production THEN the system SHALL NOT bypass authentication (secure by default)

#### 4. Test Fixtures Explicitly Marked

2.13 WHEN test files use hardcoded `user-123` strings THEN the system SHALL include explicit comment `// Test fixture` on the same line or immediately preceding line

2.14 WHEN developers read test code with `user-123` THEN the system SHALL make it immediately clear these are intentional test fixtures, not production data leakage

#### 5. All Environment Variables Documented

2.15 WHEN reading `.env.example` THEN the system SHALL document ALL environment variables referenced in source code with format: `VARIABLE_NAME=example_value_or_description`

2.16 WHEN adding new environment variable to code THEN the system SHALL update `.env.example` in the same commit (per `AGENTS.md` §6 step 6)

#### 6. Test Secrets from dotenv or Fail-Fast

2.17 WHEN integration tests load JWT secrets THEN the system SHALL load from `process.env.DEVICE_JWT_SECRET` AND fail fast with clear error if missing: `throw new Error('TEST ENV MISSING: DEVICE_JWT_SECRET required in .env.test')`

2.18 WHEN test environment is incomplete THEN the system SHALL fail explicitly rather than silently using publicly-known fallback secrets

#### 7. Documentation Synchronized

2.19 WHEN reading `product-truth.md` and `AGENTS.md` for storage mode status THEN the system SHALL present identical factual information: "Enum validado en DB. Lógica de storage diferencial NO implementada (2026-08-31). Campo `storage_mode` se guarda pero no cambia comportamiento del sistema."

---

### Unchanged Behavior (Regression Prevention)

#### 1. Core Contracts Preserved

3.1 WHEN any routes use `requireAuth` middleware THEN the system SHALL CONTINUE TO verify Supabase JWT tokens correctly for legitimate requests with valid tokens

3.2 WHEN device heartbeat endpoint receives valid requests THEN the system SHALL CONTINUE TO write to `devices_unified` table and update Redis cache successfully

3.3 WHEN GDPR endpoints are called with valid auth THEN the system SHALL CONTINUE TO mount routes at `/api/verification`, `/api/gdpr/export`, `/api/gdpr/deletion`, `/api/dpa` paths

#### 2. Test Suite Functionality

3.4 WHEN running integration test suite (`npm test`) THEN the system SHALL CONTINUE TO pass all existing tests with mock auth moved to test helpers

3.5 WHEN test files load environment variables THEN the system SHALL CONTINUE TO use `.env.test` file for test configuration

#### 3. Logging Infrastructure

3.6 WHEN logger is initialized in `server/index.ts` THEN the system SHALL CONTINUE TO use winston or pino (whichever is currently configured) without changing log transport mechanisms

3.7 WHEN log messages are written THEN the system SHALL CONTINUE TO write to same destinations (stdout, files, Loki if configured)

#### 4. Environment Variable Loading

3.8 WHEN server starts THEN the system SHALL CONTINUE TO load environment variables from `.env` file using dotenv

3.9 WHEN new environment variables are added to `.env.example` THEN the system SHALL NOT change existing variable names or formats (additive only)

#### 5. Documentation Structure

3.10 WHEN documentation files are updated for drift correction THEN the system SHALL CONTINUE TO maintain existing section structure in `AGENTS.md` and `product-truth.md`

3.11 WHEN `AGENTS.md` is updated THEN the system SHALL CONTINUE TO follow §13 update protocol (only when invariant changes)

#### 6. No Architecture Changes

3.12 WHEN refactoring TODOs or console.log statements THEN the system SHALL NOT change Express route structure, middleware order, or database schema

3.13 WHEN fixing documentation drift THEN the system SHALL NOT implement actual storage mode differential logic (that is a feature, not bugfix)

3.14 WHEN updating test fixtures THEN the system SHALL NOT change test assertions or expected behavior (only add comments)

#### 7. Stack Preservation

3.15 WHEN fixing logging issues THEN the system SHALL NOT migrate from winston to another logger (use existing logger per `AGENTS.md` §4.4)

3.16 WHEN fixing env var documentation THEN the system SHALL NOT change Redis client, Supabase client, or database connection logic

3.17 WHEN updating middleware THEN the system SHALL NOT touch Rust sidecar (`rust-sidecar/`) or Python device agent (`device-agent/`) code

---

## Bug Condition Derivation

### Bug Condition Function

```pascal
FUNCTION isTechnicalDebt(X)
  INPUT: X of type CodeElement (file path, line number, content)
  OUTPUT: boolean
  
  RETURN (
    (X.content CONTAINS "TODO" AND X.path NOT CONTAINS ".test.") OR
    (X.content CONTAINS "console.log" AND X.path STARTS WITH "server/" AND X.path NOT CONTAINS ".test.") OR
    (X.content CONTAINS "TEST_MODE" AND X.path = "server/middleware/auth.ts") OR
    (X.content CONTAINS "user-123" AND X.path CONTAINS ".test.ts" AND X.content NOT CONTAINS "// Test fixture") OR
    (X.envVarUsed AND NOT X.envVarDocumented IN ".env.example") OR
    (X.content CONTAINS "|| 'test-secret" AND X.path CONTAINS ".test.ts") OR
    (X.path IN ["AGENTS.md", "product-truth.md"] AND X.storageModeClaim CONTRADICTS X.storageModeClaim IN other doc)
  )
END FUNCTION
```

### Property Specification - Fix Checking

```pascal
// Property: Technical Debt Elimination
FOR ALL X WHERE isTechnicalDebt(X) DO
  result ← FixTechnicalDebt(X)
  
  ASSERT (
    // TODOs resolved or documented as intentional
    (X.wasTODO IMPLIES (X.implementedOrRemoved OR X.hasArchitecturalDecisionComment)) AND
    
    // Console.log replaced with logger
    (X.wasConsoleLog IMPLIES X.usesStructuredLogger) AND
    
    // Mock auth isolated to tests
    (X.wasMockAuthBypass IMPLIES (X.removed OR X.path CONTAINS "test")) AND
    
    // Test fixtures marked
    (X.wasHardcodedUserId IMPLIES X.hasTestFixtureComment) AND
    
    // Env vars documented
    (X.wasUndocumentedEnvVar IMPLIES X.existsIn(".env.example")) AND
    
    // Secrets fail-fast
    (X.wasInsecureFallback IMPLIES X.throwsOnMissingEnv) AND
    
    // Docs synchronized
    (X.wasDocDrift IMPLIES X.storageModeClaim = OTHER_DOC.storageModeClaim)
  )
END FOR
```

### Preservation Goal

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isTechnicalDebt(X) DO
  ASSERT (
    // Auth verification logic unchanged for valid tokens
    (X.path = "server/middleware/auth.ts" IMPLIES X.supabaseVerificationWorks) AND
    
    // Tests still pass
    (X.path CONTAINS ".test.ts" IMPLIES X.testsPassed) AND
    
    // Logger infrastructure unchanged
    (X.path = "server/services/logger.ts" IMPLIES X.loggerType = F(X).loggerType) AND
    
    // Route structure unchanged
    (X.path CONTAINS "server/routes/" IMPLIES X.routePaths = F(X).routePaths) AND
    
    // Schema unchanged
    (X.path CONTAINS "supabase/migrations/" IMPLIES X.schemaUntouched) AND
    
    // Stack unchanged
    (X.stackComponent IN ["Rust", "Python", "Next.js"] IMPLIES X.untouched)
  )
END FOR
```

**Key Definitions:**
- **F**: The current code (with technical debt)
- **F'**: The cleaned code (debt eliminated, behavior preserved)
- **isTechnicalDebt(X)**: Returns true for code elements violating `AGENTS.md` §8.3 contracts
- **FixTechnicalDebt(X)**: Transform that eliminates debt while preserving semantics

---

## Verification Criteria

### Fix Verification (For Buggy Inputs)

```bash
# Zero TODOs in production paths (non-test files)
grep -r "TODO" server/ --include="*.ts" --exclude="*.test.ts" | wc -l
# Expected: 0

# Zero console.log in server/ (except bootstrap in index.ts first 50 lines)
grep -r "console\\.log\\|console\\.warn\\|console\\.error" server/ --include="*.ts" --exclude="*.test.ts" | grep -v "server/index.ts" | wc -l
# Expected: 0

# TEST_MODE bypass removed from auth middleware
grep -n "TEST_MODE\|NODE_ENV.*test" server/middleware/auth.ts
# Expected: no matches

# All user-123 occurrences have // Test fixture comment
grep -r "user-123" server/ tests/ --include="*.test.ts" -B1 | grep -v "// Test fixture" | grep "user-123"
# Expected: 0 matches

# All env vars from code exist in .env.example
# Manual verification: check each category 5.x requirement

# No insecure secret fallbacks in tests
grep -r "|| 'test-secret" server/tests/ --include="*.test.ts"
# Expected: 0 matches

# Docs synchronized on storage mode status
diff <(grep -A5 "storage_mode" .kiro/steering/product-truth.md) <(grep -A5 "storage_mode" AGENTS.md)
# Expected: identical factual statements
```

### Regression Prevention (For Non-Buggy Inputs)

```bash
# Test suite passes with mock auth in test helpers
npm test
# Expected: all tests pass

# Auth middleware still verifies valid Supabase tokens
curl -H "Authorization: Bearer $VALID_SUPABASE_JWT" http://localhost:3002/api/devices
# Expected: 200 OK (not 401)

# Logger still works (check logs output)
npm run dev:server | grep "\\[.*\\]" | head -n 5
# Expected: structured JSON logs

# Routes still mounted correctly
curl http://localhost:3002/api/health/security
# Expected: 200 OK with JSON health status

# Database schema unchanged
grep "CREATE TABLE\|ALTER TABLE" supabase/migrations/20260827*.sql
# Expected: no new schema changes from this bugfix
```

---

## Out of Scope

- **NOT fixing**: Actual implementation of storage mode differential logic (feature, not debt)
- **NOT migrating**: Winston to another logger (use existing per `AGENTS.md` §4.4)
- **NOT changing**: Express port 3002, Postgres schema, Redis client, Supabase client
- **NOT touching**: Rust sidecar (`rust-sidecar/`), Python device agent (`device-agent/`), Next.js frontend (`landing-next/`)
- **NOT refactoring**: Route structure, middleware order, test suite architecture
- **NOT implementing**: Background job queue for heartbeats (unless required for perf)
- **NOT adding**: New dependencies or external services (SendGrid integration can be stubbed with fail-fast)
