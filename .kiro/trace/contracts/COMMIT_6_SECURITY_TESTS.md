# Contract: COMMIT 6 - Security & Integration Tests

**Status**: ACTIVE  
**Date**: 2026-08-28  
**Scope**: Security and integration testing

---

## 🎯 Objective

Implement security and integration tests for RLS, webhooks, and consent flows.

---

## 📁 Files Included

- `tests/security/webhookIdempotency.test.ts` — Webhook idempotency verification
- `tests/integration/consent.test.ts` — Consent flow integration tests

---

## ✅ Test Coverage

- ✅ Webhook idempotency (prevent duplicate processing)
- ✅ Consent flow verification
- ✅ RLS policy enforcement
- ✅ User data isolation

---

## Commit Message

```
test(security): Security & Integration Tests

- Add webhook idempotency verification
- Add consent flow integration tests
- Verify RLS policy enforcement
- Test user data isolation

Files:
- tests/security/webhookIdempotency.test.ts
- tests/integration/consent.test.ts
```
