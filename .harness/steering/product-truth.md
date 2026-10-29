# Product truth - ByeBut Remix

**Verificado contra migraciones y runtime**: 2026-10-06

Este archivo es un índice de hechos y fuentes, no un roadmap. `AGENTS.md`, las migraciones y el código vigente prevalecen. No reutilices fechas, prioridades ni estados de documentos archivados como estado actual.

## Devices

La tabla usada por el backend es `devices_unified`. La migración maestra define `id UUID PRIMARY KEY`, `device_id TEXT UNIQUE`, `owner_id` como ownership, `device_type` y `storage_mode`; el schema Zod vigente acepta `laptop | tv | tablet | phone | other` y `local | cloud | hybrid`.

El claim `user_id` del JWT de dispositivo no es la columna de ownership: las rutas comparan ese claim con `devices_unified.owner_id`. Fuentes: `supabase/migrations/20260827000001_devices_unified_master.sql`, `server/schemas/device.ts`, `server/routes/devices-unified.ts` y `server/repositories/deviceRepository.ts`.

## Storage

El default final del schema es `cloud` por `supabase/migrations/20260915000001_fix_storage_mode_default.sql`; el registro backend y el agente Python también declaran `cloud` como default. La lógica reside en `server/services/storageService.ts` y `device-agent/`; comprueba tests y comportamiento actuales antes de afirmar intervalos de sync, heartbeats o que un modo está completamente implementado.

## Producto y claims

Consulta `docs/PRODUCT_VISION.md` para posicionamiento; contrasta capacidades en código ejecutable, flags y tests. No uses como estado vigente las prioridades fechadas de agosto ni afirmes certificaciones, E2E, Local-First o producción sin evidencia.
