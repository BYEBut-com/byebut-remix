# AUTONOMY SCORECARD — ByeBut

**Generado**: 2026-11-14T08:11:21Z · **Ventana commits**: últimas 24h
**Autonomy score** (heurístico 0-100): **41.4**

## Métricas clave

| Métrica                           | Valor   | Δ vs anterior  |
| --------------------------------- | ------- | -------------- |
| Records en dataset canónico       | 1144    | +0.000 (+0.0%) |
| Records nuevos (24h)              | 171     | +0.000 (+0.0%) |
| Verified ratio (ground truth)     | 0.236   | +0.000 (+0.0%) |
| Records elegibles fine-tune       | 60      | +0.000 (+0.0%) |
| % progreso a masa crítica (2000)  | 0.030   | +0.000 (+0.0%) |
| % módulos wired (AST syn)         | —       | —              |
| Módulos huérfanos candidatos      | —       | —              |
| unwrap/expect en .rs              | —       | —              |
| TODO/FIXME markers                | —       | —              |
| Funciones #[test]                 | —       | —              |
| Archivos con rutas API            | —       | —              |
| Ejecuciones de agente registradas | 0       | +0.000         |
| Repos GitHub harvestados          | 35      | +0.000 (+0.0%) |
| Total self_generated records      | 848     | +0.000 (+0.0%) |
| Sidecars arriba (de 6)            | 6       | +0.000 (+0.0%) |
| Commits últimas 24h               | 9       | +0.000 (+0.0%) |
| Factcheck benchmark accuracy %    | 100.000 | +0.000 (+0.0%) |

## Sidecars

| Puerto | Servicio                          | Estado | Latencia |
| ------ | --------------------------------- | ------ | -------- |
| 8080   | rust-sidecar (monolito L1)        | ✅ up  | 2175ms   |
| 8083   | rust-media-sidecar (fusion)       | ✅ up  | 2396ms   |
| 8084   | rust-autonomous-sidecar (agentes) | ✅ up  | 2627ms   |
| 8087   | rust-prediction-sidecar           | ✅ up  | 2184ms   |
| 8090   | rust-game-dev-sidecar             | ✅ up  | 2292ms   |
| 8091   | rust-sidecar-core                 | ✅ up  | 2040ms   |

## Agent performance loop (predict→execute→learn)

- Agentes con dominio en battery: **22**
- Ejecuciones con métricas reales (samples): **0**
- Agentes con score no-prior: **0**

## Git (24h)

- Commits: **9** · archivos tocados: **17** · +2360/-203 líneas
- Último commit: `290985ab 2026-11-13T08:55:12-03:00 docs(agents): arranque unificado start-stack.ps1 + tarea ByeButStack`
- Subjects:
  - docs(agents): arranque unificado start-stack.ps1 + tarea ByeButStack
  - fix(scripts): unificar mapa de puertos + health checks compatibles PS5.1
  - feat(scripts): start-stack.ps1 â€” rearme completo Dockerâ†’Supabaseâ†’Ollamaâ†’
  - feat(mirror): test-file noise filter + seal/autonomy modules + sidecar startup f
  - feat(patent-forge): EPO OPS official provider for corpus-fetch
  - feat(patent-forge): rate-limit hardened corpus fetcher
  - feat(patent-forge): corpus deep paging + 503 backoff
  - feat(patent-forge): Jepson claim, means-plus-function, sequence diagram
  - feat(patent-forge): professional claim anatomy â€” method/system/CRM trio

## Self-generated datasets (líneas JSONL)

| Archivo                    | Records |
| -------------------------- | ------- |
| battery_inbox.jsonl        | 110     |
| battery_regulated.jsonl    | 2       |
| broker_contexts.jsonl      | 2       |
| game_dev_learning.jsonl    | 8       |
| github_repos.jsonl         | 35      |
| math2corpus.jsonl          | 636     |
| research_learnings.jsonl   | 22      |
| self_training.jsonl        | 31      |
| session-summary.jsonl      | 1       |
| session-verification.jsonl | 1       |

## Factcheck benchmark (último doc)

- Fecha: 2026-11-13T19:20:52Z · accuracy: **100.0%** (47 claims)
- Abstención: 17.0% · falsos detectados: 16/16
