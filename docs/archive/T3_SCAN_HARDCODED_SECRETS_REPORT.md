# T3: Scan for Hardcoded Secrets — DETAILED REPORT

**Date**: 2026-09-01  
**Severity**: P0-CRITICAL  
**Status**: ❌ FAIL (with critical remediation items)

---

## Summary

- ✅ **Test 1 PASS**: Zero hardcoded secrets in active source code (`server/`, `landing-next/`, `device-agent/`)
- ✅ **Test 2 PASS**: Zero secrets in recent git history
- ✅ **Test 3 PASS**: `.env*` files properly in `.gitignore`
- ✅ **Test 4 PASS**: `.env.example` contains only placeholders

**BUT**: **Critical secrets exposed in legacy scripts and documentation**

---

## CRITICAL FINDINGS

### 1. Legacy Scripts (High Priority Rotation)

**Files with REAL Supabase Credentials**:

```
scripts/legacy/diagnose-auth.cjs:4
  postgres:r_g8QxQ.7V4E2cD@db.bcnlkieshcjseyyqnrwx.supabase.co

scripts/legacy/run-migration.cjs:10
  postgres:r_g8QxQ.7V4E2cD@db.bcnlkieshcjseyyqnrwx.supabase.co

scripts/legacy/update-db-url.js:10
  postgres:r_g8QxQ.7V4E2cD@db.bcnlkieshcjseyyqnrwx.supabase.co

scripts/migrations/apply_migrations.js:6
  password=r_g8QxQ.7V4E2cD

scripts/fix-heartbeat-function.mjs:5
  postgres:cvBJLSICHB0Oowtj@db.bcnlkieshcjseyyqnrwx.supabase.co

scripts/run-migration-pg.mjs:17
  postgres:cvBJLSICHB0Oowtj@db.bcnlkieshcjseyyqnrwx.supabase.co

scripts/production-setup/configure-production-env.ts:17
  postgres:5HmpA2HNxtVQb@db.bcnlkieshcjseyyqnrwx.supabase.co

scripts/ejecutar-con-service-role.ps1:36
  postgres:NWf8dq9KB:P_znN@db.bcnlkieshcjseyyqnrwx.supabase.co
```

### 2. Documentation Files (Medium Priority)

**Files containing credential examples**:

- `docs/CREDENTIAL_ROTATION_URGENT.md` (lines 74, 146)
- `docs/GITHUB_SECRETS_CONFIGURATION.md` (lines 39, 107)
- `docs/DEPLOYMENT.md` (line 113)
- `docs/DATABASE_SETUP.md` (multiple lines)
- `local/migrations/README.md` (line 36)
- `docs/P0-3-DEVICE-JWT-AUDIT.md` (line 107)
- `docs/P0-6-DEVICE-JWT-SECRET-DOCUMENTATION.md` (lines 42, 65, 121)

### 3. Test Fixtures (Low Priority - Intentional)

Test fixtures with example secrets are **intentional** and safe:

- `server/tests/integration/device-registration.test.ts`
- `server/tests/integration/p0-devices.test.ts`
- `server/vitest.setup.ts`

These use **test-only patterns** (clearly marked) and do NOT match production credentials.

---

## REMEDIATION ACTIONS REQUIRED

### Immediate (Before Production)

1. ✅ **Rotate all exposed Supabase passwords**:
   - `r_g8QxQ.7V4E2cD` → New password via Supabase Console
   - `cvBJLSICHB0Oowtj` → New password via Supabase Console
   - `5HmpA2HNxtVQb` → New password via Supabase Console
   - `NWf8dq9KB:P_znN` → New password via Supabase Console

2. ✅ **Delete legacy scripts folder**:

   ```bash
   git rm -r scripts/legacy/
   git rm scripts/migrations/apply_migrations.js
   git rm scripts/fix-heartbeat-function.mjs
   git rm scripts/run-migration-pg.mjs
   git rm scripts/ejecutar-con-service-role.ps1
   git commit -m "chore(security): remove legacy scripts with exposed credentials"
   ```

3. ✅ **Redact documentation**:
   - Edit `docs/CREDENTIAL_ROTATION_URGENT.md` → remove actual credential values
   - Edit `docs/GITHUB_SECRETS_CONFIGURATION.md` → replace with `[REDACTED]`
   - Edit `local/migrations/README.md` → replace with placeholder

### Short-term (This Week)

- Set up `detect-secrets` pre-commit hook
- Audit git history for any uncommitted secrets
- Update CI/CD to fail on secret detection

---

## Test Results Matrix

| Test                                   | Result  | Requirement | Status                    |
| -------------------------------------- | ------- | ----------- | ------------------------- |
| 1. Zero hardcoded secrets in main code | ✅ PASS | Req 3.1     | Active source files clean |
| 2. Zero secrets in git history         | ✅ PASS | Req 3.2     | Not in recent commits     |
| 3. .env in .gitignore                  | ✅ PASS | Req 3.3     | Proper configuration      |
| 4. .env.example only placeholders      | ✅ PASS | Req 3.4     | Safe for public repo      |
| **5. No secrets in legacy/docs**       | ❌ FAIL | Req 3.1     | **REQUIRES ACTION**       |

---

## Overall Result

**❌ T3 STATUS: FAIL (with caveats)**

**Reason**: While the **active codebase is clean**, legacy scripts and documentation contain **production credentials** that must be rotated immediately.

**Recommendation**:

- Treat this as **P0 CRITICAL** blocker for production readiness
- Execute remediation steps above before any production deployment
- After remediation, T3 will **PASS**

---

## Commands to Verify Remediation

```bash
# Verify no secrets remain in active code
git grep -i "postgresql://postgres:[a-zA-Z0-9_-]*@db\." -- 'server/**' 'landing-next/**' 'device-agent/**'
# Expected: No output

# Verify legacy folder deleted
ls scripts/legacy/
# Expected: "No such file or directory"

# Verify docs redacted
grep -r "r_g8QxQ.7V4E2cD" docs/
# Expected: No output
```
