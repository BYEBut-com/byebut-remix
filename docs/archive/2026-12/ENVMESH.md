> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# EnvMesh — Gestión declarativa de variables de entorno

> **Estado**: MVP interno implementado (2026-11-15). Solución interna + base de producto.
> **Problema que resuelve**: 7+ archivos `.env` desincronizados, dashboards de Railway/Vercel desactualizados, ~200 variables sin inventario canónico, y drift silencioso entre local y producción.

## Componentes

| Pieza              | Path                                                      | Rol                                                                                                    |
| ------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Schema declarativo | `envs/envs.json`                                          | Fuente de verdad: qué vars existen, tipo (`public`/`secret`/`system`), targets y cuáles son requeridas |
| Agente             | `rust-autonomous-sidecar/src/subagents/env_mesh_agent.rs` | `EnvMeshAgent` en el `SubagentOrchestrator` (:8084) — audita drift local↔Vercel↔Railway                |
| Script offline     | `scripts/envmesh/audit-env.mjs`                           | Auditoría local sin tokens ni sidecars corriendo                                                       |
| Reportes           | `reports/envmesh-<timestamp>.json`                        | Snapshot JSON de cada audit `mode=full`                                                                |
| Knowledge flywheel | battery `:8087` dominio `env:drift`                       | Cada audit alimenta el dataset canónico                                                                |

## Schema (`envs/envs.json`)

- **targets[]**: `local-root` (.env+.env.local), `local-landing`, `vercel-landing`, `railway-backend`, `railway-sidecars` (opcional), `supabase` (nota).
- **vars[]**: `key`, `kind`, `targets`, `required`, `consumers`, `note`.
- **Regla de oro**: el schema guarda NOMBRES de clave, jamás valores. Los secretos viven solo en los destinos (Vercel/Railway/dashboards).

Para declarar una var nueva: agregarla a `vars[]` con sus targets. Si el código la consume, agregar el consumer. Si es `NEXT_PUBLIC_*` va a `vercel-landing`; si es credencial de backend va a `railway-backend`.

## Uso

### Offline (sin tokens, sin sidecars)

```bash
node scripts/envmesh/audit-env.mjs              # tabla humana
node scripts/envmesh/audit-env.mjs --json       # JSON
node scripts/envmesh/audit-env.mjs --target railway-backend
node scripts/envmesh/audit-env.mjs --strict     # exit 1 si falta required
node scripts/envmesh/audit-env.mjs --generate local-root   # archivo canónico de referencia
```

`--generate <target>` escribe `envs/generated/<target>.env` (gitignored — contiene
valores reales): conserva los valores presentes en los `env_files` del schema y
deja vacías las claves declaradas ausentes. Es referencia para revisar y copiar
a mano; **nunca** pisa los `.env` reales.

### Agente (sidecar :8084 corriendo)

```bash
# Audit local únicamente
curl -X POST http://127.0.0.1:8084/api/v1/subagents/execute \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"EnvMeshAgent","task_type":"env_audit","parameters":{"mode":"local"}}'

# Audit completo: local + Vercel + Railway + reporte + battery
curl -X POST http://127.0.0.1:8084/api/v1/subagents/execute \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"EnvMeshAgent","parameters":{"mode":"full","write_report":true}}'
```

También rutea por task_type: `env_audit`, `env_drift`, `env_sync`, `envmesh`, `env_*`, `dotenv`, `secrets_inventory`, `vercel_envs`, `railway_vars`.

### Providers remotos — variables de entorno necesarias

| Provider      | Vars requeridas                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Vercel        | `VERCEL_TOKEN` (account token), `VERCEL_PROJECT_ID`, opcional `VERCEL_TEAM_ID`                                                             |
| Railway       | `RAILWAY_TOKEN` (account token **o** project token), `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT_ID` (o name), `RAILWAY_BACKEND_SERVICE_ID` |
| Filtro        | `ENVMESH_PROVIDERS=vercel,railway` (CSV; default = todos)                                                                                  |
| Estrictura    | `ENVMESH_STRICT=on` → missing required marca `success=false`                                                                               |
| Schema custom | `ENVMESH_SCHEMA_PATH=/path/to/schema.json`                                                                                                 |

Sin tokens el provider se reporta `reachable:false` con la razón — degrada honesto, nunca falla el audit local.

## Qué detecta

- `missing_required` — vars obligatorias ausentes (error)
- `missing_declared` — vars del schema no presentes (info)
- `empty_values` — clave presente con valor vacío (warn)
- `undeclared` — claves en el .env que no están en el schema (info → declarar o limpiar)
- `duplicates` — misma clave dos veces en un archivo (warn)
- `suggested_actions` — lista accionable de qué setear/deduplicar/sincronizar

## Drift cron (implementado 2026-11-15)

`spawn_envmesh_drift()` en `rust-autonomous-sidecar/src/main.rs` corre
`EnvMeshAgent` en modo `full` periódicamente:

- Intervalo: `ENVMESH_DRIFT_INTERVAL_SECS` (default 21600 = 6h, mínimo 600s)
- Modo: `ENVMESH_DRIFT_MODE` = `local|remote|full` (default `full`)
- Desactivar: `ENVMESH_DRIFT=off|0|false|no`
- Cada ciclo: reporte en `reports/envmesh-*.json`, battery `env:drift`, evento en el event hub, y `WARN` en logs si `missing_required > 0` o hay vars undeclared.

## Hallazgos del primer audit real (2026-11-15)

Resueltos en F1:

- `.env` tenía `SUPABASE_SERVICE_ROLE_KEY` **duplicada** → deduplicada.
- `SIDECAR_API_KEY` faltaba en `.env` → generada y agregada (auth service-to-service Express ↔ sidecars).
- `CORS_ALLOWED_ORIGINS` declarado pero ausente → agregada como alias de `ALLOWED_ORIGINS`.
- 113 vars "undeclared" → schema ampliado a **286 vars** (cobertura local-root: 0 undeclared).

Pendientes:

- `.env.railway.production` no declara las `RUST_*_SIDECAR_URL` de media/autonomous/prediction.
- `VITE_*` en `.env`/`.env.railway.production` — naming muerto de un frontend Vite que ya no existe en ese servicio (marcado en schema con nota).
- `SENTRY_DSN`, `DEEPSEEK_API_KEY`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_GA_ID`, `BYEBUT_PARENT_USER_ID`, `NEXT_PUBLIC_VERCEL_ANALYTICS_ID` presentes pero **vacías**.
- 37 vars declaradas ausentes en local-root (API keys opcionales: OpenAI, Anthropic, HF, OLLAMA_*, etc.).

## Primer audit remoto real (2026-11-15, `mode=full`)

Credentials configuradas: `RAILWAY_TOKEN` (project token `rlwy_proj_*`, scope production), `VERCEL_TOKEN` + `VERCEL_TEAM_ID` + `VERCEL_PROJECT_ID` (`byebut-remix`). Reporte: `reports/envmesh-2026-11-15T21-55-38Z.json`.

**Railway — proyecto `BYEBUT`** (project `de077c0f-…`, env `production` `43ddafcc-…`):

- 4 servicios: `Postgres`, `Redis`, `rust-sidecar` (monolito :8080), `byebut-remix` (backend Express).
- **Solo `rust-sidecar` está deployado** — media/autonomous/prediction sidecars NO existen en Railway: las rutas `/api/v1/subagents/*`, `/api/v1/predictions/*`, `/api/v1/factcheck` y `/api/v1/fusion/*` del backend prod van a 502.
- `byebut-remix` tiene 68 vars; le faltan `RUST_MEDIA_SIDECAR_URL`, `RUST_AUTONOMOUS_SIDECAR_URL`, `RUST_PREDICTION_SIDECAR_URL`, `SIDECAR_API_KEY` y los `BYEBUT_FACTCHECK_*`.
- `rust-sidecar` tiene 32 vars (SUPABASE_*, JWT_SECRET, MP, REDIS_URL, DATABASE_URL).
- `RAILWAY_*` (~14 vars) son auto-inyectadas por Railway — ruido conocido, candidato a declararlas como `system` en schema.

**Vercel — proyecto `byebut-remix`** (`prj_pjzIJcudSm6wTJsZMueOzZFZigDE`, team `team_4uMZdAX…`):

- 50 vars **undeclared**: el proyecto tiene vars de backend cargadas (`DATABASE_URL`, `AWS_SECRET_ACCESS_KEY`, `GOOGLE_CLIENT_SECRET`, `ENCRYPTION_KEY`, `DB_*`, `STRIPE_*`…). Riesgo: secretos de backend en el proyecto frontend — revisarlas y mudarlas a Railway.
- 33 vars declaradas faltantes, casi todas `NEXT_PUBLIC_*` (backend URL, WS, factcheck, blockchain addresses, OAuth flags, PostHog/Sentry).

**Fix aplicado**: `fetch_railway_var_names` ahora usa header `Project-Access-Token` (fallback desde Bearer en errores de auth case-insensitive) y parsea `data.variables` como mapa `{KEY: value}` → solo claves.

**Fix aplicado 2**: `SIDECAR_API_KEY` ahora se exige via header `X-Sidecar-Key` en :8084 (middleware del usuario en main.rs).

## Roadmap producto (EnvMesh SaaS)

1. **Sync write-path**: `mode=sync` que proponga patches y aplique vía APIs de Vercel/Railway con dry-run + confirmación (nunca auto-escritura sin flag).
2. **Rotation engine**: detectar secretos con >N días, generar runbook de rotación ordenado (DB → backend → frontend), aprovechar `${{Service.VAR}}` references de Railway para eliminar duplicación.
3. **MCP server**: exponer `envmesh_scan`, `envmesh_drift`, `envmesh_set` como tools MCP para que cualquier agente (Devin, Claude, Cursor) opere variables por una sola API auditada en vez de tocar dashboards.
4. **Multi-tenant schema registry**: schemas por equipo/cliente — el producto es "el inventario declarativo de config de tu stack".
5. ~~Drift alerting~~ → **implementado** como drift cron (`spawn_envmesh_drift`, ver arriba). Pendiente: routing del WARN a Alertmanager/Slack.
6. **Providers extra**: Supabase (Management API), GitHub Actions secrets, Docker/K8s, AWS Secrets Manager — el schema ya es provider-agnóstico.

## Notas de diseño

- **Nunca valores**: el agente solo reporta nombres de clave y `has_value`. Filtrar valores de secretos en un reporte es un leak esperando.
- **Fail-open honesto**: provider sin token = `reachable:false` + razón, no error.
- **Tokens solo por env vars del proceso**: `task.parameters` nunca transporta secretos.
- **El schema es el producto**: cualquier equipo puede declarar su stack y obtener drift detection sin cambiar de secrets manager.
