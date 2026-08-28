# Fuente de verdad — Producto ByeBut

**Última actualización**: 2026-08-27  
**Línea de memoria**: 17 Ago GTM + 6 Ago anti-scope

---

## Base de datos

**Tabla única**: `devices_unified` en Supabase.

**Columnas clave**:
- `device_id` (PK)
- `user_id` (FK → auth.users)
- `device_type` (enum: `phone | tablet | computer | smart_tv | console`)
- `storage_mode` (enum: `local | cloud | hybrid`)
- `metadata` (JSONB)
- `created_at`, `updated_at`

**NO usar**:
- ❌ `devices`, `child_devices`, `smart_tv_devices` (deprecated)
- ❌ Inventar "Local SQL" como base separada
- ❌ Mockear si hay conexión a Postgres

**RLS**: Un usuario NO ve dispositivos de otro usuario. Policy activa por defecto.

---

## Auth

**JWT de dispositivo**: firmado con `DEVICE_JWT_SECRET` (env).

**Flujo**:
1. Device se registra → API `/devices/register`
2. Server valida + firma JWT con `device_id` en payload
3. Cada heartbeat trae el JWT en `Authorization: Bearer <token>`

**NO usar**:
- ❌ `user-123` hardcodeado
- ❌ Drizzle ORM (no está en el stack)
- ❌ next-auth (solo Supabase Auth)

---

## Storage mode

**Enum del usuario** (no del device):
- `local` → solo Redis local + archivos
- `cloud` → todo a Supabase
- `hybrid` → Redis + sincronización periódica a Supabase

**Default**: `cloud` (hasta que el modo local esté probado).

---

## GTM actual (17 Ago)

1. **Familias** (fase actual, demo 31/08)
2. **Empresas** (siguiente)
3. **Escuelas** (después)

**Honestidad (6 Ago)**: No vendas E2E completo, Ceibal, LocalFirst 100%, o agent-prod hasta que el contrato lo autorice. Si está en docs antiguos, son *históricos*, no roadmap.

---

## Agentes del producto

**Prod**: Python Device Agent (`device-agent/`)  
**Experimental**: Rust sidecar (`rust-sidecar/`)  
**Deprecated**: Go backend (no crítico, no tocar)

**Swarm**: 6 agentes (Curfew, Sentiment, CO₂, Security, Learning, Relay). NO inventar un 7º sin contract.

---

## Prioridad hasta 31/08

1. Registro → `devices_unified`
2. Heartbeat funcional
3. RLS → un usuario NO ve datos de otro
4. Storage mode configurable

**Lo demás**: "no ship" o apagado.

---

_Si este archivo conflictúa con AGENTS.md, AGENTS.md gana. Este es ampliación, no override._
