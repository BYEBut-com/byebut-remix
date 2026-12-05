# Spec — Capability Ledger + Capability Loop (ByeBut swarm)

> Spec para delegación a CodeGenerationAgent. Implementar EXACTAMENTE esto.
> Contexto: el swarm ByeBut tiene 53 subagentes deterministas en `rust-autonomous-sidecar`
> (:8084), sidecars Rust, Express :3102, Next :3100. Queremos un "libro de capacidades"
> numerado y un loop que dedique agentes a mejorar la capacidad más débil primero.

## Archivos a crear

1. `config/capabilities.seed.json` — definiciones declarativas de capacidades de SISTEMA.
2. `scripts/strategy/capability-ledger.mjs` — generador del ledger.
3. `scripts/strategy/capability-loop.mjs` — driver del loop de mejora por capacidad.

## Convenciones obligatorias (copiar de scripts existentes)

- Todo script `.mjs` en `scripts/strategy/` empieza con `#!/usr/bin/env node` y un
  comentario `// nombre.mjs — descripción`.
- Carga de env: `try { process.loadEnvFile('.env'); } catch {}`.
- Auth al sidecar: headers `X-Sidecar-Key` (env `SIDECAR_API_KEY` o `BYEBUT_SIDECAR_KEY`)
  y `x-agent-vc` (env `BYEBUT_AGENT_VC` o `BYEBUT_AGENT_VC_INTERNAL`).
- `BASE = process.env.BYEBUT_SIDECAR_URL || 'http://127.0.0.1:8084'`.
- Helper `exec(agent_name, task_type, parameters, task_id)` con 3 reintentos
  (copiar de `scripts/strategy/proposal-loop.mjs` líneas 31-45).
- Reportes en `reports/` con timestamp `TS = new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)`.
- Español en comentarios y logs. Sin LLM: solo agentes deterministas del swarm.
- Node 24, ESM, imports `node:fs`, `node:path`, `node:url`.

## Fuentes de datos (todas verificadas en disco 2026-12-04)

### A) Contratos de agentes — `GET {BASE}/api/v1/subagents/contracts`
Devuelve array de 53 objetos:
```json
{ "agent": "Name", "purpose": "...", "inputs": [...], "outputs": [...],
  "write_scope": "read_only|delegates_http|workspace_write|llm_generate",
  "task_types": [...], "fallback": "...",
  "stats": { "capacity_pct": 100, "executions": 11,
             "last_event_at": "ISO|null", "p95_ms": null, "success_rate": 1 } }
```

### B) Wiring audit — `reports/wiring-audit-YYYY-MM-DD.json` (usar el más reciente por nombre)
```json
{ "generated_at": "...", "summary": {
    "express_routes": 3427, "next_api_routes": 79,
    "frontend_api_calls": 288, "frontend_calls_missing_backend": 0,
    "express_routes_uncalled_by_frontend": 1660,
    "express_routes_uncalled_anywhere": 1572,
    "infra_api_call_sites": 839,
    "env_vars_missing": 9, "env_vars_default_only": 144,
    "rust_orphan_items_total": 4303 } }
```

### C) Pattern stats — `reports/improvement-pattern-stats.json`
```json
{ "schema": "improvement-pattern-stats/v1", "updated_at": "...",
  "patterns": { "<pattern_id>": { "failed": n, "implemented": n, "rejected": n } } }
```

### D) Improvements — `reports/improvements-latest.json`
```json
{ "proposals": [ { "id": "...", "pattern_id": "...", "score": n,
    "suggested_executor": "AgentName", "files": [...], "evidence": {...},
    "verify_with": "AgentName", "predicted_effect": "..." } ] }
```

### E) Doc freshness — `reports/doc-freshness-*.json` (usar el más reciente)
```json
{ "generated_at": "...", "docs": [ { "doc": "...", "stale": bool, "age_days": n } ],
  "totals": { ... } }
```

### F) Health de sidecars — ping HTTP a los 9 sidecars (health endpoints)
Usar la tabla de `scripts/setup/session-check.mjs` o hardcodear defaults:
8080, 8083, 8084, 8085, 8087, 8090, 8091, 8092, 4040 — GET /health con timeout 2s.
Si el puerto no responde → signaldown. (Leer session-check.mjs para los paths exactos.)

## `config/capabilities.seed.json`

```json
{
  "schema": "capabilities-seed/v1",
  "system_capabilities": [
    {
      "id": "system:wiring",
      "title": "Wiring Express/Frontend/Rust",
      "description": "Rutas y items conectados de verdad (no huérfanos).",
      "improve_with": {
        "patterns": ["orphan_module", "dead_code_action"],
        "verify_agent": "WiringAuditAgent",
        "verify_params": { "section": "summary" }
      }
    },
    {
      "id": "system:env-hygiene",
      "title": "Higiene de variables de entorno",
      "description": "Env vars usadas están declaradas en .env.example.",
      "improve_with": {
        "patterns": ["env_var_undeclared"],
        "verify_agent": "EnvMeshAgent",
        "verify_params": {}
      }
    },
    {
      "id": "system:docs-freshness",
      "title": "Frescura de documentación",
      "description": "docs/*.md y AGENTS.md reflejan el estado real.",
      "improve_with": {
        "patterns": [],
        "verify_agent": "DocFreshnessAgent",
        "verify_params": {}
      }
    },
    {
      "id": "system:agent-fleet",
      "title": "Flota de sidecars y agentes",
      "description": "Los 9 sidecars sanos y los agentes con executions reales.",
      "improve_with": {
        "patterns": [],
        "verify_agent": "UptimeSentryAgent",
        "verify_params": {}
      }
    },
    {
      "id": "system:improvement-engine",
      "title": "Motor de mejoras (bandit de outcomes)",
      "description": "Los outcomes registrados reordenan el ranking de patrones.",
      "improve_with": {
        "patterns": ["unwrap_in_production", "missing_tests", "large_file_split",
                     "deprecated_module_referenced"],
        "verify_agent": "ImprovementDiscoveryAgent",
        "verify_params": { "mode": "catalog" }
      }
    }
  ]
}
```
(Ajustar `verify_agent`/`verify_params` si un agente no existe en contratos — verificar contra el endpoint.)

## `scripts/strategy/capability-ledger.mjs`

Genera `reports/capability-ledger.json` + `reports/capability-ledger-latest.md`.

### Capacidades

- **Agent capabilities**: una por cada agente del endpoint de contratos (kind=`agent`).
- **System capabilities**: las del seed (kind=`system`).

### Score (0-100) — transparente, cada signal declara fuente y peso

Cada capability tiene `signals[]` = `{ name, value (0..1), weight, source, observed_at }`.
`score = 100 * Σ(value*weight) / Σ(weight)` solo sobre signals presentes.
Signals faltantes se listan en `missing_signals` (NUNCA inventar valores).

**Agent capability signals:**
- `success_rate`: stats.success_rate (null → excluir + missing_signals)
- `capacity`: capacity_pct/100
- `utilization`: min(executions/50, 1) — 0 si nunca ejecutó
- `freshness`: 1 si last_event_at < 7 días, decay lineal a 0 a 30 días (null → excluir)
Pesos: success_rate 0.5, capacity 0.2, utilization 0.2, freshness 0.1.

**System capability signals** (según id):
- `system:wiring`: `routes_called_pct` = 1 - uncalled_anywhere/express_routes;
  `frontend_coverage_pct` = 1 - uncalled_by_frontend/express_routes;
  `rust_orphan_health` = 1/(1 + rust_orphan_items_total/5000) (heurística declarada).
- `system:env-hygiene`: `declared_pct` = 1 - missing/max(missing+used,1);
  `default_only_penalty` = 1 - min(default_only/300, 1).
- `system:docs-freshness`: `fresh_pct` = 1 - stale_docs/total_docs del reporte más reciente.
- `system:agent-fleet`: `sidecars_up_pct` = up/total del ping; `agents_executed_pct`
  = agentes con executions>0 / total agentes.
- `system:improvement-engine`: `pattern_health` = promedio de
  implemented/(implemented+failed+rejected+1) sobre patterns del stats;
  `outcome_coverage` = patterns con outcomes / total patterns en catálogo
  (si no se puede determinar → excluir).

### Ranking

- Ordenar TODAS las capabilities (agent+system) por `score` ascendente → `rank` 1..N.
  La #1 es la más débil = primera en recibir trabajo del loop.
- `priority`: score<40 high, <70 medium, else low.
- Cada capability incluye: `id, kind, title, description, score, rank, priority,
  signals[], missing_signals[], agents[] (para system: agents relacionados),
  improve_with (para agent: {executor: agent_name}; para system: del seed)`.

### CLI

`node scripts/strategy/capability-ledger.mjs [--quiet]` — `--quiet` no imprime el
markdown completo, solo path del JSON.

## `scripts/strategy/capability-loop.mjs`

Driver que itera capacidades por prioridad y les dedica trabajo del swarm.

```
node scripts/strategy/capability-loop.mjs [--top 3] [--capability system:wiring]
    [--max-proposals 5] [--dry-run] [--skip-ledger]
```

### Flujo

1. **Ledger**: si no `--skip-ledger`, ejecutar la lógica del generador
   (importar funciones de capability-ledger.mjs si se exportan, o re-generar
   leyendo `reports/capability-ledger.json` fresco — preferir re-generar
   invocando el generador como child_process o import).
2. **Selección**: top N capabilities por rank (o la indicada por `--capability`).
3. **Por cada capability** (secuencial por prioridad, paralelo interno no requerido):
   a. **Scan**: `ImprovementDiscoveryAgent` mode=scan, max_files 400,
      max_proposals 40, include_reports true (UNA vez por corrida, reusar).
   b. **Filtrar proposals** relevantes a la capability:
      - system: `pattern_id` ∈ improve_with.patterns, O algún `files[]` matchea
        scope (para wiring: archivos de routes/; env: cualquier).
      - agent: `suggested_executor` == agent_name, O `verify_with` == agent_name.
      - Si no hay proposals → skip honesto (log + seguir a la siguiente).
   c. **Circuit breaker**: reusar stats de `improvement-pattern-stats.json`
      (skip si failed>=4 && implemented==0, flag `--force-pattern`).
   d. **Ejecutar** top `--max-proposals` con el mapeo proposal→params
      (copiar `paramsFor()` de proposal-loop.mjs líneas 82-125 + EXECUTOR_OVERRIDE).
   e. **Piso barato** (verificación continua): si el ejecutor reporta edits
      aplicados (`edits_applied>0` o `patched:true`), correr `cargo check
      --manifest-path <crate>/Cargo.toml --quiet` por crate afectado
      (extraer crate del file_path, patrón de auto-apply-loop.mjs líneas 111-137).
      Si falla → reportar `cheap_verify: failed` (NO hacer rollback en v1,
      solo reportar — el piso caro decide).
   f. **Outcome honesto**: mismo criterio que proposal-loop.mjs
      (implemented solo si patches>0 o findings>0 o passed; failed si !ok;
      rejected si ok sin producción) → `record_outcome`.
   g. **Piso caro** (verificación batch por capability): UNA vez al terminar
      la capability, ejecutar `improve_with.verify_agent` con `verify_params`
      (para agent capabilities: skip — su stats ya se actualizan con executions).
4. **Re-score**: volver a correr el generador del ledger (o leer el nuevo JSON)
   y reportar delta de score por capability trabajada.
5. **Reporte**: `reports/capability-loop-<TS>.json` con todo + resumen md corto.

### Reglas duras

- NUNCA ejecutar mutating agents sin propuesta concreta (PatchAgent solo vía
  paramsFor con proposal; WarningCleanerAgent vía EXECUTOR_OVERRIDE).
- Outcomes siempre honestos (misma regla que proposal-loop).
- Si un endpoint/agente falla → log + continuar con la siguiente capability
  (no abortar el loop completo por un fallo individual).
- `--dry-run` no ejecuta nada: solo muestra qué haría.

## Verificación esperada

- `node --check` pasa en ambos scripts.
- `node scripts/strategy/capability-ledger.mjs --quiet` genera JSON con
  ~53+5 capabilities, scores 0-100, rank asignado.
- `node scripts/strategy/capability-loop.mjs --top 1 --max-proposals 2 --dry-run`
  muestra el plan sin ejecutar.
