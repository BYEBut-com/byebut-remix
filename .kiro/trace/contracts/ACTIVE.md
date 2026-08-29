# CONTRACT: Phase 0 + Tickets 1.1–1.5

**Estado**: ACTIVE  
**Fecha**: 2026-08-28  
**Ejecutor**: Kiro IMPLEMENTER  

---

## SCOPE: Qué se toca

### ✅ TOCAR
- `server/` — Express API, routes, services
- `device-agent/` — main.py, anti_tampering.py, README
- `supabase/migrations/` — si es necesario para FK/schema
- Commits atómicos sobre `5ae1a59`

### 🚫 NO TOCAR
- `landing-next/` (excepto si lo exige 1.3 DTO)
- `rust-sidecar/` (excepto si lo exige 1.3 DTO)
- `.env*` valores (solo templates)
- `byebut.com/` (prohibido explícitamente)
- CI/CD harness
- Commits push

---

## Success Criteria

### Fase 0
1. **0.1**: `npm run dev:all` start. GET :3002/api/health → 200. GET :3000 → landing.
2. **0.2**: `devices_unified.id` ∈ {`id`, `device_id`}. `unlockTokenService` insert vivo. FK check: vivo o error 23503.

### Tickets 1.1–1.5
1. **1.1**: Fix SOLO si error 23503. `resolveUnifiedPk()` sin `Map`, sin Ed25519.
2. **1.2**: `main.py` + `anti_tampering.py` default agent `http://localhost:3002`.
3. **1.3**: DTO con `{id, device_id, created_at, last_heartbeat_at}`. `DevicesList` key/fecha/online.
4. **1.4**: Comando exacto `make main-late` (env names sin valores).
5. **1.5**: 10× `tsc` raíz. `npm run type-check` exit 0.

---

## Resultado Esperado

Tabla:
```
ticket | hash (7 chars) | comando | PASS/FAIL
```

Commits atómicos sobre `5ae1a59`, no push.

---

## Quién revisa
User (manual review post-tabla)
