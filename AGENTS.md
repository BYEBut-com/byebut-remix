# REGLAS PARA AGENTES DE IA

**Lee esto antes de tocar el repo.**

## 🚨 Fuente de verdad

- **Base de datos**: `devices_unified` en Supabase. NO usar `devices`, `child_devices`, `smart_tv_devices`.
- **Auth**: JWT de dispositivo con `DEVICE_JWT_SECRET`. NO usar `user-123` hardcodeado.
- **Storage mode**: `local | cloud | hybrid` (flag en el usuario). NO inventar "Local SQL" como base separada.
- **Stack real**: leer `docs/SOURCE_OF_TRUTH.md`

## 🚫 NO hacer

- ❌ Crear más markdown en la raíz (van a `docs/`)
- ❌ Ejecutar migraciones de `migrations.DEPRECATED/`
- ❌ Mockear datos si existe conexión a Postgres/Redis
- ❌ Commitear archivos `.env*` o `*.backup`
- ❌ Tocar `quantum_architecture.rs` o `nft_yield.ts` (archived, no producción)
- ❌ Crear nuevas tablas sin consultar el schema actual

## ✅ SÍ hacer

- ✅ Leer el schema actual de Supabase antes de proponer cambios
- ✅ Fail-fast: si no hay DB/Redis, el proceso muere (no modo simulación)
- ✅ Compatibilidad en Express, no en agentes Python/Rust
- ✅ Un logger, un analytics client, un schema validator (Zod)
- ✅ Preguntar antes de refactorizar más de 3 archivos

## 📁 Estructura del proyecto

```
landing-next/     → Next.js frontend + API routes
server/           → Express backend (devices, auth, payments)
rust-sidecar/     → WebSocket + telemetría + CO2
go-backend/       → (opcional, no crítico para demo)
device-agent/     → Python agent para dispositivos
supabase/         → Migrations + RLS policies
docs/             → Documentación y archive
scripts/          → Utilities (hygiene, bootstrap)
```

## 🎯 Prioridad hasta 31/08

1. Registro de dispositivo → `devices_unified`
2. Heartbeat funcional
3. RLS funcionando (un usuario no ve datos de otro)
4. Modo local/cloud configurable

**El resto se marca "no ship" o se apaga.**

---

_Última actualización: 2026-08-27_
