# Contract: COMMIT 5 - Demo Scripts & E2E Testing

**Status**: ACTIVE  
**Date**: 2026-08-28  
**Scope**: Demo preparation and E2E test scripts

---

## 🎯 Objective

Implement demo scripts and end-to-end testing infrastructure for showcasing device registration, heartbeat, and storage mode flows.

---

## 📁 Files Included

- `scripts/demo/` — Demo scripts directory (NEW)
- `scripts/smoke-e2e.ts` — Smoke test end-to-end flow
- `scripts/smoke-rls.ts` — RLS security verification
- `tests/demo/` — Demo test utilities (NEW)

---

## ✅ Scenarios Covered

- ✅ Device registration flow
- ✅ Heartbeat sending
- ✅ Storage mode switching
- ✅ RLS security verification
- ✅ Multi-device isolation

---

## Commit Message

```
feat(demo): E2E Testing & Demo Scripts

- Add demo script directory with automation
- Implement smoke-e2e.ts for device registration + heartbeat flow
- Add smoke-rls.ts for security verification
- Create demo test utilities
- Support multi-device scenarios

Files:
- scripts/demo/
- scripts/smoke-e2e.ts
- scripts/smoke-rls.ts
- tests/demo/
```
