# Fuente de verdad — Producto ByeBut

**Última actualización**: 2026-08-31  
**Línea de memoria**: 17 Ago GTM + 6 Ago anti-scope + 31 Ago storage modes implementados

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

**Implementación COMPLETA** (2026-08-31):

| Modo      | Comportamiento                                    | Estado                |
|-----------|--------------------------------------------------|-----------------------|
| `local`   | SQLite en device, NO envía a server              | ✅ IMPLEMENTADO       |
| `cloud`   | Telemetría directa a Supabase                    | ✅ IMPLEMENTADO       |
| `hybrid`  | SQLite buffer + sync cada 15min a Supabase       | ✅ IMPLEMENTADO       |

**Default**: `cloud` (comportamiento actual, sin cambios).

**Archivos clave**:
- Backend: `server/services/storageService.ts`
- Device Agent: `device-agent/storage_manager.py`
- DB: Tabla `device_telemetry` (Supabase)
- Config: `BYEBUT_STORAGE_MODE` env var

**Uso device agent**:
```bash
python device-agent/main.py --storage=local   # Solo SQLite, NO cloud
python device-agent/main.py --storage=cloud   # Default, directo a Supabase
python device-agent/main.py --storage=hybrid  # SQLite + sync 15min
```

**IMPORTANTE**: Mode `local` NO envía heartbeats (by design para on-prem total).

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
