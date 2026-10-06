# Contract: COMMIT 1 - Core P0 Gaps (Storage Mode & Device Registration)

**Status**: ACTIVE  
**Date**: 2026-08-28  
**Scope**: server/ backend changes for demo prep  
**Files**: 3 modified + 1 new directory

---

## 🎯 Objective

Implement and consolidate P0 gap changes for storage mode endpoint and device registration, ensuring device registration flow is complete and storage mode can be configured.

---

## 📁 Files Included

### Modified:

- `server/routes/devices-unified.ts` — Add storage mode PATCH endpoint
- `server/services/deviceRegistration.ts` — Enhance device registration service (NEW)

### New:

- `server/schemas/` — Zod schemas for validation

---

## ✅ Success Criteria

- ✅ Storage mode endpoint responds to PATCH requests
- ✅ Storage mode validated (local | cloud | hybrid)
- ✅ Device ownership verified via JWT
- ✅ Response format: `{ ok: true, storage_mode: string }`
- ✅ Tests passing for registration flow

---

## 🚫 Constraints

- ✅ NO breaking changes to existing endpoints
- ✅ NO changes to database schema (use existing devices_unified)
- ✅ NO changes to RLS policies (already in place)
- ✅ NO authentication changes (use existing device JWT)

---

## 📋 Verification

```bash
# Test storage mode endpoint
curl -X PATCH http://localhost:3002/api/devices/test-device/storage-mode \
  -H "Authorization: Bearer <JWT>" \
  -d '{"storage_mode": "local"}'
# Expected: { "ok": true, "storage_mode": "local" }
```

---

## Commit Message

```
feat(p0): Storage Mode Endpoint & Device Registration

- Add PATCH /api/devices/:id/storage-mode endpoint
- Implement device registration service with validation
- Add Zod schemas for device registration payload
- Validate storage_mode enum (local | cloud | hybrid)
- Verify device ownership via JWT claims
- Related: P0-1 Storage Mode Gap

Files:
- server/routes/devices-unified.ts
- server/services/deviceRegistration.ts (NEW)
- server/schemas/ (NEW)
```
