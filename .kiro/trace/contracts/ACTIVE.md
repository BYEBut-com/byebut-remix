# Contract: Fix DevicesList Empty State (Aug 28, 2026)

## Scope
- **Touch**: landing-next/app/dashboard/devices/DevicesList.tsx, server/src/routes/devices.ts
- **NO touch**: seed-demo-parent, clean:ports, wagmi, swarm, second server, owner_id changes
- **RLS**: Stays as-is (sub=b7bdb392-… must be authorized via JWT)

## Success Criteria
1. Shape mismatch fixed (devices array vs { devices: [...] })
2. JWT token verified (useAuthStore.session.access_token = seed user)
3. Table shows ≥1 device name with no "No hay dispositivos" empty state
4. Smoke: GET http://localhost:3002/api/v1/devices with seed JWT → visible row

## Files to Change
- landing-next/app/dashboard/devices/DevicesList.tsx (array key fix)
- server/src/routes/devices.ts (response shape inspection)

## Review
Self-review only. No additional sign-off needed.
