# Manual de Datos — ByeBut

> **Qué es**: el modelo de datos — schema canónico, migraciones, storage, auth de datos.
> **Fuentes de verdad**: `supabase/migrations/` (la última aplicada = schema vigente) > código que queryea > docs.
> **Invalidan este manual**: nueva tabla canónica, cambio de storage_mode, migración que altere contratos de auth/datos.

## 1. Topología de datos

- **Supabase/Postgres** — base principal (local docker :54322 en dev, remoto en prod). Migraciones en `supabase/migrations/` (120+ archivos, aplicadas en orden por timestamp).
- **Redis** — cache/colas (:6379, `REDIS_URL`; en dev puede pedir AUTH).
- **device-agent** (Python, corre en el dispositivo del menor) — reporta telemetría/dispositivos a la API.
- **Rust sidecars** — estados y lógicas propias (agent_bins, DLQ, learnings JSONL en `.agents/data/` y `.agents/training/canonical/`).

## 2. Contratos canónicos

- **`devices_unified`** — tabla maestra de dispositivos. Creada en `supabase/migrations/20240903000000_staging_baseline.sql`; columnas clave: `id UUID PK`, `device_id TEXT UNIQUE`, `owner_id UUID FK→auth.users`, `device_type` (`laptop|tv|tablet|phone|other`), `storage_mode` (`local|cloud|hybrid`, default `cloud` desde `20260915000001_fix_storage_mode_default.sql`), `metadata JSONB`. Detalle completo: `.harness/steering/product-truth.md`.
- **Auth** — `auth.users` de Supabase; device tokens con `DEVICE_JWT_SECRET`; `owner_id` es la ownership canónica.
- **Storage modes** — lógica en `server/routes/storage.ts`, `server/services/storageR2.ts`, `server/services/storageConsent.ts`, `server/utils/r2Storage.ts` + `device-agent/`; antes de afirmar sync/heartbeat verificar tests y código actual.

## 3. Workflow de migraciones (REGLA DURA)

1. Escribir archivo nuevo en `supabase/migrations/YYYYMMDDHHMMSS_nombre.sql` — nunca editar migraciones ya aplicadas.
2. Local: `npm run migrate:db` (dry: `db:migrate:dry`).
3. Remoto: `npm run migrate:remote` (dry-run) → revisar → `npm run migrate:remote:apply`.
4. Migraciones de dominio one-off: `npm run migrate:dunning`, `migrate:upsell`, `migrate:retention` (lista completa en `package.json`).
5. **Prohibido**: SQL manual contra el pooler de Supabase — un parche sin migración es deuda de reproducibilidad (AGENTS.md §8.2).

## 4. Datos del swarm (NO son schema de producto)

Viven en archivos, no en Postgres:

- `.agents/training/canonical/**/*.jsonl` — battery RAG (learnings destilados, broker_contexts, curriculum).
- `.agents/data/` — async_tasks, agent_dlq, agent_bins (silicon), bench_monitors.
- `.nervio/commitments.jsonl` — leases de escritura.
- `.harness/facts.json` — foto factual generada (no editar).

## 5. Verificación antes de afirmar

- Schema vigente: `ls supabase/migrations | tail` + la migración específica.
- RLS/permisos: leer la migración que crea la tabla + policies.
- Antes de tocar datos de producción: backup (`npm run backup:create`, ver OPERACIONES.md §4).
