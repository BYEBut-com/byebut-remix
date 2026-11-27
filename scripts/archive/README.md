# scripts/archive

Scripts one-off de migraciones, backfills y verificaciones **ya aplicados**
contra Supabase (audit 2026-11-27). Se movieron acá para limpiar `scripts/`
raíz — **no borrar**: quedan como referencia histórica de qué se ejecutó.

NO archivar de acá: todo lo referenciado en `package.json` (`scripts/migrations/`,
`scripts/setup/`, `scripts/testing/`, `scripts/utils/`, `scripts/envmesh/`,
`scripts/wiring-audit/`, `scripts/wiring-contract/`, `scripts/orphan-analysis/`,
`scripts/ground-truth/`, `scripts/config/`, `scripts/bicc/`, `scripts/demo/`,
`scripts/monitoring/`, `scripts/production-setup/`, `scripts/redis-local/`,
`scripts/agent-observer/`, `scripts/auto-organization/`, `scripts/migrations/`,
`scripts/db-migrations/`, `scripts/logs/`, `scripts/testing/`) sigue vivo en su
ubicación original.

Para re-correr una migración hoy, usar `npm run migrate:db`
(`scripts/migrations/runAllMigrations.ts`) o los scripts `migrate:*` de
`server/scripts/`.
