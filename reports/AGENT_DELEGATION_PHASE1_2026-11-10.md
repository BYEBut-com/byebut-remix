# REPORTE DE DELEGACIÓN — Fase 1 (Production Unblockers)

**Fecha**: 2026-11-10/11 · **Ejecutor**: `rust-autonomous-sidecar` :8084 (12 agentes) + `rust-prediction-sidecar` :8087
**Método**: tasks async (`POST /api/v1/subagents/tasks`, `engine/{engine}/tasks`) — fire-and-forget + polling, trazabilidad por `task_id`.

## Tasks despachadas y resultados

| task_id    | Agente/Engine                  | Scope                                                                     | Resultado                                                                                                                                            |
| ---------- | ------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `f4531c2d` | OMNI-TEST / TestExecutionAgent | `cargo test` en `rust-prediction-sidecar` (filter market_research_engine) | ✅ exit 0, 12s — suite verde post-cambios LLM                                                                                                        |
| `cc466ff1` | DIANA / DebtTrackerAgent       | `rust-media-sidecar`                                                      | ✅ 72 items, score 21.4, **61 crash-risk unwrap_panic** (mayoría en `modules/.disabled/` — código muerto), ~23.5h                                    |
| `3e8100db` | DIANA / DebtTrackerAgent       | `rust-sidecar-core`                                                       | ✅ 64 items, score **38.9** (el peor de los sidecars escaneados), 59 crash-risk incl. `unsafe_block` en `swarm_integration.rs`, ~18.5h               |
| `7710d343` | AutoDiscoveryAgent             | `landing-next` (+root scripts)                                            | ✅ **451 needs**: 444 tech-debt (TODOs), 1 dependency, **6 security critical**                                                                       |
| `06306493` | GUARDIAN / SecurityAgent       | snippet `research_query`                                                  | ⚠️ output es reporte template fijo (timestamp 2026-10-26, evidencia cita `rust-sidecar` eliminado) — **no es un audit real del snippet**; bajo valor |
| `c006cc49` | InsightsAgent (LLM+RAG)        | plan split-brain/WS                                                       | ✅ `simulated:false`, semantic_rag:true, 135s — output genérico (7B), sin plan accionable                                                            |
| `546c1dce` | DIANA + `llm_summary:true`     | `rust-prediction-sidecar`                                                 | ✅ brief LLM generado pero **genérico** (no priorizó los 51 unwraps concretos)                                                                       |

## Hallazgos accionables

### 🔴 CRÍTICO — Secretos hardcodeados commiteados (AutoDiscoveryAgent)

`scripts/production-setup/configure-production-env.ts` (commiteado en `54af1a37`) contiene en texto plano:

- `SUPABASE_SERVICE_ROLE_KEY` (JWT completo — acceso total a la DB, bypasea RLS)
- `DATABASE_URL` con password de Postgres
- `JWT_SECRET`, `SESSION_SECRET`, `ENCRYPTION_KEY`, `SWARM_ENCRYPTION_KEY`
- `RAILWAY_TOKEN`
- `SUPABASE_ANON_KEY` (menos grave, es pública por diseño)

**Contradice** `MASTER_AUDIT_2026-11-08.md` ("sin secretos hardcodeados"). Requiere: **rotar todas las credenciales** (Supabase dashboard + Railway) y sanitizar el archivo + evaluar scrub de historia git. Los otros 5 archivos flaggeados por AutoDiscovery son del mismo directorio `scripts/`.

### 🟠 Deuda por sidecar (DIANA real)

| Crate                   | Items | Crash-risk | Score    | Horas |
| ----------------------- | ----- | ---------- | -------- | ----- |
| rust-prediction-sidecar | 53    | 51         | 24.1     | 14.25 |
| rust-media-sidecar      | 72    | 61         | 21.4     | 23.5  |
| rust-sidecar-core       | 64    | 59         | **38.9** | 18.5  |

`rust-sidecar-core` es el peor score — `unsafe_block` en `src/swarm_integration.rs` + unwraps en `crates/swarm-harness` y `launch_orchestrator.rs`. En media-sidecar la mayoría de unwraps están en `modules/.disabled/` (dead code — refuerza la decisión de borrar).

### 🟡 AutoDiscovery landing-next

451 needs totales: 444 son TODO/FIXMEcomments (higiene), 1 dependency, 6 security (las del punto crítico arriba).

## Evaluación honesta de la delegación

- **Agentes determinísticos (DIANA, AutoDiscovery, OMNI-TEST) = alto valor**: scans reales, números verificables, findings accionables (incluido el de secretos que la auditoría manual había perdido).
- **Agentes LLM (InsightsAgent, DIANA-brief) = valor bajo hoy**: outputs genéricos del 7B local; el RAG canónico no logró anclar respuestas específicas. El modelo necesita prompts más acotados o un modelo mayor para tareas de análisis.
- **GUARDIAN = no usar para audits reales todavía**: devuelve un reporte template, no analiza el input.
- **Limitación estructural**: ningún agente escribe código — los fixes (secrets, next.config.mjs, docker-compose) requieren ejecución humana/agente con write access. Los agentes sí pueden: escanear, testear, planear, generar briefs.

## Pendiente de Fase 1 (requiere write access)

1. Rotar + sanitizar secretos (humano en dashboards + yo en repo).
2. Split-brain `next.config.mjs` + WS — análisis pedido a InsightsAgent salió genérico; el fix real está diseñado en `LAUNCH_P0_ORCHESTRATION_PLAN.md`.
3. Dead code cleanup (~350MB) — decisión humana antes de `rm`.
4. Aplicar auto-patches DIANA (50 disponibles en prediction-sidecar).
