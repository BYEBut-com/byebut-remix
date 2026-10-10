# Contract - Generator features como PostgreSQL TEXT[]

**Fecha**: 2026-10-07
**Autor**: Copilot + usuario
**Estado**: PARCIAL; test de ruta pasa, validación con PostgreSQL aislado bloqueada por falta de runtime local.

## Goal

El endpoint de creación debe enviar `features` como un array JavaScript para que `pg` lo serialice como PostgreSQL `TEXT[]`, manteniendo intacto el schema vigente.

## In-scope

- `server/routes/generator.ts` - parámetro `features` del INSERT.
- `server/routes/generator.features.test.ts` - regresión de ruta para arrays no vacíos y vacíos.
- `.harness/trace/contracts/GENERATOR_FEATURES_TEXT_ARRAY_2026-10-07.md` - evidencia y límites de validación.

## Out-of-scope

- `.harness/trace/contracts/ACTIVE.md` y cualquier archivo del contract activo del IDE.
- Migraciones, schema, RLS y datos de Supabase remoto.
- Cambios de autenticación, generación de templates y otros parámetros JSONB.
- Instalación de Docker, PostgreSQL o dependencias nuevas.

## Non-goals

- Refactorizar el endpoint o separar el pipeline de generación.
- Ejecutar el backend completo o servicios auxiliares.
- Cambiar el tipo `features TEXT[]` a JSONB.

## Success criteria

1. [x] El test de ruta demuestra que arrays con valores y arrays vacíos llegan sin JSON.stringify al parámetro `$7`.
2. [ ] Con PostgreSQL aislado, el INSERT acepta ambos casos y devuelve los valores almacenados como `TEXT[]`.
3. [x] El type-check del servidor pasa después de corregir por separado la incompatibilidad TS2430 de `ChecksumRequest`.
4. [x] No se modifica el schema ni el contract activo del IDE.

**Gate PostgreSQL**: requiere Docker o una instalación local (`postgres`, `initdb`, `pg_ctl`). En la inspección del 2026-10-07 no se encontraron esos ejecutables y `docker` no está disponible. No reportar el criterio 2 como PASS hasta ejecutarlo.

## Verificación

- `npm --prefix server test -- server/routes/generator.features.test.ts`
- `npm --prefix server run type-check`
- INSERT aislado contra PostgreSQL 15, en esquema efímero y sin volumen persistente.

## Rollback

Revertir únicamente el hunk del parámetro `features`, el test nuevo y este contract. No revertir ni editar `ACTIVE.md` ni otros cambios locales.

## Evidencia inicial

- Migración `supabase/migrations/20260928000001_generated_apps_table.sql`: `features TEXT[] DEFAULT '{}'`.
- `server/routes/generator.ts`: valida `Array.isArray(features)` pero serializa con `JSON.stringify(features)` antes del INSERT.
- `pg` instalado: `prepareValue(['feature'])` produce `{"feature"}`; `prepareValue(JSON.stringify(['feature']))` produce `["feature"]`.

## Verificación 2026-10-07

- El test de ruta falló antes del fix para ambos casos: valor recibido `"[\"screen_time_limits\"]"` y `"[]"` en lugar de arrays.
- Después del fix, `npm --prefix server test -- server/routes/generator.features.test.ts`: 2 tests PASS.
- `pg.prepareValue(['screen_time_limits'])` devuelve `{"screen_time_limits"}`.
- `npm --prefix server run type-check`: PASS tras corregir el tipo `ChecksumRequest` en un contract separado.
- Docker y ejecutables PostgreSQL locales no están disponibles; no se ejecutó el INSERT en PostgreSQL real.
