# supabase/_archive — Consolidación FASE 3 (2026-11-13)

Todo lo que hay acá fue **movido, no borrado**. Nada de esto forma parte del
historial lineal activo de migraciones.

## Historial canónico

`supabase/migrations/` es el único directorio de migraciones activas (formato
Supabase CLI, timestamps `YYYYMMDDHHMMSS_nombre.sql`). Es lo que lee
`npm run migrate:db` (`scripts/migrations/runAllMigrations.ts`) y `supabase db push`.

> **Pendiente**: la DB de producción no fue alcanzable el 2026-11-13 (el proyecto
> canónico `bcnlkieshcjseyyqnrwx` sin resolver DNS y "tenant not found" en los 10
> poolers probados — probablemente pausada; el proyecto viejo `mkshoaosrtjhsxvwskxe`
> fue purgado del repo ese mismo día). Antes de borrar nada de este archive,
> verificar contra `supabase_migrations.schema_migrations` qué está aplicado.

## Contenido del archive

| Carpeta                                     | Origen                        | Contenido                                                                                                                                                                                                 |
| ------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `manual_phase_scripts/`                     | `supabase/` raíz              | Scripts PHASE2–PHASE9, MASTER_EXECUTION*, verify/test one-off, `auto-migrate.js`, `verify-migrations.js` (ejecutados a mano en SQL Editor)                                                                |
| `temp_disabled/`                            | `supabase/migrations/.temp_*` | ~132 migraciones deshabilitadas en 5 dirs (`.temp_disabled`, `.temp_disabled_2026`, `.temp_disabled_v2`, `.temp_disable_july_aug`, `.temp_migration_backup`)                                              |
| `server_supabase/`                          | `server/supabase/`            | 11 migraciones timestamped (20260801–20261108) aplicadas manualmente vía SQL Editor, nunca registradas en `schema_migrations`                                                                             |
| `legacy_root_migrations/`                   | `migrations/` raíz            | ~30 SQL one-off (dunning, upsell, retention, A/B testing, geo-routing, AI/ML, GDPR) + runners JS. Referenciados por los scripts `npm run migrate:*` y `server/scripts/*Migration.ts` (paths actualizados) |
| `legacy_root_migrations/DEPRECATED_hidden/` | `migrations/.DEPRECATED/`     | Schema inicial viejo (001–007)                                                                                                                                                                            |
| `nested_supabase/`                          | `supabase/supabase/`          | Dump `remote_schema.sql` + `.temp` de CLI (residuo de un init anidado)                                                                                                                                    |

## Reglas

- **No** volver a crear carpetas de migraciones fuera de `supabase/migrations/`.
- Si una migración del archive resulta no aplicada en prod, rescatarla a
  `supabase/migrations/` con timestamp nuevo vía `supabase migration new`.
- Los scripts en `scripts/` y `server/scripts/` que apuntan a este archive son
  one-off deprecados; para migraciones nuevas usar `supabase/migrations/`.
