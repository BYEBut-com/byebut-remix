# AUTONOMY SCORECARD — ByeBut

**Generado**: 2026-11-16T02:55:01Z · **Ventana commits**: últimas 24h
**Autonomy score** (heurístico 0-100): **73.9**

## Métricas clave

| Métrica                           | Valor   | Δ vs anterior        |
| --------------------------------- | ------- | -------------------- |
| Records en dataset canónico       | 5463    | +4319.000 (+377.5%)  |
| Records nuevos (24h)              | 3963    | +3792.000 (+2217.5%) |
| Verified ratio (ground truth)     | 0.340   | +0.104 (+44.1%)      |
| Records elegibles fine-tune       | 3275    | +3215.000 (+5358.3%) |
| % progreso a masa crítica (2000)  | 1.637   | +1.607 (+5358.3%)    |
| % módulos wired (AST syn)         | 93.420  | —                    |
| Módulos huérfanos candidatos      | 36      | —                    |
| unwrap/expect en .rs              | 2876    | —                    |
| TODO/FIXME markers                | 450     | —                    |
| Funciones #[test]                 | 287     | —                    |
| Archivos con rutas API            | 201     | —                    |
| Ejecuciones de agente registradas | 0       | +0.000               |
| Repos GitHub harvestados          | 35      | +0.000 (+0.0%)       |
| Total self_generated records      | 5209    | +4361.000 (+514.3%)  |
| Sidecars arriba (de 6)            | 6       | +0.000 (+0.0%)       |
| Commits últimas 24h               | 16      | +7.000 (+77.8%)      |
| Factcheck benchmark accuracy %    | 100.000 | +0.000 (+0.0%)       |

## Sidecars

| Puerto | Servicio                          | Estado | Latencia |
| ------ | --------------------------------- | ------ | -------- |
| 8080   | rust-sidecar (monolito L1)        | ✅ up  | 2431ms   |
| 8083   | rust-media-sidecar (fusion)       | ✅ up  | 2497ms   |
| 8084   | rust-autonomous-sidecar (agentes) | ✅ up  | 2179ms   |
| 8087   | rust-prediction-sidecar           | ✅ up  | 2362ms   |
| 8090   | rust-game-dev-sidecar             | ✅ up  | 2453ms   |
| 8091   | rust-sidecar-core                 | ✅ up  | 2473ms   |

## Agent performance loop (predict→execute→learn)

- Agentes con dominio en battery: **29**
- Ejecuciones con métricas reales (samples): **0**
- Agentes con score no-prior: **0**

## Git (24h)

- Commits: **16** · archivos tocados: **374** · +39186/-54284 líneas
- Último commit: `0f310646 2026-11-15T23:56:25-03:00 feat(swarm): trace sink JSONL por tenant + meta real al SwarmHarness`
- Subjects:
  - feat(swarm): trace sink JSONL por tenant + meta real al SwarmHarness
  - feat(studio): ByeBut Studio â€” generador full-stack por lenguaje natural
  - fix(supabase): corregir aislamiento por organizaciÃ³n en verifiable_credentials
  - fix(supabase): remediar advisor de performance y polÃ­ticas RLS
  - fix(supabase): remediar lints de seguridad del database advisor
  - feat(envmesh): auditoria remota real + deploy sidecars a Railway
  - chore(reports): snapshot wiring audit regenerado por el sidecar vivo
  - docs(server): actualizar referencia DDL del license service post-_archive
  - chore(reports): wiring audit 2026-11-14 y 2026-11-15
  - style: prettier en archivos envmesh (post-commit hook)

## Self-generated datasets (líneas JSONL)

| Archivo                    | Records |
| -------------------------- | ------- |
| battery_inbox.jsonl        | 3327    |
| battery_regulated.jsonl    | 3       |
| broker_contexts.jsonl      | 3       |
| game_dev_learning.jsonl    | 8       |
| github_repos.jsonl         | 35      |
| math2corpus.jsonl          | 636     |
| prediction_feedback.jsonl  | 1140    |
| research_learnings.jsonl   | 24      |
| self_training.jsonl        | 31      |
| session-summary.jsonl      | 1       |
| session-verification.jsonl | 1       |

## Factcheck benchmark (último doc)

- Fecha: 2026-11-13T19:20:52Z · accuracy: **100.0%** (47 claims)
- Abstención: 17.0% · falsos detectados: 16/16
