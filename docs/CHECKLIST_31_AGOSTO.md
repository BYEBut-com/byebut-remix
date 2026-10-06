# ✅ Backlog — ByeBut Core

> **Actualizado**: 2026-08-28  
> Sin fecha límite activa. Avanzamos a ritmo sostenible completando lo necesario para que la app funcione correctamente.

---

## 🎯 Criterios de "listo" (invariantes)

Un padre debe poder:

1. ✅ Registrar un dispositivo (laptop del hijo)
2. ⬜ Ver el dispositivo online/offline en el dashboard en tiempo real
3. ✅ RLS funciona (no ve dispositivos de otros usuarios)
4. ⬜ Cambiar el storage mode (local → cloud → hybrid)
5. ⬜ Recibir heartbeat del agente Python en tiempo real

---

## ✅ Completado

- [x] Backup de `.env` y cleanup de repo
- [x] `AGENTS.md` + `docs/SOURCE_OF_TRUTH.md` + steering rules
- [x] Migración `devices_unified` en Supabase
- [x] Express: `/api/v1/child-devices/register` → inserta en `devices_unified` (HTTP 201)
- [x] Express: `/api/v1/child-devices/:id/heartbeat` → llama `update_device_heartbeat()`, status=allowed
- [x] Fix FK `device_unlock_tokens` → `devices_unified.id`
- [x] Fix `last_heartbeat.toISOString()` (string ISO → Date)
- [x] smoke-e2e.ts → ALL PASS (register + 3 heartbeats + verificación Supabase)
- [x] RLS smoke → ALL PASS (anon=[], user A≠B, service_role bypassa)

---

## ⬜ Pendientes (sin orden de urgencia)

### Dashboard

- [ ] `DevicesList` muestra online/offline real (basado en `last_heartbeat < 2 min`)
- [ ] Storage mode configurable desde UI (dropdown local/cloud/hybrid)
- [ ] Indicador visual de último heartbeat (timestamp relativo)

### Python Agent

- [ ] Actualizar endpoint de heartbeat a `/api/v1/child-devices/:id/heartbeat`
- [ ] Incluir `public_key` en el registro (Ed25519)
- [ ] Test de integración: agente Python → server → Supabase

### Backend

- [ ] `audit_log` table faltante (actualmente `[AuditLog] Failed to write` en logs)
- [ ] `device_commands` table faltante (PGRST205 en logs)
- [ ] Health check: reportar `healthy` cuando DB responde (aunque Redis/Rust estén down)

### Rust Sidecar (Fase 6 — no urgente)

- [ ] Validar JWT con `DEVICE_JWT_SECRET` (sacar bypass `user-123`)
- [ ] WebSocket real-time conectado al dashboard

### Infraestructura

- [ ] Redis local para dev (o documentar que opera sin él)
- [ ] CI mínimo: checkout + npm ci + lint en GitHub Actions

---

## 🚫 No ship (hasta que el core esté sólido)

- CarbonNFT + yield farming
- Verra API real
- Quantum architecture (`quantum_architecture.rs`)
- AI BERT para hábitos
- Playwright E2E completo
- Docker unificado
- Multi-region / geo-routing
- Mercado Pago full integration

---

_Sin fecha límite. Avanzamos ticket a ticket._
