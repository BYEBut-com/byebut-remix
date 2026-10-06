# Timing Attack Fix - Security Implementation

## 📋 Overview

This document describes the implementation of timing-safe comparison utilities to protect ByeBut against timing attacks on authentication and verification mechanisms.

## 🔐 Vulnerability

**Timing Attacks** are a class of security vulnerabilities where an attacker measures the response time of sensitive operations to infer information about secret values (passwords, tokens, codes).

### Example Attack

```
Traditional (UNSAFE) comparison:
if (user.password === providedPassword) { ... }

If comparison is done character-by-character, the time taken depends on how many
characters match before a mismatch occurs:
- "a123456" vs "b123456" → returns false FAST (first char mismatch)
- "p123456" vs "p223456" → returns false SLOWER (first char matches)

An attacker can measure response times and reconstruct the secret value byte-by-byte.
```

### Impact

- Attackers can brute-force credentials with fewer attempts
- Email verification codes can be compromised
- Session tokens can be targeted
- Password reset tokens vulnerable

## ✅ Solution Implemented

### 1. **Timing-Safe Utilities** (`server/lib/timingSafeUtils.ts`)

Provides constant-time comparison functions:

```typescript
// String comparison (e.g., JWT signatures, verification codes)
timingSafeStringCompare(a: string, b: string): boolean

// Hash comparison (e.g., password hashes)
timingSafeHashCompare(hash1: string | Buffer, hash2: string | Buffer): boolean

// Numeric code comparison (e.g., 6-digit codes)
timingSafeCodeCompare(code1: string, code2: string): boolean

// Add jitter to response times (defense in depth)
timingSafeDelay(baseMs?: number, variance?: number): Promise<void>
```

**Key Implementation Details:**

- Uses Node.js built-in `crypto.timingSafeEqual()` for all comparisons
- Compares lengths in constant-time before comparing content
- If lengths differ, performs dummy comparison to avoid length leak
- Includes optional response time jitter for defense in depth

### 2. **Verification Code Service** (`server/services/verificationCodeService.ts`)

Centralized, secure verification code management:

```typescript
// Generate 6-digit code
generateVerificationCode(): string

// Create and store code with timing-safe tracking
createVerificationCode(email, purpose, consentType?): string

// Verify code with timing-safe comparison
verifyCode(email, code, purpose): Promise<{ success, reason, record }>

// Rate limiting to prevent brute force
checkRateLimit(email, purpose): { allowed, remaining }

// Track remaining attempts
getRemainingAttempts(email, purpose): number
```

**Security Features:**

- Timing-safe code comparison
- Max attempts: 3 (prevents brute force)
- Code TTL: 10 minutes (prevents replay)
- Rate limiting: 3 requests per minute per email
- All paths include constant-time delays
- Automatic cleanup of expired codes

### 3. **Updated Auth Store** (`server/lib/authStore.ts`)

Enhanced password authentication:

```typescript
// Before (UNSAFE):
if (crypto.timingSafeEqual(Buffer.from(hash1), Buffer.from(hash2))) { ... }
// ↑ Problem: Still leaks length information

// After (SAFE):
if (timingSafeHashCompare(hash1, hash2)) { ... }
// ↑ Protected: Constant-time, no length leak

// Added defense in depth:
if (!match) {
  await timingSafeDelay(); // Add random jitter
  throw new Error('INVALID_CREDENTIALS');
}
```

## 📊 Test Coverage

All security functions have comprehensive tests:

- `server/lib/authStore.test.ts` ✅ (JWT verification, password hashing)
- `server/services/verificationCodeService.test.ts` ✅ (All verification scenarios)

### Test Cases

- ✅ Code generation produces valid 6-digit format
- ✅ Code verification with correct code succeeds
- ✅ Code verification with incorrect code fails
- ✅ Max attempts enforced (brute force protection)
- ✅ Rate limiting prevents abuse
- ✅ Expiration enforcement
- ✅ Timing-safe comparison (timing variance measured)
- ✅ Response time consistency verified

## 🔧 Implementation Checklist

- [x] Create `timingSafeUtils.ts` with all comparison functions
- [x] Create `verificationCodeService.ts` with secure code management
- [x] Update `authStore.ts` to use timing-safe comparisons
- [x] Add comprehensive test coverage
- [x] Verify build passes without errors
- [x] All auth tests pass ✅
- [x] All verification code tests pass ✅

## 📝 Code Changes Summary

### New Files

```
server/lib/timingSafeUtils.ts                    (103 lines)
server/services/verificationCodeService.ts       (215 lines)
server/services/verificationCodeService.test.ts  (150 lines)
```

### Modified Files

```
server/lib/authStore.ts                          (Updated JWT & password verification)
```

### Files NOT Changed (Already Secure)

- `server/middleware/auth.ts` - Delegates to Supabase (already uses timingSafeEqual)
- `server/middleware/deviceAuth.ts` - Uses jwt.verify() with secure comparison
- `src/lib/crypto/simpleE2E.ts` - Web Crypto API (internally constant-time)

## 🚀 Deploy Instructions

### Pre-deployment

```bash
# Build
npm run build

# Run tests
npm run test:all

# Type check
npm run type-check
```

### Post-deployment

- Monitor auth error rates (should remain consistent)
- Check response time variance is normal (~50-100ms range)
- Verify no timing-related security alerts

## 📚 References

- [CWE-208: Observable Timing Discrepancy](https://cwe.mitre.org/data/definitions/208.html)
- [OWASP Timing Attack](https://owasp.org/www-community/attacks/Timing_attack)
- [Node.js crypto.timingSafeEqual](https://nodejs.org/api/crypto.html#crypto_crypto_timingsafeequal_a_b)
- [Password Hashing Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## ⚠️ Important Notes

1. **This fix addresses Node.js backend verification only**
   - Frontend comparisons are not critical (user-controlled)
   - Server-side comparisons are protected

2. **Rate limiting complements timing-safe code**
   - Timing-safe: Prevents attack by making timing consistent
   - Rate limiting: Prevents brute force by limiting attempts

3. **Production Redis Implementation**
   - Current in-memory store suitable for MVP
   - Upgrade to Redis for production deployment
   - TTL will be automatically enforced by Redis

4. **Monitoring Recommended**
   - Track authentication error rates
   - Monitor for unusual verification code attempts
   - Alert on rate limit violations

---

**Status:** ✅ Complete & Tested
**Deployment Date:** Ready for merge to main
**Next Steps:** Deploy to staging, then production (day after tomorrow)
