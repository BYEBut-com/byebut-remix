# PENDIENTES — Registro canónico de pendientes conocidos

> Fuente única de verdad para "qué falta". Antes los pendientes vivían dispersos
> en `docs/STATE.md` (entradas fechadas), `TODO`s del código, findings de
> Compass/Escuadra y reportes de sesión — se rediscoveraban en cada iteración.
>
> **Regla**: cuando un pendiente se resuelve, se tilda con fecha+commit/evidencia
> y se archiva al final de la sección (no se borra — queda trazabilidad).
> Lo volátil de estado NO va acá (eso es `docs/STATE.md`).

## Cómo se alimenta

- Al cerrar una sesión: los "Pendiente" detectados se consolidan acá.
- Compass/Escuadra findings críticos → se promueven a esta lista.
- `TODO`/`FIXME` en código → solo si son deuda real accionable (no ruido).

## Buckets

- 🔧 **codigo** — lo puedo resolver yo (código, config, tests, docs).
- 🧭 **decision** — necesita decisión del usuario (producto, pricing, scope).
- 👤 **humano** — necesita cuentas/credenciales/acciones externas.
- ⏳ **externo** — depende de terceros o ventanas de tiempo (cuotas, deploys).

---

## 🔧 Código — accionables por agente

### Sesión 2026-12-27 — Sistema de Auto-Actualización de Skills

- [ ] 🔧 **Automatización de actualización de skills** — `.agents/skills/skill-auto-update-system.md`:
  Problema: skills (ej: byebut-excellence) tienen `last_verified: 2026-11-18` estático y no se
  actualizan cuando el Swarm cambia endpoints, agentes o capacidades. Solución propuesta:
  - Sistema de versionado de skills con metadata estructurada (version, last_sync, sync_status)
  - Script `scripts/skills/sync-check.mjs` para verificar estado vs Swarm
  - Script `scripts/skills/sync-update.mjs` para actualizar skills automáticamente
  - Endpoints en autonomous sidecar: `/api/v1/skills/sync-status`, `/api/v1/skills/suggest-update`
  - Integración con Compass (check de skills desactualizadas)
  - Integración con session-check.mjs (warn si skills stale)
  - Workflow: manual primero (npm run skills:sync-update), automático después (cron/swarm-digest)
  Implementación paso a paso documentada con métricas de éxito.

### Sesión 2026-12-27 — Reingeniería del Dashboard IDE (chat-first architecture)

- [ ] 🔧 **Reingeniería completa del IDE** — `.harness/ide-redesign-prompt.md`:
  Análisis comparativo entre Devin Desktop (chat-first, minimalista) y
  ByeBut IDE actual (5819 líneas monolito, 26 sidebar modes, 25+ paneles).
  Tareas para el Swarm:
  - Dividir IDEDashboard.tsx en módulos atómicos (<500 líneas)
  - Eliminar layout modes (classic, compact, focus)
  - Reducir sidebar modes de 26 a 3-4 (explorer, search, activity, git)
  - Mover paneles de laboratorio a comandos de chat
  - Implementar chat-first architecture (intención → acción → resultado)
  - Simplificar shortcuts (Ctrl+P, Ctrl+Shift+P, Ctrl+`, Ctrl+B, Escape)
  - Crear sistema de diseño coherente (tokens, iconos, tema oscuro)
  - Implementar feedback estructurado (bloques con iconos y estado)
  - Agregar tests unitarios, integración, E2E
  - Documentar arquitectura, shortcuts, onboarding
  Delegación: Gemini → Swarm (GitAgent, DocumentWriterAgent, CodeAnalysisAgent).

### Sesión 2026-12-25 — Auditoría de coherencia documental (1.210 docs)

- [x] 🔧 **RAG corpus stale en índice FTS por-sidecar** — ✅ 2026-12-25:
  `dataset_examples: 84374` en :8084 vs 3.748 limpio. Causa: el
  autonomous sidecar usa su propio
  `rust-autonomous-sidecar/.agents/data/canonical_fts.sqlite` (CWD →
  `agents_data_path`) y el rebuild incremental nunca re-parseaba
  archivos sin cambios de size+mtime → filas del parser viejo
  sobrevivían. Fix: migración `user_version=5` en `canonical_fts.rs`
  (marca→wipe, patrón v2–v4) + `rebuild_full` del índice local →
  4.013 examples servidos. Lección: todo cambio de `parse_record_line`
  exige bump de `user_version`.
- [x] 🔧 **`dev.mjs up --profile web` moría en Start-Process** — ✅
  2026-12-25: `start-local.ps1` buscaba
  `rust-sidecar/target/debug/byebut-sidecar.exe` pero el workspace
  Cargo compila a `target/debug/` en la raíz. Fix: fallback al target
  dir del workspace + throw explícito si no existe. Web stack arriba,
  claims:verify 27 PASS / 4 WARN / 0 FAIL.
- [ ] 🔧 **Deuda menor detectada (no urgente)**: `self_training.jsonl`
  tiene records casi duplicados (`repo:output_transformation`, mismo
  query distinto `task_id` → distinto `dedup_key`); el race de
  `install_triggers` en blue-green (dos slots, misma sqlite) falló una
  vez con "trigger already exists" — considerar retry en `open()`.

### Sesión 2026-12-25 (tarde) — Auditoría E2E flujo predicciones/oráculo

- [x] 🔧 **Todo proxy a sidecars gobernados colgado 35s por request** — ✅
  2026-12-25: `powerEnsure` (interceptor axios global de `powerWakePatch`)
  esperaba `POST :9084/api/v1/power/ensure` con timeout 35s; el slot
  activo `:9084` (green) colgaba intermitentemente bajo saturación del
  host (RAM ~95%, CPU ~90%) → `/api/v1/predictions/*` público moría en
  35.03s exactos ( AbortSignal ). Fix en `server/services/powerGovernor.ts`:
  sonda `/health` de 1.5s por candidato + fallback al standby `:8084`
  (mismo `power.rs`) + memoria de muerto 10s por candidato + circuit
  breaker 15s si ningún governor responde. Verificado: 35s → 40ms.
- [x] 🔧 **`GET /api/v1/predictions/vai` devolvía 400 invalid_uuid** — ✅
  2026-12-25: la ruta `/api/v1/predictions/{id}` de `predictions.rs`
  (registrada antes que el scope `configure_vai`) parseaba "vai" como
  UUID — actix no hace fallthrough entre scopes. Fix: `configure_vai`
  movido ANTES de `configure_predictions_with_state` en `main.rs`
  (mismo patrón documentado que crypto_health vs ollama_inference).
  Verificado live: 200 con VAI real + anchor L1 `anchored:true`.
  OJO: cualquier scope futuro con GET de UN segmento bajo
  `/api/v1/predictions/*` registrado después de predictions sufre lo
  mismo — evaluar guard o convención de orden.
- [x] ✅ **RAM del prediction sidecar capeada — medido 2026-12-25**:
  `.agents/state/prediction_execution_records.jsonl` = **458 MB /
  407.503 líneas** (historia real, sin duplicados). Fix aplicado en
  `learning_engine.rs`: `EXECUTION_HISTORY_CAP=50.000` (evicción FIFO
  por orden de inserción vía `history_order`) + `load_persisted` lee
  solo la cola del archivo (`LOAD_TAIL_BYTES=80MB`, `read_tail`) en
  vez del `read_to_string` completo. Boot: 61.437 records parseados
  → 50K retenidos. **RSS: ~1.6 GB → ~266 MB estable** (medido post
  deploy blue-green). Ningún consumidor hace lookup por id sobre
  historia vieja (solo bulk: recent/domain/execution_history y
  métricas ya agregadas). **Rotación implementada 2026-12-25**:
  `MAX_STORE_BYTES=512MB` en `persist_record` → `rotate_store()` mueve
  el activo a `prediction_execution_records.jsonl.bak-<ts>`; el
  `load_persisted` backfillea desde los archives (tail 80MB c/u,
  FIFO hasta llenar el cap) y `prometheus_metrics.rs` parsea
  incremental multi-archivo (cursor por archivo, archives inmutables
  cacheados por mtime); `rust-analytics-engine serve.rs` carga activo
  + archives en `load_exec_jsonl`. `prediction_feedback.jsonl` = 92MB
  aparte (distill lo parsea incremental, mejor situación) — sigue sin
  rotación propia, evaluar mismo patrón si crece.
- [x] 🔧 **Wedge de `:9084` root-cause encontrado y fixeado —
  2026-12-25**: dump de proceso wedged (cdb/procdump) mostró los 6
  arbiters actix + main congelados en `Mutex::lock_contended` dentro
  de `CanonicalDataset::len()` → `canonical_dataset_len()` (llamado
  por handlers de métricas/status por request). El lock retenido era
  el `Mutex` del índice FTS (`self.fts`): una query SQLite puede
  esperar `busy_timeout=60s` con otro proceso escribiendo
  `canonical_fts.sqlite` (WAL cross-process) → cualquier query lenta
  encolaba TODOS los requests, incluidos /health → TCP aceptaba, 0
  CPU, HTTP muerto. Fix en `canonical_rag.rs`: campo `count`
  cacheado en construcción (el corpus no muta por instancia — cada
  reload crea dataset nuevo) y `len()` en modo FTS devuelve el
  cache sin tocar el Mutex. Deployado blue-green (ambos slots
  healthy). **Hardening aplicado 2026-12-25 (mismo día)**: `fts_index()`
  ahora es `try_lock` con deadline 2s → `None` → los retrieves caen al
  memory_fallback en vez de encolarse indefinidamente; y
  `prewarm_memory_fallback()` (spawn_blocking sobre el `OnceLock`)
  corre tras cada reload del dataset en `spawn_semantic_rebuild` —
  el fallback queda caliente antes del primer error FTS. Deployado
  blue-green en autonomous (:9084/:8084) y prediction (:8087, misma
  lib). `prediction_feedback.jsonl` (92MB) NO se rota a propósito:
  es corpus canónico de entrenamiento (`self_generated/`), no
  telemetría — se consume incremental por mtime en `distill.rs`.
  Además quedó `tracing-appender` (file appender rotativo) en
  `rust-autonomous-sidecar` para capturar logs del próximo wedge.

- [x] 🔧 **Triage + archivado masivo de docs huérfanos** — ✅ 2026-12-25:
  326 docs → `docs/archive/2026-12/` (manifest `.harness/docs-archive-manifest-2026-12-24.json`,
  triage `.harness/docs-triage-2026-12-24.md`), 38 reportes de fase `.agents/*.md` →
  `.agents/reports/campaigns-2026-11/`. Doctrina nueva en AGENTS.md §"Ciclo de vida de docs".
- [ ] 🔧 **201 docs huérfanos sin fecha pendientes de revisión humana** — lista en
  `.harness/docs-archive-plan.json` → `review[]`. Son specs/gobierno sin dueño ni markers
  de infra retirada; no se movieron por las dudas.
- [x] 🔧 **DocFreshnessAgent cobertura + verificación de contenido** — ✅ 2026-12-25:
  ahora inventaria `docs/**/*.md` (incluye MANUALES/, audits/, adr/, specs/)
  y verifica CLAIMS de contenido contra disco, no solo sella fechas:
  paths con top-dir conocido (phantom `rust-*`/`byebut-*` flageados),
  `npm run <script>` vs package.json raíz, rutas `/dashboard|/admin/internal|/ide`
  vs `.harness/facts.json`, env vars vs `.env*`/`ecosystem.config.cjs`.
  Nuevo campo `unverified_claims` por doc + total `docs_unverified_claims`
  en `totals`. Fix en el camino: las fuentes (package.json/.env/facts.json)
  se leen con `workspace.join()` — antes usaban cwd del proceso
  (rust-autonomous-sidecar/) y todo npm script legítimo salía flaggeado.
  Placeholders `YYYY-MM-DD`/`..` excluidos. Queda como señal, no como gate.
- [x] 🔧 **Swarm saturado por loops** — ✅ 2026-12-25 (sanitización aplicada en vivo):
  - `BYEBUT_SWARM_TRAINER_INTERVAL_SECS`: 300s → **0** en slot activo :9084
    (era ~864 sesiones/día × 3 llamadas LLM sobre snippets sintéticos
    `is_prime`/`calculate_total` — ~2.500 runs/día de gamificación sin valor
    de producto, quemando cuota de providers remotos). El slot standby :8084
    ya lo tenía en 0 — ahora ambos coinciden. Para reactivar subir intervalo
    o rediseñar `generate_task_content` para consumir gaps reales.
  - `BATTERY_VERIFIER_INTERVAL_SECS`: 600s → **21600s** (default 6h) — eran
    ~430 ejecuciones/día de PredictionValidation/UnitTest/WiringAudit; los
    records `verified` de la battery siguen fluyendo a cadencia sana.
  - `.agents/loop/queue.jsonl`: `i-prediction-validation` 1h→24h y
    `i-wiring-audit` 2h→24h (duplicaban el trabajo del battery verifier).
  - Verificado en logs del :9084: "Swarm Trainer disabled" +
    "[BatteryVerifier] activo: cada 21600s". Health OK, 79 subagents.
  - **Causa raíz del drift corregida** (2026-12-25): el env del slot se
    autoinheritaba de pm2 entre deploys (`pm2ProcessEnv` en
    `rebuild-sidecar.mjs`) — los valores live parchados a mano volvían al
    rebuild. Fix: `slotEnv` en modo full ahora aplica el env canónico de
    `dev.mjs` (`s.env`) encima del heredado, y `SILENT_ENV_OVERRIDES`
    suma kill-switches para que el standby NO duplique schedulers:
    `BYEBUT_BATTERY_VERIFIER=off`, `BYEBUT_CURRICULUM=off`,
    `DOC_FRESHNESS=off`, `ENVMESH_DRIFT=off`,
    `BYEBUT_UPTIME_INTERVAL_SECS=0` (antes el standby corría battery
    cada 600s + doc-freshness + curriculum 6h + envmesh 6h + uptime 60s
    en paralelo al activo — doble saturación oculta). dev.mjs canonizado:
    trainer `0`, battery `21600`.
- [x] 🔧 **Diana sin capacidad de acción (loop de deuda muerto)** — ✅ 2026-12-25:
  DebtTrackerAgent producía ~127KB/scan que nadie consumía. Nuevo puente
  `scripts/strategy/debt-triage.mjs` (cron pm2 `debt-triage` 03:30): escanea
  UN scope por día en rotación (8 scopes, rust-shared-modules lo cubre
  auto-apply-loop), dedup por fingerprint `file:line:debt_type` en
  `.agents/data/debt-triage-state.json`, y encola hallazgos HIGH/CRITICAL
  nuevos a PlanningAgent (frente `simplify` de la cola del improvement-loop,
  write_scope llm_generate — plan, no muta). Resultados en
  `.agents/data/debt-triage-latest.json` + `debt-triage.log.jsonl` y en el
  report.md del loop. Cadena completa: Diana escanea →PlanningAgent planifica
  →humano/swarm ejecuta →auto-apply-loop aplica patches seguros con
  cargo check + rollback. Nivel Rust deployado 2026-12-25: DebtTrackerAgent
  emite `debt.scan_completed` al event bus y event_reactor lo expone en su
  snapshot (`debt_scan_latest`) — los hallazgos de Diana ya son visibles
  para el reactor/MissionDeductor sin esperar al cron.
- [x] 🔧 **Battery RAG canonical con facts stale** — ✅ 2026-12-25: 20 records
  stale movidos a `.agents/training/quarantine/canonical_stale_2026-12-24.jsonl`
  (Ollama/byebut-mistral, puertos :3000/:3002, conflicto :8080, pipeline viejo,
  "29 agentes") y 9 records vigentes agregados (codebase_020-024, capinv_020,
  opsmap_015-016, ops_026). MANIFEST.md actualizado. OJO: la mission swarm
  `docs-rag-curation-2026-12-24` reportó success pero NO escribió nada
  (RepoInspectorAgent es grep, no analista; DocumentationAgent noop 7ms;
  acceptance_verified=null) — la curación se hizo a mano. Evidencia:
  `.harness/rag-curation.mjs`.
- [x] 🔧 **Mission `docs-coherence-audit-2026-12-24` falló en step 0**
  — ✅ RESUELTO 2026-12-25: el step pedía un "snapshot factual" pero
  RepoInspectorAgent solo tenía `grep` (requiere `pattern`) y `read`
  (requiere `files`). Se agregó `mode:"inspect"` al agente
  (`repo_inspector_agent.rs::execute_inspect`): snapshot determinista
  sin LLM — services/ports desde `ecosystem.config.cjs`, agentes
  registrados desde `agent_contracts.rs`, última migración,
  existencia de `paths` dados, stack desde package.json y
  `.local-runtime/subagent-active.json`. Step 0 de la misión actualizado
  a `mode:"inspect"` + `paths`. Verificado live en :9084
  (`success:true`, 131 agentes, 32 servicios). Datos parciales
  rescatados en `.agents/data/docs-coherence/freshness-scan-2026-12-25.json`:
  282 docs "stale" por freshness (OJO: stale≠incorrecto — incluye docs vivos como
  FACTCHECK_API.md) y 28 con broken_refs (puertos/direcciones fantasma). Sirve de
  input para la siguiente pasada de coherencia.

### Sesión 2026-12-24 (tarde) — Goal norms/17025: 3 bugs de infra expuestos

Goal `7088d087` (ISO 17025 via swarm) falló pero evidenció bugs reales:

- [x] 🔧 **Goal pipeline pisa archivos existentes** — ✅ RESUELTO
  2026-12-25: `path_is_read_context` en `infer_allowed_files_cap`
  (`goal_pipeline.rs`) excluye del allowlist paths mencionados solo con
  verbos de reuso/lectura ("reutilizando X", "patrón de Y", "spec en Z");
  escritura explícita cercana conserva el path (ambiguo → conserva).
  Además `allowed_files` ahora descarta basename desnudo cuando existe
  `dir/<mismo nombre>` calificado (regresión goal 69aed830: codegen
  escribía en raíz). 2 tests stale actualizados al contrato vigente
  (PatchAgent sin edits → reasignado a CodeGenerationAgent; writer con
  señales de código → idem, assert sobre allowed_files).
- [x] 🔧 **`agent_bins.json` stomping blue-green** — ✅ RESUELTO
  2026-12-25: `save_bins` (`silicon.rs`) hace merge-on-flush contra
  disco antes de escribir (`merge_bins_freshest`/`merge_agent_stats`):
  contadores monótonos por `max()`, campos no monótonos (ewma_fail,
  last_grade, senescence) los aporta el lado con `last_seen` más
  reciente. Cubre agents y by_family.
- [x] 🔧 **Rejects de silicon cuentan como fail** — ✅ RESUELTO
  2026-12-25: `"silicon rejected"` y `"containment rejected"` agregados
  a `INFRASTRUCTURE_MARKERS` en `classify_failure_kind` (`mod.rs`) →
  `infra_error` → `tasks_infra`, no `tasks_fail`. El gate frenó al
  agente antes de ejecutar: es falla de plataforma, no del agente.
- [x] 🔧 **UnitTestAgent verifica con `cargo test` del monolito** —
  ✅ RESUELTO 2026-12-25: `infer_js_test_scope` (`goal_pipeline.rs`)
  inyecta `target_path`+`ecosystem="npm"` al UnitTestAgent sintético
  cuando el goal/step apunta a `server/` o `landing-next/` con
  señales TS (.ts/.tsx/vitest/jest). `detect_test_command` ya no cae
  al Cargo.toml raíz; corre el script `test` del package (vitest).
  29/29 tests goal_pipeline + 42 silicon/failure-kind en verde;
  cargo check limpio.
- [x] 🔧 **codegen_verifier no mapeaba `.js`→`.ts`** — ✅ RESUELTO
  2026-12-24 noche: `path_resolves` ahora prueba la variante
  `.ts`/`.tsx`/`.mts`/`.cts` cuando el specifier termina en
  `.js`/`.jsx`/`.mjs`/`.cjs` (`codegen_verifier.rs`). Además se
  arreglaron 2 errores de compilación pre-existentes en
  `code_generation_agent.rs` (campo `error` faltante en
  `GeneratedCodeFile`). Deploy blue-green LIVE verificado: task
  `smoke-verify-jsmap-3` con import `../types.js` → `success=true`.
  Nota: el rebuild quedó bloqueado ~40min por un lease huérfano de
  Nervio (commitment `open` de un rebuild muerto) + rebuilds zombie
  del watcher — resuelto liberando el commitment a mano vía
  `POST /api/swarm/nervio/event` kind `implement`.
- [ ] 🧭 **Estrategia de goals por bloques**: goals multi-archivo con reuso
  de infra fallan en loop; preferir `execute`/`pipeline` explícito por
  bloques con `mode: Create` en paths nuevos (ver sesión tarde).
- ✅ **norms/ ISO 17025 Fase 1 core**: implementado directo (ver entrada
  Vertical A abajo). Draft del swarm (`norms/iptrust.ts`) usado como base
  de cláusulas y descartado (hash fake, imports simulados).

### Sesión 2026-12-24 (noche) — Hardening seguridad: 6 gaps de la Aduana ✅

Programa end-to-end sobre los 6 gaps honestos reportados por el usuario:

- ✅ **Findings → alertas**: `server/services/findingsAlerter.ts` hace tail
  de `security-findings-*.jsonl` y emite `threatMesh.emitAlert` en
  HIGH/CRITICAL (dedup por `request_id:rule`, arranca en `server/index.ts`).
- ✅ **Soak de enforce**: `scripts/gateway/soak-findings.mjs` (`npm run
  gateway:soak`) analiza el JSONL y clasifica falsos positivos. Primera
  corrida: 1 finding (`LEAKED_CREDENTIAL_IN_TRANSIT` en `/test-enforce`,
  probable FP) → SAFE_TO_ENFORCE. Queda decisión humana subir
  `GATEWAY_ENFORCE_MODE=enforce`.
- ✅ **Rate limit persistente**: `rust-dev-core-gateway/src/proxy/mod.rs`
  ahora persiste ventanas en `.agents/data/gateway/rate-windows.json`
  (snapshot atómico, restore al boot, write throttled). Sobrevive
  restarts del gateway.
- ✅ **crypto.ts frontend**: `landing-next/.../crypto/crypto.ts` migrado
  de HMAC simétrico casero a **ECDSA P-256 real** (WebCrypto). Formato
  hex/`0x` preservado (privateKeyHex = scalar `d` 32B, publicKeyHex =
  SEC1 `0x04‖x‖y`). `signPayload`/`verifySignature` ahora son firma
  asimétrica real (no tenían callers fuera del módulo). `client.ts`
  `importPrivateKey` usa `importKeyPairFromScalar`. OJO: identidades
  guardadas con el esquema viejo generan fingerprint distinto al
  re-importar (eran simulacro igual — no hay datos productivos).
- ✅ **Service-to-service HMAC**: nuevo `rust-shared-modules/src/
  sidecar_auth.rs` — firma `HMAC-SHA256(key, "METHOD\nPATH\nTS")` en
  `x-sidecar-ts`/`x-sidecar-sig`, ventana ±300s, comparación constante.
  Guards actualizados en autonomous :8084, prediction :8087, media,
  game-dev :8090, sidecar-core y monolito :8080 (inline, sin dep) +
  `/broadcast` del ws-server :8085 (multi-secret). Senders firmados:
  `server/services/sidecarAuth.ts` + interceptors axios en
  `rustBridge.ts` y `routes/subagents.ts`, `power.rs` ensure/touch,
  `prediction_bridge.rs`. **Migración gradual**: firma inválida = 401
  siempre; firma ausente solo pasa con `SIDECAR_REQUIRE_HMAC` unset.
  Tests: `cargo test -p rust-shared-modules sidecar_auth` 2/2.
- ✅ **WebSockets visibles para la Aduana**: nuevo
  `server/services/wsSecurity.ts` — port TS del TransitScanner + sink
  JSONL compartido. `rustWsProxy.ts` (:8085) y `websocketServer.ts`
  (chat familiar) ahora: rate-limit 30 connects/min/IP, registran el
  connect como `method:"WS"` en `traffic-*.jsonl`, y escanean frames
  client→server (secretos/injection/traversal) → findings HIGH alertan
  vía findingsAlerter. Modo audit (consistente con el gateway).

**Residual Gap 2 (para activar `SIDECAR_REQUIRE_HMAC=1`):** quedan senders
legacy sin firmar — `server/routes/{arita,avatarCode,analyze,
autonomous-rust,agent_learning}.ts`, `services/{vcBridge,
speculativeExecutor,square/*}`, `cron/byeSnapshotAnchorCron.ts`, y los
callers Rust internos de autonomous (`agent_vc.rs`, `compass_agent.rs`,
`graph_dispatcher.rs`, `curriculum.rs`, `wiring_audit_agent.rs`,
`duo_sim_agent.rs`) + `rust-prediction-sidecar/src/api/*` y
`rust-media-sidecar` :602/:665. Migración = agregar
`sidecarSignatureHeaders(method,path)` (TS) o
`sidecar_auth::sign_reqwest(req, method, path)` (Rust) por call site.
Sidecars sin dep shared (superarita, pnl) no tienen el check — evaluar
deps al activarse enforce.

**Verificación**: `cargo check` limpio en los 5 sidecars + shared;
`cargo test sidecar_auth` 2/2; `tsc --noEmit` landing-next limpio.

### Sesión 2026-12-23 — Auditoría ecosistema + fixes dogfooding

Auditoría completa en `docs/AUDITORIA_ECOSISTEMA_2026-12-23.md`.

**Resueltos hoy (verificado live):**
- ✅ Sidecars sin binario release: compilados en release los 7 crates
  faltantes (media, ws-server, game-dev, dev-gateway, sidecar-core,
  tech-lead, superarita) + seed del slot green de autonomous
  (`rust-autonomous-sidecar-green.exe`). **11/11 sidecars UP**
  (session:check). Ojo: `cargo build --release -p X --bin ws-server`
  solo construye ese bin en todos los paquetes — compilar sin `--bin`.
- ✅ Schedulers: los "stopped" de pm2 son cron_restart (normal entre
  corridas); con sidecars vivos el próximo tick self-heala. Además
  levantados: byebut-analytics-engine (:8093), byebut-scribe (:8790),
  byebut-stt-server, byebut-improvement-loop, byebut-auto-remediate,
  byebut-sidecar-watch, duo-loop, knowledge-harvest.
- ✅ Cache LLM envenenable: `cache_key` ahora incluye params de generación
  (max_tokens/temperature/top_p) en el hash y no se cachean respuestas con
  `finish_reason:"length"` — en `chat_remote` y `generate_remote`
  (rust-llm-sidecar/src/api.rs). Rebuilt + pm2 restart OK.
- ✅ Mind Model `no_json_in_response`: `/api/chat` y `/api/generate` del
  llm-sidecar ignoraban `max_tokens`/`temperature` top-level (estilo
  OpenAI) → default 512 tokens truncaba el JSON. Fix en `api.rs`
  (ChatReq/GenerateReq + chat/chat_remote/generate/generate_via_chat/
  generate_remote). Verificado: `mind-model/run` → `inserted:5`,
  `actor_beliefs` escribiendo.
- ✅ `personal_insights` sin consumidor: GET de insights + evento Nervio
  en `server/routes/deviceAgent.ts`.
- ⚠️ Nota: `llm_cache` envenenado con la respuesta truncada — se purgó
  (3.233 filas) pero el bug de fondo sigue (ver pendiente 1).

**Pendientes nuevos:**
1. ~~🔧 Cache LLM envenenable~~ → resuelto (ver arriba).
2. ~~🔧 Sidecars sin binario release~~ → resuelto (ver arriba).
3. ~~🔧 Schedulers pm2 stopped~~ → resuelto (cron jobs + sidecars vivos).
4. 🧭 **Consumidor de `personal_insights`**: hay GET + evento Nervio;
   falta decidir superficie de producto (widget, dash, vertical).
5. 🔧 **Wiring**: 12 rutas Express sin caller + ~722 candidatos Rust
   huérfanos (reports/wiring-audit-2026-12-23.json) — podar o cablear.
6. 🔶 **Tablas vacías — CASI RESUELTO (2026-12-24)**: `device_telemetry_samples`
   ✅ pipeline completo y con datos REALES: device-agent enrolado en esta
   máquina (`agent_state.json` → device `demo-48cb3de8-4-3`, storage cloud,
   consents otorgados), `telemetry_uploader.py` cableado en `main.py`,
   uploads verificados en Supabase (cpu/ram/disk/net/procesos reales).
   Fix: `ts` ahora epoch-ms (antes seconds → recorded_at 1970; filas
   basura purgadas). `robot_detections` ✅ endpoint verificado E2E
   (POST → 202 → fila insertada con device_token real) pero la fila es
   sintética: cv2 no instalado → CameraAgent idle; detecciones reales
   requieren `pip install opencv-python` + webcam + agent corriendo.
   Pendiente menor: correr el agent completo (no solo el uploader) para
   flujo continuo.
7. ⏳ **`agent` del mind-model en `daily_cap`**: cap de 5 llamadas LLM/día
   compartido; se consumió en pruebas — se resetea solo, no es bug.
8. 🔧 **`byebut-landing` crash-loop EADDRINUSE :3100**: un proceso
   `next start-server` huérfano (PID externo a pm2) ya sirve :3100 y
   responde 200 — el sitio está UP pero pm2 no lo controla. Decidir:
   matar el huérfano para que pm2 lo adopte, o borrar el proceso pm2.

### Sesión 2026-12-22 (noche) — Personal System Agent + Widget + UI Observer

Nuevo módulo de auto-optimización para la máquina del propio usuario
(distinto del control parental):

- `device-agent/src/personal_system_agent.py` — monitoreo CPU/RAM/disco/red/
  temperatura, limpieza automática (temp, npm cache, PM2 logs), telemetría
  de uso de apps, huella de carbono estimada, 20+ módulos activables.
- `device-agent/src/personal_system_widget.py` — tray icon "B" con dashboard
  tkinter para activar/desactivar módulos individualmente.
- `device-agent/src/filesystem_auditor.py` — detecta duplicados por hash
  SHA-256, carpetas vacías, archivos viejos/grandes, temporales y ruido
  (unins000, thumbs.db, desktop.ini...). No borra nada — solo reporta.
- `device-agent/src/ui_observer.py` — "observador de pantalla" vía Windows
  UI Automation (`uiautomation` lib): captura ventana activa + árbol de
  controles accesibles (botones, textos, menús) SIN grabar video ni frames.
  Verificado live: detectó chrome.exe/Facebook con 51 elementos.
- Wiring en `main.py`: `--enable-personal-optimization` o
  `BYEBUT_PERSONAL_OPTIMIZATION_ENABLED=1`. Arranca ANTES del enrollment
  (modo self, no requiere código de 6 dígitos). Métricas loop cada 30s.
- `requirements.txt`: +`uiautomation>=2.0.18`.
- Privacidad: todo local; nada sube salvo decisión explícita del usuario.

- `device-agent/src/input_tracker.py` — listeners reales: mouse/teclado
  (pynput), portapapeles (pyperclip, solo hash), screen capture (mss,
  thumbnails 64×36 locales, retención 24h).
- `device-agent/src/telemetry_distiller.py` — destilador estilo battery:
  JSONL crudo → insights diarios (`data/distilled/YYYY-MM-DD.json`) +
  hechos canónicos (`data/knowledge.jsonl` con dedup) → POST a backend.
- `device-agent/src/chat_window.py` + `local_executor.py` — chat tkinter
  en el widget que habla con llm-sidecar :8092 (`/api/chat`, modelo
  qwen2.5:1.5b default) y ejecuta acciones allowlisteadas (open_url,
  open_path seguro, pm2 restart/stop/status sobre procesos byebut).
- Endpoint `POST /api/v1/device-agent/personal/telemetry/insights`
  (loopback-only) → tabla `personal_insights` (migración `20261222050000`
  aplicada a remoto).
- Persistencia JSONL local por módulo en `device-agent/data/telemetry/`
  (flush cada 30s + al stop). Módulos con collector real: performance,
  cleanup, usage, mouse, keyboard, window/ui_observer, screen, clipboard,
  filesystem. Módulos flag-only (sin collector aún): network detallada,
  audio, posture, productivity, focus, stress, burnout, creative_flow,
  learning, debugging, meeting.
- requirements.txt: +uiautomation, pynput, mss, pyperclip.

Pendiente:

- [ ] Consumidor de `personal_insights` en prediction-sidecar/oráculo
  (hoy se persiste; falta el learner que lo lea).
- [ ] Dashboard `/ide` o panel web para visualizar insights.
- [ ] Screen recording full-res (hoy solo thumbnails).
- [ ] Collectors reales para módulos flag-only (audio, posture, stress...).
- [ ] Persistir módulo filesystem_auditor en builds PyInstaller.
- [ ] Auth para telemetría personal desde máquinas remotas (hoy loopback).

### Sesión 2026-12-22 (noche) — Robot Twin FPV MVP implementado (swarm bloqueado → directo)

Spec: `docs/ROBOT_TWIN_FPV_SPEC.md`. Hecho y verificado E2E:

- `device-agent/src/camera_agent.py` — detections-only (frame-diff
  heuristic, cv2 opcional, sin frames crudos).
- `POST /api/v1/device-agent/camera/detections` en `deviceAgent.ts` —
  auth device JWT, batch 1..50, persiste en `robot_detections`
  (migración `20261222040000` aplicada a remoto vía migrate-remote.mjs).
- Emisión `custom:robot:detection` a Nervio (`POST :8080/api/swarm/nervio/event`)
  fire-and-forget desde el route — verificado live (decisión parallelize).
- Wiring en `device-agent/main.py`: `BYEBUT_CAMERA_ENABLED=1` o
  `--enable-camera`, lazy import, stop en lifecycle.
- E2E real: device JWT minteado local → POST 202 → filas en Supabase
  (testeado y limpiado).
- `config/policy_lists.json`: file_scope.allow += device-agent/**/*.py,
  device-agent/src/**, supabase/migrations/** (sin esto el swarm no
  podía escribir ahí — mode strict).

Pendiente:

- [ ] **Viewer FPV** (`/ide` interno): stream de detecciones + twin 2D —
  fase 2 del spec, no empezada.
- [ ] **cv2 en device-agent**: `opencv-python-headless` quedó comentado en
  requirements (decisión pendiente: ~90MB en el instalador PyInstaller).
  Sin cv2 el CameraAgent queda idle — alternativa: capture vía ffmpeg/DShow.
- [ ] **Test con device real enrolado**: el E2E usó JWT minteado; falta
  correr el agent en una máquina con cámara y verificar el pipeline
  completo (capture → detect → POST → DB → Nervio).
- [x] ~~**CodeGenerationAgent rehabilitado**~~ — **RESUELTO 2026-12-24**:
  rehab REAL (no bypass). 22 tasks codegen exitosas vía swarm (12 plan_step
  + 10 status_ping) → grade C→B (23ok/6fail=79%, celda plan 0.75, code A).
  Ambos bypasses eliminados de `silicon.rs` (required_grade needles +
  override por agente en precheck); deploy blue-green; verificado E2E:
  `plan_step` codegen pasa silicon sin privilegio (200 + archivo escrito).
  OJO: bins en `.agents/data/agent_bins.json` son compartidos por ambos
  slots blue-green — un restart puede cargar estado stale si el standby
  pisa el archivo (observado: flush ~30s post-record).

### Sesión 2026-12-22 — Inference Triad implementada + hallazgo: codegen del swarm bloqueado

Spec: `docs/INFERENCE_TRIAD_SPEC.md`. Fases 1+2+4 LIVE (ver `docs/STATE.md`
entrada 2026-12-22 madrugada cont.). Deuda que quedó:

- [x] ~~**🔴 CodeGenerationAgent grado C → TODO el codegen del swarm está
  bloqueado por silicon**~~ — **RESUELTO 2026-12-24**: rehabilitación real
  con tasks exitosas (ver item "CodeGenerationAgent rehabilitado" arriba).
  Bypasses removidos y deployados; codegen del swarm operativo sin
  privilegios.
- [ ] **Calibración por inference_type completa**: `parameters.inference_type`
  ya viaja en tasks ruteados por `inference_router` (rust-autonomous-sidecar)
  — falta persistirlo como feature en dev_outcomes y que learning_engine
  (:8087) bucketee accuracy/calibration por tipo.
- [ ] **Falsifier tracking de beliefs abductivas**: `/api/v1/inference/metrics`
  ya cuenta with/missing falsifier; falta re-verificación automática del
  falsifier (hoy es texto declarativo sin lifecycle).
- [ ] **beliefs existentes sin inference_type**: la columna es NULL para
  filas viejas (sin backfill por diseño); el clasificador corre solo en
  nuevas extracciones de envSignals. Si se quiere backfill, correr
  classifyByRules sobre belief_key+value+falsifier existentes.

### Sesión 2026-12-21 — Estrategia evidencia verificable (dos verticales)

Doc rector: `docs/ESTRATEGIA_EVIDENCIA_VERIFICABLE_2026-12-21.md`. Origen:
teardown Skaphia & Asociados (consultora ISO UY) + Escapica (dress-up avatares)
+ competidores (Vanta/Drata/Tidua/V-PROOF/Proofnox/IMVU). Decisión del usuario:
DOS verticales separadas (compliance B2B + avatar economy B2C), pricing por
VALOR (ancla = auditoría consultora, no SaaS barato), core interno no se vende.

- [~] **Vertical A — spec `norms/` ISO 17025→checks** (Fase 1, primer rubro:
  laboratorios): ✅ **core stateless IMPLEMENTADO 2026-12-24** —
  `server/services/norms/` (types/catalog/engine) + `server/routes/norms.ts`
  montado en `/api/v1/norms` (standards, standards/:id, local-norms[/:country],
  POST /assess → readiness_score + mandatory_score + pack_hash sha256
  canónico). 24 cláusulas 17025 → 27 checks; normas locales UY/AR/BR/CO.
  Tests 12/12 + ipTrust suite verdes, tsc limpio, endpoint verificado live.
  **Noche 2026-12-24**: catálogo refactorizado a `catalog.ts` (registry) +
  `catalog/iso-*.ts` por estándar; el swarm generó por bloques
  (`scripts/strategy/norms-catalog-blocks.mjs`, 4 tasks `smoke-norms-*`)
  ISO 9001/14001/22000/45001 — compilados y verificados, registrados.
  `/standards` sirve 5 estándares live (17025, 9001, 14001, 22001, 45001).
  **Migración APLICADA** (`migrate-remote --apply`: norm_assessments +
  video_signals pendientes de sesiones previas) — `POST /assess` ahora
  persiste (upsert por pack_hash) y `GET /score/:packHash` verifica
  integridad recomputando el hash canónico. Verificado live.
  Pendiente de Fase 1: dashboard/UI del score, generalizar `ipTrust.ts` →
  service `evidence/` reusable por verticales.
- [ ] **Vertical B — wardrobe layer en avatarForge** (Fase 2): prendas como
  specs hijos minteables (mismo patrón canonicalJson→sha256→mint), render de
  imagen vía rust-media-sidecar para `metadata.image`, firma on-chain y
  marketplace secondary. Marketing: "coleccionable con certificado", nunca NFT.
- [ ] **🧭 Pricing Vertical A** (decisión usuario): propuesta USD 300–400/mes
  pyme / 600–900 multi-norma / 800–1.200 laboratorio / ≥2.500 enterprise.
  Landing: NO tabla fija — "desde USD 300/mes" + quiz de scope (norma/rubro/
  sedes/empleados) → rango estimado + CTA readiness scan. `org.country`
  canónico declarado por usuario (geo-IP solo sugerencia); `norms/` con dos
  niveles (cláusula ISO universal + norma local/certificador por país:
  UNIT-ISO UY, IRAM-ISO AR, ABNT NBR ISO BR, NTC-ISO CO). SSOT futuro
  `packages/pricing`.
- [ ] **👤 Cláusula ToS de mints/creaciones** (abogado): qué adquiere el usuario
  al pagar — convierte el mint en "es tuyo" legal (el hash-chain ya prueba
  existencia; falta el contrato).
- [ ] **👤 Registro marca "ByeBut" en DNPI** (semanas-meses, costo bajo).
- [ ] **📋 GTM "ir a buscar desconformes"**: señales públicas (G2/PeerSpot/
  Reddit/job postings/trust centers) → lista propia → outreach B2B legítimo;
  imán gratis = ISO Readiness Scan (Square/Compass ya existen); contenido
  comparativo "ByeBut vs Vanta"; consultoras como canal, no competencia.
- [ ] **🔧 Regla plataforma: país + precio-en-landing (todas las verticales B2B)**:
  `org.country` canónico declarado por usuario (geo-IP solo sugerencia de
  default); moneda/localización por país (UY→UYU+MP, patrón dual ya existe en
  `packages/pricing`); landing SIN tabla fija de precios en B2B → "desde" +
  quiz de scope → cotización. Excepción: B2C ticket chico (family, avatares).
  Acción: auditar landings B2B existentes (`/pricing`, vertical pages) y
  normalizar a "Cotizar" donde haya tabla fija sin checkout. Contexto:
  `PRICING_TENANCY_STRATEGY.md` ya marca seat tiers/performance/ESG como
  "precios de lista de propuesta" — verificar que el CTA sea "Cotizar".
- [ ] **🔭 env_beliefs competidores**: cargar Vanta/Drata/Secureframe/Sprinto/
  Tidua/V-PROOF/Proofnox/Vigilimate/Skaphia/Escapica/IMVU como fuentes en
  `.harness/external-sources.json` (nicho compliance+avatar) para monitoreo
  continuo vía `/api/v1/env-signals`.

### Sesión 2026-12-20 — enrolamiento local del agente

- [x] **Puerto de UI local separado del media sidecar** — **RESUELTO 2026-12-20**: `device-agent/tray_icon.py` ya usa `127.0.0.1:8097` por defecto y `BYEBUT_LOCAL_UI_PORT` como override; `8083` queda reservado para `rust-media-sidecar`. La página `/enroll` instruye el puerto dedicado. Evidencia: 6 tests `-k local_ui` verdes y landing typecheck verde.
- [x] **GapAnalyzer/UnitTestAgent podían ser bloqueados por `target_dir` de lectura** — **RESUELTO 2026-12-20**: el policy engine de `rust-autonomous-sidecar` evalúa directorios con una variante probe `.tsx`; se quitó el permiso amplio `landing-next/**` y se conservaron el path exacto `landing-next` y los patrones de `landing-next/src`. Un test negativo protege `landing-next/next.config.mjs`. Evidencia: test de alcance de archivos 1/1, tests de GapAnalyzer 3/3 y ejecución live con el único gap esperado, sin estimaciones inventadas.

### Sesión 2026-12-20 — diagnóstico producción Railway (deploy viejo)

- [ ] **Backend Railway corre build de hace ~37 días**: `GET https://byebut-remix-production.up.railway.app/health` reportó uptime ≈3.215.908s y `/api/v1/compass/state`, `/verticals/status`, `/arita/status`, `/square/state` devuelven **404** (rutas montadas en `loader.ts` entre 27-nov y 19-dic). `origin/main` está sincronizado (`a24909d7`) — el código nuevo existe, no está deployado. **Acción**: 👤 humano — `railway login` + redeploy desde `main` (Railway CLI está deslogueada en esta máquina; no se pudo entrar a logs ni env vars).
- [ ] **401 masivos en dashboard prod**: `/api/v1/dashboard/*`, `/devices/list`, `/predictions/crypto/health-score`, `/blockchain-l1/vai` → 401. Verificar post-redeploy si era sesión expirada o auth desactualizada del build viejo.
- [ ] **`ENABLE_MULTI_TENANT` apagado en Railway**: `GET /api/v1/organizations` → 503 `feature_disabled` (by design del código, pero la UI lo llama igual). Decidir: setear la flag o hacer que el frontend maneje el 503 graceful.
- [ ] **`/dashboard/video-studio` 503 en prod**: probable consecuencia del backend viejo; re-verificar post-redeploy.

### La Mano — concierge gestual + telemetría de interacción (sesión 2026-12-20)

Doc rector: `docs/LANDING_HAND_CONCIERGE_2026-12-20.md`. La mano del logo cobra
vida en landing/onboarding, guía con gestos de mago, se puede cerrar/despedir,
y muestra en su reloj el tiempo de scrolleo que ahorró (medido por nuestra
propia telemetría). Fases: 0 data layer ✅ → 1 activo SVG → 2 motor de
comportamiento → 3 gestos → 4 payoff reloj → 5 cerebro chat → 6 eye-tracking
opt-in → 7 rollout.

- [x] **Fase 0 — data layer de interacción**: `landing-next/src/hooks/usePointerTelemetry.ts`
  mide agregados (puntero: distancia/velocidad/reversas/idle/clicks; scroll:
  distancia/velocidad/profundidad/reversas/dwell por sección; visible/hidden,
  coarse pointer, reduced-motion). Flush 15s + pagehide → `intelligence/track`
  con `section='telemetry:pointer'`, `metadata.kind='pointer_session'`.
  Opt-out: `localStorage 'byebut_telemetry_optout'='1'` o `navigator.doNotTrack`.
  Cableado en `LandingPageClient.tsx`. Sin coordenadas crudas — solo agregados.
- [ ] **Fase 1 — activo SVG de la mano**: diseñar mano articulada (falanges +
  muñeca) con identidad ByeBut. Referencias: `public/images/brand/quantum-hand-atom.jpg`,
  `public/byebut-logo.svg`. Regla de calidad: si no es hermosa, no sale
  (misma regla que el avatar 3D — ver AVATAR_LLM_INTEGRATION doc).
- [ ] **Fase 2 — `useHandConcierge`**: señales de intervención sobre las métricas
  de `usePointerTelemetry` (idle en hero, scroll rápido, reversas, dwell anómalo);
  cap de frecuencia, dismiss permanente, respeta prefers-reduced-motion.
- [ ] **Fase 3 — gestos**: biblioteca idle/peek/beckon/point/present/watch-flip/
  dismiss con easing "de mago" (anticipación + overshoot + settle).
- [ ] **Fase 4 — payoff del reloj**: calcular tiempo de scrolleo ahorrado desde
  métricas propias; mostrarlo en el gesto watch-flip.
- [ ] **Fase 5 — cerebro**: gesto → chat concierge reusando pipeline
  `avatarChat.ts`/`/api/llm/chat` + RAG de producto.
- [ ] **Fase 6 — eye tracking opt-in (tardío)**: face mesh lazy (MediaPipe/TF.js),
  solo agregados de gaze, indicador de cámara visible, revoke instantáneo,
  NUNCA subir frames/video.
- [ ] **Fase 7 — rollout**: `/` → medir vs baseline → 8 `/onboarding/*` →
  landings públicas (carbon, energy, roi, factcheck). Contrato de medición de
  intervenciones ya existe: `GET /next-action`, `POST /intervention`.
- [ ] **Dataset/moat**: correlacionar pointer_session + next-action +
  intervention outcome + conversión para reentrenar recomendaciones
  (`landingIntelligenceService`).

### Pipeline documental y handoff de agentes (sesión 2026-12-20)

- [x] **Deploy del índice RAG de arquitectura** — **DEPLOYADO 2026-12-20**: blue-green live OK, activo `:8084` (full), standby `:9084` (silent). `/health` → `subagents_count:77, dataset_examples:23244`. Incluye CANONICAL_DOCS + depends_on + routing + acceptance_verified + policy multi-root + code_review route + feedback_collection capability.

### OLA A — hardening del Swarm (preflight 2026-12-19)

- [ ] **Retry de bind sin carrera**: los diez sidecars Rust ya hacen pre-flight con retry, pero descartan el listener antes de `HttpServer::bind`. Conservar el socket y pasarlo al servidor (o helper equivalente); después testear y desplegar blue-green. No se verificó runtime en esta sesión.
- [x] **Verificación cron** — **2026-12-19**: los logs de PM2 muestran corridas de `capability-loop` (03:00), `duo-loop` (01:00), `improvement-auto-apply` (02:04), `knowledge-harvest` (05:04) y `canonical-sync` (23:00). `cohesion-sweep`, `canonical-rotate` y `prediction-calibration` tienen cron semanal y su siguiente tick es domingo 2026-12-20; que estén stopped antes del tick es esperado. Evidencia: `ecosystem.config.cjs` y `logs/pm2-*.{out,err}.log`.
- [ ] **`capability-loop` exit 1**: la corrida del 2026-12-19T06:00:33Z completó ledger/scan; el resultado final fue exit 1 porque `WiringAuditAgent` recibió `CONTAINMENT REJECTED: smoke_quarantine:WiringAuditAgent`. En la corrida 2026-12-20T06:00Z `WiringAuditAgent: ok=true` en verify — el quarantine fue transitorio (ventana de rebuild del sidecar). Los timeouts de `:8084` en `capability-ledger.mjs` durante rebuilds son esperados; vigilar si persisten fuera de ventanas de deploy.
- [ ] **Schedulers con fallos reales — falta corrida verde (2026-12-21)**: el tick de `swarm-digest` a las 12:15Z usó el slot activo `:9084`, pero falló por `NERVIO GATE: write_intent sin paths declarados`. El runner local ahora declara sus paths al persistir y usa intent read-only en dry-run; falta un tick posterior al cambio. `improvement-auto-apply` conserva logs de `policy_denied`, timeouts y `CONTAINMENT_HALT`; además, su POST de escritura podía reintentarse ante error de transporte. El runner local ahora usa submit async + polling por `task_id`, sin reenviar una ejecución ambigua; `capability-loop.test.mjs` pasa 9/9. Aún falta validar una corrida cron con el cambio y desplegar el Rust local si corresponde. Los logs de `capability-loop` que apuntan a `:8084` son anteriores al resolver. No limpiar cuarentenas ni disparar POST mutantes manualmente. `duo-loop` había convergido el 2026-12-20; su estado actual no se revalidó.
  - **Actualización 2026-12-25**: `swarm-digest` ya corre verde — la causa de los timeouts de 120s era `SwarmDigestAgent::read_new_lines` leyendo los ~641MB del canonical battery ENTEROS cada hora (watermark por line-count). Ahora watermark por byte-offset + lectura acotada a 8MB/archivo (`MAX_READ_BYTES`); corrida manual `--no-write` y real completan en segundos con HTTP 200. `improvement-auto-apply` sana: corrida 2026-12-25 aplicó 3 patches en rust-shared-modules con `cargo check` OK. `duo-loop` falló 2026-12-25T04:00 por `INTERRUPTED_BY_RESTART` (colisión con rebuilds blue-green de esa ventana) — se recupera solo en el próximo tick 01:00; si vuelve a fallar por restart, revisar solapamiento cron vs deploys.
- [ ] **Landing y recursos del host (2026-12-21)**: el GET de `/` respondió HTTP 200 en 2,96 s una vez; cinco probes idénticos del preflight agotaron 2 s, y luego `/robots.txt` y `/api/health` no entregaron respuesta en 10 s. Muestra del host: CPU 99,4%, RAM 94,4% (1,2 GB libres); `keep:honest` tuvo 2 timeouts (LLM y predictions). La relación causal con la carga no está probada; no matar procesos del entorno compartido. Resolver liveness/latencia de la landing antes de cambiar el umbral del preflight.
- [ ] **Generalizar el patrón optimize/barrido a todo el repo** (pedido usuario 2026-12-21): el barrido de 13.122 configs + ranking de `rust-superarita-sidecar/src/design.rs` (`optimize` + `include_candidates`) funcionó bien para SuperARITA. El usuario quiere llevar el mismo patrón (grid de configuraciones → evaluación por entorno → ranking con candidatos externos del swarm) a otros dominios del repo/swarm. No hay diseño aún — evaluar si conviene un crate compartido (`rust-shared-modules`) o specs por dominio.
- [ ] **Power Monitor → activación real `mode=on` (2026-12-21)**: hoy `BYEBUT_POWER_MODE=monitor` — el sistema (bautizado "Power Monitor", ex-Governor; alias en `docs/NOMBRES_AMIGABLES.md`) solo observa y loguea `would_sleep`/`would_wake`, NO ejecuta `pm2 stop/start`. Plan para activarlo: (1) verificar en logs `.local-runtime/power-usage.jsonl` que los `would_*` son razonables (sin flapping); (2) ventana de bajo uso del host (CPU/RAM ya está ~85-95% — dormir sidecars ayudaría, pero el wake debe ser confiable); (3) `BYEBUT_POWER_MODE=on` + `BYEBUT_POWER_IDLE_SECS` conservador + `BYEBUT_POWER_MIN_UPTIME_SECS` alto; (4) observar 24-48h: `wake_count`/`sleep_count` en `/api/v1/power/status`, falsos "down" en session-check (ya reclasifica asleep), latencia de wake post-`pm2 start`; (5) rollback = volver a `monitor` en `.env` + restart autonomous sidecar. Historial: `on` causó churn sleep/wake → falsos down (fix monitor 2026-12-12). Nunca dormir :3102/:3100/:8084/ws-server (NEVER_SLEEP ya lo cubre).
- [ ] **Vertical RF/SDR — fases 2+ (2026-12-21)**: fase 1 lista (tablas `rf_*` migradas al remoto + `/api/v1/rf/*` + `npm run demo:rf-sensor` verificado E2E con JWT real). Falta: dashboard `/dashboard/rf` (barras por protocolo/banda + spectrum viewer), `sdr_listener.py` en device-agent para RTL-SDR real (requiere dongle ~USD 40), analytics de espectro por swarm (InsightsAgent detecta portadoras nuevas) y `patent_scan`/`semantic_novelty` si se quiere IP. Diseño completo: `docs/RF_SENSING.md`.
- [x] **SuperARITA ventana negra / swap-chain (2026-12-21)**: **RESUELTO — modo headless deployado**. `main.rs` ahora corre headless por defecto (solo API HTTP Actix en :8096, sin `bevy_main`/winit); `SUPERARITA_WINDOW=1` reactiva el gemelo 3D para dev local. Blue-green LIVE vía `rebuild-sidecar.mjs` — `/health` 200, sin ventana en el escritorio. El panic de swap-chain no puede volver a ocurrir en servicio porque Bevy ni se instancia. Pendiente menor: el renderer Bevy sigue compilado (deps pesadas) — si se quiere arrancar se puede evaluar `MinimalPlugins`+`ScheduleRunnerPlugin` o mover la escena 3D a un binario aparte.
- [x] **WorkspaceRegistry validación** — **2026-12-20**: `from_env_with` ahora chequea `.git` (dir o file de worktree) por root aceptado; ausencia de VCS queda en `registry.warnings` + `tracing::warn` sin rechazar layouts válidos sin git.
- [x] **Scope de escritura / policy_denied multi-root** — **RESUELTO 2026-12-20 (commit 638aac98, deployado :8084)**: el `policy_denied` sobre `target_path` absolutos era `relativize_absolute_path` single-root (solo `CARGO_MANIFEST_DIR`); paths absolutos de OTROS workspaces registrados caían en Deny. Ahora `candidate_roots_slash()` incluye `BYEBUT_WORKSPACE_ROOT(S)` y `relativize_under_roots()` prueba cada root (case-insensitive, `..` y prefix-attacks rechazados, test incluido). **Verificado live**: `superarita/...Cargo.toml` y `rust-shared-modules/Cargo.toml` del monorepo → `agent_vc_required` (policy OK, sigue el gate VC); `byebut-multiverse-blockchain-split` → `policy_denied` CORRECTO (excluido a propósito en PORTFOLIO_SWARM_MAP: es clon stale del mismo repo — el fix no lo abre). Queda pendiente solo la parte de diseño: `write_paths`/`allowed_files` por tarea como patrón estándar.
- [x] **Triage de orphans semantic-review** — **2026-12-19**: `self_reflection.rs` no existe en el repo; `byebut-lab/src/lib.rs` exporta intencionalmente `predictive_debugger` y `sentinel_security` como módulos públicos de laboratorio; el gateway cablea inspección de rutas con `RouteMap`/`route_observations`, aunque no exista `src/inspector/`. No borrar módulos ni crear un directorio para corregir estos falsos positivos.

### Secuencias goal/mission (auditoría 2026-12-20)

- [x] **Dependencias de PlanningAgent se pierden** — **RESUELTO 2026-12-20**: `plan_to_pipeline_steps` ahora mapea `PlannedStep.dependencies` (step_ids) a `depends_on` (índices) con `step_id_to_index`; ids desconocidos, self-deps y deps futuras se descartan con `tracing::warn`. Test `plan_dependencies_resolve_to_depends_on_indices` cubre resolución + descarte. Pendiente de deploy blue-green del binario.
- [ ] **Handoff explícito de missions** (parcial 2026-12-20): escaneo de 147 `.agents/missions/*.json` (695 steps) encontró 0 `depends_on`; solo 14 steps tienen `context_from_results=true` y 681 no reciben resultados previos. **Fix aplicado**: `deduce_steps` ahora encadena `depends_on[i]=[i-1]` en missions deducidas — un fallo temprano skipea dependientes honestamente en vez de correrlos a ciegas. Steps explícitos ya preservan `depends_on` del JSON (`enrich_explicit_steps` no lo toca) — falta que los autores de missions lo declaren donde haya consumo real; `context_from_results` sigue sin activarse globalmente (pendiente de revisión de paralelismo/tamaño).
- [x] **Acceptance no se verifica** — **2026-12-20**: `execute_mission` corre un paso `InsightsAgent` de acceptance-review post-repair cuando la misión declara criterios; opt-out `BYEBUT_ACCEPTANCE_REVIEW=0`. **Fix parser 2026-12-20 (sesión Devin)**: el review leía el JSON crudo del resultado — InsightsAgent devuelve el texto en `insights_markdown` y si el LLM no emitía `CRITERIO n: PASS|FAIL` el veredicto quedaba `null` eterno. Ahora: `acceptance_review_text` extrae la key de texto real, `parse_criterion_verdicts` tolera drift (`CUMPLE`/`INCUMPLE`/`NO CUMPLE`, boundaries anti `CRITERIO 1`↔`CRITERIO 10`), un retry acotado con prompt estricto si la primera respuesta no parsea, y `parse_aggregate_verdict` como fallback de veredicto global declarado (marcado `granularity:"aggregate"`). `acceptance_review` ahora expone `reviewer_available`, `attempts`, `granularity` y `verdicts[]` por criterio. Contrato: criterios ok→true, alguno fallido/sin veredicto→false, reviewer caído o sin formato→null. **Pasos omitidos**: `execute_pipeline_steps` (secuencial) con `stop_on_failure` ahora rellena los steps restantes con failure "not executed" — antes desaparecían de `results` y desalineaban results↔steps (el path paralelo ya lo hacía). Pendiente de deploy blue-green. Queda abierto: revisar la política que excluye steps `skipped:` del `all_succeeded` de `pipeline_summary` (execute_goal) aunque no se marque si eran obligatorios — en execute_mission los skipped ya cuentan como failed (política estricta, distinta a goal).
- [x] **Repair no recalcula descendientes** — **IMPLEMENTADO + DEPLOYADO 2026-12-20**: mission `repair-descendants-rerun` ejecutada por el swarm (PatchAgent aplicó 3 edits exactos en `goal_pipeline.rs`, CommandExecAgent `cargo check` exit 0, FSM succeeded en 247s). Helpers `repair_descendants`/`runnable_descendants` + batch `-desc{i}` con `depends_on` remapeado: los descendientes de un step reparado con éxito se re-ejecutan; un dep no reparado deja al descendiente skipped honesto. Tests nuevos `repair_descendants_finds_transitive_closure` + `runnable_descendants_skips_steps_with_unrepaired_failed_dep` pasan; los 2 fallos de `goal_pipeline::tests` (`patch_agent_step_without_edits...`, `writer_file_path_prefers...`) son PRE-EXISTENTES en HEAD (verificado con stash). Blue-green LIVE OK: activo `:8084`. **Limitación conocida**: el batch desc no ve el resultado del productor reparado vía `context_from_results` (solo ve steps anteriores del mismo batch).
- [ ] **Provenance del contexto y feedback** (parcial 2026-12-20, ampliado sesión Devin): goal/mission son fail-open ante el broker. **RESUELTO (código, pendiente deploy)**: `inject_results_context` ahora escribe `context_provenance.results` en `step.context` — status `absent` (context_from_results declarado sin productores → el step ya no corre "a ciegas" sin marca), `ok` o `degraded` (productor falló o resultado truncado, con `failed_sources`/`truncated_sources`). El contexto del broker ya no pierde degradación: `broker_context_provenance` propaga `canonical_degraded`/`web.degraded`/`context_chars` como `context_provenance.broker` en cada step de goal y mission. **Dependencias implícitas**: `implicit_dependency_warnings(steps)` detecta `context_without_deps` (context_from_results sin depends_on fuera del último step) e `implicit_reference` (mención a `step N`/`paso N`/agente productor sin dep declarada, con boundary anti STEP 1↔STEP 10) — se expone como `dependency_warnings` en respuestas de goal y mission (plan_only y ejecutado). Tests: 8 nuevos en goal_pipeline + 7 de parser en mission_deducer, todos verdes. `CalibrationMonitor` procesa métricas de calibración/drift, no reacciones de conversación; `AdaptivePlanner` no tiene consumidor de producción. **Feedback RESUELTO**: `useFeedbackLoop` ahora postea a `/api/v1/subagents/feedback` (proxy Express nuevo → `rag_feedback.jsonl` en :8084) en vez de `/execute` con `feedback_collection` inexistente; `SwarmDigestAgent` consume el archivo y eleva recomendaciones si el loop está seco o ratings <3. Queda pendiente: que el feedback ajuste respuestas (hoy solo alimenta digest/battery), y el perfil de estilo es de formato de código, no de voz conversacional. Cualquier personalización de tono debe ser explícita, opt-in y revocable; no inferir sueño, salud, ánimo u otros rasgos sensibles.
- [x] ~~**Preflight del slot autónomo blue-green**~~ — **RESUELTO 2026-12-20**: `session-check.mjs` toma el slot activo de `.local-runtime/subagent-active.json` para `/health` y Power Governor, y expone puerto/origen en JSON. `node --check scripts/setup/session-check.mjs` pasó; la corrida final `node scripts/setup/session-check.mjs --quick --json` terminó exit 0 con el slot `:9084` healthy, Power Governor disponible en el mismo puerto y `critical=[]`.

### Superarita — robótica cinematográfica (sesión 2026-12-20)

- [ ] **Comparativa competitiva con fuentes primarias**: separar robots de cámara para cine de humanoides/cobots; recopilar especificaciones y precios publicados con fecha/fuente y comparar ejes, carga, alcance, velocidad/repetibilidad, integración de cámara, seguridad y flujo de trabajo. El repo verifica un gemelo digital Bevy, no control físico. Falta acceso a fuentes externas y una vía autorizada para consultar al Predictor con una pregunta temática; no rankear ni inferir capacidades mientras falte esa evidencia.
- [ ] **Viewport 3D en `/ide/superarita`** (sesión 2026-12-21): **portado, falta verificación visual**. Se copiaron `AritaSceneEngine` + rigs + física TS del prototipo a `landing-next/src/components/ide/superarita/` (scene/ + robotics/) y se creó `SuperaritaViewport.tsx` (dock de acciones, variantes por acción con métrites reales, cámaras closeup/full/xray, upload .GLB/.VRM, detección de GL por software). `page.tsx` ahora muestra el canvas al 52vh + panel "Entorno físico" (terreno × gravedad × gait → `/api/environment/evaluate` y `/api/design/optimize`). `tsc --noEmit` y eslint limpios. Pendiente: verificación visual en browser (byebut-landing estaba en crash-loop por RAM del host) y decidir si las acciones del dock se mapean 1:1 a los gaits del sidecar (hoy 'run'→'walk').
- [ ] **Variantes de diseño por el swarm** (sesión 2026-12-21): **diagnosticado**. El fast path es DEFAULT ON en `predictions.rs` (~L334): los PanelRagAgent (Insights/Workflow/Creativity/Technology/Market) solo generan con LLM si `parameters.mode="llm"` o `BYEBUT_PANEL_MODE=llm`. Verificado live en `:9084`: con `mode:"llm"` + `max_tokens` alto, CreativityAgent/InsightsAgent generan texto real vía llm-sidecar (`model:"gemini-flash-lite-latest"`, ~14-44s). **Bloqueo restante**: el system prompt canónico prohíbe inventar métricas — el swarm se niega a emitir DesignSpecs numéricos aunque se le dé un ancla real (probado 2 veces: rechaza por falta de evidencia en corpus y por intento de "bypass" de la regla). Vías: (a) cargar al dataset canónico specs/datasheets reales de SuperARITA para que el swarm tenga evidencia; (b) usar al swarm solo para rationale cualitativo y dejar los números al grid de 13k del optimizer; (c) evaluar un agente sin la restricción de grounding (duo/patch-edits) si el usuario lo autoriza. `include_candidates` ya rankea propuestas externas en `/api/design/optimize`.

### Dogfood Ads — segundas iteraciones (sesión 2026-12-18)

Motor E2E verde (ver STATE.md entrada 2026-12-18 noche). Pendientes honestos:

- [ ] **Credenciales OAuth de conectores** — X/LinkedIn/IG/YT reportan `configured:false` (env vars vacías en `.env.example`). Sin ellas `publish-queue` publica honesto a fallo. Acción: 👤 humano (crear apps OAuth) — ver `.env.example` sección marketing.
- [ ] **Adaptador WhatsApp propio** — hoy solo existe el patrón Twilio del factcheckBot (`server/services/factcheckBot/channels/twilioWhatsApp.ts`). Reutilizar para `Channel::WhatsApp` del growth engine (exige opt-in, ya validado en psych_rules).
- [ ] **Ingesta ad_library de terceros** — `growth/ad_library.rs` es clasificador local por keywords; falta el fetcher (APIs públicas de ad libraries o input manual vía endpoint).
- [ ] **Job de recalibración bandit** — el loop de 24h que recalcula `weight_score` desde `growth_attribution_events` y pausa perdedores está especificado pero no implementado como cron/worker.
- [ ] **Paid media (Meta/Google Ads APIs)** — fuera de scope fase 1; requiere cuentas publicitarias + billing.
- [ ] **Firma HMAC en URL del QR** — `/q/:code` acepta scan sin `?sig=` (solo verifica si viene). Endurecer: incluir `sig` en `tracking_url` del sidecar y exigirla en el router público.

### UX dashboards — deuda de la auditoría FASE 4 (sesión 2026-12-17)

Reporte completo: `docs/audits/ux-audit-dashboards-fase4-2026-12-17.md`. Los fixes de alto impacto ya están aplicados (dark theme en TierB+clones, grids responsivos, ARIA en modales/tabs, skeletons de carga).

- [x] **`window.confirm`/`window.alert` nativos** en 7 archivos — **RESUELTO 2026-12-20**: los siete archivos ya usan `useConfirm`/`ConfirmProvider`; evidencia viva por búsqueda `rg` sin matches `window.confirm/window.alert` en esos paths.
- [x] **Focus-trap en modal NFT** (`app/dashboard/nft/page.tsx`) — **RESUELTO 2026-12-20**: el modal de mint y el modal de auditoría comparten captura de Tab, retorno de foco al elemento previo y cierre con Escape; el selector roto de focusables quedó corregido.
- [ ] **"Cargando..." texto plano restante** (bajo impacto): `app/dashboard/wallet`, `components/dashboard/DevicesList.tsx`, `components/avatar3d/AvatarVault.tsx`, `components/admin/{SubscriptionsModule,ExperimentsModule}.tsx` (admin interno).
- [x] **Deploy local pm2** — **RESUELTO 2026-12-20**: `next build --webpack` terminó con compilación y TypeScript exitosos; `pm2 restart byebut-landing` quedó online y `curl.exe` confirmó HTTP 200 en `127.0.0.1:3100/`. Railway remoto sigue fuera de alcance hasta autenticación humana.

### Capa de silicio — segundas iteraciones (sesión 2026-12-16)

- [x] ~~**Binning `report` → `enforce`**~~ — **HECHO 2026-12-16 (directiva usuario)**: `BYEBUT_BINNING_MODE=enforce` en ecosystem + ambos slots pm2 (temp eco `.local-runtime/pm2-eco/`). Verificado live: `SILICON REJECTED: bin_grade:UnitTestAgent=B<A` en task explícita; failover armado para routing implícito.
- [x] ~~**Risk gate `report` → `enforce`**~~ — **HECHO 2026-12-16**: `BYEBUT_RISK_GATE=enforce` junto al binning (umbral `BYEBUT_RISK_HIGH`=0.4; `risk_would_reject`=0 al promover — sin presión actual).
- [ ] **`BYEBUT_TX_WRITES` primera semana**: el commit protocol del dúo está ON por default — revisar trazas en `.agents/data/duo/traces/` la primera semana (convergencia, rollback_errors, falsos commits).
- [ ] **`BYEBUT_LLM_WATTAGE=enforce`**: report mode ya expone `cheaper_meeting_floor` por request en `/api/v1/route`; promover a enforce cuando el ahorro de wattage sea consistente sin degradar calidad.
- [ ] **Binning 2D maduración**: las celdas (agente × familia) empiezan vacías — enforcar binning por celda tiene sentido cuando `by_family` tenga ≥min_samples en las familias calientes (doc, math, code).
- [ ] **Forge-specs de senescencia**: `.agents/data/forge_specs/*.senescence.json` requieren revisión humana de `purpose`/`figure` antes de `scripts/agent-forge.mjs --write` (el `_meta.note` lo recuerda).
- [ ] **NoC fase 2 — jerarquía de buses**: solo si `silicon.status.noc.avg_route_ms`/`max_route_ms` crece con N agentes o `event_bus` muestra cuello. Diseño: buses locales por dominio + backbone global (Nervio ya tiene ownership).
- [ ] **Wattage $BYE real**: hoy el presupuesto energético es en "unidades" internas (`energy_budget.json`), no BYE on-chain. Extender `bye_spend_events`/catalog a task_types del swarm si se quiere billing (el spend real actual es viability 2 BYE).
- [ ] **ECC scrub auto-repair**: `byeLedgerScrub` detecta divergencias pero no corrige (default-deny). Si aparecen findings críticos repetidos, diseñar repair asistido (reversal entry, no UPDATE).

### Predicción — iteraciones resolución/predicción (sesión 2026-12-08)

- [x] Accuracy sin clamp en `learning_engine.rs` (EMAs a -8M%) — clamp [0,100] + sentinel skip + `total_predictions_made`. Deployado :8087.
- [x] Desvío contrato calibración — `calibration_latest_handler` sin `ensure_url` en GET; script loop reescrito (tune por drift/Brier, `/calibration` snapshot, dry-run). Deployado :8087.
- [x] Decontaminación smoke/test — `is_smoke_record`/`is_synthetic_method_id` en ingest+search+weights+registry, store de tests aislado, purga de 3 stores. Deployado :8087.
- [x] `infra_errors` en `AgentPerfBucket` (:8087) — excluido del success-rate junto a caller_errors. Deployado.
- [x] ~~**Rebuild+restart `byebut-autonomous-sidecar` :8084**~~ — **DEPLOYADO 2026-12-08 (tarde)**: el rebuild release compiló limpio (0 errores, ~37s incremental) y el sidecar está healthy con tasks funcionando. **OJO**: esto también publicó el WIP ajeno de `subagents/mod.rs` que antes se había dejado sin deployar a propósito (game_dev_delegate_agent, PluginBuilderAgent/AssetGeneratorAgent routing, wall budgets) — compila y corre, pero queda flagged por si alguna de esas features tiene bugs no detectados. En el mismo rebuild viajó el fix de persistencia de tasks async (ver sección nueva abajo).

### Sesión 2026-12-08 (iteraciones wiring 1-7)

- [x] ~~`middleware.ts` muerto en Next 16~~ — **RESUELTO**: la convención se renombró a `proxy.ts` y debe vivir en `src/` (app está en `src/`). Migrado a `src/proxy.ts`; revivió CSP, security headers, subdomain routing, bypass dev y `x-pathname` (los redirects de `/dashboard/*` ahora preservan `?next=<ruta completa>`).
- [x] ~~`env_vars_missing: 1` (`UMS_PRODUCER_INTERVAL_MS`)~~ — agregada a `.env.example`; gate wiring en 0 faltantes, baseline ratcheted (uncalled 1732→1463 por mejoras del scanner Actix + fix self-play proxies).
- [x] ~~Mock audit 73 high~~ — 0 critical; 45 medium/info restantes son la mayoría falsos positivos documentados (`example.com` en OpenAPI/docs, `placeholder_sections` = mecanismo de honestidad, `generate_placeholder_code` = feature). Sonido fake del landing coordinator reemplazado por síntesis WAV real.
- [x] ~~EnvMesh 27 vars no declaradas~~ — `envs/envs.json` ahora 481 vars, `undeclared: 0`; scoring de `checkEnvmesh` ajustado (missing_declared opcional penaliza menos).
- [x] ~~Doc freshness~~ — `doc_freshness_agent.rs`: exención de nombres de proceso PM2 (fin de ~20 `dir_inexistente` falsos) + puertos leídos de `ecosystem.config.cjs`; 9 docs stale con banner point-in-time; AGENTS.md rutas dashboard al día (+22).
- [x] ~~**Triage fino de rutas sin consumidor**~~ — **ANALIZADO 2026-12-08** (subagente): la mayoría de los ~1.376 `uncalled_anywhere` son falsos positivos del scanner — proxies Rust (`predictions-rust.ts`, `autonomous-rust.ts`, `subagents.ts`), rutas duplicadas `/api` vs `/api/v1`, B2B público (`publicApi.ts`) y consumidores no detectados (device-agent Python, webhooks, cron). ~14 candidatas a muertas de alta confianza (kyc tier1-4-submit, age-verification, minor-protection deletion, verticalPricing, agent-marketplace/ledger, special-modes, relay stats, swarm decisions history) y ~8 gaps reales (organizations metrics/esg-report/billing, device-agent version, curfew status). **Recomendación del análisis: NO archivar aún** — primero mejorar el audit (detectarte proxies/duplicados/tests) y decidir las 14 muertas con dueño de dominio.
- [ ] **DirtyGraph** — implementación completa en `rust-shared-modules/src/common/dirty_graph.rs` (394 líneas, salsa-lite real); falta consumidor. Candidato natural: reload incremental del canonical dataset (hoy FTS ya es incremental por stat+tails — el valor de DirtyGraph sería para pipelines multi-etapa, no para este caso).
- [x] ~~**Pre-warm sidecars**~~ — **IMPLEMENTADO + DEPLOYADO 2026-12-08**: `power.rs` predice la hora siguiente (ventana :45-:59, lead 15min) y hace wake+health-probe de servicios dormibles con ≥3 días activos a esa hora (`BYEBUT_POWER_USAGE_LOG`, retención 30d/20K samples). Verificado: `cargo check` limpio, 8/8 tests power, fix de 2 errores de compilación en tests de main.rs (`#[test]`→`#[actix_web::test]`+async, `audit_stats_json` ahora toma `Option`), rebuild+restart :8084 OK. **Medición real del wake path**: `pm2 stop` game-dev + `POST /power/ensure` → **~34s** bajo carga actual (CPU ~67%, RAM ~95%) — bastante peor que el "~3.5s" estimado antes; el pre-warm es más valioso de lo estimado. OJO: aún ningún (servicio,hora) llega a 3 días activos (máx 2) → el pre-warm no disparó todavía; se autodispara cuando el historial madure. Monitorear primeros eventos `power.prewarm` en logs.
- [x] ~~**Specs e2e payments/pricing**~~ — **RESUELTO 2026-12-08**: `landing-next/e2e/payments.spec.ts` reescrito contra la realidad (/pricing es página B2B autenticada; el pricing público vive en `/` vía PricingReal→PricingExplorer) + 3 tests nuevos pricing→signup. Bug real encontrado y fixeado: `/signup?plan=family-basic` mostraba "Registro gratuito" (planInfo sin la key) → agregado. **8/8 verdes** con `PLAYWRIGHT_BASE_URL=http://localhost:3100`.
- [x] ~~**`/dashboard/casino` 503 histórico**~~ — hoy responde 307→auth (correcto); el 503 original no reproducible.
- [x] ~~**Rotación canonical jsonl**~~ — **RESUELTO 2026-12-08 (noche)**: `scripts/canonical-sync/rotate-jsonl.mjs` (head-keep: archiva primeros N MB a `.agents/training/archive/YYYY-MM-DD/`, deja tail ~16MB). Ejecutado real: `battery_inbox.jsonl` 279→16.8MB y `prediction_feedback.jsonl` 270→16.8MB (archivos en `.agents/training/archive/2026-12-08/self_generated/`). `pull.mjs` ahora auto-resync desde 0 cuando `since > size` (offsets rotos por rotación) — verificado: 40/40 archivos, errors=0. Cron PM2 `canonical-rotate` semanal en `ecosystem.config.cjs` + `npm run sync:canonical:rotate`. DedupIndex de battery ya maneja size-shrink → rebuild (seguro).

### Sesión 2026-12-08 (noche) — iteración exhaustiva wiring

- [x] ~~**Scanner ciego a `request(method, path)` de api.ts**~~ — **ROOT CAUSE del triage de "rutas muertas"**: `landing-next/src/lib/api.ts` llama todo vía `request<T>('GET', '/api/...')` (path = 2º arg, a veces con genérico `request<T>(`). El regex del audit solo capturaba path en 1º arg → ~70 calls invisibles → rutas vivas marcadas "uncalled". Fix en `audit-wiring.mjs` (`reMethodPath` con genérico opcional): frontend calls 298→369, uncalled-anywhere 1376→**1247**, baseline ratcheted a 1311.
- [x] ~~**Las ~14 "rutas muertas" candidatas**~~ — **TODAS VIVAS** (verificado con curl en vivo): kyc tier1-4-submit, age-verification, minor-protection, verticalPricing, agent-marketplace (compose/evict son POST → 401 no 404), special-modes, relay, swarm decisions — todas montadas bajo `/api/v1/*` (y alias `/api/*` vía doble mount de apiV1Router en loader.ts:668+684) y consumidas por `api.ts`. Los "8 gaps" del triage anterior también resueltos: organizations metrics/esg-report/billing, device-agent/version, curfew/status → todos montados (401 auth / 200).
- [x] ~~**Bug real: `/api/simulator/state` + `/state/initialize` 404~~ — `simulatorApi`/`gamificationApi` (usados por `useGamification`) llamaban paths con `/state` extra que no existían en stateRoutes. Fix: segundo mount `apiV1Router.use('/simulator/state', stateRoutes)` en loader.ts — mapea `/`→`/state` y `/initialize`→`/state/initialize` sin tocar el router. Verificado: ahora pasa el gate de auth (401 sin credenciales, antes 404 post-auth).
- [x] ~~**Dead client `lib/api/ecosystem.ts` con 4 paths inexistentes**~~ — `ecosystemApi` tiene 0 consumidores. Repointeado: `actions`→`/ecosystem/fusion/action`, `impact/`→`/ecosystem/fusion/impact/:userId`, `tokens/`→`/api/v1/tokens/balance` (auth-derived, `_userId` ignorado). `getCarbonCredits` ELIMINADO — no existe backend de balance de carbon credits (`/api/v1/carbon-credits` solo tiene search/purchase/savings/esg-report).
- [x] ~~**`ENABLE_ADMIN_DASHBOARD` sin declarar**~~ — agregada a `.env.example` (la referencia vivía en `proxy.ts` desde la migración middleware→proxy; el audit la detectó al regenerar contrato).
- [x] ~~**Wiring gate**~~ — contrato rebuildeado, baseline ratcheted: uncalled 1463→1311, `frontend_calls_missing_backend: 0`, `env_vars_missing: 0`. **Gate verde.**
- [x] ~~**session:check reportaba "DEUDA EMPEORÓ" siempre**~~ — bug de quoting en `checkWiringGate`: en Windows spawneaba `cmd.exe /c node "<path>"` y las comillas quedaban en el path → `Cannot find module` → gate nunca corría → falso negativo permanente. Fix: `spawnSync('node', [gate])` directo en todas las plataformas. Verificado: `wiring-gate ✓ sin regresión`.
- [x] ~~**Dead code candidato**~~ — **RESUELTO 2026-12-08**: `lib/api/ecosystem.ts` eliminado (0 imports, tipos sin consumidores). `simulatorApi`/`useGamification` NO está muerto: `GamificationPanel` lo usa y está montado en `/dashboard/family`.
- [ ] **1.247 rutas sin caller en ningún código** — residuo real del audit: la mayoría proxies Rust/B2B/admin/tests. Para clasificar del todo haría falta un tercer nivel de análisis (¿mount público intencional?) — valor marginal, queda como métrica de tendencia.

### Sesión 2026-12-09 — Agro Hub E2E + sweep plataforma

- [x] ~~**Paneles Agro huérfanos/rotos**~~ — `AgroAlertsPanel`/`AgroYieldPanel` llamaban `/api/agro/*` inexistente y en tema claro; `AgroScoutingPanel` no existía. Reescritos contra `/api/v1/agro/*` real (`authenticatedFetch` + org_id + dark theme) y los 3 montados en `AgroHubDashboard`. Commit `925976e6`.
- [x] ~~**Migraciones agro sin aplicar en remoto**~~ — `agro_alerts`, `agro_scoutings`, `agro_monitoring_points` no existían en Supabase prod (verificado vía MCP). Aplicadas 2026-12-09. **Bug encontrado y fixeado antes de aplicar**: `20261209000000_agro_alerts.sql` usaba `organization_id` en policies pero la tabla real es `organization_members.org_id` → corregido en el archivo de migración.
- [x] ~~**`useRustAuth` stub con texto EN visible en /signup**~~ — suggestions vacías; el medidor cae al estimado local.
- [x] ~~**rust-llm-sidecar :8092 caído**~~ — reiniciado vía pm2, health OK (desbloquea InsightsAgent/LLM synthesis).
- [x] ~~**Orphans reales del semantic-review**~~ — **TRIAGE 2026-12-19**: no existe `rust-sidecar/src/autonomous/self_reflection.rs`; `byebut-lab/src/lib.rs` expone intencionalmente `predictive_debugger` y `sentinel_security` como módulos públicos de laboratorio; `rust-dev-core-gateway` implementa la inspección de rutas mediante `RouteMap`/`route_observations`, sin directorio `src/inspector/`. Los hallazgos eran falsos positivos; no borrar ni crear archivos.
- [x] ~~**Ensemble yield Agro**~~ — **HECHO 2026-12-10**: endpoint nuevo `POST :8087/api/v1/predictions/agro/yield` en `rust-prediction-sidecar` (`api/domain_predictors.rs::agro_yield_predict`) — ensemble de 4 sub-modelos (baseline_agronomic paridad TS, water_stress, climate_macro, yield_trend con histórico ≥2 campañas), fuse ponderado por completitud de features + confidence por acuerdo/dispersión. `server/services/agroYield.ts::estimateYield` ahora llama al sidecar primero (timeout 8s, `x-sidecar-key`) y cae al heurístico local (`sidecar_status: fallback`). Verificado en vivo: ensemble devolvió 2710 kg/ha conf 0.932 con 4 miembros; `agroYield.test.ts` 4/4.
- [x] ~~**Flujo onboarding sin cierre**~~ — `needs_onboarding`/`onboarding_completed` existían en backend pero nadie los consumía: usuarios no-family nunca eran ruteados al wizard y ningún wizard marcaba el flag (habrían loopeado). Fix 2026-12-09: gate server-side en `dashboard/layout.tsx` (redirect a `/onboarding/{tipo}` para enterprise/school/government/healthcare sin flag; family excluido igual que `userProfile.ts`), helper `lib/onboarding.ts` (`markOnboardingCompleted` → PUT `/api/v1/user/profile`), los 8 wizards marcan el flag al completar y tienen botón "Omitir por ahora".
- [x] ~~**`updateUserById` borraba `user_metadata` entero en PUTs parciales**~~ — fix 2026-12-09: `PUT /api/v1/user/profile` y `ssoProvider.linkProviderToUser` reemplazaban TODO el `user_metadata` (un PUT `{onboarding_completed:true}` hubiera borrado `user_type`/`account_type`/`displayName`/`country` → rompía el gate de onboarding y el vertical routing). Ahora ambos mergean con el metadata existente; `user_type`/`display_name` además espejan sus alias (`account_type`/`displayName`) como hace register. **Residual**: usuarios que ya hayan pegado un PUT parcial antes del fix pueden tener `user_metadata` incompleto — si aparecen usuarios sin `user_type`, re-setearlo a mano.
- [x] ~~**Datos del wizard de onboarding se descartaban**~~ — fix 2026-12-09: `markOnboardingCompleted(onboardingData)` ahora envía `onboarding_data` (JSON completo de respuestas) → `PUT /api/v1/user/profile` lo guarda en `user_metadata.onboarding_data` (merge, no pisa otros campos) y `GET` lo devuelve. Los 8 wizards + eco-timing persisten su estado completo (empresa, empleados, políticas, features, integrations).
- [x] ~~**Chat familiar sin backend**~~ — fix 2026-12-09: tablas `family_chat_conversations`/`family_chat_messages` (migración `20261209030000_family_chat_v2` aplicada a remoto — OJO: `family_messages` ya existía con OTRO schema (notas de aliento de `messages.ts`), hubo que renombrar), rutas `/api/v1/family-chat/*` (conversations CRUD-lite, messages, read marks → unread_count real), `FamilyChatSystem` wired: fetch real, enviar persiste, "Crear chat familiar" reemplaza el empty state de "próximamente".
- [x] ~~**Juego responsable sin persistencia**~~ — fix 2026-12-09: tabla `casino_responsible_limits` (migración `20261209020000` aplicada) + rutas `/api/v1/casino-limits` GET/PUT (límites depósito/pérdida/session/reality-check, self_excluded_until, cool_off_until; respuesta incluye `blocked`/`block_reason` computado) + **enforcement real**: `game_dev.ts` intercepta `POST /api/v1/game-dev/casino/*/play` y devuelve 403 `RESPONSIBLE_GAMING_BLOCKED` si hay self-exclusion/cool-off activo (fail-open si la query falla). Verificado E2E con usuario real: PUT limits → blocked:true, plays → 403. ~~**Pendiente**: panel UI de límites~~ **CERRADO 2026-12-09** (commit `118891e`): `ResponsibleGamingPanel` montado en `/games/casino` (CasinoPanel) — form UYU depósito/pérdida/sesión/reality-check + pausa 24h + auto-exclusión 30 días con estado `blocked` visible y nota honesta sin sesión.
- [ ] **Backlog del sweep** — misión `platform-completion-sweep` (9/11 OK) + `platform-gap-sweep-2` (corrida: GapAnalyzer 582 "sin auth" = falso positivo masivo, browsers limpios, InsightsAgent 502 transitorio de provider) + `platform-backlog-synthesis` (pendiente retry — circuit breaker abierto): procesar TOP 10 cuando la síntesis LLM funcione.
- [x] ~~**`/dashboard/marketplace` era página fake**~~ — fix 2026-12-09: mostraba 3 "packs de capacidades" hardcodeados con badge "Instalado" falso y sin backend (el CommandHub la anunciaba como "Puntos Eco — puntos y recompensas"). Reescrita como **Puntos Eco real**: saldo + historial desde `/api/v1/eco-points/{balance,transactions}` (ledger `eco_points_transactions` verificado en prod) + formulario de transferencia entre miembros de la cuenta familiar (`POST /eco-points/transfer`). Resuelve member_id vía `/api/v1/dashboard/accounts` + `account_members` (mismo patrón que `CarbonMarketplacePanel`).
- [x] ~~**Auditoría de cobertura de memoria**~~ — misión `memory-coverage-audit` corrida 2026-12-09 (5/5 steps OK, resultado crudo en `.agents/data/mission-memory-audit-result.json` — matches sin síntesis, triage manual): las tablas de memoria existen todas en prod (`avatar_memories`, `eco_points_transactions`, `family_chat_*`, `casino_responsible_limits` — verificado vía pg pooler); avatar memory ya tiene sync Supabase v2 (`avatarMemory.ts` → `avatar_memories` RLS); WidgetGrid ya sincroniza server-side; hooks de aprendizaje del IDE (`useMetaLearningEngine`, `useUserStyleLearning`, `usePatternDetection`, `useFeedbackLoop`) consumidos por `IDEDashboard`; localStorage restante es legítimo (preferencias de dispositivo, analytics anónimos, voz del avatar).
- [x] ~~**TierBHubDashboard roto en los 16 verticales**~~ — fix 2026-12-09 (commit `8b63e006`): el hub llamaba `/api/v1/{vertical}/items`+`/dashboard` pero 10 verticales no tenían endpoint alguno (404) y 6 (hospitality/legal/nonprofit/revenue/sales/service) tenían routers clonados con schema incompatible (`name/data/revenue` vs `title/category/value/description` → POST violaba NOT NULL, la feature nunca funcionó desde la UI). Nuevo `server/routes/verticalHub.ts` (factory `createVerticalHubRouter` + `TIER_B_VERTICALS`) sobre tabla `vertical_hub_items` (migración `20261209130000` aplicada a remoto, RLS org-members). Montado antes de los routers dedicados legacy en loader. Frontend ahora manda `org_id` en GETs/POST/DELETE. **Residual**: tablas `{vertical}_items` legacy (hospitality_items etc.) quedan huérfanas — nunca tuvieron datos reales (POST siempre falló); routers legacy siguen montados pero inalcanzables para /items//dashboard. **Verificado E2E 2026-12-09** con usuario real + org de prueba (creados y borrados): dashboard stats, items GET/POST/PUT/DELETE, aislamiento por vertical (data vs retail), legal (antes 404) OK. Nota: routers con auth estricta montados antes (dataOperations, officeMetrics, content, marketing…) devuelven 401 a tokens dev-bypass antes de llegar al hub — con JWT real caen al hub correctamente.
- [x] ~~**5 verticales "nuevos" con el mismo bug de schema**~~ — fix 2026-12-09 (commit `ddb1e8d2`): energy/fintech/logistics/manufacturing/real-estate tienen HubDashboard propio pero enviaban `title/category/value` contra routers clonados con schema viejo (`name` NOT NULL → POST siempre falló). Ahora servidos por `createVerticalHubRouter` vía `HUB_CONTRACT_VERTICALS` sobre `vertical_hub_items`; `verticalHub` acepta `metadata`/`data` → JSONB. `sports` ya funcionaba (schema zod flexible propio). Routers clonados quedan shadowed pero montados. **Verificado E2E**: POST 201 + stats + GET + DELETE 200 en los 5. `/energy/discoveries` y `/energy/analyze-molecular` (energy_discovery, montado antes) verificados vivos — no quedaron tapados.

### Sesión 2026-12-08 (tarde) — media E2E + R2 + resiliencia swarm

- [x] Schedulers PM2 `canonical-sync` (*/15min) y `prediction-calibration` (dom 6am) activos y verificados — canonical-sync sincroniza deltas OK; calibration corrió real (brier 0.075, anchor L1 `anchored:true`). Residual menor: el script puede cerrar con TimeoutError no capturado DESPUÉS de escribir el reporte (proceso exit code 1 pero trabajo completo — cosmético).
- [x] Task store async persistente — `persist_async_tasks` ahora incluye Running (antes solo finished → restart evaporaba goals en curso = 404). `register_async_task` persiste al crear. Verificado con restart real: task running → `failed`/`INTERRUPTED_BY_RESTART` en vez de 404.
- [x] Imagen E2E → R2 (ver entrada `media_data` arriba) + video E2E → R2 (entrada proxy video arriba).
- [x] **Goals swarm cerrados** (2026-12-08 noche): `c40664dd` docs/decisions ✅, `67d42c27` métricas + `37822371` capability-loop ❌ failed → los 4 frentes se implementaron directo (ver STATE.md §"4 frentes de producto"). Wall-clock timeout en tasks async deployado (`BYEBUT_ASYNC_TASK_TIMEOUT_SECS`, default 2h).
- [x] **Migraciones aplicadas a Supabase remoto** (2026-12-08 noche, vía pooler `aws-0-sa-east-1.pooler.supabase.com` con credenciales `.env.local`): `20261208000001` (créditos api_keys + RPC `consume_api_key_credits`) y `20261208000002` (`nft_orders`) — verificadas en DB (columnas, tabla y función existen). OJO: la conexión directa `db.<ref>.supabase.co:5432` falla con "PAM authentication failed" — usar siempre el pooler. Créditos MediaForge y buy NFT vía MP quedan **funcionales end-to-end** (incl. webhook `cnft_` → transferencia de NFT).
- [x] **Capability-loop E2E verificado** (2026-12-08 noche): corrida real top-3 completó en ~36s — scan 6 proposals, agentes despachados al swarm, outcomes honestos (rejected/failed, 0 patches fabricados), score deltas computados, reporte en `reports/strategy/capability-loop-2026-12-08T10-17-51.json`. Fallos residuales conocidos: NERVIO gate en verify, `contract_check` task_type auto_repair, circuit_open tras primer fallo — limitations de agentes, no del loop.
- [x] ~~`docker ps`/CLI cuelga (daemon Docker/WLS wedged)~~ — **resuelto 2026-12-08**: Docker Desktop + `wsl --shutdown` + relaunch; engine 29.8.2 UP, `docker ps` responde, los 16 contenedores corriendo volvieron healthy (restart policies OK). Residual: `supabase_vector_ByeBut_Remix` crash-loop por `DOCKER_HOST=http://host.docker.internal:2375` — **resuelto**: se habilitó "Expose daemon on tcp://localhost:2375 without TLS" en Docker Desktop y vector quedó healthy solo (sin restart manual).
- [x] ~~4 contenedores Exited~~ — **dormant by design, no rotos**: `byebut-postgres` (:5433, solo lo usa el backend containerizado que no corre — la DB real es `supabase_db`), `byebut-prometheus`/`byebut-alertmanager` (overlay `docker-compose.logging.yml` sin consumidores), `supabase_edge_runtime` (el proyecto no tiene `supabase/functions/`). No gastan RAM; `docker compose up`/`supabase start` los levanta si se necesitan.
- [x] **Limpieza Docker (sesión 2026-12-13)**: `byebut-go-backend` (:8081) y `byebut-postgres` (:5433) **parados** (`docker start` si hacen falta — huérfanos/dormant). `byebut-redis` recreado bajo `docker-compose.yml` → bind `127.0.0.1:6379` (antes `0.0.0.0`, creado a mano sin labels), `restart: unless-stopped`, password = `REDIS_PASSWORD` de `.env` (matchea `REDIS_URL`, verificado PONG). `docker-compose.redis.yml` **eliminado** (duplicaba `container_name` sin password). `docker-compose.yml` servicio `backend` repuntado a `server/Dockerfile` (el `Dockerfile.backend` ya no existe) + fix `server/Dockerfile`: `npm ci` completo porque `npm start` usa `tsx` (devDependency) — antes el image de producción arrancaba sin tsx.
- [ ] RAM estructural: 24GB al ~85-95% con stack completo + builds cargo del swarm. Ollama NO es el problema (keep_alive=2m, 240MB idle). Palancas: menos concurrencia swarm, más RAM, o builds en horario valle.
- [ ] Swarm S1 no sirve para patches quirúrgicos — 4/5 misiones fallaron (PatchAgent exige `parameters.file_path`+`edits` o `proposal.files[0]`; UnitTestAgent rechazado por NERVIO gate; circuit breaker se abre en cascada). Usar swarm para diagnóstico; fixes de 1-3 archivos directo. Los `.agents/missions/*.json` de esta sesión quedan como referencia de lo que NO funciona.

### Sesión 2026-12-13 — Math Primitives Engine (spec)

- [x] **`rust-math-engine` fases 0-3 implementadas y deployadas** (sesión 2026-12-13): crate con 13 primitivas (12 + `isotonic` PAVA) y 41 tests; `math_trend` + `math_bayes` votando en el ensemble :8087 (verificado live); `MathPrimitivesAgent` wireado en :8084 (70 agentes, task_types `math_*`, smoke probe `math_npv`); `combination_search` con learner `genetic_ga` opt-in (`BYEBUT_SEARCH_GA=1`) + calibración isotónica en `api/calibration.rs` (`calibrate()` + bloque `isotonic` en snapshot). Spec: `docs/MATH_PRIMITIVES_ENGINE_SPEC.md`. Deploy vía `rebuild-sidecar.mjs` (blue-green).
- [x] ~~**Roadmap del oráculo**~~ — spec: `docs/ORACLE_INTELLIGENCE_SPEC.md`. **COMPLETO (2026-12-13)**: A ✅, B ✅ (B3 multi-horizonte `horizons:[days]` + coherence en `/ensemble/predict`), C ✅ (C1 correlaciones, C2 k-NN, C3 member_votes, C4: 5 oráculos UY vía datosuruguay — bcu_fx/inflation/labor/tpm/gdp; DGI/Agesic/datos.gub.uy/MercadoPago N/A honesto), D ✅ (VOI gate). Residuales opcionales: más oráculos UY si aparecen feeds machine-readable, y que backends ML exploten `horizon_days` (hoy la feature existe pero los backends no la modelan).
- [x] ~~**Viability Oracle**~~ — **IMPLEMENTADO 2026-12-13**: `api/viability_oracle.rs` — universal para cualquier DomainType (assess→ensemble on-demand, predictions manual, outcomes→PredictionExecutionRecord→learning). Proxy Express `/api/v1/viability/*`. Auditoría del ecosistema completo: `docs/ORACLE_ECOSYSTEM_AUDIT_2026-12-13.md`. Fusión decidida: NO fusionar grid (atribución limpia); business vs viability separados.
- [ ] **OutcomeBus / contrato común de outcomes** (detectado 2026-12-13): hay 4 caminos fragmentados al learning engine (business outcomes, viability outcomes, dev-outcome stream, self-play/agent-performance). Unificar contrato o consolidar — candidato a refactor, no implementado.
- [x] **Compass→:8087 sin adapter** (resuelto 2026-12-16): `server/services/compass/predictions.ts::forecastSummaryWithSidecar` ya estaba wired en `engine.ts`, pero pegaba a `/api/v1/unified/predict` (404) y buscaba `confidence`/`predicted_value` top-level. Corregido a `/api/v1/predictions/unified/predict` + mapeo de `predictions[0].confidence_pct`/`priority_score`. Verificado live: `source: 'prediction_sidecar'`, `{ confidence: 0.95, predicted_value: 75 }`. `tsc --noEmit` server limpio.
- [x] **Containment halt global en :8084 — RESUELTO 2026-12-13**: causa raíz = `OutputTransformerAgent` con `write_scope:"llm_generate"` entraba al pool de verifiers del swarm_trainer y recibía `task_type:"verify"` no soportado (116/124 fallos). Fix: `write_scope:"workspace_write"` + params reales en `MAINTENANCE_PROBES`. Reset `by:"human"` (delegado) → `halted:false`. Verificado live: `MathPrimitivesAgent` ejecuta vía `/api/v1/subagents/execute` con AgentCredential VC.
- [x] ~~**Flake EBUSY en `rebuild-sidecar.mjs` (slot green)**~~ — **RESUELTO 2026-12-16**: `pm2 stop` reporta 'stopped' antes de que el proceso libere el exe → `copyFileSync` pegaba EBUSY con el tráfico ya flipeado. Fixes: `waitForPortFree()` (TCP connect hasta que el puerto quede libre, 20s) tras cada `pm2 stop` en `deployToSlot` y en el swap de `blueGreenDeploy`, + `copyWithRetry()` (10 intentos × 1s para EBUSY/EPERM/EACCES) en todos los copies que escriben sobre exes de slots (`slot.exePath`, `greenExe`, swap final, rollbacks). Verificado E2E con rebuild real de `rust-dev-core-gateway` (:4040) — deploy completo OK, health 200.
- [x] ~~**`rebuild-sidecar.mjs` deploya binario STALE en vez de fallar**~~ — **RESUELTO 2026-12-16**: `resolveGreenSource` devolvía el exe existente ante CUALQUIER output con lockErr aunque el build hubiera fallado por errores de compilación reales. Ahora detecta marcadores de error de compilación (`error[E…]`, `could not compile`, `aborting due to`, `error: linking with`, `error: failed to run custom build`) y aborta con error claro en vez de deployar código viejo. Se mantiene el caso legítimo (exe lockeado + build sin cambios + sin errores → redeploy del mismo binario).
- [x] ~~**`rebuild-sidecar.mjs` no encontraba artefactos del monolito rust-sidecar**~~ — **RESUELTO 2026-12-16** (encontrado en vivo al deployar /live): TRES bugs — (a) `sidecarTargetDir` apuntaba a `rust-sidecar/target/` pero el crate es miembro del workspace → cargo escribe en `ROOT/target/` (verificado `cargo metadata`); (b) `findDepsArtifact` solo buscaba `deps/<bin>-*.exe` y los paquetes con build.rs depositan el exe en `build/<pkg>/<metahash>/out/<bin>.exe` (sin hash) → nunca matcheaba, los rebuilds de byebut-sidecar/ws-server abortaban "sin binario deployable" aunque compilaban perfecto; (c) `byebut-sidecar.exe` lo corren DOS pm2 (`byebut-sidecar` + `byebut-sidecar-l1`) → lock permanente, no transitorio. Fixes: targetDir siempre `ROOT/target`, scan de `deps/` + `build/*/out/` con matcher `bin.exe`/`bin-*.exe`, y `installExe()` con rename-aside (Windows permite renombrar exe en ejecución) como fallback del copyWithRetry en el swap y rollbacks. Verificado E2E: `byebut-sidecar`+`rust-ws-server` deployados, `/live` 200 en :8080/:8085. Dato: `pm2 stop byebut-sidecar` también frena `byebut-sidecar-l1` (match por prefijo) → el exe queda libre y l1 vuelve con el binario nuevo.
- [ ] **`byebut-sidecar-watch` auto-dispara rebuilds que compiten por `.local-runtime/cargo-build.lock` con rebuilds manuales** — los locks serializan correctamente (observado en vivo: watch rebuildó game-dev mientras el manual esperaba turno), pero no hay coordinación de prioridad ni dedup (el manual re-deployó lo que watch ya había buildeado). Documentado, no bug.
- [ ] **rustc colgado en release build** (detectado 2026-12-13): un `rustc` quedó 15min sin CPU ni memoria (3.7MB RSS) compilando rust-prediction-sidecar bajo host al 100% — hubo que matarlo. Si se repite, revisar jobserver/parallelismo de cargo en esta máquina.

### Sesión 2026-12-10 — BYEGlyph (credenciales visuales densas)

- [x] Spec `docs/GLYPH_PROTOCOL.md` + servicio `server/services/glyphService.ts` (issue/verify/consume, Ed25519, burn Redis SET NX + fallback memoria, payload store lazy, chain_prev) + rutas `/api/v1/glyphs/*` + tests 9/9 + página pública `/g/[glyph]` + enforcement en `subagents/execute` (`parameters.glyph` = delegación single-use scope `subagents:execute`) + registro IP #29 (`IP_REGISTRATION_GLYPH_DENSE_VISUAL_CREDENTIAL_2026-12-10.md`, 5 claims).
- [x] **Glifos de delegación reales** — `GLYPH_AUTO_ISSUE` (default on): `POST /subagents/execute` auto-emite glyph `delegation` single-use por ejecución, lo quema y devuelve `delegation_glyph_id`. `avatarCode /auto-execute` (bypass directo al sidecar) emite+consume local y expone `delegation_glyph_id`. Kill-switch: `GLYPH_AUTO_ISSUE=off`.
- [x] **`GLYPH_TRUSTED_PUBKEYS`** — `verifyGlyph` acepta glifos de terceros vía JSON `{"<nodeId>":"<publicKeyPem>"}` (patrón `THREAT_MESH_PUBKEYS`).
- [x] **Rotación por endpoint** — `GET /api/v1/glyphs/rotating/current?scope=&window=&kind=` emite el glifo de la ventana vigente con cadena `cp` al head previo del scope.
- [x] **QR rendering del glyph** — `qrcode` en deps; panel emite QR dataURL del string `BYG1.…`.
- [x] **Panel admin de emisión** — `/admin/internal/glyphs` (emisión manual + rotatoria con QR, copiar string, link a `/g/…`).
- [x] **`GLYPH_MONETIZATION_ANALYSIS.md`** — 3 vías analizadas (SaaS verificación B2B recomendada / licencia IP / take rate agéntico), comparables de mercado y kill criteria. Decisión de pricing = sesión con usuario.
- [ ] **Decisión IP**: patente de utilidad vs defensive publication — doc IP #29 dejó la pregunta explícita; la spec pública ya está en `docs/GLYPH_PROTOCOL.md`.
- [ ] **Infra: Redis :6379 acepta TCP pero resetea comandos** (sesión 2026-12-10 E2E) — `byebut-redis` sin `restart:` policy en `docker-compose.yml` (ya corregido) + Docker daemon wedged (`docker ps` vacío, compose cuelga). Todo lo Redis-dependiente (burn glyph, threatMesh dedup, rate-limit) está en modo degradado hasta reiniciar Docker Desktop + `docker compose up -d`. ✅ `session:check` ya no da falso positivo: `redisPing` habla RESP PING real (cualquier reply = vivo; timeout/close = caído) — sesión 2026-12-10 tarde. Análisis completo: `docs/GLYPH_E2E_ANALYSIS_2026-12-10.md` §2.1.
- [x] **Migración Supabase aplicada** (sesión 2026-12-10 tarde): `audit_log.additional_metadata` faltaba en remoto porque `audit_log` preexistía al `CREATE TABLE IF NOT EXISTS` de `20261124000000`. Nueva migración `20261210130000_audit_log_additional_metadata.sql` aplicada vía pg pooler + registrada en `schema_migrations`; verificado PostgREST 200.
- [x] **Semántica `usable` en verifyGlyph** (sesión 2026-12-10 tarde, PatchAgent chain aprobada): `VerifyResult` ahora expone `valid` (firma+claims+ventana, ignora consumo), `usable` (válido y no quemado) y `consumed`. Gates migrados a `usable`: `consumeGlyph`, `POST /payload`, delegación en `subagents/execute` (seguridad preservada). `eventType` de auditoría → `glyph_consumed` (nuevo en `AuditEventType`). `/g/[glyph]` muestra "Credencial ya utilizada" (ámbar) para glyph consumido. 30/30 tests + tsc server/landing limpios + smoke E2E `valid:true, usable:false, consumed:true`.
- [ ] **Smoke autenticado** de `/execute` con JWT real (lógica cubierta por tests; falta corrida viva — requiere JWT admin de usuario real, no hay credencial de prueba en repo).

### Brecha empaquetado Antigravity — CERRADA (sesión 2026-12-04)

Análisis determinista (`reports/antigravity-determinist-analysis-2026-12-04.md`,
`reports/p1-p2-delegation-results-2026-12-04.md`) → los 6 pendientes resueltos:

- [x] **ByeBut Pack** — `config/packs/byebut-core/pack.json` + gestor
      `scripts/packs/pack.mjs` (validate/install/list/info) + registry
      `.agents/packs/installed.json`. byebut-core@1.0.0 instalado.
- [x] **CLI headless `byebut`** — `scripts/byebut.mjs` (`npm run byebut`):
      agents/contracts/health/execute/mission/workflow/pipeline/pack/-p.
      VC enforce verificado E2E.
- [x] **Automations jitter** — ya existía: `src/jitter.rs` JitteredInterval
  - `BYEBUT_SCHEDULER_JITTER_PCT` en todos los schedulers.
- [x] **Artifacts** — schema `result.artifacts[]` en AGENT_CONTRACTS.md;
      outputs actualizados (PatchAgent, PlanningAgent, BrowserAgent).
- [x] **BrowserAgent** — `subagents/browser_agent.rs` + `scripts/browser-agent.mjs`
      (Playwright real): navigate/screenshot/console/eval/click/type/hover.
      53 agentes, smoke probe, screenshot E2E verificado.
- [x] **ACP MVP** — `POST /api/v1/acp` JSON-RPC 2.0 (initialize, session/*,
      session/prompt→orquestador). Verificado E2E.
- [x] **Workflow engine** — `POST /api/v1/subagents/workflow` (phases/steps
      → PipelineStepRequest). Smoke E2E OK.
- [x] **Policy engine MVP** — `agent_vc.rs` evaluate_policy Deny>Ask>Allow
  - `config/policy_lists.json` (audit mode, no bloquea aún).

**Follow-ups que quedan (no bloqueantes):**

- [x] ~~Firmar packs con AgentCredential real~~ — **RESUELTO 2026-12-08**: `POST :8080/api/vc/agents/issue` (X-Sidecar-Key) emitió AgentCredential real para `pack-byebut-core` (`urn:uuid:92d00be3-...`, DID `did:web:byebut.com:agents:pack-byebut-core`, scopes `subagents:execute`+`subagents:read`, expira 2027-12-08). `config/packs/byebut-core/pack.json` → `signature.status:"signed"` con vc_id/agent_did/scopes/issued_at/expires_at/verify; `pack.mjs install` refrescó `installed.json` (firma:signed). VC verificada retrievable vía `GET /api/vc/{vc_id}`. OJO: `ensure:true` reusa credencial vigente — reemitir si cambian scopes.
- [x] ~~**Marketplace UI para packs**~~ — **HECHO 2026-12-10 (scope: browse/read-only)**: `GET /api/v1/admin/packs` (`server/routes/admin/packs.ts`, requireAuth+requireAdmin) escanea `config/packs/*/pack.json` + `.agents/packs/installed.json` (firma AgentCredential, componentes, endpoints, huérfanos) + página `/admin/internal/packs` (cards con badges Instalado/Firmado, detalle expandible, entrada en InternalNav). Install/validate sigue siendo CLI (`byebut pack`). **Pendiente menor**: billing/checkout de packs pagos (no hay packs de pago aún — no aplica hasta que exista monetización).
- [x] ~~Policy engine enforce mode (hoy audit: log warn en DENY, no bloquea)~~ — **STALE + CERRADO 2026-12-08**: la config ya corría en `strict` (bloqueos reales 403 en logs desde 2026-12-04) y el gate AgentCredential estaba en `enforce` (sin VC → 401, verificado en vivo). Lo que faltaba era la allowlist: `file_scope.allowed` no cubría los crates del workspace (escapes ad hoc como `rust-sidecar-core/src/metrics_engine.rs`) y bloqueaba parches legítimos (19 bloqueos Dec 4-8). **Fix (commit 80d28c94 + tests en 74a850d9)**: allowlist sistemática (`rust-*/**/*.rs`, `rust-*/src/*`, `rust-*/tests/**`, `scripts/**`, `packages/**/*.ts`, `supabase/functions/**/*.ts`), quitado `config/**/*.json` (el policy engine no se auto-modifica; solo `config/packs/**`), `.env`/secrets/`supabase/migrations/**` siguen DENIED (schema requiere humano). Test nuevo `configured_file_scope_covers_workspace_crates_and_protects_invariants` (8/8 agent_vc). Verificado E2E en :8084: `.env`→403, `supabase/migrations/*.sql`→403, `rust-sidecar-core/src/...rs`→202 con VC emitida en :8080.
- [x] ~~ACP: `session/load`, `session/update`, `fs/read_text_file`,
      `fs/write_text_file`~~ — **IMPLEMENTADO 2026-12-08**: session/load
      replaya `session/update` notifications del historial en memoria;
      session/update (notification→202) puebla ese historial; fs/* con
      guard de workspace (canonicalize + strip `\\?\` + case-insensitive,
      root también canonicalizado por junctions). Verificado E2E:
      read line/limit, write+read-back, `../` escape → -32602.
- [ ] ACP restante: MCP server hosting (stdio/SSE bridge) +
      `session/request_permission`, `terminal/*` methods del spec.
- [x] ~~BrowserAgent: sesión persistente entre prompts~~ — **IMPLEMENTADO 2026-12-08**: `scripts/browser-agent.mjs --serve` mantiene UN Chromium+página vivos, JSON-lines por stdin/stdout (actions navigate|screenshot|console|eval|click|type|text|hover|audit|snapshot|shutdown; `url` opcional tras la primera navegación, `new_context:true` para login/logout). `browser_agent.rs`: `BROWSER_SESSION` Mutex global con driver persistente, idle-reap 15min, fallback automático a one-shot si la sesión cae, `session:false` para forzar one-shot, campo `session:"persistent"|"one-shot"` en la respuesta. Verificado E2E: navigate 1.8s → eval sin url **14ms** con `value:"hola"` (página reutilizada). Residual: una sola página por sidecar (no parallel tabs — sigue pendiente si se necesita).
- [ ] CLI `byebut`: binario standalone (hoy script node), `pack install`
      desde registry remoto, output `--json` machine-readable flag.

### Del predictor / feedback (sesión 2026-12-01)

- [x] `unified_engine.rs::execute_prediction` — **RESUELTO 2026-12-01**: era dead code (0 callers) que simulaba `actual` (`*0.9`/`*0.95`). Eliminados método + campo `execution_history` del engine. `cargo check` limpio, 250/250 tests, release rebuild deployado.
- [x] Dominios hambrientos de datos para autopilot — **RESUELTO 2026-12-03**: causa raíz = `task_type` llegaba como texto libre del caller y fragmentaba `domain_metrics` en 221 dominios de 1 sample. `feedback_domain()` en `subagents/mod.rs` normaliza: task_type canónico (≤4 palabras) se conserva, texto libre bucketa por agente → el dominio por-agente acumula señal real. Deployado :8084 (`3ad20d6e`).
- [x] Accuracy crítica Chronos 3.9% / DuoOrchestrator 5.5% / CodeGeneration 24.2% — **RESUELTO 2026-12-03**: Chronos era bug del caller del self-play probe (params `{}` → `auto_workspace:true`, `d47e54a9`). Los fails de Duo/CodeGen eran violaciones de contrato del caller — **caller_error classification** (`983442cb`): `is_caller_error()` en :8084 clasifica por patrones de agent_audit y viaja como `failure_kind`; :8087 excluye `caller_errors` del posterior Beta-Bernoulli y los reporta aparte.
- [~] WiringAuditAgent accuracy ~81% (agent_perf.jsonl n=2484, 466 fails): **diagnóstico 2026-12-03** — fails = HTTP al Express :3102 (`error sending request` = server caído/restart) + `audit exit null` (spawn de audit-wiring.mjs supera timeout 120s de wiringAuditShared). Auth dual ya fixeada. **Fix aplicado**: stale-while-revalidate en `wiringAuditShared.ts` (sirve cache vencido si el rerun falla) + reset de `running` en spawn error. Residual:Express caído sigue contando fail — evaluar retry del agente o excluir infra-errors de accuracy.
- [~] UnitTestAgent ~89% y WebSearchAgent ~91% accuracy — **diagnóstico 2026-12-03** (agent_perf.jsonl): UnitTest fails = timeouts a ~600s (wall-budget del orquestador; callers sin `test_target`/`ecosystem` corren suite completa — `cargo test` del crate supera 10min). **Actualización 2026-12-06**: UnitTestAgent ahora acota automáticamente al crate/lib y deriva filtro de módulo desde el target; su ejecución bloqueante sale del runtime Tokio y el presupuesto depende del tamaño del crate. WarningCleanerAgent acota clippy a un crate pequeño, agrega timeout y omite el monolito/crates grandes. Validación Rust focalizada pasó: testing 7/7 y WarningCleanerAgent 2/2; pruebas de contratos 19/19 ejecutaron localmente los probes de AssetDiscoveryAgent y RevenueValidatorAgent. Falta confirmar estadísticas en el runtime y revisar accuracy/timeouts reales. WebSearch fails = timeouts 25s-300s (providers lentos).
- [x] ~~`gemini-embedding-001` remoto roto hasta reset de cuota Google~~ — **VERIFICADO RECUPERADO 2026-12-08**: `POST generativelanguage.googleapis.com/v1beta/openai/embeddings` con `GEMINI_API_KEY` del `.env` → 200 con embedding real (no más quota error). El modelo sigue en la lista `remote.rs` providers gemini — no había nada que re-habilitar, la cuota volvió sola. OJO: el path es `rust-llm-sidecar/src/remote.rs` (no `src/llm/remote.rs` como decía el item).

### Research service — resiliencia de providers (post-rollback 2026-12-02)

Contexto: se revirtió el feature `http_status`/logging estructurado de `web_research.rs` (ProviderHealth.http_status, ProviderOutcome::Failed{http_status}, parse_http_status, failure_kind en logs, test nuevo, nota en RESEARCH_API.md y record en research_learnings.jsonl). Motivo: observabilidad parcial sin atacar la causa — los 403/429 upstream siguen sin Retry-After ni correlación. **OJO**: el binario :8087 en pm2 sigue corriendo la build con el feature hasta el próximo rebuild/restart.

- [x] ~~Revisar docs de cada provider~~ / ~~ correlación + ráfagas ~~ — **PARCIAL 2026-12-03**: `web_research.rs` ahora tiene Semaphore(6) en run_provider, X-Correlation-ID por query (task_local → header en fetch_json/fetch_text) y Retry-After parseado en errores HTTP ("HTTP 429 retry_after=Ns"). `service_bridge.rs` y `api/oracles/mod.rs` también: semaphore + retry con backoff + Retry-After + correlation id. Residual: flujo async de `/research/query` mode llm (sigue síncrono dentro del deadline 90s).
- [x] Flujo asíncrono LLM de `/research/query` — **RESUELTO 2026-12-04 (`d4219ead`)**: `mode:"llm"` ahora responde HTTP 202 con `job_id` y `poll_url`, persiste estado en `data/research_jobs.jsonl` y ejecuta en background (`tokio::spawn` 300s timeout); polling vía `GET /api/v1/predictions/research/jobs/{job_id}`. Documentado en `docs/RESEARCH_API.md`.
- [x] Coordinación de builds Cargo entre sidecars — **RESUELTO 2026-12-04 (`8af21c25`)**: `scripts/setup/rebuild-sidecar.mjs <nombre...>` con file lock `.local-runtime/cargo-build.lock` + `pm2 stop` → `cargo build` → `pm2 restart` → health-check `/health`.

### Huérfanos rust-sidecar (triage 2026-12-01)

- [x] `alerting_engine` → wired en `meta_learning_engine.rs` (deployado :8080).
- [x] `redis_cache_service` → **RESUELTO 2026-12-01**: archivado en `_attic/rust-sidecar-redis_cache_service.rs` + mod decl removido (era redundante: web_search_client ya cachea en SQLite). `cargo check` rust-sidecar limpio.
- [x] `webhook_system` — **VERIFICADO 2026-12-04 (ya wired en Wave-2)**: `WebhookManager` instanciado en `rust-sidecar/src/main.rs:1785`, adjuntado a `learning_engine` (`meta_learning_engine.rs:217-231` despacha `WebhookEvent::SecurityAlert` desde `AlertingEngine`), y endpoints de registro en `agent_learning.rs:259`.
- [x] `task_health_monitor` — **VERIFICADO 2026-12-04 (ya wired en Wave-2)**: `TaskHealthMonitor::new(30, 300)` en `rust-sidecar/src/main.rs:1774-1777`, pasado a `init_global_learning_queue` para observar heartbeat/timeout de batches.
- [x] `learning_queue` — **VERIFICADO 2026-12-04 (ya wired en Wave-2)**: `init_global_learning_queue` en `rust-sidecar/src/main.rs:1778-1784`; productor `POST /api/v1/learning/metrics` encola `LearningRequest`s, consumidor `BatchProcessor` los envía a `/agent/learn`.
- [x] ~~Resto sin evaluar~~ — **RESUELTO 2026-12-03**: los 8 módulos (`hybrid_knowledge_storage`, `event_sourcing`, `model_persistence`, `security_middleware`, `test_generator`, `activation_report_generator`, `agent_prompt_generator`, `modality_ml_model`) no tienen consumidor runtime → archivados en `rust-sidecar/src/_attic/` (gitignored + historial). `security_middleware` duplicaba actix-governor; `activation_report_generator` ya estaba disabled por type errors. `common/{fsm,dep_graph,plugin_lifecycle,dirty_graph,lifecycle}` quedan como superficie pub de librería en rust-shared-modules (no son huérfanos de binario).

### De STATE.md (consolidado 2026-12-01, deduplicado)

- [x] ~~`battery/export/sft?format=chatml` 144MB/150s~~ — **YA ESTABA RESUELTO**: el handler ya streamea vía mpsc+`streaming()` (`domain_predictors.rs:2174-2212`, desde 2026-11-28). Residual: el scan JSONL CPU-bound tarda ~150s — mitigable con `limit`/paginación o migrar a SQLite FTS5 (ya existe backend). Prioridad baja.
- [x] ~~`load_persisted` replay ~22K records síncrono en OnceLock~~ — **RESUELTO 2026-12-02**: `main.rs` ahora hace `spawn_blocking` de `learning_engine_shared()` durante el boot — el replay de ~30K records ya no bloquea el primer request async. `learning_engine_shared` pasó a `pub` (lib/bin son crates separados). `cargo check` limpio.
- [x] ~~`speech`/`gif`/`ai` consumen cómputo sidecar con solo rate limit~~ — **RESUELTO 2026-12-02**: `requireAuth` en POST `/speech/transcribe`, `/speech/synthesize`, `/gif/generate-from-video`, `/gif/generate-from-frames` (consumidores verificados: solo internos — IDE VoiceRecorder, agent-test; `/speech/voices` GET catálogo queda público). `/ai` ya tenía `requireAdmin`, `/ai-ml` ya tenía `requireAuth`. tsc limpio.
- [x] ~~`/tech-radar/signals` y `/crypto/*` públicos antes de requireAuth~~ — **VERIFICADO 2026-12-03**: el orden es intencional (landing anónima necesita metrics/health; el proxy inyecta `x-sidecar-key` server-side sin exponerlo). `/landing/metrics` y `/crypto/health` son GETs de solo lectura.
- [x] ~~Errores 4xx devuelven `error.message` crudo~~ — **VERIFICADO 2026-12-03**: `formatError` solo expone `error.message` de `AppError` (mensajes client-safe por diseño); errores no-AppError siempre caen a 500 y en producción se sanitizan (`errorHandler.ts:173-176`). Los 4xx de rutas admin ya usan `{success:false,error}` consistente.
- [x] ~~Fallbacks `localhost:3102`/`localhost:8087` en client bundle~~ — **VERIFICADO 2026-12-08, dev-only by design**: `FactCheckLanding.tsx` defaultea a `:8087` porque el check endpoint es B2B directo al sidecar (Express NO proxea `POST /api/v1/factcheck`, solo `/billing/*` con auth); en prod se setea `NEXT_PUBLIC_FACTCHECK_URL` + `NEXT_PUBLIC_FACTCHECK_API_KEY`. `proxy.ts` y `blog/recommendations` son server-side. Sin acción.
- [x] ~~Rewrites Next→sidecars bypasean Express~~ — **RESUELTO 2026-12-08**: eliminados los rewrites directos `/api/v1/{analyze,co2,zkp,udlp,presentation,crypto,blind-relay}` de `next.config.mjs` (incl. duplicados co2/blind-relay). analyze/co2/zkp ahora caen al catch-all → Express, que aplica su auth (`analyze.ts` requireAdmin en prod, `co2.ts`/`zkp.ts` públicos con rate-limit — decisión existente). udlp/presentation/crypto/blind-relay no tenían callers ni equivalente Express: si se necesitan, re-exponer como proxy Express autenticado. `/api/llm/*`→:8092 se mantiene (auth propia por API key de usuario). Además `zkp.ts` ahora envía `x-sidecar-key` a :8091 (antes no lo mandaba → 401 si la key está seteada). Contract test `localRust.contract.test.ts` actualizado (5/5 verdes).
- [x] ~~`speech`/`gif`/`ai` consumen cómputo sidecar con solo rate limit~~ — **RESUELTO 2026-12-02**: `requireAuth` en POST `/speech/transcribe`, `/speech/synthesize`, `/gif/generate-from-video`, `/gif/generate-from-frames` (consumidores verificados: solo internos — IDE VoiceRecorder, agent-test; `/speech/voices` GET catálogo queda público). `/ai` ya tenía `requireAdmin`, `/ai-ml` ya tenía `requireAuth`. tsc limpio.
- [x] ~~Specs e2e fallando contra landing viva~~ — **RESUELTO 2026-12-08**: `payments.spec.ts` reescrito + 3 tests pricing→signup, 8/8 verdes (ver entrada en sesión 2026-12-08 arriba).
- [x] `family-integrity.test.ts` `vi.mock` duplicado — **RESUELTO (ya estaba)**: verificado 2026-12-01, un solo `vi.mock`, vitest 5/5.
- [x] ~~`media_data` bytes → `storage_url` real en image-generation~~ — **RESUELTO 2026-12-08**: `POST /api/v1/video/image/generate` persiste con `storage_url` real; si R2 está configurado sube a `generated-images/{user}/{uuid}.png` y devuelve URL pública `pub-*.r2.dev` (verificado E2E: GET 200 image/png 872KB). Fallback local `GET /api/v1/video/image/file/:name` cuando R2 no está. OJO: el provider `pollinations` remoto da HTTP 402 → el que funciona es el soberano procedural de `:8083` (`provider: "sovereign-local"`).
- [x] ~~Proxy video `/api/v1/video/generate`~~ — **RESUELTO 2026-12-08**: `server/routes/video.ts` ya consume el contrato real del sidecar (bytes MP4 + headers X-*), sube a R2 (`generated-videos/`) y devuelve 201 con `video_url`. Verificado E2E: MP4 685KB → R2 → GET 200 `video/mp4`. `video-studio/page.tsx` ahora renderiza `<video controls>` con `video_url`/`storage_url` (antes solo mostraba `job_id` que ya no existe) y el fallback de apiUrl se corrigió `localhost:3102`→`localhost:3102`.
- [x] ~~Cron jobs `dataExports`/`geoRouting`/`verification` sin scheduler~~ — **RESUELTO (ya estaba)**: `startVerificationCleanupCron`/`startDataExportsCleanupCron`/`startGeoRoutingCron` wired en `server/index.ts:807-830`.
- [x] ~~Doble mount `/esg-onchain` frágil~~ — **VERIFICADO intencional**: mount específico (proxy rust-sidecar) primero + wildcard fallback después; orden documentado en `loader.ts:555-560`.
- [x] ~~`installer/build_*/main.py` divergentes~~ — **RESUELTO (stale)**: no existe `installer/` en el repo.
- [x] ~~`e2e.yml` frontend step pendiente~~ — **RESUELTO (ya estaba)**: `.github/workflows/e2e.yml` instala landing-next deps + playwright webServer.
- [x] ~~OAuth endpoints muertos `/api/auth/oauth/:provider`~~ — **RESUELTO (ya estaba)**: eliminados; comentario en `auth.ts:599-602` documenta que frontend usa Supabase PKCE.
- [x] ~~`byebut_session` cookie sin refresh~~ — **RESUELTO 2026-12-02**: `api-auth.ts` ahora prueba tokens candidatos en orden (Bearer → byebut_session → sb-*-auth-token auto-refrescado) y usa el primero válido — sesión Supabase viva ya no cae en 401 cuando el access token de la cookie httpOnly expiró.
- [x] ~~`wiring-contract/baseline.json` NO actualizado~~ — **MEDICIÓN ARREGLADA 2026-12-02**: el detector `audit-wiring.mjs` tenía 3 bugs de falso positivo — no contaba `authenticatedFetch`/`request` (~250 calls invisibles), no parseaba sub-routers anidados (`dashboard/index.ts`→`/carbon`,`/config`), y `pathMatches` no entendía wildcard `router.all('/*')` multi-segmento. Post-fix: `frontend_calls_missing_backend` 4→**0**, uncalled 3073→**1634** (-309 vs baseline — la deuda real BAJÓ). Gate aún FAIL por `rust_orphans` +447 (ruidoso), `env_vars` +14, `dead_files` +8. Decisión `--update` ahora es defendible pero queda del usuario.
- [ ] DirtyGraph consumer y CodeArtifact apply-consumer sin wiring — **veredicto 2026-12-03**: no existe servicio DirtyGraph ni apply-consumer en server/ ni sidecars; la propuesta del swarm era stub especulativo (no aplicar). Necesita diseño real si se quiere (candidato: invalidación de métricas experiment_assignments).
- [x] ~~`common/retry.rs` RetryBudget sin wiring~~ — **VERIFICADO 2026-12-03**: el RetryBudget real vive en `rust-autonomous-sidecar/src/retry.rs` (no en common/) y está wired — `subagents/middleware.rs` lo usa en la retry layer con check de saturación ("retry_budget saturated — no se reintenta").
- [x] ~~`common/{fsm,dep_graph,plugin_lifecycle}.rs` wiring pendiente~~ — **VERIFICADO 2026-12-03**: `fsm.rs` y `lifecycle.rs` están wired vía `SpecMachine` — :8084 `main.rs` conduce FSM `agent` por cada task async (traces a `agent_fsm_traces.jsonl`, `BYEBUT_AGENT_FSM=off` kill switch) y `mission_deducer.rs` usa spec `mission`. `dep_graph.rs` lo usa `plugin_lifecycle::boot_order` internamente. `plugin_lifecycle` queda como superficie pub de librería (no hay registry de plugins que lo consuma — wirearlo ceremonial sería anti-patrón).
- [ ] `common/dirty_graph.rs` wiring pendiente (necesita ≥2 niveles de derivación cacheada) — **análisis 2026-12-04**: candidato natural = `rust-prediction-sidecar` (`PredictionExecutionRecord` append → nivel 1: `domain_metrics(domain)` + `ensemble_weights(domain)` → nivel 2: cache por dominio de `combination_search` / `autopilot` eligibility). Hoy `domain_metrics` se actualiza incrementalmente in-place y `combination_search`/`autopilot` computan on-demand sin cache nivel 2, por lo que no se wirea ceremonialmente; queda listo el diseño para cuando se agregue ese cache.
- [x] ~~`common/lifecycle.rs` agent task lifecycle en execute path~~ — **YA ESTABA WIRED**: `SpecMachine::canonical("agent")` en :8084 `main.rs` (agent_fsm_start/finish en submit_tracked_task/submit_async_task).
- [x] ~~`canonical snapshot/delta` (:8087) sin consumidor pull-side~~ — **RESUELTO/ANALIZADO 2026-12-08**: el consumer pull-side EXISTE (`scripts/canonical-sync/pull.mjs` + scheduler PM2 `canonical-sync` */15min, mirror `.agents/data/canonical_mirror` 40/40 synced). La "invalidación de caché :8087" pendiente de identificar resulta **no existir**: :8087 solo SIRVE el root canónico (no consume el dataset); el consumidor runtime es :8084, que ya se auto-refresca en caliente (`spawn_dataset_refresher` — fingerprint del corpus, `DATASET_REFRESH_SECS` default 600s → `reload_canonical_dataset` con rebuild incremental FTS). Verificado EN VIVO: logs de :8084 con `Canonical dataset auto-reloaded` (203294→203716 ejemplos en el día, cuenta creciente) y `/health` dataset_examples=203775. El mirror queda como mecanismo multi-deployment (en single-machine es tautológico e inofensivo).
- [~] Pre-warm predictivo de sidecars por patrones de uso — implementación en
  `rust-autonomous-sidecar/src/power.rs` (2026-12-06); pendiente `cargo
check/test`, despliegue y medición de latencia contra un endpoint costoso
  real. No afirmar mejora de latencia hasta tener medición.
- [x] ~~OAuth endpoints muertos en `server/routes/auth.ts`~~ — **DUPLICADO stale, ya resuelto**: los handlers `GET /oauth/:provider` y `/oauth/callback` fueron eliminados; queda solo la nota en `auth.ts:599-602`. Frontend usa Supabase PKCE + `/api/auth/oauth/complete` (Next route).
- [x] ~~`byebut_session` cookie sin refresh automático~~ — **DUPLICADO stale, ya resuelto 2026-12-02**: `api-auth.ts` prueba tokens candidatos en orden (Bearer → byebut_session → sb-*-auth-token auto-refrescado); ver entrada resuelta arriba en esta misma sección.
- [x] ~~`marketplace-client.ts` NFT~~ — **VERIFICADO 2026-12-03**: shape `nfts` correcto (`fetchMarketplaceListings` mapea `data.nfts`, no `listings`); `/api/v1/marketplace/equip` existe en backend y lo usa `CollectionGrid.tsx` (acepta PK `id` o token `nft_id`); sin fallback demo en components/pages del marketplace NFT. Split-brain carbon↔NFT queda como decisión de producto (ver 🧭 abajo).
- [ ] Trial auto-charge sin implementar (no hay cardToken persistido — evaluar si vale).
- [ ] Recovery flow NO probado E2E con email real.
- [x] ~~`/dashboard/casino` sigue 503 honesto~~ — **DUPLICADO stale**: hoy responde 307→auth (correcto); el 503 original no reproducible (ver entrada sesión 2026-12-08).
- [x] ~~Claim de referrals desde `authentication-form` sin Bearer~~ — **RESUELTO (ya estaba)**: `claimReferral` usa `authenticatedFetch` (Bearer + cookies), el form lo await-ea antes de navegar (`authentication-form.tsx:203`), y `app/api/referrals/route.ts` POST acepta Bearer o `byebut_session` cookie y valida con `auth.getUser()` (401 sin sesión). Residual honesto: si el alta requiere confirmación de email, el claim pega 401 (no hay sesión aún) → muestra `referralClaimFailed`; el usuario puede reintentar desde `/dashboard/referrals` una vez confirmado.
- [x] ~~`POST /mission/{name}` sin body → content-length:0~~ — **VERIFICADO 2026-12-03, no reproducible**: `:8084` acepta body vacío y `{}` indistinto (`Option<Json<MissionHttpRequest>>` + defaults → 200 con MISSION_NOT_FOUND esperado). Express proxy (`autonomous-rust.ts:107`) manda `req.body` si existe o nada — ambos caminos sanos. Compass `trigger_mission` siempre manda `{}`. Probable causa original: sidecar caído (502) o misión inexistente (MISSION_NOT_FOUND), no el content-length.
- [x] ~~Batch 2 deprecated scoping~~ — **EJECUTADO 2026-12-08** (subagente): `rule_engine` tenía 0 consumidores reales → archivado a `_attic/` + `pub mod` removido. Los otros 5 NO estaban deprecated realmente: `wellness_engine` es el reemplazo consolidado (12 consumidores vivos: curfew/habits/heartbeat), `system_bridge`/`data_loss_prevention`/`chat_interface`/`knowledge_synthesizer` tienen `#![allow(deprecated)]` por APIs internas, no por estar deprecados — todos con consumidores vivos, quedan in-place. `cargo check` rust-sidecar limpio (0 errores).
- [x] ~~Pricing MediaForge fallback técnico~~ — **IMPLEMENTADO 2026-12-08** (paso 4 de la decisión pricing): `/api/v1/mediaforge/generate` ahora persiste el media del sidecar (bytes base64 efímeros) a **R2** (`mediaforge/{uuid}.{ext}`, `storage:'r2'`, `storage_url` pública HTTPS) con fallback a **disco local** `.local-runtime/generated-mediaforge/` servido por nuevo `GET /api/v1/mediaforge/file/:name` (bajo `requireApiKey`, regex anti-traversal, mime por extensión) → `storage:'local'`; si ambas fallan queda `storage:'inline_base64'` + `storage_url:null` (honesto). `media_data` inline se mantiene por compatibilidad. Tests: 13/13 (nuevos: path R2 con uploadFile mockeado, serving /file/:name con buffer parse, fix mock faltante `consumeMediaforgeCredits`). Queda pendiente solo la decisión de precios/tier.
- [ ] Storage/CDN para assets generados (parcial: MediaForge ya persiste R2/local; falta CDN custom domain `R2_PUBLIC_BASE_URL` + storage para otros generadores).
- [x] Errores TS `mediaGenerate.ts` redeclare SIDECAR_URL — **RESUELTO (ya estaba)**: `tsc --noEmit` server limpio 2026-12-01.
- [x] ~~Suite server: 7 fails~~ — **RESUELTO 2026-12-01**: suite completa `npm test` → **1720 pass / 0 fail** (26 skipped). Fixes: `landingIntelligence.test.ts` (mock `requireAdmin` passthrough — el gate admin se testea aparte), `mercadoPago.preapprovalMatch.test.ts` (`FORCE_SIMULATION_MODE=true` agregado a `server/.env.test` — el setup carga ese archivo, no el root `.env.test`). `tasacion`/`childDevices.heartbeat`/`oauth-complete-mfa` ya no fallan (flaky o renombrados — el archivo oauth-complete-mfa no existe en disco/git y la suite da 0 fails).
- [x] ~~Migración `20261130000001_billing_ledger_rls_modernize.sql` NO aplicada~~ — **VERIFICADO APLICADA 2026-12-08** (vía pooler `aws-0-sa-east-1.pooler.supabase.com`): está en `schema_migrations` y `is_admin()` en prod ya devuelve la def nueva (`app_metadata.role IN admin/super_admin/owner`, SECURITY INVOKER). El pendiente era stale.
- [x] ~~`auth.role()` deprecado~~ — **EVALUADO 2026-12-10: NO migrar repo-wide.** Las ~480 ocurrencias viven solo en `supabase/migrations/*` ya aplicadas (+`.temp/pgdelta`, docs de node_modules) — reescribir migraciones aplicadas es incorrecto (son historia inmutable y RLS ya corre con el patrón viejo sin problema; es deprecación, no bug). Regla hacia adelante: **toda migración NUEVA usa `auth.jwt() ->> 'role'`** (o `(select auth.jwt() ->> 'role')` en policies). `billing_ledger` ya está modernizado. Sin acción pendiente — queda como convención, no como deuda.
- [x] ~~Pendiente Fase 2 IDE: pestaña Código (Monaco + `/api/ide/file`), SSE live, pipeline builder~~ — **RESUELTO 2026-12-08**: Monaco ya estaba (`@monaco-editor/react` + tema premium en IDEDashboard); pipeline builder ya existía (`WorkflowBuilderPanel` → `POST /api/v1/subagents/workflow`, montado en tab `workflows` junto a `WorkflowExecutionPanel`); **SSE live implementado**: `POST /api/agent/shell/stream` en rust-sidecar (`shell_stream_handler`, misma validación allowlist que `/shell/execute`, emite `event: output` por línea + `event: done` con exit_code/timeout), proxy passthrough `rustBridge.proxyAgentStream` (axios `responseType:'stream'`) → `POST /api/agent/shell/stream` en Express, y `runShellCommandStream` en IDEDashboard con parseo SSE + fallback a `/shell/execute`. Verificado E2E: `node --version` → output + done en ~200ms.
- [x] ~~`BYEBUT_AGENT_*` envs para manifest de update del instalador~~ — **RESUELTO 2026-12-08**: las 6 vars que faltaban en `.env.example` (DOWNLOAD_URL, RELEASE_DATE, SIZE_BYTES, CHECKSUM_SHA256, SIGNATURE, CHANGELOG) declaradas junto a LATEST_VERSION/UPDATE_MANDATORY con comentario de uso. Nombres verificados contra `server/routes/deviceAgent.ts:157-175` y `onboarding.ts:280`. Ya estaban en `envs/envs.json`; el "missing_declared" de envmesh es esperado (opcionales, solo se setean al publicar release).
- [x] ~~Warnings Cargo game-dev~~ — **RESUELTO 2026-12-04**: 11→1 warnings. `win_chance_centipct` ahora viaja en `DiceRound.win_chance_centipct` (probabilidad de ganar expuesta al cliente); `GET /learning/suggestions` nuevo (suggest_optimizations por dominio); `GET /services/status` nuevo (health_check de los 3 sidecars del ServiceBridge, fail-soft por servicio); removidos `ensure_dir`, `execution_time_ms` ×2, `MediaSidecarError`, `register_service` muertos; `HealthStatus.service` ahora `#[serde(default)]` (:8080 no lo emite). 143/143 tests. Residual: `spin_with_feature_buy` (feature buy de slots sin endpoint — decisión de producto si se expone).
- [ ] `predictions` dashboard útil con ≥5 sweeps de historia (autopilot data accumulation).
- [ ] `act` mode y métricas de uso por dominio del Compass (roadmap).
- [ ] Search formal USPTO/EPO/WIPO → mover a 👤/🧭 (ver abajo).

### Auditoría sitio público byebut.com (externa, 2026-12-03)

Cruce completo en `docs/audits/site-audit-byebut.com-2026-12-03.md`. La mayoría de hallazgos críticos ya estaban resueltos en repo (header unificado, métricas honestas, `/families` [DEMO]); el deploy auditado está atrasado.

- [x] ~~CTA "Suscribirse con $BYE"~~ — CTA neutro + métodos de pago explícitos en `pricing-view.ts`.
- [x] ~~Links descarga `/api/v1/downloads/windows/exe` rotos (4 archivos)~~ — ahora `/api/download/agent/windows`.
- [x] ~~Copyright "ByeBut Remix" vs "ByeBut"~~ — FooterPremium unificado.
- [x] ~~SECURITY_POLICY.md afirmaba SOC2/ISO27001~~ — ahora "controles implementados, no certificaciones".
- [x] ~~FAQ prometía CO₂ tiempo real + certificado PDF/CSV~~ — ahora "en desarrollo".
- [x] ~~Roadmap cloud-first vs home local-first~~ — roadmap reescrito honesto.
- [x] ~~Sin sección "Cómo funciona"~~ — `HowItWorks.tsx` nuevo en home (3 pasos; sin capturas — `public/screenshots/*` son placeholders 512px, no reales).
- [ ] Capturas reales del panel/dashboard para la sección "Cómo funciona" (hoy hay nota honesta de "próximamente").
- [ ] Verificar que el deploy productivo incluya estos fixes (el audit corrió sobre build viejo — posible ChunkLoadError residual hasta redeploy+purge CDN).

### Auditoría externa ChatGPT 2026-12-17 (estratégica + enjambre/BEC)

> Doc canónico: `docs/AUDITORIA_ESTRATEGICA_EXTERNA_2026-12-17.md` — mapeo completo de ambos audits contra disco. Acá solo los accionables nuevos (los ya existentes se referencian, no se duplican).

- [~] **T1 — Accuracy pública del oráculo** — **PARCIAL 2026-12-18**: `GET /api/v1/predictions/accuracy[?domain=]` público (antes de requireAuth, Express→:8087 calibration) + página `/accuracy` en landing. Expone Brier, ECE (computado en Express desde la curva), curva de calibración, drift, isotonic, `product_domains` (filtra scopes internos `agent_perf:*`). Datos reales verificados: 11.6k samples, 103 dominios, Brier 0.047, ECE 0.093. **Falta**: conformal coverage no expuesto, backtests walk-forward, leaderboard histórico.
- [x] ~~**T3 — Disclaimers/ToS por vertical**~~ — **RESUELTO 2026-12-18**: `ComplianceDisclaimer` (`components/legal/`) montado en `TierBHubDashboard` (~20 verticales Tier-B) + `enterprise` + hubs custom Wave-1: agro, carbon, eco-timing, energy, esg, esg-certificates, fintech, real-estate, tv-fleet (9 mounts, algunos con `note` específico: tasación no oficial, scoring no crediticio regulado, ESG no certificado acreditado). Links a `/legal/risk-disclosure` (plataforma), `/terms-of-service`, `/dpa`. **Residual**: resto de hubs custom menores (logistics, manufacturing, sports, family, school, marketplace, nft, wallet, zkp, identity, social-guard, swarm-trainer, video-studio, referrals) — mismo componente, mounts puntuales si se quiere cobertura total; revisión legal profesional sigue en bucket 👤.
- [~] **T2 — API comercial del oráculo** — **PARCIAL 2026-12-18**: docs públicas + OpenAPI spec listos sobre el wedge tasacion (ya tenía API keys bb_* + quota mensual atómica + rate limit por org/key + metering). Agregado: `GET /api/v1/tasacion/openapi.json` (spec 3.0.3 pública) y sección TasacionApiDocs en `/developers`. **Falta**: meter expansion a otros wedges (factcheck-b2b), portal de gestión de keys self-service, facturación Stripe/MP automática por overage (hoy billing_reference manual).
- [~] **BEC P0-1 — Import Manifest** — **PARCIAL 2026-12-18**: `subagents/import_manifest.rs` nuevo — `manifest_for_file()` resuelve el package.json/Cargo.toml más cercano al archivo objetivo y arma bloque prompt con deps npm declaradas (deps+dev+peer+optional), aliases tsconfig.paths y crates Cargo (secciones *dependencies, normalizados `-`→`_`). Se inyecta en `oracle_patch_edits`/`oracle_file_content{,_single,_chunked}` (goal_pipeline.rs) y en el endpoint `/subagents/oracle-patch-edits` (main.rs). Fail-open: sin manifest → comportamiento previo. **Falta vs spec**: deps del lockfile (hoy package.json declarado), exports/símbolos verificados por AST (hoy solo módulos, no símbolos), `forbidden_symbols` explícitos.
- [~] **BEC P0-2 — Fast Verifier nivel 3** — **PARCIAL 2026-12-18**: `codegen_verifier.rs` corre `unresolved_imports_for()` post-write en `verify_written_files_inner` — JS/TS: specifiers `from/import()/require` validados contra deps package.json + node_modules + paths relativos en disco + aliases bajo `src/`; Rust: crates `use` contra Cargo.toml deps + ALWAYS_OK (std/core/alloc/crate/self/super). Errores con tag `unresolved_import` → fluyen a repair_errors. **Typecheck real agregado (misma fecha)**: `project_typecheck_errors()` agrupa los `.ts/.tsx/.jsx` escritos por su `tsconfig.json` más cercano (máx 2 proyectos) y corre `node <typescript>/bin/tsc --noEmit -p` con timeout 240s, reportando solo diagnósticos de archivos escritos (formato `path(l,c): error TSnnnn` verificado live). Fail-open: sin typescript instalado o timeout → skip. `verify_content_only` (dry_run) NO corre nada de esto — archivos aún no escritos. **Falta**: verificación de símbolos exportados (solo módulos), `.js/.mjs/.cjs` no entran al typecheck (cubiertos por node --check).
- [x] **BEC P0-3 — Structured Repair Context** — **HECHO 2026-12-18**: `repair_errors` viaja como JSON `{round, summary, failed_indexes, errors:[{step_index, agent, error}]}`. Cableado completo: (a) `resolve_write_content_providers` lee `repair_errors` → `repair_hint` ("REPARACIÓN ronda N + errores, no repitas el contenido") inyectado en oráculo Y content_provider; (b) repair loop strippea content keys (`ops/edits/patches/content/...`) de steps PatchAgent/Writers con error de verify (`error_is_verify_failure`); (c) resolver corre sobre `repair_steps` antes de ejecutar → contenido se REGENERA con contexto de error (antes reintentaba idéntico). **Residual**: CodeGenerationAgent legacy sigue con instruction-rewrite (no pasa por oráculo).
- [~] **BEC P0-4 — Medición hallucination rate** — **PARCIAL 2026-12-18**: cada import alucinado cuenta como error `unresolved_import` en verify + `tracing::warn!` con total por verificación (grep-able en logs pm2). **Falta**: baseline/A-B medido, contador agregado expuesto en métricas/endpoint (hoy solo logs).
- [ ] **Docs legales blockchain separadas**: mover docs de $BYE/Chain L1/staking a sección "experimental — legal review" separada del producto principal (audit externo A2; el launch gate del token ya está `blocked` en VALUATION_CURRENT).
- [ ] **Storage/CDN generadores**: extender patrón R2/local de MediaForge al resto + `R2_PUBLIC_BASE_URL` (parcial del hallazgo MediaForge del audit).
- [ ] **Metodología ambiental auditable**: spec de metodología pública + trazabilidad de fuentes + distinción estimar/medir/certificar (audit A9; KHS ya predica esto, falta el doc de metodología).

## 🧭 Decisión del usuario

- [ ] Pricing MediaForge (modelo de cobro) — **brief entregado 2026-12-01** (opciones + recomendación en chat; esperar decisión).
- [x] ~~4 repair-approvals `process_control` viejas pending~~ — **RESUELTO 2026-12-01**: cola en 0 pending. ~~Quedan 6 zombie `status:'approved'`~~ — **RESUELTO 2026-12-18**: los 6 zombies del 2026-11-27 ya no existen en `.agents/data/repair_approvals.json` (la poda del cap 200 los eliminó; store actual: 123 denied + 77 executed, 0 pending, 0 approved). Decisión: evaporación por retención — documentado, sin acción requerida.
- [x] ~~**`BYE_TREASURY_ADDRESS` sin definir**~~ — **RESUELTO (fail-closed) 2026-12-18**: `requireTreasuryAddress()` en `byeSpend.ts` exige 64-hex real; `POST /tokens/spend`, `POST /layer2/subscription/pay` y viability-spend devuelven 503 `TREASURY_NOT_CONFIGURED` en vez de quemar tokens al placeholder `...0001`. `treasuryAddress()` (leniente) queda solo para lectura/scrub y refunds. `.env.example` documentado. **Residual**: definir la wallet real antes de habilitar cobros $BYE (decisión humana) + P2P decision (línea 310) sigue abierta.
- [x] ~~**Docs blockchain/$BYE mezclados con legales de plataforma**~~ — **RESUELTO 2026-12-18**: `RISK_DISCLOSURE.md` reescrito como descargo de plataforma; contenido $BYE movido a `CRYPTO_RISK_DISCLOSURE.md` marcado "experimental" + nueva ruta `/legal/crypto-risk-disclosure` con banner; links agregados en footer (Legal) y cross-links entre ambas páginas.
- [ ] `agent_state.json.backup` con `private_key_hex`+`device_token` reales — decidir borrado.
- [ ] Wallet/nft/zkp/tv-fleet fuera de la sidebar (¿decisión de producto?).
- [ ] Dos "NFT marketplaces" coexisten (`/dashboard/...` vs otro) — consolidar o documentar.
- [ ] Pulso visible para no-admins (decisión de producto).
- [ ] Trial auto-charge: ¿vale implementarlo? (depende de cardToken persistido).
- [x] ~~`baseline.json` ratchet~~ — **RESUELTO 2026-12-08**: el baseline ya fue regenerado hoy (git 74a850d9) y `npm run wiring:gate` da ✓ OK — rust_orphans 4317→4317, muertos reales 638, express sin consumidor 19, env_vars 0, dead files 0. La preocupación "+447/+1130" era de la medición pre-fix del detector; la sesión de anoche ya ratcheted post-fix (scanner `request()` + proxies).
- [ ] Rewrites Next→sidecars: ¿endurecer auth en sidecars o enrutar todo por Express?
- [ ] Checkout plan Básico familiar: hoy solo `family-premium` tiene pasarela MP (`app/api/checkout/route.ts` whitelista). ¿Se unifica a tarjeta (requiere plan MP + endpoint) o se mantiene $BYE como método del Básico?
- [ ] Landings B2B (government/retail/healthcare/school/casino/office/enterprise): tienen dashboards CRUD reales pero NO son verticales completas ni tienen billing (STATE.md). ¿Se mantienen como lead-gen de pilotos, se archivan, o se reformulan como "en desarrollo"?
- [ ] ¿La home debe vender UNA oferta principal? Hoy SegmentSelector muestra 12 segmentos — el audit recomienda una sola propuesta above-the-fold. Decisión de posicionamiento.
- [ ] **P2P de $BYE live vs decisión legal** (2026-12-13): `POST /api/v1/layer2/transfer` + `wallet_transfer_atomic` permiten transferencias P2P entre usuarios — la spec de pagos (`docs/PAYMENTS_INTERNAL_SPEC.md` §6) decidió BYE = utility token SIN P2P (riesgo IEDE/BCU). Decidir: ¿se desactiva el endpoint, se deja como feature y se acepta el riesgo regulatorio, o se reformula (p.ej. transfers solo hacia Treasury)?
- [x] ~~**Consumer real del spend**~~ — **HECHO (2026-12-16)**: `POST /api/v1/viability/assess` cobra `oracle_prediction` (2 BYE) post-respuesta exitosa — fail-closed (402 sin saldo / 503 si el débito falla), `bye_spend{}` en la respuesta, kill-switch `BYE_VIABILITY_SPEND=off`. Verificado: typecheck + proxy 401 sin auth + sidecar :8087 deployado.
- [x] ~~**Reembolso "no consumido" de topups**~~ — **HECHO (2026-12-16)**: `POST /api/v1/tokens/topup/:orderId/refund` + migración `20261216000001_bye_topup_refund` (RPC `wallet_topup_refund_atomic`: clawback a Treasury + `status='refunded'` en una tx, solo si cero `bye_spend_events` y cero transfers salientes) + `refundPayment` real en mercadoPago.ts (antes stub). Idempotente, rate-limit 5/h.
- [ ] **Validación legal profesional** (2026-12-13): consulta con abogado uruguayo (~USD 300) sobre perímetro del prepago cerrado antes de lanzar ByeBut Pay a producción — incluir la pregunta P2P de arriba.
- [ ] **Posicionamiento / marca 3 niveles** (audit externo A4): ¿adoptar arquitectura Core/Products/Developer Platform? Hoy 42 verticales + landings por segmento sin narrativa unificadora. Doc: AUDITORIA_ESTRATEGICA_EXTERNA §A.4-🧭.
- [ ] **Trust Layer como spec formal** (audit externo A5): sustrato existe (Nervio events, duo traces, silicon grades, metrology issuer registry, agent_vc policy, glyphs, audit_log) pero disperso — ¿se diseña la capa unificada de evidencia de ejecución? Roadmap only por ahora.
- [ ] **Permisos por niveles 0-4 para agentes** (audit externo A5): formalizar espectro sobre `agent_vc.rs` (hoy Deny>Ask>Allow + file_scope + grades) o dejarlo como está.
- [ ] **Marketplace externo de agentes** (audit externo A5): `agent-marketplace` interno existe (ledger/leaderboard/compose/evict) — ¿producto externo con pagos/SDK? Decisión de scope.

## 👤 Humano / cuentas externas

- [x] ~~**Reset del containment halt global**~~ — **RESUELTO 2026-12-13**: reset `by:human,confirm:true` → `halted:false` (reset_count 19). Verificado: execute real `DocFreshnessAgent/doc_freshness` → HTTP 200 success. Fix de scoped-suspension deployado en :8084+:9084 — una sola racha ya no congela el swarm.
- [ ] Cuentas Twilio + Telegram + webhook URLs + `BYEBUT_FC_BOT_API_KEY` (factcheck bot F5 — código listo, 30/30 tests).
- [ ] **Auditoría de seguridad independiente** (audit externo A1): pentest o track SOC2/ISO27001 — única forma de pasar de "diseñado para" a "auditado". Requiere proveedor externo.
- [ ] **Due-diligence package** (audit externo A3): empaquetar arquitectura+diagramas+tests+métricas+demo reproducible para terceros técnicos. Materia prima existe en docs/ + VALUATION_CURRENT.
- [x] ~~Credenciales R2 nuevas en Cloudflare~~ — **RESUELTO 2026-12-08**: token "Lectura y escritura de objetos" creado → bucket `byebut-com` (account `3855e5c720be5faa832a4e663172a56e`). `.env` + `.env.local` actualizados (el `.env.local` tenía `R2_PUBLIC_BASE_URL` viejo → endpoint S3 con bucket `byebut`, era el bug de las URLs rotas). Public dev URL `pub-d1e8879059874cce8f3e9fa0ff4ac7c8.r2.dev` habilitada. E2E imagen+video → R2 → 200 público. OJO: credenciales quedaron en historial de chat — rotar si se sincroniza.
- [ ] `MFA_CHALLENGE_SECRET` en Railway remoto (verificar sync — puede estar hecho, confirmar).
- [ ] SUPUESTO MP preapproval — **script listo 2026-12-01**: `.local-runtime/mp-preapproval-inspect.mjs` (`search`/`inspect`/`inspect-last`). OJO: `.env` tiene token `APP_USR-` (producción), no `TEST-` sandbox — para la prueba limpia hacer checkout con usuario de prueba MP o usar credenciales sandbox.
- [x] ~~Test user `wssectest...@gmail.com`~~ — **borrado 2026-12-09** (admin API, 200). **Hallazgo mayor**: hay **~85 usuarios de test acumulados en Supabase auth prod** (`e2e-user-*`, `e2e-shared-*`, `e2e-critical-*`, `e2e-child*`, `e2e-reg-*`, `e2e-enroll-*`, `e2e-probe-*`, `dbg-*`, `probe-*`, `test-user-*@byebut-test.local`, `e2e-test-user`) — residuos de suites e2e que no limpian. **Cleanup implementado 2026-12-09** (commit `d965bb29`): `e2e/global-teardown.ts` purga por patrón de email post-suite (preserva el seeded `e2e-test-user@` y credenciales reales). **✅ RESUELTO 2026-12-13**: purge único ejecutado con `scripts/purge-test-users.mjs` (mismo regex del teardown) — **135 usuarios efímeros borrados** (130 e2e-*, 1 dbg-*, 1 probe-*, 3 test-user-*), 0 fallos, seeded `e2e-test-user@byebut-test.com` preservado por doble protección (regex + skip explícito). Auth users: 291→156.
- [ ] Migración `billing_ledger_rls` + revisión `auth.role()` deprecado (aplicar a prod).

## ⏳ Externo / ventanas de tiempo

- [x] ~~`gemini-embedding-001` cuota Google reset~~ — **RECUPERADA 2026-12-08** (ver item detallado arriba): embeddings endpoint responde 200 con key actual. Sin acción.
- [ ] Integración git Vercel↔GitHub ROTA (cuenta pasó de user `ByeBut` a org `BYEBut-com`) — reconectar repo en Vercel settings; mientras tanto deploys manuales por CLI.
- [ ] Patente provisional USPTO/EPO/WIPO (~USD 2-5K filing) + prior art search — decisión + pago.
- [ ] Fine-tune QLoRA requiere GPU — pipeline de datos listo, el training es externo.
- [ ] Recovery flow E2E con email real (depende de SMTP/cuenta de prueba).
- [ ] Suite e2e completa contra landing viva (corre ~8min, specs payments/pricing fallan — señal honesta).

---

## Resueltos recientemente (trazabilidad)

- 2026-12-01 — Embeddings gemini→nomic, feedback loop triple-actual, autopilot promote, alerting_engine wired, WiringAuditAgent auth dual, JSONL cleanup.
- 2026-12-01 — Sellado superficie pública (auth admin en mounts, llms.txt, Swagger admin).


## Acciones destiladas del debate "¿Qué le falta a ByeBut para ser un sistema production-grade con agentes autónomos?" (2026-12-16)

1. **[P0·feature]** ✅ **Hecho (2026-12-16)**: scheduler `spawn_smoke_scheduler` corre `run_smoke_report` cada `BYEBUT_SMOKE_INTERVAL_SECS` (default 900s, warmup 60s, jitter, `smoke.completed` al event bus, skip-asleep por power governor) → `publish_smoke_report` → `containment::apply_smoke_results` cuarentena a los que fallan (`smoke_quarantine.json`, mode enforce|report, `check()` los bloquea hasta re-pasar). Gap cerrado: `delegate_probe_ports` ahora mapea AssetGeneratorAgent/PluginBuilderAgent → :8090 (antes sus sondas no skipeaban asleep → falsos fallos). **Verificado live**: 74 probes, 0 failed, 3 skipped_asleep; la corrida con binario viejo cuarentenó a los 2 agentes y la siguiente verde los liberó sola.
2. **[P0·fix]** ✅ **Hecho (2026-12-16)**: `scripts/migrate-remote.mjs` compara `supabase/migrations/` local contra `supabase_migrations.schema_migrations` del remoto (pooler) y aplica pendientes — cableado a `npm run migrate:remote` (dry-run) / `migrate:remote:apply`. Aplicadas esta sesión: `20261214000001_vai_platform_stats` y `20261216000001_bye_topup_refund` (regla AGENTS.md §8.2: prohibido parchear SQL a mano). Residual: CI hook que corra el dry-run en PRs.
3. **[P0·feature]** 🔶 **Parcial (2026-12-16)**: ya existía gate de capability (`local_code_generation`/`large_spec_handling`), `spec_chunks` vía `/api/v1/llm/digest-spec`, y sacrificio de contexto antes que truncar spec. Residual: fragmentación AUTOMÁTICA obligatoria cuando spec >2KB (hoy trunca como último recurso) + rechazo de `cap.type` inventados en pre-flight.
4. **[P1·feature]** 🔶 **Parcial (2026-12-16)**: `AutoRepairAgent` ganó mode `verify_repair` — aplica patches/`content` a `file_path`, verifica el candidato con `rustfmt` (parser determinista) ANTES de escribir (fail-closed si rustfmt falta), publica `repair.verify` al event hub; disco nunca queda roto. Residual: verify profundo (cargo check/test scoped) y loop multi-ronda.
5. **[P1·feature]** ✅ **YA EXISTÍA (verificado 2026-12-16)**: `subagents::classify_failure_kind` separa `caller_error`/`infra_error`/`agent_error`/`unclassified` (markers de infra: conn refused, 429/502/503/504, rate_limited, circuit_open, wall_budget...), `event_hub` lo sella como `payload.failure_kind` y trackea `failure_scopes` para no contaminar salud del agente con infra. Tests en event_hub.rs.
6. **[P0·feature]** 🔶 **Parcial (2026-12-16, 3ª iteración)**: outbox durable implementado en `rust-shared-modules/src/events/outbox.rs` — `events::publish` encola en `.agents/data/event_outbox.jsonl` (write+rename atómico, tope `BYEBUT_EVENT_OUTBOX_MAX` default 50k) cuando el XADD a Redis falla; drainer por proceso reintenta con backoff (5s→60s) vía `publish_raw` (sin re-encolar en bucle). At-least-once, `BYEBUT_EVENT_OUTBOX=off` desactiva. Hoy el único caller de `events::publish` es `rust-autonomous-sidecar` (:8084/:9084) — deployado. Residual: auditar si los otros sidecars pierden eventos por otras vías (Supabase pooler); llm-sidecar no usa redis/sqlx.
7. **[P1·feature]** 🔶 **Parcial (2026-12-16, 3ª iteración)**: limitadores — `actix-governor` en `rust-prediction-sidecar` (:8087, ~20rps/burst 200) y `rust-llm-sidecar` (:8092, ~10rps/burst 50), env-tunables (`BYEBUT_GOVERNOR`/`_MS`/`_BURST`; `off`=permissive). `rust-sidecar-core` (:8091) ya tenía governor (1rps/burst30). Residual deliberado: `:8084` (mesh interno swarm — límite global ahogaría tráfico agente↔agente, necesita límites por ruta) y `:8080` (axum, otro middleware).

**Extra sesión 2026-12-16 (2ª iteración)**: B7 hecho — `GET :8084/api/v1/subagents/nervio/stats` expone contadores del gate (admitted/rejected/fail_closed/advisory/read_intents/local_rejects + latencia avg). TODO `subscribe_uptime_healing` implementado en `event_reactor.rs`: `uptime.check` ahora lleva `down_services[]` y el reactor despacha `AutoRepairAgent restart_service` (pm2, multi-slot blue-green) con cooldown 900s (`BYEBUT_UPTIME_HEALING`/`BYEBUT_UPTIME_HEAL_COOLDOWN_SECS` en .env.example). B5 (outbox/concurrency) sigue pendiente — es el ítem pesado que queda del debate.

**Extra sesión 2026-12-16 (3ª iteración)**: B6 ✅ resuelto de forma quirúrgica — la cola de approvals tenía 62 pending, casi todas `verify`/`test` de snippets del swarm_trainer que NO mutan disco pero caían al catch-all `destructive`/`process_control`. `repair_policy::classify` ahora mapea `verify|test|check|validate` (cualquier agente) y `UptimeSentryAgent uptime|record` a `SafeWrite` (auto-ejecutable); writes reales de writers siguen gated. Test `classify_verify_actions_are_safe_write` fija la regla. B5 queda como único P0 pesado (outbox + concurrency en 5 sidecars, cross-crate).

**Extra sesión 2026-12-16 (3ª iteración, B5)**: outbox durable en `rust-shared-modules/src/events/outbox.rs` (enqueue atómico a `.agents/data/event_outbox.jsonl` + drainer con backoff, at-least-once, knobs `BYEBUT_EVENT_OUTBOX*`); `actix-governor` en :8087 (~20rps/200) y :8092 (~10rps/50) con `BYEBUT_GOVERNOR*`; :8091 ya lo tenía; :8084/:8080 excluidos a propósito (mesh interno / axum). Deploys: llm :8092, prediction :8087 (blue-green), autonomous :8084 en curso. Incidente: `byebut-sidecar-core` crash-loop por AddrInUse durante restart overlap → pm2 restart manual, :8091 live 200.

**Extra sesión 2026-12-17 (silicio enforce + duo tx)**: `BYEBUT_BINNING_MODE=enforce` y `BYEBUT_RISK_GATE=enforce` deployados (pm2-eco surgery — el env de pm2 queda congelado, hay que tocar `ecosystem.config.cjs` Y los `pm2-eco/*/ecosystem.config.cjs`). Failover live verificado ×4 (`[SiliconFailover]` en logs). Fixes: (a) `nervio_hook::maybe_intent` → `Result<(),String>` — errores de transporte reintentan (3×20s) antes de fail-closed, y el caller distingue `rejected:`/`unreachable:`/`no_declared_paths` (antes todo decía "ownership/commitment conflict" aunque fuera :8080 caído); (b) `orchestrator::run_duo_rounds` — rollback por ronda: archivos mutados restauran estado original antes de re-proponer (idempotencia transaccional; sin esto el `search` anchor del proposer no matcheaba en ronda 2). Tests: nervio_hook 2/2, duo 32/32, silicon 14/14.

- [ ] **docs-duo no puede converger con DocumentationAgent como verifier**: el agente devuelve siempre `findings: 31 items` + resultados de Wikipedia idénticos sin importar el contenido → `judge` emite revise → `revise_exhausted` → rollback (verificado ×4 en `reports/tx_doc_real*.md`). El verifier no evalúa el doc propuesto, devuelve un reporte genérico. Opciones: verifier distinto para docs-duo (DocFreshnessAgent?), o que DocumentationAgent emita pass/fail estructurado sobre el contenido en vez de findings.
- [x] **`code_review` sin agente** — **RESUELTO 2026-12-20**: `code_review`/`review_code` ahora rutean a `SemanticReviewAgent` en `resolve_agent_rule_based` (los diffs siguen a `DiffReviewAgent`). Pendiente deploy del rebuild en curso.
- [ ] **`payment_verify` → AccessibilityTestAgent**: misroute por keyword genérica "verify" — mismo patrón que los `*_audit` (precedencia de keywords en `resolve_agent_rule_based`). **Diagnóstico 2026-12-20**: el router actual manda `*_verify` a `TestExecutionAgent` (catch-all "verify"), no a Accessibility — el reporte era de una versión anterior. No existe agente de pagos en el swarm; `payment_*`/`billing_*`/`checkout_*` quedan sin dominio propio. Decisión pendiente: crear PaymentsAgent o alias explícito a `RevenueValidatorAgent` (que valida revenue-readiness, no transacciones — semántica distinta).


- [ ] **WorkspaceWriterAgent no crea archivos nuevos** (detectado 2026-12-21, goal `verticals-readiness-audit-2026-12-20` → failed): el step de escritura hace `patch` sobre `reports/vertical-readiness-2026-12-20.md` y aborta con "patch requiere archivo existente". Cualquier goal que deba producir un reporte/doc nuevo falla siempre en el writer. Fix candidato: mode `create` en WorkspaceWriterAgent o step previo que toque el archivo vacío. Además RepoInspectorAgent en ese goal devolvió grep ruidoso (2000 archivos, matches en `.agents/data`) — el relevamiento por vertical hay que hacerlo con queries acotadas o lectura directa.

### Sesión 2026-12-23 — Trend Signals: minería de metadata pública de video ✅ (fase 0)

Spec: `docs/TREND_SIGNALS_SPEC.md` (nace del análisis del short viral `leW5H-VfMnk` — ~8M vistas, outlier ~30x subs). Pipeline fase 0 materializado: `.harness/video-watchlist.json` + `scripts/research/video-signals-harvest.mjs` (RSS/oEmbed/Data API, todo T1 keyless salvo `YOUTUBE_API_KEY` opcional) → `.agents/data/public-research/video-signals.jsonl` + `scripts/research/video-pattern-distill.mjs` → `video-patterns.jsonl` (patrones abstractos, evidence por video_id, fuera de batería canónica). Migración `20261223120000_video_signals.sql` lista para fase 2. npm scripts: `signals:videos`, `signals:videos:dry`, `signals:videos:distill`.

- [x] Verificar channel_ids del watchlist (2026-12-24) — los 14 resueltos contra `channels.list`; `to_verify` ya estaba vacío. Handles confirmados: @mkbhd, @adrienai, @dotcsv.
- [x] `YOUTUBE_API_KEY` en `.env` (2026-12-24) — harvest con stats T1 verificado (195 videos con views/likes/subs).
- [x] Corrida E2E: `npm run signals:videos` → `npm run signals:videos:distill` (2026-12-24) — 23 patrones en `video-patterns.jsonl`. Fix aplicado: `max_tokens` 1800→4096 en el distiller (el JSON se truncaba y parseaba como "sin patrones").
- [ ] Aplicar migración `20261223120000_video_signals.sql` cuando se promueva a tabla (fase 2): `npm run migrate:remote:apply`.
- [ ] Fase 2 (post-validación): endpoint `/api/v1/trends/{niche}`, oráculo prediction-sidecar (velocidad/outlier → sostenibilidad de formato), briefs Studio/marketing, env_beliefs `trend:<niche>:*` con falsifier.
- [x] Delegación swarm por nicho (2026-12-24): 7 tasks a :8084 (DataAnalystAgent) — los agentes devolvieron telemetría, no análisis de archivos → **gap resuelto**: nuevo `SignalAnalystAgent` (análisis abierto de datos vía LLM + escritura a canonical battery) LIVE en :8084. Síntesis inicial hecha por Devin → `.agents/data/public-research/niche-analysis-2026-12-24.md`. Futuras corridas por nicho: `POST :8084/api/v1/subagents/execute {agent_name:"SignalAnalystAgent", parameters:{paths:[...], question, filter_field:"niche", filter_value, write_paths:[...]}}`.

### Sesión 2026-12-25 — Chat Hub loop + Deploy states + HMAC coverage (Devin)

- [x] **P0 infra**: fix crash-loop `byebut-api` — `server/routes/media.ts` (archivo nuevo) importaba `authenticateToken` inexistente → `requireAuth`. Restart `byebut-autonomous-sidecar-green` (:9084 estaba hung; :8084 blue siempre sano). Stack verde: web/api 200, 11/11 sidecars, claims 0 FAIL.
- [x] **Chat Hub (Sistema 1)**: feedback persiste `action_taken/task_id/outcome`; rating=down → improvement-queue.json (dedup sha1 fuente+extracto, clasificación bug/perf/accuracy/quality, proposed_action + success_criterion, requires_approval); endpoints admin `GET/POST /api/v1/chat-hub/improvement-queue`; suggestions con action/source/requires_approval/success_criterion; stats con filtros source/rating/from/to; fuentes missing reportadas degraded. Tests 8/8 (`chatHub.test.ts`).
- [x] **Deploy orchestrator (Sistema 6)**: estados formales `pending→fetching→gates→sidecar_rebuild→api_reload→web_build→health→deployed/failed/rolled_back` en status+ledger; `baseline-sha` separado (deployed-sha ya no se inicializa sin deploy); rollback revierte rango `deployedSha..HEAD` (antes solo HEAD); claims gate corre también con cambios de sidecars; health gate final cubre núcleo (landing/api/autonomous/prediction/media/llm/gateway) + sidecars tocados.
- [x] **HMAC coverage (Sistema 4, parcial)**: `sidecarAuth.ts` suma `signedSidecarHeaders()` + interceptor axios global (auto-firma todo request con `x-sidecar-key`) + wrapper global fetch (mismo criterio, proceso API). Cobertura TS runtime ≈ total sin tocar 80 callers. `npm run hmac:coverage` genera `.local-runtime/hmac-coverage.{json,md}`: 101 senders / 28 guards.
- [ ] **Senders Rust sin firma (29 archivos)**: migrar a `sign_reqwest`/`sidecar_auth::sign` — sidecar→sidecar y sidecar→Express siguen legacy. Candidato a misión swarm (PatchAgent) o pasada mecánica.
- [ ] **Scripts .mjs fuera del proceso API** (~13 senders): fetch wrapper no los cubre; firmar manual o wrapper compartido.
- [ ] **NO activar `SIDECAR_REQUIRE_HMAC=1`** hasta: senders Rust al 100%, soak local, tests HMAC verdes, rollback env reversible.
- [ ] **type-check raíz rojo preexistente**: `tasacion-appraisal.ts`, `inference.ts`, `distillationLoopCron.ts` tienen errores TS en HEAD — sanear o el gate global nunca pasa.
- [ ] **Deploy bloqueado por dirty-tree**: 61 paths buildeables sin commitear → GitAgent debe commitear por tandas antes de que orchestrator deploye.
- [ ] **Sistemas pendientes del spec**: Claims SKIP/STALE semantics fina (Sistema 2), Aduana soak→audit/enforce (Sistema 3), SpecAgent handoff/acceptance/repair (Sistema 5), session-next ejecutable (Sistema 7).
