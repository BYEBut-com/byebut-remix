# ✅ Fichas de rol del swarm — quién es quién y qué hace

> Estado: **vigente 2026-12-09**. Una ficha por agente del panteón.
> **Idioma: español único** — si una ficha está en inglés, está mal.
>
> Fuentes de verdad (disco gana sobre este doc):
>
> - Identidad (figura + dominio): `rust-autonomous-sidecar/src/pantheon.rs` (`PANTHEON`)
> - Contrato operativo (inputs/outputs/limits): `rust-autonomous-sidecar/src/agent_contracts.rs` (`CONTRACTS`)
> - Comportamiento no obvio (schedulers, circuit breakers, deps): `docs/SUBAGENT_REGISTRY.md`
>
> La figura es el **nombre propio** del agente (capa de identidad, `docs/FRACTAL_PANTEON.md`).
> El nombre técnico (`XxxAgent`) es el ID estable en APIs, logs y trazas — no cambia.
> Para servicios/sidecars/schedulers (infra, no agentes) los apodos memorables
> viven en `docs/NOMBRES_AMIGABLES.md`.
> El conocimiento profundo NO vive en la ficha: vive en la battery RAG y en los skills.
> La ficha dice quién es y qué puede tocar; la sabiduría se consulta.

## Cómo leer una ficha

```
### Figura — AgentName            ← nombre propio + ID técnico
- Dominio: xxx                   ← agrupación funcional (pantheon.rs)
- Rol: una línea                 ← propósito del contrato
- Alcance: write_scope           ← qué tan peligroso es invocarlo
- Detalles: ...                  ← solo lo no obvio (scheduler, deps, límites duros)
```

**Leyenda de `write_scope`** (de menor a mayor riesgo):

| Scope             | Significado                                                          |
| ----------------- | -------------------------------------------------------------------- |
| `read_only`       | Solo lee. No escribe nada en ningún lado.                            |
| `llm_generate`    | Genera texto vía LLM, no toca archivos.                              |
| `delegates_http`  | Spawnea otro servicio/proceso (sidecar, Playwright, API).            |
| `workspace_write` | Escribe archivos del workspace (pasa por el gate de Nervio).         |
| `service_control` | Reinicia/controlea servicios del mesh (allowlist + circuit breaker). |

---

## Gobernanza y orquestación

### Atenea — PlanningAgent

- **Dominio**: estrategia · **Alcance**: `llm_generate`
- **Rol**: planificación estratégica — descompone goals en steps, asigna agentes, evalúa riesgo y paraleliza (consulta al predictor :8087).

### Apolo — PredictionsAgent

- **Dominio**: prediccion · **Alcance**: `delegates_http`
- **Rol**: panel de predicciones — bug/regresión/performance con datos reales del predictor (:8087).

### Némesis — PredictionValidationAgent

- **Dominio**: prediccion · **Alcance**: `read_only`
- **Rol**: validador de la política NO ESPECULACIÓN — verifica que los predictores solo usen datos reales antes de integrar la capa de validación.

### Atlas — ObservabilityAgent

- **Dominio**: observabilidad · **Alcance**: `delegates_http`
- **Rol**: cierra el loop write-only de Prometheus/Alertmanager — lee alertas + stats del event bus y propone o dispara remediación (`auto_dispatch` opt-in).

### Iris — GuardianBriefingAgent

- **Dominio**: gobernanza · **Alcance**: `read_only`
- **Rol**: agregador del estado del sistema en un briefing criollo priorizado para el operador humano. Scheduler propio (`GUARDIAN_BRIEFING_INTERVAL_SECS`). Regla de oro: el launch_gate nunca declara el token "aprobado" solo.

### Hermes — NexusAgent

- **Dominio**: comunicacion · **Alcance**: `read_only`
- **Rol**: routing/mesh — balanceo de carga, descubrimiento de servicios, auto-healing y orquestación de pipelines.

### Ariadna — CompassAgent

- **Dominio**: navegacion · **Alcance**: `delegates_http`
- **Rol**: delegate del ByeBut Compass (Express `/api/v1/compass/*`) — sentido direccional del swarm: estado, sweep, gaps, estrategia, acciones. Auth service-to-service `x-sidecar-key`.

### Dédalo — WorkflowAgent

- **Dominio**: orquestacion · **Alcance**: `llm_generate`
- **Rol**: análisis de workflows del repo — cuellos de botella y optimizaciones medibles (PanelRag).

### Néstor — ChiefOfStaffAgent

- **Dominio**: gobernanza · **Alcance**: `workspace_write`
- **Rol**: jefe de gabinete — agrega briefing + improvement proposals + doc-freshness + dev outcomes y escribe `.agents/staff/proposals-latest.json` con trabajo priorizado. **NO ejecuta — solo propone.**

### Da Vinci — SpecAgent

- **Dominio**: estrategia · **Alcance**: `workspace_write`
- **Rol**: arquitecto de specs — escribe specs de implementación en `docs/specs/` antes de que nadie construya (`mode:"spec"`), propone capacidades nuevas con evidencia de ausencia contra `.harness/facts.json` (`mode:"invent"`), y critica specs existentes (`mode:"review"` → `docs/specs/reviews/`). Genera el cuerpo vía LLM (:8092, `byebut_llm_client` + `acquire_llm_permit`); sin LLM escribe un **borrador determinista marcado honestamente**, nunca contenido fabricado.
- **Detalles**: solo escribe dentro de `docs/specs/` (autoconfinado + `write_paths` debe cubrirlo para persistir; sin coverage devuelve `spec_markdown` sin escribir). Params: `brief|topic|title`, `mode`, `context`, `read_paths`, `spec_path` (review), `write`, `write_paths`, `max_tokens`. Spec fuente: `.agents/forge-specs/spec-agent.json` (forjado 2026-12-25 por `agent-forge.mjs`).

### Belerofonte — PrShepherdAgent

- **Dominio**: gobernanza · **Alcance**: `service_control`
- **Rol**: shepherd de PRs — estado vía `gh` CLI (aprobados+verdes, needs-review por antigüedad) y merge de aprobados. `dry_run` por default, `confirm=true` mergea. Kill-switch `BYEBUT_PR_SHEPHERD=off`.

---

## Seguridad y defensa

### Ares — SecurityAgent

- **Dominio**: seguridad · **Alcance**: `read_only`
- **Rol**: GUARDIAN — auditoría SAST multi-archivo/archivo (`audit_file` | `scan_dir` | `audit_and_propose`) + evaluación de capacidades vía GuardianEngine.

### Cerbero — SecurityTestAgent

- **Dominio**: seguridad · **Alcance**: `read_only`
- **Rol**: scans de seguridad de dependencias/código con runners reales (`cargo audit`, `npm audit`).

### Horus — UptimeSentryAgent

- **Dominio**: seguridad · **Alcance**: `service_control`
- **Rol**: Proof-of-Uptime — sweep periódico de `/health`/`/ready` de los servicios del mesh, check hasheado SHA-256 + encadenado (`prev_hash`) + firmado Ed25519, persistido vía ingest interno de Express. Scheduler cada `BYEBUT_UPTIME_INTERVAL_SECS` (default 60s, 0=off).

### Hestia — ServiceGuardianAgent

- **Dominio**: seguridad · **Alcance**: `service_control`
- **Rol**: auto-reparación real acotada — restart de sidecars allowlisteados con circuit breaker persistido + verificación `/health`.

---

## Comunicación e información

### Hermes — ContextBrokerAgent

- **Dominio**: comunicacion · **Alcance**: `delegates_http`
- **Rol**: broker multi-fuente — canónico + web (`:8087 research/query`) en paralelo, merge con provenance y handoff vía chain.

### Hermes — WebSearchAgent

- **Dominio**: comunicacion · **Alcance**: `delegates_http`
- **Rol**: búsqueda web multi-fuente real vía `:8087 research/query` → 19 proveedores (académico, noticias, dev, datos, comunidad) con query planner + corroboración.

### Hermes — AccessibilityTestAgent

- **Dominio**: comunicacion · **Alcance**: `read_only`
- **Rol**: auditoría de accesibilidad (WCAG) sobre el workspace con runners reales.

---

## Forja de código

### Lovelace — CodeGenerationAgent

- **Dominio**: forja · **Alcance**: `workspace_write`
- **Rol**: generación de código local vía Ollama + digestión determinista de specs grandes (subtareas por sección, escritura acotada al workspace). **Post-gate**: `codegen_verifier::verify_written_files()` antes de reportar éxito — `.rs`→rustfmt parse, `.ts/.tsx`→transpileModule, `.js`→node --check, `.py`→py_compile; código que no compila devuelve `success=false` con diagnóstico.

### Turing — CompilerFixAgent

- **Dominio**: forja · **Alcance**: `read_only`
- **Rol**: parsea UN error de rustc/cargo puntual y sugiere el fix. **Advisory**: devuelve `fix_applied` como sugerencia, NO escribe archivos — para aplicar fixes está PatchAgent.

### Hefesto — PatchAgent

- **Dominio**: forja · **Alcance**: `workspace_write`
- **Rol**: edición quirúrgica search/replace sobre archivos del workspace — la capacidad de auto-modificación del swarm. EOL-tolerant (CRLF↔LF) y escritura atómica temp+rename. Pasa por el gate de Nervio. Delega en **WriteEngine** (`subagents/write_engine.rs`): además del contrato `file_path`+`edits` acepta `ops[]` unificadas (write/patch/insert_after/insert_before/replace_lines/regex_replace), `dry_run` (diff sin escribir), `verify` (codegen_verifier + rollback) y `atomic` multi-archivo.

### Hefesto — PluginBuilderAgent

- **Dominio**: forja · **Alcance**: `delegates_http`
- **Rol**: construye manifiestos de integración Unity/Godot delegando generación base a rust-game-dev-sidecar:8090.

### Hefesto — ChronosAgent

- **Dominio**: forja · **Alcance**: `delegates_http`
- **Rol**: orquestación de builds — resolución de dependencias, predicción de conflictos, DAG y manifiesto BICC (default `auto_workspace` si no se pasan inputs manuales).

### Hefesto — TechnologyAgent

- **Dominio**: forja · **Alcance**: `llm_generate`
- **Rol**: recomendación de stack tecnológico, dependencias y compatibilidad para el repo (PanelRag).

### Proteo — OutputTransformerAgent

- **Dominio**: forja · **Alcance**: `llm_generate`
- **Rol**: transforma outputs crudos/malos en resultados presentables y rutea automáticamente. Prioridad máxima.

### Hefesto — InternalToolsAgent

- **Dominio**: forja · **Alcance**: `workspace_write`
- **Rol**: scaffolds deterministas de herramientas internas (`.mjs`) en dirs allowlisteados — el punto de partida que después escribe CodeGenerationAgent/PatchAgent.

---

## Revisión y verificación

### Artemisa — DiffReviewAgent

- **Dominio**: revision · **Alcance**: `read_only`
- **Rol**: review de diffs reales vía ByeBut LLM Engine (:8092, `BYEBUT_REVIEW_MODEL`) — `git diff` / diff literal / files-scoped → veredicto + issues con severidad. Timeout 300s; output LLM = segunda opinión, verificar antes de actuar.

### Descartes — DocsVerifierAgent

- **Dominio**: revision · **Alcance**: `delegates_http`
- **Rol**: verificación factual E2E de claims/docs propios contra `:8087 /api/v1/factcheck` + propuestas de corrección y registro en battery. `mode:"llm"` puede tardar minutos.

### Temis — GroundTruthAgent

- **Dominio**: revision · **Alcance**: `read_only`
- **Rol**: ejecuta/reporta el Ground Truth Engine (`scripts/ground-truth/collect.mjs`) — valuación canónica del repo: métricas verified/claimed/dead + DCF de wedges. Determinista, sin LLM.

### Aristóteles — WiringAuditAgent

- **Dominio**: revision · **Alcance**: `delegates_http`
- **Rol**: detector de wiring real — delega en `GET /api/v1/wiring-audit` de Express (:3102) que corre `scripts/wiring-audit` (grep determinista del workspace).

### Ma'at — ComplianceAgent

- **Dominio**: revision · **Alcance**: `read_only`
- **Rol**: evidencia estructural de controles — docs/schema/telemetría/tests del repo → `controls[]` con status `evidence|gap` + `score_pct`. **NO es auditoría ISO/SOC2** — es el inventario honesto de qué evidencia existe.

---

## Memoria y conocimiento

### Mnemosine — ContextAgent

- **Dominio**: memoria · **Alcance**: `read_only`
- **Rol**: ensamblado de contexto canónico determinista (~ms, sin LLM) — few-shot listo desde el dataset canónico.

### Clío — DocumentationAgent

- **Dominio**: docs · **Alcance**: `delegates_http`
- **Rol**: búsqueda de documentación técnica multi-fuente vía `:8087 research/query` (API refs, crate docs).

### Astrea — DocFreshnessAgent

- **Dominio**: docs · **Alcance**: `workspace_write`
- **Rol**: auditoría de frescura — docs canónicos vs actividad real del repo + learnings dormidos en la battery. Determinista (evidencia git/fs/disco). `apply_addendums` opt-in: corrige con ADDENDUMS fechados, nunca reescribe historia. Scheduler propio.

### Toth — OracleScribeAgent

- **Dominio**: docs · **Alcance**: `workspace_write`
- **Rol**: escriba de decisiones — escribe actas en `docs/decisions/<fecha>-<slug>.md` (contexto + fundamento + tags + estado). **Primer agente generado por `scripts/agent-forge.mjs`** (Fase 5 del panteón fractal): las 3 capas (handler + contrato + panteón + wiring) las emitió el forge; el `execute()` se completó a mano. Pasa por doble gate: aprobación humana (`workspace_write`) + Nervio write-intent (declarar `write_paths` en parameters).

---

## Descubrimiento y análisis

### Ícaro — AutoDiscoveryAgent

- **Dominio**: descubrimiento · **Alcance**: `read_only`
- **Rol**: scan de descubrimiento del repo — dependencias, cobertura de tests, gaps de arquitectura, config y vulnerabilidades.

### Odiseo — AssetDiscoveryAgent

- **Dominio**: descubrimiento · **Alcance**: `read_only`
- **Rol**: descubre rutas, subagentes y componentes no trackeados del workspace (determinista).

### Tales de Mileto — GapAnalyzerAgent

- **Dominio**: analisis · **Alcance**: `read_only`
- **Rol**: detecta archivos fuente sin test o Markdown asociado por nombre, sobre listas explícitas o escaneando `target_dir`; no mide cobertura ejecutada ni valida autorización de rutas.

### Hipatia — CodeAnalysisAgent

- **Dominio**: analisis · **Alcance**: `read_only`
- **Rol**: análisis estático del repo — complejidad, deuda, métricas AST (panel de predicciones).

### Demócrito — SemanticReviewAgent

- **Dominio**: analisis · **Alcance**: `read_only`
- **Rol**: review semántica de código muerto — clasifica archivos unreachable por intención (`wire_*` vs `prune_*` vs `keep_test`). Segunda pasada sobre orphan-analysis.

### Perseo — RepoInspectorAgent

- **Dominio**: analisis · **Alcance**: `read_only`
- **Rol**: inspección del repo real — el agente que "abre los ojos" en goals no-code del GoalOrchestrator.

### Metis — InsightsAgent

- **Dominio**: analisis · **Alcance**: `llm_generate`
- **Rol**: insights de arquitectura, patrones de diseño y recomendaciones concretas (PanelRag + corpus canónico).

### Babbage — DataAnalystAgent

- **Dominio**: analisis · **Alcance**: `read_only`
- **Rol**: preguntas sobre datos del swarm — `mode=summary|query|top` sobre `dev_outcomes` con filtros `agent_name`/`event_type`/`success`/`since`.

---

## Testing y calidad

### Gauss — UnitTestAgent

- **Dominio**: testing · **Alcance**: `read_only`
- **Rol**: tests unitarios con runners reales (`cargo test`, `npm test`, `pytest`, `go test`). **Doble función**: es el gate de compilación del lib — errores en archivos nuevos revientan el step.

### Arquímedes — IntegrationTestAgent

- **Dominio**: testing · **Alcance**: `read_only`
- **Rol**: tests de integración con runners reales (APIs, DB, servicios).

### Galileo — E2ETestAgent

- **Dominio**: testing · **Alcance**: `read_only`
- **Rol**: tests end-to-end con runners reales (playwright/cypress) y timeout.

### Talos — PerformanceTestAgent

- **Dominio**: testing · **Alcance**: `read_only`
- **Rol**: tests de performance/load con runners reales (k6, artillery).

### Hércules — TestExecutionAgent

- **Dominio**: testing · **Alcance**: `read_only`
- **Rol**: OMNI-TEST — ejecución integral de tests: integración, flaky detection y generación.

### Galeno — CiDoctorAgent

- **Dominio**: testing · **Alcance**: `read_only`
- **Rol**: salud de CI desde el dev-outcome stream — tests flaky/broken y builds lentas agrupados por `agent|lenguaje`, con propuestas de fix.

### Jano — ReleaseTesterAgent

- **Dominio**: testing · **Alcance**: `delegates_http`
- **Rol**: pipeline de regresión — ejecuta agentes reales del swarm vía `POST :8084/api/v1/subagents/execute` (steps explícitos o preset `quick|full`) y agrega pass/fail.

---

## Sanación y deuda

### Imhotep — AutoRepairAgent

- **Dominio**: sanacion · **Alcance**: `read_only`
- **Rol**: SPARK — pipeline de análisis y propuestas accionables de reparación (lee workspace real, detecta unwrap/TODO/leaks/OOM y propone parches). Es el fixer por defecto del Observador Lynceus.

### Higieia — WarningCleanerAgent

- **Dominio**: sanacion · **Alcance**: `workspace_write`
- **Rol**: limpieza de warnings — rustfmt + clippy --fix con conteo real de warnings antes/después.

### Sísifo — DebtTrackerAgent

- **Dominio**: sanacion · **Alcance**: `read_only`
- **Rol**: DIANA — tracking de deuda técnica: scan AST, cálculo, priorización y reporting.

### Esculapio — CodeHealthAgent

- **Dominio**: sanacion · **Alcance**: `read_only`
- **Rol**: deriva de dependencias — `npm outdated` por package.json del monorepo + `cargo outdated` (fail-open si no está instalado). **Reporta — no actualiza.**

---

## Evolución, creatividad y producto

### Darwin — ImprovementDiscoveryAgent

- **Dominio**: evolucion · **Alcance**: `workspace_write`
- **Rol**: motor de descubrimiento de mejoras **determinista (sin LLM)** — señales del workspace + catálogo de patrones + stats de outcomes → proposal cards rankeadas con `predicted_effect` verificable. `mode=record_outcome` aprende patrones sin LLM. Escribe `reports/improvements-latest.json`.

### Quirón — CoachAgent

- **Dominio**: evolucion · **Alcance**: `read_only`
- **Rol**: coach de fricción — detecta dónde se atasca el trabajo de desarrollo: fallos y latencia por agente desde `dev_outcomes` + top `failure_kinds` + `stuck_points` heurísticos.

### Dionisio — CreativityAgent

- **Dominio**: creatividad · **Alcance**: `llm_generate`
- **Rol**: sugerencias creativas de refactor y patrones alternativos fundamentadas en el corpus canónico (PanelRag).

### Cleopatra — MarketAgent

- **Dominio**: producto · **Alcance**: `llm_generate`
- **Rol**: análisis de mercado — tendencias, benchmarking y oportunidades citando solo el corpus canónico (PanelRag).

### Tutankamón — RevenueValidatorAgent

- **Dominio**: producto · **Alcance**: `read_only`
- **Rol**: valida revenue readiness de un producto/plataforma — endpoints billing, pricing config, checkout y webhooks (determinista).

---

## Infraestructura, gaming, QA e IA

### Gaia — EnvMeshAgent

- **Dominio**: infraestructura · **Alcance**: `read_only`
- **Rol**: auditor de variables de entorno — drift entre `.env` locales, Vercel y Railway contra `envs/envs.json` (secrets inventory).

### Prometeo — WorkspaceWriterAgent

- **Dominio**: infraestructura · **Alcance**: `workspace_write`
- **Rol**: escritura real de documentos/docs acotada al workspace (`WriteScope::Workspace` excluye archivos sensibles). Delega en **WriteEngine**: mismo set de `ops[]`/`dry_run`/`verify`/`atomic` que PatchAgent — es el mismo ejecutor con otra policy de paths.

### Teseo — MigrationValidatorAgent

- **Dominio**: infraestructura · **Alcance**: `read_only`
- **Rol**: valida migraciones SQL (Postgres/SQLite/MySQL) — sintaxis, orden y compatibilidad antes de aplicar.

### Tesla — PerfOptimizerAgent

- **Dominio**: infraestructura · **Alcance**: `read_only`
- **Rol**: cuellos de botella de latencia — p50/p95 por agente y por `event_type` desde `dev_outcomes`, con sugerencias heurísticas de optimización.

### Hermes — MigrationEngineerAgent

- **Dominio**: infraestructura · **Alcance**: `service_control`
- **Rol**: planifica/valida/scaffold migraciones SQL en `supabase/migrations/`. `apply` existe pero está **doble-gated**: `confirm_apply=true` Y `BYEBUT_MIGRATION_APPLY=on` — nunca auto-aplica.

### Anubis — CasinoGameAgent

- **Dominio**: gaming · **Alcance**: `delegates_http`
- **Rol**: juegos de casino play-money/B2B — delega en rust-game-dev-sidecar:8090 (motor determinista, RNG provably-fair commit-reveal). Spec: `docs/CASINO_GAMES.md`.

### Pigmalión — AssetGeneratorAgent

- **Dominio**: gaming · **Alcance**: `delegates_http`
- **Rol**: generación de assets de juego mediante rust-game-dev-sidecar:8090 y media-sidecar:8083.

### Argos — BrowserAgent

- **Dominio**: qa · **Alcance**: `delegates_http`
- **Rol**: browser headless real vía Playwright — navigate, screenshot, console logs, eval JS, click/type/hover. QA visual y verificación de páginas del swarm. Driver: `scripts/browser-agent.mjs`. Artefactos: screenshots en `result.artifacts[]`.

### Orfeo — WorkflowImporterAgent

- **Dominio**: descubrimiento · **Alcance**: `workspace_write`
- **Rol**: releva un agente existente (archivo + contrato + panteón + keywords) o genera el scaffold de registro para importar workflows/agentes externos.

### Einstein — FusionDelegateAgent

- **Dominio**: ia · **Alcance**: `delegates_http`
- **Rol**: delega sesiones multi-turno al servicio Fusion (:8092) — crea sesión, turnos y delegación agente-a-agente vía HTTP.

---

## Infraestructura reactiva (no es agente del registry)

### Lynceus — Observador de fallos

- **Rol**: subscriber del event hub (`spawn_failure_observer` en `main.rs`) — escucha `agent.failed` + `verification.rejected`, clasifica por dominio panteón y delega la reparación al fixer correspondiente, fire-and-forget.
- **Guards**: rate limit 6/min, cooldown 120s por (agente, firma-error), cap 3 delegaciones/hora por agente, nunca se auto-delega. Kill-switch `BYEBUT_OBSERVER=off`.
- **Detalle completo**: `docs/FRACTAL_PANTEON.md` §"El Observador — Lynceus".

---

## Capa organizativa — roles de "staff"

Los agentes de arriba son la **fuerza laboral**. Encima hay roles organizativos
que pueden ser una persona, un agente del registry o una composición (`/compose`).
Desde 2026-12-09 los roles "staff" tienen agente dedicado propio (Néstor, Quirón,
Babbage, Galeno, Tesla, Ma'at, Esculapio, Orfeo, Hefesto/Herramientas,
Hermes/Migraciones, Belerofonte, Jano) — sus fichas están en las secciones de
arriba. Esta tabla mapea el modelo de "bots con nombre y rol" contra el swarm;
la fuente de verdad del estado es la ficha del agente, no esta tabla.

| Rol organizativo                                       | Cubierto por                                             | Estado                                       |
| ------------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------- |
| Ingeniero de producto (escribe features, corrige bugs) | Lovelace + Hefesto + Artemisa                            | ✅                                           |
| Fábrica de software (mejoras chicas y seguras)         | Darwin + Dédalo                                          | ✅                                           |
| QA en navegador                                        | Argos (+ Galileo para E2E con runners)                   | ✅                                           |
| Security Bot (hallazgos a cero)                        | Ares + Cerbero + Horus + Hestia                          | ✅                                           |
| Anomaly Watcher                                        | Atlas + Horus                                            | ✅                                           |
| Code Reaper (código sin uso)                           | Demócrito + Odiseo                                       | ✅ (revisión semántica, no borrado autónomo) |
| Workflow Importer (relevar un agente existente)        | Orfeo                                                    | ✅ pipeline dedicado                         |
| Chief of Staff (novedades y seguimiento)               | Néstor (propone) + Iris (reporta)                        | ✅                                           |
| Migration Engineer                                     | Hermes (plan/valida/scaffold; apply doble-gated) + Teseo | ✅                                           |
| Latency / Metric Optimizer                             | Tesla (p50/p95 + sugerencias) + Talos (mide)             | ✅                                           |
| iOS / Android Engineer                                 | —                                                        | ❌ sin cobertura (no hay toolchain móvil)    |
| Internal Tools Engineer                                | Hefesto (InternalToolsAgent — scaffolds .mjs)            | ✅                                           |
| Data Analyst                                           | Babbage (queries sobre dev_outcomes) + Metis/Hipatia     | ✅                                           |
| Devin Coach (dónde se atasca el operador)              | Quirón (fricción/stuck_points) + Darwin                  | ✅                                           |
| Code Health Engineer (deps al día)                     | Esculapio (npm/cargo outdated) + Higieia + Sísifo        | ✅                                           |
| Technical Writer                                       | Clío + Astrea + Descartes                                | ✅                                           |
| Compliance Engineer                                    | Ma'at (controles con evidencia) + Temis + Descartes      | ✅                                           |
| CI Doctor (tests flaky, builds lentas)                 | Galeno (salud CI desde dev_outcomes) + Hércules          | ✅                                           |
| Customer Lead (tareas de clientes)                     | —                                                        | ❌ sin cobertura                             |
| PR Shepherd (llevar PRs aprobados a merge)             | Belerofonte (gh CLI, dry_run default)                    | ✅                                           |
| Release Tester (regresiones)                           | Jano (pipeline de regresión E2E del swarm) + Galileo     | ✅                                           |

**Regla de esta tabla**: se actualiza cuando un rol cambia de estado, no cuando
se agrega un agente (eso se refleja en las fichas y en `pantheon.rs`).

---

## Mantenimiento

- **Agregar un agente** ⇒ ficha nueva en el dominio que corresponda + fila en
  `PANTHEON` + contrato en `CONTRACTS` (mismo commit — los tests lo exigen).
- **Cambiar write_scope o propósito** ⇒ actualizar ficha y contrato juntos.
- **Idioma**: español único en fichas, roles y dominios. Los IDs técnicos
  (`AgentName`) quedan en inglés por compatibilidad — son identificadores,
  no texto visible.
- **Lo que NO va acá**: estado volátil (conteos, puertos, features fechadas)
  → `docs/STATE.md`. Contratos detallados → `docs/AGENT_CONTRACTS.md`.
  Comportamiento con scheduler/breakers → `docs/SUBAGENT_REGISTRY.md`.
