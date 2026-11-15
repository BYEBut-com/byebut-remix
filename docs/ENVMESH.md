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
```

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

## Hallazgos del primer audit real (2026-11-15)

- `.env` tiene `SUPABASE_SERVICE_ROLE_KEY` **duplicada** (línea 51).
- `SIDECAR_API_KEY` falta en `.env` local — Express la exige en `/api/v1/subagents/*` (hoy da `UNAUTHORIZED`).
- `.env.railway.production` no declara (en schema) las `RUST_*_SIDECAR_URL` de media/autonomous/prediction.
- `VITE_*` en `.env.railway.production` y `.env` — naming muerto de un frontend Vite que ya no existe en ese servicio.
- 113 vars "undeclared" en local-root — la mayoría config legítima de sidecars que falta declarar en el schema (trabajo incremental).

## Roadmap producto (EnvMesh SaaS)

1. **Sync write-path**: `mode=sync` que proponga patches y aplique vía APIs de Vercel/Railway con dry-run + confirmación (nunca auto-escritura sin flag).
2. **Rotation engine**: detectar secretos con >N días, generar runbook de rotación ordenado (DB → backend → frontend), aprovechar `${{Service.VAR}}` references de Railway para eliminar duplicación.
3. **MCP server**: exponer `envmesh_scan`, `envmesh_drift`, `envmesh_set` como tools MCP para que cualquier agente (Devin, Claude, Cursor) opere variables por una sola API auditada en vez de tocar dashboards.
4. **Multi-tenant schema registry**: schemas por equipo/cliente — el producto es "el inventario declarativo de config de tu stack".
5. **Drift alerting**: cron del orchestrator que corre `mode=full` cada X horas y alerta via ObservabilityAgent/Alertmanager cuando `missing_required > 0` en prod.
6. **Providers extra**: Supabase (Management API), GitHub Actions secrets, Docker/K8s, AWS Secrets Manager — el schema ya es provider-agnóstico.

## Notas de diseño

- **Nunca valores**: el agente solo reporta nombres de clave y `has_value`. Filtrar valores de secretos en un reporte es un leak esperando.
- **Fail-open honesto**: provider sin token = `reachable:false` + razón, no error.
- **Tokens solo por env vars del proceso**: `task.parameters` nunca transporta secretos.
- **El schema es el producto**: cualquier equipo puede declarar su stack y obtener drift detection sin cambiar de secrets manager.
