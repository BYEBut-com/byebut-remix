# CONTRACT: Fase 2 — Registro + Heartbeat E2E

**Estado**: ACTIVE  
**Fecha**: 2026-08-28  
**Ejecutor**: Kiro IMPLEMENTER  
**Previa**: Fase 0 + Tickets 1.1–1.5 (HEAD: 16ec12f)

---

## SCOPE: Qué se toca

### ✅ TOCAR
- `server/routes/` — endpoints register, heartbeat, devices
- `server/services/` — deviceService, unlockTokenService
- `server/repositories/` — deviceRepository
- `device-agent/main.py` — solo flujo register/heartbeat
- `landing-next/src/components/dashboard/` — DevicesList, estado online/offline
- `supabase/migrations/` — solo si hay schema gap

### 🚫 NO TOCAR
- `rust-sidecar/` (Fase 6)
- `go-backend/`
- `.env*` valores
- `byebut.com/`
- Swarm agents (Curfew, Sentiment, CO₂, etc.)
- CI/CD

---

## Tickets

### 2.1 — Register E2E smoke
- POST `/api/child-devices/register` con payload real del agente
- Inserta en `devices_unified` sin error 23503
- Devuelve `device_token` JWT firmado con `DEVICE_JWT_SECRET`
- Success: `curl` o script devuelve `{ device_id, token }` con HTTP 201

### 2.2 — Heartbeat funcional
- POST `/api/child-devices/:id/heartbeat` con JWT Bearer
- Actualiza `last_heartbeat` en `devices_unified`
- Success: columna `last_heartbeat` cambia en Supabase

### 2.3 — DevicesList muestra online/offline en vivo
- `online` = `last_heartbeat` < 2 min
- Usa campo `online: boolean` del DTO (ya implementado en 1.3)
- Success: dispositivo aparece 🟢 / 🔴 según último heartbeat

### 2.4 — Script de smoke E2E
- `scripts/smoke-e2e.ts` que registra, heatbea 3 veces, verifica en Supabase
- No mockea, conexión real
- Success: exit 0, imprime tabla `step | result | PASS/FAIL`

---

## Success Criteria

```
ticket | hash | comando | PASS/FAIL
```

Commits atómicos sobre 16ec12f. No push.

---

## Quién revisa
User (manual review post-tabla)
