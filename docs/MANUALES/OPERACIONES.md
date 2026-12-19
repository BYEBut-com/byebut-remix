# Manual de Operaciones — ByeBut

> **Qué es**: runbooks — cómo se levanta, deploya, migra, respalda y se recupera el sistema.
> **Cuándo usarlo**: incidente, deploy, migración, servicio caído, reset de contención.
> **Invalidan este manual**: cambio de orquestador (pm2→otro), nuevo pipeline de deploy, cambio de topología blue-green.

## 1. Preflight y salud

- `npm run session:check` — UN comando: pm2, health de sidecars, web, Postgres/Redis, power governor, squatters, wiring-gate, docs-verify, placa-madre, Compass/Escuadra. Exit 1 = críticos caídos y el output dice cómo levantarlos.
- `npm run dev:status` / `dev:up [--profile web|sidecars|all] [--only a,b]` / `dev:down` — orquestador `scripts/setup/dev.mjs`.
- pm2 directo: `pm2 list`, `pm2 logs <name> --lines 200`, `pm2 restart <name>`.

## 2. Deploy de sidecars Rust (blue-green)

- `node scripts/setup/rebuild-sidecar.mjs <sidecar>` — deploy LIVE blue-green: slots pm2 + traffic switch + lease Nervio. Slots: activo/standby; el puntero vivo está en `.local-runtime/subagent-active.json`.
- El binario final puede quedar lockeado por el slot vivo (EBUSY en Windows) — el script ya maneja ese caso; no renombrar/borrar el exe del slot activo a mano.
- Sidecars NO blue-green (mayoría): `pm2 restart <name>` tras rebuild. Verificar health del puerto en `docs/MANUALES/ARQUITECTURA.md` §2.

## 3. Base de datos — migraciones (REGLA DURA)

- **Todo cambio de schema va como archivo en `supabase/migrations/`** — nunca SQL a mano contra el pooler.
- Local: `npm run migrate:db` (runAllMigrations) · dry-run `npm run db:migrate:dry`.
- Remoto (Supabase): `npm run migrate:remote` (dry-run) → `npm run migrate:remote:apply`. Verificar antes/después con queries de schema.
- Migraciones de dominio específicas: `npm run migrate:dunning`, `migrate:upsell`, `migrate:retention` (lista completa en `package.json`).
- Seeds: `npm run seed:db`, `seed:demo-parent`.

## 4. Backups y recuperación

- `npm run backup:create` / `backup:list` / `backup:verify` / `backup:restore` / `backup:cleanup` — `server/scripts/databaseBackup.ts`.
- `npm run backup:test` — disaster recovery test; `backup:cron` — job programado; `backup:configure` — setup.

## 5. Controles del swarm (cuando el loop se traba)

| Síntoma | Acción |
|---|---|
| `circuit_open: <agente>` | Cooldown 30s automático; si persiste, mirar `.agents/data/agent_dlq.jsonl` |
| `CONTAINMENT REJECTED: failure_streak:<par>` | Par `agente|task_type` suspendido 1h → `POST /api/v1/subagents/containment/reset {"by":"human","confirm":true}` (contra slot activo) |
| `NERVIO GATE: write_intent rechazado` | Lease solapado o stale → liberar con evento `kind:"implement"` + `task` id a `http://localhost:8080/api/swarm/nervio/event` o serializar missions que escriben los mismos paths |
| `SILICON REJECTED: bin_grade` | task_type mapea a familia de grado alto → cambiar task_type o mejorar la celda del agente (no bypassear) |
| Sidecar autónomo caído | `pm2 list` → slot standby sano → `rebuild-sidecar.mjs` o `dev.mjs up` |

## 6. Calidad de código y docs

- Typecheck: `cd landing-next && npx tsc --noEmit` · tests: `npx vitest run` (landing y server).
- Wiring: `npm run wiring:contract` + `npm run keep:honest`.
- Docs vs disco: `npm run docs:verify` (también corre en session:check); regenerar catálogos: `npm run docs:gen`.
- Smoke: `npm run test:smoke`.

## 7. Datos operativos del swarm

- `.agents/data/async_tasks.json` — últimas 200 tasks async (evidencia de fallos).
- `.agents/data/agent_dlq.jsonl` — dead-letter queue de fallos terminales.
- `.nervio/commitments.jsonl` — leases de escritura (open/released).
- `.agents/data/bench_monitors/` — monitores de uptime del bench.
- `.local-runtime/` — slots activos, responses de tasks, logs de sesión.
