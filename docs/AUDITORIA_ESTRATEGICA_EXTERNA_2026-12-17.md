# AUDITORIA_ESTRATEGICA_EXTERNA_2026-12-17 — Auditorías externas mapeadas al estado real

> **Fecha**: 2026-12-17
> **Origen**: dos auditorías externas (ChatGPT) recibidas por el usuario — una estratégica/comercial y una técnica del enjambre (propuesta "ByeBut Evidence Compiler" / BEC).
> **Método**: cada hallazgo externo se cruzó contra disco (código, docs, scripts). Regla KeepHonest: solo se afirma "existe" lo citado con archivo verificable.
> **Estado**: ✅ documento canónico de mapeo + roadmap. NO es compromiso de implementación — cada ítem quedó en `docs/PENDIENTES.md` con su bucket.
> **Decisión del usuario**: Trust Layer, BEC y demás líneas vision quedan como roadmap/spec, no diseño detallado todavía.

---

## PARTE A — Auditoría estratégica / comercial / financiera

### A.1 Hallazgos externos → estado interno real

| # | Hallazgo del audit externo | Estado interno verificado | Brecha real |
|---|---------------------------|---------------------------|-------------|
| A1 | "Falta evidencia pública de seguridad; confundir diseño-para-GDPR con GDPR-cumplido, ISO 27001, SOC 2" | `docs/CLAIMS_AUDIT_2026-11-22.md` ya corrigió los claims riesgosos del landing (SLA 99.5%, HIPAA/GDPR/ISO "compliant", Zero Data Egress, stats fabricados). SECURITY_POLICY.md ya dice "controles implementados, no certificaciones" | **Auditoría de seguridad externa independiente** — no existe y no se puede fabricar. Bucket 👤/⏳ |
| A2 | "Documentación legal inconsistente: ByeBut Chain L1, token $BYE, staking, KYC/AML mezclados con producto principal" | `VALUATION_CURRENT.md` marca wedge `bye-token` como **blocked** (4 bloqueos legales sin resolver). `docs/legal/` solo tiene GDPR/privacy. `docs/PAYMENTS_INTERNAL_SPEC.md` §6 decidió BYE = utility token SIN P2P — pero `POST /api/v1/layer2/transfer` ya permite P2P live (pendiente de decisión en PENDIENTES 🧭) | **Separar docs legales blockchain del producto principal** + resolver la contradicción P2P spec-vs-código |
| A3 | "El repo público no permite verificar el código (0 repos)" | Repo es privado; hay IP registry extensa (`docs/IP_REGISTRY_INDEX.md`, ~30 `IP_REGISTRATION_*.md`) | **Due-diligence package**: arquitectura, diagramas, tests, métricas, demos reproducibles. Parcialmente existe en docs/ pero no empaquetado |
| A4 | "Propuesta de valor confusa: demasiadas identidades (familias, ESG, agentes, APIs, video, blockchain)" | Landing tiene ~42 verticales + landings por segmento; `docs/POSICIONAMIENTO_VS_COMPETENCIA.md`, `docs/PRODUCT_VISION.md` existen | **Decisión de posicionamiento** 🧭: el audit propone arquitectura de marca 3 niveles (Core / Products / Developer Platform). No hay decisión tomada |
| A5 | "Propuestas nuevas: Trust Layer, permisos por niveles 0-4, Marketplace, Edge Network, reputación" | Ver A.2 abajo — hay sustrato real parcial | Roadmap only (decisión usuario) |
| A6 | "Valuación externa USD 100–350k" | `docs/VALUATION_CURRENT.md` (ground-truth engine, solo métricas verified): piso replicación **$4.93M**, valor realizable hoy **$1.9M**, ARR medido **$0** | **Discrepancia enorme** — la valuación externa se hizo sin acceso al código. La interna es más defendible pero sigue siendo piso de replicación, no valor de mercado. ARR $0 es el dato que manda |
| A7 | "Planes 90 días: unificar identidad, Trust Layer, pilotos B2B, SDK, dossier" | `docs/MONETIZATION_GAP_MAP.md` ya diagnosticó lo mismo desde adentro: T1 accuracy pública, T2 API comercial, T3 disclaimers, T5 multi-tenancy, T7 cold-start | **Convergen** — el audit externo valida el gap map interno. Roadmap §A.4 |
| A8 | "MediaForge: Base64 efímero, sin storage/CDN, video síncrono 15s, provider param no cambia motor, huella CO₂ estimada" | Parcialmente resuelto desde entonces: MediaForge ya persiste a R2/local (`storage:'r2'`/`'local'`, `GET /api/v1/mediaforge/file/:name`) — pendiente CDN custom domain (`R2_PUBLIC_BASE_URL`) y el resto de generadores | Storage parcial ✅; async/webhooks/CDN = gap 🔧 |
| A9 | "Metodología ambiental necesita ser auditable (estimar ≠ medir ≠ certificar)" | `docs/CARBON_ENGINE_*.md`, `UNIVERSAL_MEASUREMENT_SYSTEM_2026-12-05.md` existen; KeepHonest ya predica esto | **Metodología pública + trazabilidad de fuentes** — spec pendiente |
| A10 | "KPIs: 5 clientes B2B, MRR USD 5k, margen 75%, uptime 99.9%, retención 98%" | ARR medido $0; wedges `candidate` en VALUATION_CURRENT (tasacion-api, factcheck-b2b, diana-spark-saas, family-subscriptions, usage-based-api, data-licensing) | Adoptar como **objetivos de gestión**, no como estado. La ruta más corta a MRR es el wedge tasacion/factcheck API (ya live, falta GTM) |

### A.2 Propuestas "nuevas" del audit → sustrato interno existente

El audit propone 5 líneas vision. Antes de diseñarlas hay que saber qué ya existe:

| Propuesta externa | Sustrato interno verificado | Qué falta |
|---|---|---|
| **Trust Layer** (evidencia de ejecución por agente) | Nervio event bus + medulla ownership gate; duo traces (`.agents/data/duo/`); silicon grades (`rust-autonomous-sidecar/src/silicon.rs`); metrology issuer registry + trust tiers (`rust-prediction-sidecar/src/api/metrology.rs`, `issuer_store.rs`); `agent_vc.rs` policy engine (Deny>Ask>Allow, modo strict); glyphs Ed25519 (`server/services/glyphService.ts`); audit_log Supabase | Capa UNIFICADA que emita por ejecución: identidad agente+dispositivo, permisos, objetivo, acciones, datos consultados, verificaciones, evidencia de integridad. Hoy está disperso en 5 sistemas que no se hablan |
| **Permisos por niveles 0-4 para agentes** | `agent_vc.rs::evaluate_policy` (Deny>Ask>Allow, file_scope allowlist, modo strict deployado); `repair_policy::classify` (SafeWrite vs gated); containment (`containment.rs`: smoke quarantine + global halt); silicon `bin_grade`+`risk_gate` (enforce desde 2026-12-16) | Modelo de niveles explícito 0=Observar…4=Ejecutar bajo políticas. Hoy es binario-ish (allow/deny/ask + grades). Falta el espectro y la configuración por organización |
| **Marketplace de agentes/extensiones** | `server/routes/agent-marketplace.ts` (ledger, leaderboard, compose, evict) + `/admin/internal/packs` browse + `config/packs/` con firma AgentCredential | Marketplace EXTERNO: agentes de terceros, pagos, SDK, revenue share. El interno es solo browse/admin |
| **Reputación de agentes verificable** | Leaderboard agent-marketplace + silicon grades + `agent_perf.jsonl` + failure_kind classification (caller/infra/agent) | Producto de reputación público: tasa de éxito, errores, latencia, cumplimiento de políticas — hoy son métricas internas sin empaque comercial |
| **Edge Network** | `device-agent/` (Python), `rust-ws-server` :8085, POC local-first (`docs/POC_LOCALFIRST_IMPLEMENTACION.md`, `ARQUITECTURA_LOCALFIRST_TECNICA.md`), multi-repo workspaces | Red distribuida real: coordinación entre dispositivos, offline-first, sync. Hoy hay piezas, no red |
| **Arquitectura de marca Core/Products/DevPlatform** | 42 verticales + landings por segmento + `/tasacion` + APIs B2B públicas | Decisión de posicionamiento 🧭 — sin tomar |

### A.3 Lo que el audit NO puede saber (ventaja informativa interna)

- El "producto" real más vendible hoy no es ninguno de los 8 verticales: es el **motor predictivo/oráculo** (`rust-prediction-sidecar`, ensemble con conformal+evidence+VOI) y las **APIs B2B ya live** (`/api/v1/tasacion`, factcheck, research).
- El swarm autónomo (74 agentes) es infra interna — exponerlo es otro producto (ya anotado en MONETIZATION_GAP_MAP §3).
- La discrepancia valuación $100-350k vs $4.9M piso es porque el audit externo no vio el código. La cifra interna honesta para un inversor hoy es: **"piso de replicación $4.9M de LOC wired, ARR $0, confianza 0.55"** — eso es lo que hay que defender con evidencias, no con promesas.

### A.4 Roadmap estratégico priorizado (buckets del repo)

**🔧 Código — accionable por agente:**

1. **T1 — Accuracy pública del oráculo** (de MONETIZATION_GAP_MAP, prioritaria): publicar endpoint/reporte de accuracy por dominio (Brier, ECE, conformal coverage — el learning engine ya los calcula). Es la "prueba de accuracy" que tanto el audit externo como el gap map interno piden primero.
2. **T3 — Disclaimers/ToS por vertical** antes de cualquier cobro B2B.
3. **T2 — API comercial**: keys por cliente, metering, rate limit por tenant, OpenAPI, docs públicas (hoy `x-sidecar-key` es interno).
4. **Storage/CDN para generadores**: extender el patrón R2/local de MediaForge al resto + `R2_PUBLIC_BASE_URL`.
5. **Separación docs legales blockchain**: mover/aClarificar docs de $BYE/Chain a sección "experimental/legal-review" separada del producto principal.

**🧭 Decisión del usuario:**

6. **Posicionamiento / marca 3 niveles** (Core/Products/DevPlatform) — el audit externo lo recomienda, hay que decidir si se adopta.
7. **P2P $BYE vs spec** (ya pendiente): la contradicción legal interna más urgente.
8. **Trust Layer como spec**: ¿se diseña formalmente? (sustrato existe, falta la capa unificada).
9. **Permisos 0-4**: ¿vale formalizar el espectro sobre `agent_vc` existente?

**👤 Humano / externo:**

10. **Auditoría de seguridad independiente** (SOC2/ISO27001 track o pentest) — única forma de convertir "diseñado para" en "auditado".
11. **Due-diligence package**: empaquetar arquitectura+tests+métricas+demo reproducible (parcialmente existe en docs/).
12. **Validación legal profesional** (~USD 300, ya pendiente): perímetro prepago cerrado + token.

**⏳ Externo:**

13. Git Vercel↔GitHub roto (reconectar repo), patente provisional, fine-tune QLoRA GPU.

### A.5 Plan 90 días — versión adaptada a la realidad interna

El audit externo propone 90 días genéricos. Versión cruzada con el estado real (ARR $0, wedges candidates, T1-T8 pendientes):

| Ventana | Foco | Ítems concretos |
|---|---|---|
| **Días 1-30** | Credibilidad | T1 accuracy pública + disclaimers (T3) + limpieza claims/docs legales + decisión posicionamiento |
| **Días 31-60** | Primer revenue path | T2 API comercial sobre el wedge más maduro (tasacion-api o factcheck-b2b — ambos `candidate` con pipeline verificado) + 5 pilotos outreach + spec Trust Layer |
| **Días 61-90** | Contratos + dossier | Pilotos→contratos pagos + SDK inicial + dossier de inversión con VALUATION_CURRENT regenerado + métrica de retención |

**KPIs del audit adoptados como objetivos** (no estado): 5 clientes B2B pagos, MRR USD 5k, margen bruto ≥75%, uptime objetivo 99.9%, retención 98%, 5 integraciones, 3 casos de éxito, 0 incidentes críticos.

---

## PARTE B — Auditoría técnica del enjambre (BEC / Evidence Compiler)

### B.1 Las 4 preguntas que el audit dejó abiertas — respondidas desde disco

1. **¿Dónde implementar el BEC?** → **Rust nativo dentro de `rust-autonomous-sidecar`**. El oráculo vive en `src/subagents/goal_pipeline.rs` (`oracle_file_content` ~L1693, `oracle_patch_edits` ~L1895, `resolve_write_content_providers`, `oracle_file_excerpt` ~L1849). Todo el pipeline downstream (WriteEngine `write_engine.rs`, `codegen_verifier.rs`, repair loop ~L2853-3030) ya es Rust. `rust-shared-modules` solo si se quiere reusar entre sidecars.
2. **¿Cómo está el RAG?** → Híbrido parcial ya existente: `rust-shared-modules/src/llm/canonical_rag.rs` (JSONL canónico `.agents/training/canonical/self_generated/*.jsonl` + docs corpus chunked) + `canonical_fts.rs` (índice FTS propio) + `semantic_store.rs` (embeddings SQLite `rag_embeddings.sqlite`, nomic-embed-text vía :8092). Cada registro tiene `Provenance` (`crate::common::provenance`).
3. **¿Qué modelo es el oráculo?** → **Corrección importante al audit**: NO es un modelo local 4-8B. `oracle_client()` (`goal_pipeline.rs:1576-1586`) usa `BYEBUT_ORACLE_MODEL`, default **`gemini-flash-lite-latest`**, servido por el mesh :8092 (providers remotos Groq/Gemini free). Contexto `num_ctx 4096` según doctrina de prompts (`scripts/prompt-sync.mjs` + `BYEBUT_SYSTEM_PROMPT` en `canonical_rag.rs:31`). El BEC aplica igual — de hecho más necesario, porque el modelo remoto alucina imports aun con grounding v2 (deuda documentada en STATE).
4. **¿Primer cuello de botella?** → **Imports/APIs alucinadas + verificador shallow**. Confirmado: `codegen_verifier.rs` (306 líneas) hace rustfmt/node --check/`ts.transpileModule` (solo sintaxis, NO typecheck ni resolución de módulos — `run_ts_check` L159-190) + preservación de exports públicos (heurística regex). NO valida imports contra exports reales ni lockfile. Y `tsc --noEmit` no corre en ningún paso del pipeline para repos TS (gap documentado en STATE 2026-12-17).

### B.2 Las 5 áreas del audit mapeadas al código real

| Área del audit | Estado interno | Brecha |
|---|---|---|
| **Evidence-Bound Code Generation / Import Manifest** | Oráculo recibe: instruction + briefing + excerpt del archivo (24K chars head18K+tail6K, `oracle_file_excerpt`) + exclusión de writer-targets + goal truncado. NO recibe: symbol table, allowed imports verificados, forbidden patterns, examples etiquetados como reales del repo | **Import Manifest / symbol index no existe** — es el gap central del BEC |
| **Structured Repair Context** | `repair_errors`/`repair_round` SÍ se inyectan como params en re-runs del repair loop (`goal_pipeline.rs:2917,2987`), pero llegan como **string de errores**, no estructurados; y los writers/oracle no los consumen como evidencia (deuda: "ningún writer lee repair_errors" — comentario L1918). `oracle_patch_edits` tiene retry ×2 solo para JSON malformado/anchors | SRC propuesto (error_type, verified_exports, repair_scope) no existe — errores viajan crudos |
| **Pirámide de verificación (5 niveles)** | Nivel 1-2 parcial: `verify_content_only` (JSON parse, no vacío, exports) + `verify_written_files_at` (rustfmt/py_compile/node --check/transpileModule + exports). NO hay nivel 3 (resolución de módulos/exports/lockfile) ni nivel 4 real (`tsc --noEmit` ausente; `cargo check` solo vía AutoRepairAgent verify_repair con rustfmt) | Fast Verifier nivel 3-4 es el P0 más barato de alto impacto |
| **Decomposición en unidades verificables** | `decompose_goal_fast` + `infer_step_agent` ya clasifican intents (CODE→PatchAgent, DOCS→WorkspaceWriterAgent); `ensure_deliverable_coverage`/`ensure_verification_coverage` anexan steps sintéticos; contract de step existe pero NO tiene acceptance_criteria ni verification levels explícitos | Extender el contrato de step con `acceptance_criteria` + `verification[]` — P1 |
| **RAG operativo (verified_api_pattern)** | Canonical battery guarda lecciones/prompts/dominios (`ops_failures.jsonl`, `prediction_feedback.jsonl`, etc.) con provenance de sesión — NO guarda "patrones de API verificados del repo" con `file:line` + `last_verified commit` | Formato `verified_api_pattern` con provenance de código no existe — gap de formato, no de infra |
| **Benchmark BAQB / A/B de prompts** | No existe harness. Silicon mide outcomes (bin_grade por task_type×familia, risk gate) — no calidad de proceso (hallucination rate, minimality, abstention) | Harness de benchmark interno = proyecto nuevo. Corpus natural: los goals reales de `.agents/data/` + AbisaliS |
| **Proposer↔Verifier con defectos estructurados** | Duo YA existe: `subagents/duo/` (orchestrator, verdict, mod) con `POST /api/v1/subagents/duo`, `DUO_PAIRS`, traces en `.agents/data/duo/`, rollback por ronda deployado. `RepoInspectorAgent` actúa de verifier en algunos pares | Falta el **formato de defect report** estructurado (type/location/symbol/evidence/severity) — hoy el verdict es converge/revise |
| **Silicon multidimensional** | `silicon.rs`: binning por (agente × familia), risk gate enforce, failover — califica por éxito/fracaso de tasks | Pesos propuestos (success 35%, compile 20%, API accuracy 15%...) requieren primero las métricas que hoy no se capturan (B.3 P0) |

### B.3 Roadmap BEC priorizado

**P0 — Fundamentos (atacar el gap real primero):**

1. **Import Manifest / validación nivel 3**: extraer dependencias instaladas (package.json + lockfile) y exports reales (tsconfig paths, `package.json#exports` de deps, AST de archivos del repo) → manifest `allowed_modules`/`verified_symbols`/`forbidden_symbols`. Se consume en `oracle_file_content`/`oracle_patch_edits` como bloque de prompt + validación post-generación. **Sin esto, todo lo demás es cosmético.**
2. **Fast Verifier nivel 3**: extender `codegen_verifier.rs` — hoy `transpileModule` no resuelve imports; agregar chequeo de imports contra manifest (barato, sin tsc completo) + `tsc --noEmit` scoped como nivel 4 opcional para repos TS (cerrar el gap documentado).
3. **Structured Repair Context**: convertir `repair_errors` de string a JSON estructurado `{error_type, file, line, symbol, verified_exports, repair_scope}` y hacer que oracle_patch_edits/writers lo consuman (hoy los params existen pero no se usan).
4. **Medición de hallucination rate**: instrumentar — contar símbolos/imports generados que no existen en el manifest. Sin esta métrica no se puede probar mejora (regla del propio audit: nada de "mejoró" sin benchmark).

**P1 — Contexto y planificación:**

5. **Evidence Compiler (BEC core)**: módulo determinista que produce `evidence_manifest` estándar (allowed_imports, verified_symbols, source_examples, test_patterns, forbidden_symbols, token_budget) reusable por oracle_file_content/oracle_patch_edits/PatchAgent/Writer/UnitTestAgent. Los componentes propuestos (Repository Inspector, Symbol Resolver, Example Selector, Token Budget Optimizer) se implementan incrementalmente sobre lo que ya existe (RepoInspectorAgent, oracle_file_excerpt, canonical FTS).
6. **Contrato de subtarea verificable**: `acceptance_criteria` + `verification[]` + `max_changed_files` en el step del goal pipeline.
7. **Duo con defect reports**: formato estructurado de veredicto (defects con type/location/evidence) alimentando el repair loop.

**P2 — Evaluación y routing:**

8. **Benchmark harness (BAQB-lite)**: corpus de ~30-100 tasks reales (empezar con las de `.agents/data/` + goals AbisaliS documentados en STATE), variantes A/B de prompt, métricas del audit (task success, API hallucination, repair success, minimality).
9. **Silicon multidimensional**: solo después de tener las métricas P0 — pesos por dificultad, penalización por regresión, evaluación con tasks no vistas.
10. **Model routing adaptativo**: hoy `BYEBUT_ORACLE_MODEL` es único; routing por complejidad es P2 (y el audit asume modelo local chico que no es el caso — el oráculo es remoto flash-lite, el routing sería entre providers del :8092).

### B.4 Lo que el audit propone y NO conviene copiar tal cual

- **"Presupuesto de contexto 4K tokens"**: el contexto real ya está limitado (`num_ctx 4096`, chunks de ~10K chars ≈ 2.5-3.5K tokens). La distribución % propuesta es orientativa; lo que sí aplica es "ejemplo real > documentación genérica" — ya parcialmente implementado vía excerpts.
- **Anti-ejemplos como lista de APIs incorrectas**: útil pero peligroso — el repo YA tiene `FORBIDDEN`-style guidance en prompts; el riesgo es que el LLM trate "no encontrado" como "no existe" (el audit mismo lo advierte: distinguir NOT_FOUND vs NOT_INSTALLED vs NOT_EXPORTED). El Import Manifest debe marcar `unknown` explícitamente, no solo `forbidden`.
- **"LLM propone → herramientas verifican"**: ya es la arquitectura real (WriteEngine decide, codegen_verifier verifica, silicon mide). El BEC no reemplaza esto — lo alimenta con mejor evidencia.
- **Rust pseudocode del audit**: ilustrativo; la implementación real sigue los patrones del repo (async tokio, serde_json, tracing).

### B.5 Métricas de éxito del BEC (cuando se implemente)

- **API Hallucination Rate** = símbolos/imports generados que no existen en manifest / total generados. Target inicial: medir baseline, luego reducir.
- **Repair Success Rate** y **Mean Repair Attempts** por clase de error.
- **tsc --noEmit pass rate** en archivos TS escritos por writers (hoy no se mide).
- **Effective Success Rate** de goals writer (hoy medido indirectamente vía steps OK + verify agents).
- Regla del audit adoptada: ninguna mejora de prompt/contexto llega a producción sin A/B contra el mismo corpus.

---

## Síntesis — las 3 decisiones que el audit externo y el gap map interno coinciden

1. **La prueba de accuracy/evidencia es el cuello de todo lo demás** — tanto para vender (T1) como para que el swarm escriba bien (B.3-P0). Es el mismo instinto: KeepHonest aplicado al negocio y al código.
2. **No construir las líneas vision completas** — Trust Layer, BEC, Marketplace externo, Edge: todas tienen sustrato parcial. El orden correcto es profundizar el sustrato (evidencia verificable) antes de exponerlo comercialmente.
3. **ARR $0 es el dato que manda** — la valuación interna ($4.9M piso / $1.9M realizable) es piso de replicación, no valor de mercado. El camino a valor real pasa por T1→T2→pilotos, no por más features.

## Referencias internas

- `docs/MONETIZATION_GAP_MAP.md` — T1-T8 gaps del oráculo (converge con audit externo)
- `docs/VALUATION_CURRENT.md` — ground-truth valuation (regenerar: `npm run ground-truth`)
- `docs/CLAIMS_AUDIT_2026-11-22.md` — auditoría de claims públicos (correcciones aplicadas)
- `docs/PENDIENTES.md` — registro canónico de pendientes (ítems de este audit promovidos ahí)
- `docs/STATE.md` — estado volátil (deuda oracle grounding, repair_errors, tsc gap)
- `docs/IP_REGISTRY_INDEX.md` — inventario de propiedad intelectual
- `rust-autonomous-sidecar/src/subagents/goal_pipeline.rs` — oráculo + repair loop
- `rust-autonomous-sidecar/src/subagents/write_engine.rs` + `codegen_verifier.rs` — WriteEngine + verificador
- `rust-autonomous-sidecar/src/silicon.rs` + `agent_vc.rs` + `repair_policy.rs` + `containment.rs` — gobernanza de agentes
- `rust-shared-modules/src/llm/canonical_rag.rs` + `canonical_fts.rs` + `semantic_store.rs` — RAG canónico
- `server/routes/agent-marketplace.ts` — marketplace interno
