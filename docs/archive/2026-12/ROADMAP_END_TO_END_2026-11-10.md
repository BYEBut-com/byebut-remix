> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ROADMAP END-TO-END — ByeBut Remix

**Fecha**: 2026-11-10 → horizonte desde "ahora"
**Generado por**: delegación real a agentes Rust (`rust-autonomous-sidecar` :8084 + `rust-prediction-sidecar` :8087) + síntesis del agente orquestador
**Inputs verificados contra disco**: `reports/MASTER_AUDIT_2026-11-08.md`, scan DIANA real sobre `rust-prediction-sidecar`, outputs de PlanningAgent / InsightsAgent / TechnologyAgent / research endpoint, dataset canónico (908→929 ejemplos).

---

## 0. Delegación ejecutada (trazabilidad)

| Agente / endpoint                                                                    | Tipo                  | Resultado                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PlanningAgent` (`POST /api/v1/subagents/execute`)                                   | Plan estructurado     | ✅ plan_id `a3e354fc`, confidence 0.7, risk 43, 4 pasos / 36h estimadas                                                                                                                                                                                                    |
| `InsightsAgent` (RAG + Ollama `byebut-mistral`)                                      | Análisis arquitectura | ✅ `simulated:false`, 427s CPU, `insights_markdown`                                                                                                                                                                                                                        |
| `TechnologyAgent` (RAG + Ollama)                                                     | Recomendación stack   | ✅ `simulated:false`, **semantic_rag:true** (índice de 929 vectores activo), 412s CPU                                                                                                                                                                                      |
| `DIANA`/`DebtTrackerAgent` (`engine/diana/execute`, scope `rust-prediction-sidecar`) | Scan deuda            | ✅ 53 items, score 24.1, 51 crash-risk (unwraps), 50 auto-patches disponibles, ~14h remediación                                                                                                                                                                            |
| `POST /api/v1/predictions/research/query`                                            | Evidencia web real    | ✅ smoke E2E: 5 fuentes validadas (HN, Wikipedia, arXiv, GitHub, StackExchange), 26 findings en 102s con `interpret=false`. El path `interpret=true` (síntesis+autocrítica, ~2 llamadas LLM extra) está code-verified; primer intento full superó 20min por cola de Ollama |

**Nota operativa**: Ollama serializa inferencia por modelo en CPU — las llamadas LLM concurrentes se encolan y pueden superar timeouts de cliente. Patrón recomendado: secuencial o `POST /api/v1/subagents/tasks` (async con polling).

---

## 1. ESTADO DE PARTIDA (verificado)

**Fuerte**: workspace Rust sano (`cargo check` verde, ~800 tests), prediction engine con validation layer + learning engine + research/interpretation LLM recién integrado, 12 subagentes ejecutables + 6 innovation engines, dataset canónico 929 ejemplos con 3 loops de auto-crecimiento, Code Clone Army funcional con licencia MP, DIANA con auto-patches.

**Bloqueante para producción** (de MASTER_AUDIT + DIANA real de hoy):

- Split-brain de endpoints: rewrite catch-all `/api/v1/*` → :8080 bypassea Express; WS muerto en todos los entornos.
- ~350MB peso muerto (Candle 143MB + vcpkg 199MB + builds commiteados).
- Apps satélite rotas: `mobile/`, `byebut-pwa/`, `byebut_app/`, `src-tauri/`.
- Placeholders peligrosos: `CryptoEnvelope` (crypto falsa), `IntelligenceEngine`/`CO2Tracker` shared stubs.
- `rust-prediction-sidecar`: 51 unwraps con riesgo de crash en paths críticos (DIANA hoy).
- UDLP 0% implementado (solo flags de valuación); Fusión Divina y Blockchain L1 engines eliminados con `rust-sidecar/`.
- 5 agentes de testing `[SIMULATED]` sin registrar; PredictionsAgent/WorkflowAgent/CreativityAgent/MarketAgent existen en `predictions.rs` pero NO registrados en el orchestrator.
- Trabajo LLM sin commitear (interpretation.rs, web_research.rs, endpoint research/query, dataset updates de hoy).

---

## 2. ROADMAP (desde ahora)

### FASE 0 — Congelar y commitear (Hoy)

| #   | Acción                                                                                                                                                                                                       | Agente sugerido    | Criterio de salida                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------ |
| 0.1 | Commitear pipeline LLM (interpretation + web_research + research/query + fix test async + dataset canónico + docs)                                                                                           | humano/Devin       | `git status` limpio en paths tocados; tests verdes                 |
| 0.2 | ~~Levantar Express :3002~~ → smoke E2E de `research/query` hecho directo contra :8087: 5 fuentes / 26 findings / 102s (`interpret=false`). Pendiente solo el path `interpret=true` completo por latencia CPU | OMNI-TEST / manual | response 200 con `interpretation.degraded == null` o razón honesta |
| 0.3 | Snapshot del estado: `reports/` con outputs DIANA/Planning/Insights de hoy                                                                                                                                   | —                  | trazabilidad (este doc)                                            |

### FASE 1 — Production unblockers (Semana 1)

Prioridad: lo que impide un lanzamiento real, ordenado por riesgo.

| #   | Acción                                                                                                                                                       | Por qué                                       | Verificación                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------ |
| 1.1 | Fix split-brain: whitelist explícita de rutas Rust en `next.config.mjs` + proxy Express para el resto (plan ya escrito en `LAUNCH_P0_ORCHESTRATION_PLAN.md`) | Es el issue #1 de prod                        | ruta `/api/v1/predictions/*` llega a :8087; rutas Express llegan a :3002 |
| 1.2 | Decidir WS: implementar `/ws` en Rust o remover clientes; mientras tanto documentar realtime=caído                                                           | Frontend apunta a :8082 muerto                | handshake WS 101 o feature flag off                                      |
| 1.3 | Cleanup peso muerto: `Candle/`, `vcpkg/`, `.next-*` commiteados, `bin/*.exe`, backups tar/zip (~350MB)                                                       | Repo hygiene + CI                             | `du -sh` antes/después; nada referencia las rutas                        |
| 1.4 | Aplicar los 50 auto-patches DIANA de `rust-prediction-sidecar` (unwraps → expect/errores)                                                                    | 51 crash-risk en paths críticos del predictor | `cargo test -p rust-prediction-sidecar` verde; DIANA rescan score ↓      |
| 1.5 | Archivar o reparar apps satélite (`mobile/`, `byebut-pwa/`, `byebut_app/`, `src-tauri/`) — decisión de producto                                              | ~35% frontend satélite roto                   | build o README "archived"                                                |
| 1.6 | `docker-compose.yml`: actualizar referencias a `rust-sidecar/` borrado → sidecars reales                                                                     | Deploy local mentiroso                        | `docker compose config` válido                                           |

### FASE 2 — Predictor & LLM end-to-end (Semana 1–2)

El objetivo: que el "predictor realiza el roadmap" sea literal — research + interpretación + flywheel operativos y medidos.

| #   | Acción                                                                                                                                                                                            | Detalle                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 2.1 | Curaduría del flywheel: revisar `research_learnings.jsonl` (confidence 0.55 = destilado LLM, no verificado); promover a `self_training.jsonl` solo lo validado                                    | Humano + RAG                                     |
| 2.2 | Semantic RAG: verificado activo — `TechnologyAgent` devolvió `semantic_rag:true` con índice de 929 vectores (`nomic-embed-text`). Monitorear que `rebuild_semantic_index` no degrade tras reloads | índice semántico                                 |
| 2.3 | Model tiering real: `parameters.model` ya existe en `execute_rag_agent`; usar `qwen2.5-coder:7b` para tareas de código y `byebut-mistral` para dominio ByeBut (CCA ya benchmarkeó: 3/3 vs 0/3)    | config por task_type                             |
| 2.4 | Registrar en `SubagentOrchestrator` los agentes RAG no registrados (PredictionsAgent, WorkflowAgent, CreativityAgent, MarketAgent — structs reales en `predictions.rs`) o documentar por qué no   | 4 agentes LLM más disponibles vía API            |
| 2.5 | Evaluation loop: correr `prediction-orchestrator-maestro` contra :8087 y archivar `PREDICTION_VALIDITY_AUDIT_*`                                                                                   | métricas honestas (Wilson coverage, calibración) |
| 2.6 | Endpoints LLM restantes: exponer `interpretation`/`web_research` vía Express proxy (`server/routes/`) para que el frontend los consuma                                                            | API surface completa                             |

### FASE 3 — Productización (Semana 2–4)

| #   | Acción                                                                                                                     | Estado base                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 3.1 | Code Clone Army: landing + checkout MP ($49 lifetime) + key issuance ya existen — falta smoke E2E del flujo compra→key→CLI | `server/routes/codeCloneArmy.ts`, `codeCloneArmyLicenseService.ts`, `landing-next/src/app/code-clone-army/` |
| 3.2 | Landing: consolidar secciones duplicadas, quitar widgets con mock fallback, un solo dashboard shell                        | audit §3.4                                                                                                  |
| 3.3 | Pricing SSOT: hay 4 implementaciones de pricing — unificar a `pricing_calculations.jsonl` + un solo endpoint               | audit                                                                                                       |
| 3.4 | Auth: revisar rate-limiters ×3 y auth comentada en generator routes                                                        | seguridad                                                                                                   |

### FASE 4 — Agentes & capacidades (Continuo)

- Engine coverage real: medir qué % de los 21 metadata agents tienen implementación ejecutable (hoy ~8–12).
- UDLP: o implementar el claim #1 de patent o bajar la valuación declarada — hoy es 0% código con $1.088T reclamado (recalibrado a $1.07B–$5.52B WIPO).
- Testing agents: los 5 `[SIMULATED]` de `testing.rs` — implementar o borrar para que el registry sea honesto.
- Multi-region/DR de BICC ya documentado como completo — verificar contra disco antes de usarlo en pitch.

---

## 3. MÉTRICAS DE SEGUIMIENTO (usando el propio predictor)

- `GET :8087/api/v1/validation/status` + `/metrics` — coverage/calibración del prediction engine.
- `GET :8084/health` — `dataset_examples` (hoy 929) debe crecer solo vía loops validados.
- DIANA rescan por fase — target: crash_risk_count de 51 → <10 en prediction-sidecar.
- Cada fase cierra con un `POST /api/v1/predictions/research/query` documentando evidencia (y alimentando el flywheel).

## 4. RIESGOS

- **R1**: LLM en CPU = latencias de 7–10 min por llamada; el roadmap asume Ollama local — si se productiza, evaluar provider externo (ya soportado vía `BYEBUT_LLM_PROVIDER=external` + `EXTERNAL_LLM_URL`).
- **R2**: Trabajo sin commitear = riesgo de pérdida; Fase 0 es bloqueante.
- **R3**: Split-brain sin fix impide cualquier demo/launch real aunque el código sea bueno.

---

## ADDENDUM 2026-11-16 — Estado real al día de hoy

> Verificado contra disco. Este roadmap tiene 6 días; varios ítems ya están resueltos.

| Ítem                           | Estado 2026-11-16                                                                                                                                                                                                                                                    | Evidencia                                    |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 0.1 Commitear pipeline LLM     | ✅ Hecho (múltiples commits desde entonces)                                                                                                                                                                                                                          | `git log`                                    |
| 1.1 Split-brain `/api/v1/*`    | 🟡 **Parcialmente resuelto por diseño**: `next.config.mjs` tiene rewrites específicas antes del catch-all. Quedan rutas dudosas: `/api/v1/auth/*` → :8080 probablemente 404 (auth monolito vive en `/api/auth`). Ver `reports/GROUND_TRUTH_CONEXIONES_2026-11-16.md` | `next.config.mjs:169-259`                    |
| 1.2 WS :8082                   | ❌ Sigue roto: 4 de 6 clientes apuntan a :8080/:3002                                                                                                                                                                                                                 | `reports/AUDITORIA_MATRIZ_2026-11-16.md` §A4 |
| 1.3 Cleanup ~350MB             | ✅ Resuelto: `Candle/`, `vcpkg/`, `target/` fuera del repo; `_attic/` gitignored                                                                                                                                                                                     | `find`/`git ls-files`                        |
| 1.4 DIANA auto-patches         | ✅ Aplicados: commit `f31af219` (64 parches netos en 4 crates; 5 revertidos por bug de string literals)                                                                                                                                                              | `git show f31af219`                          |
| 1.5 Apps satélite              | ✅ Archivadas en `_attic/` (mobile, byebut-pwa, byebut_app, src-tauri, go-backend) — única copia, gitignored                                                                                                                                                         | `.gitignore:380`                             |
| 1.6 docker-compose refs        | ✅ Corregido: `RUST_SIDECAR_CORE_PORT: 8091` + shadow en :8095                                                                                                                                                                                                       | `docker-compose.yml:83-91`                   |
| 2.4 Agentes no registrados     | ✅ Resueltos: PredictionsAgent/WorkflowAgent/CreativityAgent/MarketAgent registrados (`subagents/mod.rs:643-669`)                                                                                                                                                    | grep                                         |
| ZKP E2E (no estaba en roadmap) | ✅ **Fix aplicado hoy**: rewrites co2/blind-relay/zkp → core :8091; `zkp.ts` default corregido                                                                                                                                                                       | `next.config.mjs`, `server/routes/zkp.ts:6`  |
| Matriz de conexiones           | ✅ Producida: `docs/MATRIZ_CONEXIONES_END2END_2026-11-16.md` + auditorías en `reports/`                                                                                                                                                                              | —                                            |

**Pendiente real al 2026-11-16**: WS clients unificados, PROXY ROTO del wiring audit (verificar falsos positivos parametrizados), env vars huérfanas `.env`, sidecars CLI documentados, `PAYMENT_SOLANA_ENABLED=true` sin credenciales, Jaeger/Loki/Grafana sin infra, 1885 rutas Express sin caller (triaje), UDLP sin rutas API.
