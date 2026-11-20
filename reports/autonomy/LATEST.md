# AUTONOMY SCORECARD — ByeBut

**Generado**: 2026-11-16T03:49:59Z · **Ventana commits**: últimas 24h
**Autonomy score** (heurístico 0-100): **74.1**

## Métricas clave

| Métrica                           | Valor   | Δ vs anterior   |
| --------------------------------- | ------- | --------------- |
| Records en dataset canónico       | 6365    | +34.000 (+0.5%) |
| Records nuevos (24h)              | 4846    | +34.000 (+0.7%) |
| Verified ratio (ground truth)     | 0.340   | +0.000 (+0.0%)  |
| Records elegibles fine-tune       | 3956    | +25.000 (+0.6%) |
| % progreso a masa crítica (2000)  | 1.978   | +0.013 (+0.6%)  |
| % módulos wired (AST syn)         | 93.420  | —               |
| Módulos huérfanos candidatos      | 36      | +36.000         |
| unwrap/expect en .rs              | 2876    | —               |
| TODO/FIXME markers                | 450     | —               |
| Funciones #[test]                 | 287     | —               |
| Archivos con rutas API            | 201     | —               |
| Ejecuciones de agente registradas | 10      | +10.000         |
| Repos GitHub harvestados          | 35      | +0.000 (+0.0%)  |
| Total self_generated records      | 6117    | +39.000 (+0.6%) |
| Sidecars arriba (de 6)            | 6       | +0.000 (+0.0%)  |
| Commits últimas 24h               | 27      | +0.000 (+0.0%)  |
| Factcheck benchmark accuracy %    | 100.000 | +0.000 (+0.0%)  |

## Sidecars

| Puerto | Servicio                          | Estado | Latencia |
| ------ | --------------------------------- | ------ | -------- |
| 8080   | rust-sidecar (monolito L1)        | ✅ up  | 2382ms   |
| 8083   | rust-media-sidecar (fusion)       | ✅ up  | 2115ms   |
| 8084   | rust-autonomous-sidecar (agentes) | ✅ up  | 2110ms   |
| 8087   | rust-prediction-sidecar           | ✅ up  | 2049ms   |
| 8090   | rust-game-dev-sidecar             | ✅ up  | 2023ms   |
| 8091   | rust-sidecar-core                 | ✅ up  | 2027ms   |

## Agent performance loop (predict→execute→learn)

- Agentes con dominio en battery: **29**
- Ejecuciones con métricas reales (samples): **10**
- Agentes con score no-prior: **5**
- Performance predicho promedio: **0.986**

## Git (24h)

- Commits: **27** · archivos tocados: **422** · +91090/-71915 líneas
- Último commit: `5e2a3181 2026-11-16T00:42:15-03:00 feat(predictions): persistir agent_perf en JSONL por ejecuciÃ³n`
- Subjects:
  - feat(predictions): persistir agent_perf en JSONL por ejecuciÃ³n
  - feat(swarm): allowlist meta keys reales por agente + aggregate agent-performance
  - style: normalizaciÃ³n prettier residual en reports y package.json
  - chore(reports): snapshots wiring/envmesh/autonomy + training data acumulada
  - chore(tooling): script battery:mp-outcomes (collect_mp_outcomes.mjs)
  - style: normalizaciÃ³n prettier en archivos del studio/monitoring/envs
  - docs: actualizar AGENTS.md y SUBAGENT_REGISTRY al estado real (37 agentes)
  - chore(envmesh): 33 vars nuevas en envs.json (Railway/AWS/MP) + doc ENVMESH
  - feat(monitoring): stack Prometheus + Alertmanager para el mesh de sidecars
  - feat(agents): loop de timing real de agentes hacia TimingPredictor

## Self-generated datasets (líneas JSONL)

| Archivo                    | Records |
| -------------------------- | ------- |
| battery_inbox.jsonl        | 3883    |
| battery_regulated.jsonl    | 3       |
| broker_contexts.jsonl      | 3       |
| game_dev_learning.jsonl    | 8       |
| github_repos.jsonl         | 35      |
| math2corpus.jsonl          | 636     |
| prediction_feedback.jsonl  | 1492    |
| research_learnings.jsonl   | 24      |
| self_training.jsonl        | 31      |
| session-summary.jsonl      | 1       |
| session-verification.jsonl | 1       |

## Factcheck benchmark (último doc)

- Fecha: 2026-11-13T19:20:52Z · accuracy: **100.0%** (47 claims)
- Abstención: 17.0% · falsos detectados: 16/16
