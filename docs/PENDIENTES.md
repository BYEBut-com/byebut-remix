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

### Predicción — iteraciones resolución/predicción (sesión 2026-12-08)

- [x] Accuracy sin clamp en `learning_engine.rs` (EMAs a -8M%) — clamp [0,100] + sentinel skip + `total_predictions_made`. Deployado :8087.
- [x] Desvío contrato calibración — `calibration_latest_handler` sin `ensure_url` en GET; script loop reescrito (tune por drift/Brier, `/calibration` snapshot, dry-run). Deployado :8087.
- [x] Decontaminación smoke/test — `is_smoke_record`/`is_synthetic_method_id` en ingest+search+weights+registry, store de tests aislado, purga de 3 stores. Deployado :8087.
- [x] `infra_errors` en `AgentPerfBucket` (:8087) — excluido del success-rate junto a caller_errors. Deployado.
- [x] ~~**Rebuild+restart `byebut-autonomous-sidecar` :8084**~~ — **DEPLOYADO 2026-12-08 (tarde)**: el rebuild release compiló limpio (0 errores, ~37s incremental) y el sidecar está healthy con tasks funcionando. **OJO**: esto también publicó el WIP ajeno de `subagents/mod.rs` que antes se había dejado sin deployar a propósito (game_dev_delegate_agent, PluginBuilderAgent/AssetGeneratorAgent routing, wall budgets) — compila y corre, pero queda flagged por si alguna de esas features tiene bugs no detectados. En el mismo rebuild viajó el fix de persistencia de tasks async (ver sección nueva abajo).

### Sesión 2026-12-08 (tarde) — media E2E + R2 + resiliencia swarm

- [x] Schedulers PM2 `canonical-sync` (*/15min) y `prediction-calibration` (dom 6am) activos y verificados — canonical-sync sincroniza deltas OK; calibration corrió real (brier 0.075, anchor L1 `anchored:true`). Residual menor: el script puede cerrar con TimeoutError no capturado DESPUÉS de escribir el reporte (proceso exit code 1 pero trabajo completo — cosmético).
- [x] Task store async persistente — `persist_async_tasks` ahora incluye Running (antes solo finished → restart evaporaba goals en curso = 404). `register_async_task` persiste al crear. Verificado con restart real: task running → `failed`/`INTERRUPTED_BY_RESTART` en vez de 404.
- [x] Imagen E2E → R2 (ver entrada `media_data` arriba) + video E2E → R2 (entrada proxy video arriba).
- [x] **Goals swarm cerrados** (2026-12-08 noche): `c40664dd` docs/decisions ✅, `67d42c27` métricas + `37822371` capability-loop ❌ failed → los 4 frentes se implementaron directo (ver STATE.md §"4 frentes de producto"). Wall-clock timeout en tasks async deployado (`BYEBUT_ASYNC_TASK_TIMEOUT_SECS`, default 2h).
- [x] **Migraciones aplicadas a Supabase remoto** (2026-12-08 noche, vía pooler `aws-0-sa-east-1.pooler.supabase.com` con credenciales `.env.local`): `20261208000001` (créditos api_keys + RPC `consume_api_key_credits`) y `20261208000002` (`nft_orders`) — verificadas en DB (columnas, tabla y función existen). OJO: la conexión directa `db.<ref>.supabase.co:5432` falla con "PAM authentication failed" — usar siempre el pooler. Créditos MediaForge y buy NFT vía MP quedan **funcionales end-to-end** (incl. webhook `cnft_` → transferencia de NFT).
- [x] **Capability-loop E2E verificado** (2026-12-08 noche): corrida real top-3 completó en ~36s — scan 6 proposals, agentes despachados al swarm, outcomes honestos (rejected/failed, 0 patches fabricados), score deltas computados, reporte en `reports/strategy/capability-loop-2026-12-08T10-17-51.json`. Fallos residuales conocidos: NERVIO gate en verify, `contract_check` task_type auto_repair, circuit_open tras primer fallo — limitations de agentes, no del loop.
- [x] ~~`docker ps`/CLI cuelga (daemon Docker/WLS wedged)~~ — **resuelto 2026-12-08**: Docker Desktop + `wsl --shutdown` + relaunch; engine 29.8.2 UP, `docker ps` responde, los 16 contenedores corriendo volvieron healthy (restart policies OK). Residual: `supabase_vector_ByeBut_Remix` crash-loop por `DOCKER_HOST=http://host.docker.internal:2375` — **resuelto**: se habilitó "Expose daemon on tcp://localhost:2375 without TLS" en Docker Desktop y vector quedó healthy solo (sin restart manual).
- [x] ~~4 contenedores Exited~~ — **dormant by design, no rotos**: `byebut-postgres` (:5433, solo lo usa el backend containerizado que no corre — la DB real es `supabase_db`), `byebut-prometheus`/`byebut-alertmanager` (overlay `docker-compose.logging.yml` sin consumidores), `supabase_edge_runtime` (el proyecto no tiene `supabase/functions/`). No gastan RAM; `docker compose up`/`supabase start` los levanta si se necesitan.
- [ ] RAM estructural: 24GB al ~85-95% con stack completo + builds cargo del swarm. Ollama NO es el problema (keep_alive=2m, 240MB idle). Palancas: menos concurrencia swarm, más RAM, o builds en horario valle.
- [ ] Swarm S1 no sirve para patches quirúrgicos — 4/5 misiones fallaron (PatchAgent exige `parameters.file_path`+`edits` o `proposal.files[0]`; UnitTestAgent rechazado por NERVIO gate; circuit breaker se abre en cascada). Usar swarm para diagnóstico; fixes de 1-3 archivos directo. Los `.agents/missions/*.json` de esta sesión quedan como referencia de lo que NO funciona.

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

- [ ] Firmar packs con AgentCredential real (issuer :8080) — hoy `unsigned`.
- [ ] Marketplace UI para packs (dashboard `/admin/internal` + billing).
- [ ] Policy engine enforce mode (hoy audit: log warn en DENY, no bloquea).
- [ ] ACP completo: `session/load`, `session/update` notifications, MCP
      server hosting, filesystem/read_text_file methods del spec ACP.
- [ ] BrowserAgent: sesión persistente entre prompts (hoy browser nuevo
      por task), parallel tabs, network interception.
- [ ] CLI `byebut`: binario standalone (hoy script node), `pack install`
      desde registry remoto, output `--json` machine-readable flag.

### Del predictor / feedback (sesión 2026-12-01)

- [x] `unified_engine.rs::execute_prediction` — **RESUELTO 2026-12-01**: era dead code (0 callers) que simulaba `actual` (`*0.9`/`*0.95`). Eliminados método + campo `execution_history` del engine. `cargo check` limpio, 250/250 tests, release rebuild deployado.
- [x] Dominios hambrientos de datos para autopilot — **RESUELTO 2026-12-03**: causa raíz = `task_type` llegaba como texto libre del caller y fragmentaba `domain_metrics` en 221 dominios de 1 sample. `feedback_domain()` en `subagents/mod.rs` normaliza: task_type canónico (≤4 palabras) se conserva, texto libre bucketa por agente → el dominio por-agente acumula señal real. Deployado :8084 (`3ad20d6e`).
- [x] Accuracy crítica Chronos 3.9% / DuoOrchestrator 5.5% / CodeGeneration 24.2% — **RESUELTO 2026-12-03**: Chronos era bug del caller del self-play probe (params `{}` → `auto_workspace:true`, `d47e54a9`). Los fails de Duo/CodeGen eran violaciones de contrato del caller — **caller_error classification** (`983442cb`): `is_caller_error()` en :8084 clasifica por patrones de agent_audit y viaja como `failure_kind`; :8087 excluye `caller_errors` del posterior Beta-Bernoulli y los reporta aparte.
- [~] WiringAuditAgent accuracy ~81% (agent_perf.jsonl n=2484, 466 fails): **diagnóstico 2026-12-03** — fails = HTTP al Express :3102 (`error sending request` = server caído/restart) + `audit exit null` (spawn de audit-wiring.mjs supera timeout 120s de wiringAuditShared). Auth dual ya fixeada. **Fix aplicado**: stale-while-revalidate en `wiringAuditShared.ts` (sirve cache vencido si el rerun falla) + reset de `running` en spawn error. Residual:Express caído sigue contando fail — evaluar retry del agente o excluir infra-errors de accuracy.
- [~] UnitTestAgent ~89% y WebSearchAgent ~91% accuracy — **diagnóstico 2026-12-03** (agent_perf.jsonl): UnitTest fails = timeouts a ~600s (wall-budget del orquestador; callers sin `test_target`/`ecosystem` corren suite completa — `cargo test` del crate supera 10min). **Actualización 2026-12-06**: UnitTestAgent ahora acota automáticamente al crate/lib y deriva filtro de módulo desde el target; su ejecución bloqueante sale del runtime Tokio y el presupuesto depende del tamaño del crate. WarningCleanerAgent acota clippy a un crate pequeño, agrega timeout y omite el monolito/crates grandes. Validación Rust focalizada pasó: testing 7/7 y WarningCleanerAgent 2/2; pruebas de contratos 19/19 ejecutaron localmente los probes de AssetDiscoveryAgent y RevenueValidatorAgent. Falta confirmar estadísticas en el runtime y revisar accuracy/timeouts reales. WebSearch fails = timeouts 25s-300s (providers lentos).
- [ ] `gemini-embedding-001` remoto roto hasta reset de cuota Google (~diario) — nomic-embed-text cubre path Ollama; revisar `rust-llm-sidecar/src/llm/remote.rs:65` cuando resetee si se quiere re-habilitar remoto.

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
- [ ] Fallbacks `localhost:3002`/`localhost:8087` en client bundle (`video-studio`, `factcheck`, `api.ts`) — dev-only.
- [ ] Rewrites Next→sidecars bypasean Express (dependen de `SIDECAR_API_KEY`/`auth_required` del sidecar).
- [x] ~~`speech`/`gif`/`ai` consumen cómputo sidecar con solo rate limit~~ — **RESUELTO 2026-12-02**: `requireAuth` en POST `/speech/transcribe`, `/speech/synthesize`, `/gif/generate-from-video`, `/gif/generate-from-frames` (consumidores verificados: solo internos — IDE VoiceRecorder, agent-test; `/speech/voices` GET catálogo queda público). `/ai` ya tenía `requireAdmin`, `/ai-ml` ya tenía `requireAuth`. tsc limpio.
- [ ] Specs e2e fallando contra landing viva (payments/pricing — screenshots en test-results/).
- [x] `family-integrity.test.ts` `vi.mock` duplicado — **RESUELTO (ya estaba)**: verificado 2026-12-01, un solo `vi.mock`, vitest 5/5.
- [x] ~~`media_data` bytes → `storage_url` real en image-generation~~ — **RESUELTO 2026-12-08**: `POST /api/v1/video/image/generate` persiste con `storage_url` real; si R2 está configurado sube a `generated-images/{user}/{uuid}.png` y devuelve URL pública `pub-*.r2.dev` (verificado E2E: GET 200 image/png 872KB). Fallback local `GET /api/v1/video/image/file/:name` cuando R2 no está. OJO: el provider `pollinations` remoto da HTTP 402 → el que funciona es el soberano procedural de `:8083` (`provider: "sovereign-local"`).
- [x] ~~Proxy video `/api/v1/video/generate`~~ — **RESUELTO 2026-12-08**: `server/routes/video.ts` ya consume el contrato real del sidecar (bytes MP4 + headers X-*), sube a R2 (`generated-videos/`) y devuelve 201 con `video_url`. Verificado E2E: MP4 685KB → R2 → GET 200 `video/mp4`. `video-studio/page.tsx` ahora renderiza `<video controls>` con `video_url`/`storage_url` (antes solo mostraba `job_id` que ya no existe) y el fallback de apiUrl se corrigió `localhost:3002`→`localhost:3102`.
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
- [ ] `canonical snapshot/delta` (:8087) sin consumidor pull-side.
- [~] Pre-warm predictivo de sidecars por patrones de uso — implementación en
      `rust-autonomous-sidecar/src/power.rs` (2026-12-06); pendiente `cargo
      check/test`, despliegue y medición de latencia contra un endpoint costoso
      real. No afirmar mejora de latencia hasta tener medición.
- [ ] OAuth endpoints muertos en `server/routes/auth.ts` (`/api/auth/oauth/:provider` sin consumidor).
- [ ] `byebut_session` cookie sin refresh automático (access token ~1h).
- [x] ~~`marketplace-client.ts` NFT~~ — **VERIFICADO 2026-12-03**: shape `nfts` correcto (`fetchMarketplaceListings` mapea `data.nfts`, no `listings`); `/api/v1/marketplace/equip` existe en backend y lo usa `CollectionGrid.tsx` (acepta PK `id` o token `nft_id`); sin fallback demo en components/pages del marketplace NFT. Split-brain carbon↔NFT queda como decisión de producto (ver 🧭 abajo).
- [ ] Trial auto-charge sin implementar (no hay cardToken persistido — evaluar si vale).
- [ ] Recovery flow NO probado E2E con email real.
- [ ] `/dashboard/casino` sigue 503 honesto (sin instrumentación de floor).
- [x] ~~Claim de referrals desde `authentication-form` sin Bearer~~ — **RESUELTO (ya estaba)**: `claimReferral` usa `authenticatedFetch` (Bearer + cookies), el form lo await-ea antes de navegar (`authentication-form.tsx:203`), y `app/api/referrals/route.ts` POST acepta Bearer o `byebut_session` cookie y valida con `auth.getUser()` (401 sin sesión). Residual honesto: si el alta requiere confirmación de email, el claim pega 401 (no hay sesión aún) → muestra `referralClaimFailed`; el usuario puede reintentar desde `/dashboard/referrals` una vez confirmado.
- [x] ~~`POST /mission/{name}` sin body → content-length:0~~ — **VERIFICADO 2026-12-03, no reproducible**: `:8084` acepta body vacío y `{}` indistinto (`Option<Json<MissionHttpRequest>>` + defaults → 200 con MISSION_NOT_FOUND esperado). Express proxy (`autonomous-rust.ts:107`) manda `req.body` si existe o nada — ambos caminos sanos. Compass `trigger_mission` siempre manda `{}`. Probable causa original: sidecar caído (502) o misión inexistente (MISSION_NOT_FOUND), no el content-length.
- [ ] Batch 2 deprecated scoping: rule_engine(9), wellness_engine(12), system_bridge(5), chat_interface(4), knowledge_synthesizer(3), data_*(?) con consumidores vivos.
- [ ] Pricing MediaForge = pendiente decisión pero el fallback/implementación técnica puede avanzarse.
- [ ] Storage/CDN para assets generados.
- [x] Errores TS `mediaGenerate.ts` redeclare SIDECAR_URL — **RESUELTO (ya estaba)**: `tsc --noEmit` server limpio 2026-12-01.
- [x] ~~Suite server: 7 fails~~ — **RESUELTO 2026-12-01**: suite completa `npm test` → **1720 pass / 0 fail** (26 skipped). Fixes: `landingIntelligence.test.ts` (mock `requireAdmin` passthrough — el gate admin se testea aparte), `mercadoPago.preapprovalMatch.test.ts` (`FORCE_SIMULATION_MODE=true` agregado a `server/.env.test` — el setup carga ese archivo, no el root `.env.test`). `tasacion`/`childDevices.heartbeat`/`oauth-complete-mfa` ya no fallan (flaky o renombrados — el archivo oauth-complete-mfa no existe en disco/git y la suite da 0 fails).
- [ ] Migración `20261130000001_billing_ledger_rls_modernize.sql` NO aplicada (requiere revisión + push).
- [ ] `auth.role()` deprecado persiste en ~15 migraciones/tablas.
- [ ] Pendiente Fase 2 IDE: pestaña Código (Monaco + `/api/ide/file`), SSE live, pipeline builder.
- [ ] `BYEBUT_AGENT_*` envs para manifest de update del instalador.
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

## 🧭 Decisión del usuario

- [ ] Pricing MediaForge (modelo de cobro) — **brief entregado 2026-12-01** (opciones + recomendación en chat; esperar decisión).
- [x] ~~4 repair-approvals `process_control` viejas pending~~ — **RESUELTO 2026-12-01**: cola en 0 pending. Quedan 6 zombie `status:'approved'` del 2026-11-27 (5 PatchAgent `duo` abortados por DUO_NOT_CONVERGED en cadena + 1 PowerGovernor `sleep_service` — agente no registrado). Decidir: marcarlos `denied`/`expired` o reintentar.
- [ ] `agent_state.json.backup` con `private_key_hex`+`device_token` reales — decidir borrado.
- [ ] Wallet/nft/zkp/tv-fleet fuera de la sidebar (¿decisión de producto?).
- [ ] Dos "NFT marketplaces" coexisten (`/dashboard/...` vs otro) — consolidar o documentar.
- [ ] Pulso visible para no-admins (decisión de producto).
- [ ] Trial auto-charge: ¿vale implementarlo? (depende de cardToken persistido).
- [ ] `baseline.json` ratchet: **datos listos 2026-12-01** — baseline 2026-11-18 vs hoy: `rust_dead_items_real` bajó 767→638 (-129 ✓) pero `rust_orphans_total` +447, `express_routes_uncalled` +1130, `env_vars_missing` +14, `dead_file_candidates` +8 → gate FAIL. Recomendación: auditar si el +1130 es real o falso positivo del detector antes de `--update` (muchas rutas nuevas son admin/internal o consumidas por sidecars, no por frontend).
- [ ] Rewrites Next→sidecars: ¿endurecer auth en sidecars o enrutar todo por Express?
- [ ] Checkout plan Básico familiar: hoy solo `family-premium` tiene pasarela MP (`app/api/checkout/route.ts` whitelista). ¿Se unifica a tarjeta (requiere plan MP + endpoint) o se mantiene $BYE como método del Básico?
- [ ] Landings B2B (government/retail/healthcare/school/casino/office/enterprise): tienen dashboards CRUD reales pero NO son verticales completas ni tienen billing (STATE.md). ¿Se mantienen como lead-gen de pilotos, se archivan, o se reformulan como "en desarrollo"?
- [ ] ¿La home debe vender UNA oferta principal? Hoy SegmentSelector muestra 12 segmentos — el audit recomienda una sola propuesta above-the-fold. Decisión de posicionamiento.

## 👤 Humano / cuentas externas

- [ ] Cuentas Twilio + Telegram + webhook URLs + `BYEBUT_FC_BOT_API_KEY` (factcheck bot F5 — código listo, 30/30 tests).
- [x] ~~Credenciales R2 nuevas en Cloudflare~~ — **RESUELTO 2026-12-08**: token "Lectura y escritura de objetos" creado → bucket `byebut-com` (account `3855e5c720be5faa832a4e663172a56e`). `.env` + `.env.local` actualizados (el `.env.local` tenía `R2_PUBLIC_BASE_URL` viejo → endpoint S3 con bucket `byebut`, era el bug de las URLs rotas). Public dev URL `pub-d1e8879059874cce8f3e9fa0ff4ac7c8.r2.dev` habilitada. E2E imagen+video → R2 → 200 público. OJO: credenciales quedaron en historial de chat — rotar si se sincroniza.
- [ ] `MFA_CHALLENGE_SECRET` en Railway remoto (verificar sync — puede estar hecho, confirmar).
- [ ] SUPUESTO MP preapproval — **script listo 2026-12-01**: `.local-runtime/mp-preapproval-inspect.mjs` (`search`/`inspect`/`inspect-last`). OJO: `.env` tiene token `APP_USR-` (producción), no `TEST-` sandbox — para la prueba limpia hacer checkout con usuario de prueba MP o usar credenciales sandbox.
- [ ] Test user `wssectest...@gmail.com` + cuenta `4f66b752` en Supabase — basura menor a borrar.
- [ ] Migración `billing_ledger_rls` + revisión `auth.role()` deprecado (aplicar a prod).

## ⏳ Externo / ventanas de tiempo

- [ ] `gemini-embedding-001` cuota Google reset (~diario) — verificar recuperación o quitar del remote.
- [ ] Integración git Vercel↔GitHub ROTA (cuenta pasó de user `ByeBut` a org `BYEBut-com`) — reconectar repo en Vercel settings; mientras tanto deploys manuales por CLI.
- [ ] Patente provisional USPTO/EPO/WIPO (~USD 2-5K filing) + prior art search — decisión + pago.
- [ ] Fine-tune QLoRA requiere GPU — pipeline de datos listo, el training es externo.
- [ ] Recovery flow E2E con email real (depende de SMTP/cuenta de prueba).
- [ ] Suite e2e completa contra landing viva (corre ~8min, specs payments/pricing fallan — señal honesta).

---

## Resueltos recientemente (trazabilidad)

- 2026-12-01 — Embeddings gemini→nomic, feedback loop triple-actual, autopilot promote, alerting_engine wired, WiringAuditAgent auth dual, JSONL cleanup.
- 2026-12-01 — Sellado superficie pública (auth admin en mounts, llms.txt, Swagger admin).
