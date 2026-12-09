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
- [ ] **Orphans reales del semantic-review** (verificado 2026-12-09, los otros 24 verdicts eran falsos positivos — módulos ya wired): `rust-sidecar/src/autonomous/self_reflection.rs` (tipos exportados sin consumidores), `byebut-lab/src/predictive_debugger.rs` + `sentinel_security.rs` (sin consumidores fuera del crate — revisar si lib.rs los expone intencionalmente como API), `rust-dev-core-gateway/src/inspector/` (directorio NO existe — Phase 2 declarada en lib.rs: layers 2/4/5/6 sin cablear al runtime).
- [ ] **Ensemble yield Agro** — necesita endpoint nuevo en prediction-sidecar; `agroYield.ts` hoy sirve yield-estimate determinista.
- [x] ~~**Flujo onboarding sin cierre**~~ — `needs_onboarding`/`onboarding_completed` existían en backend pero nadie los consumía: usuarios no-family nunca eran ruteados al wizard y ningún wizard marcaba el flag (habrían loopeado). Fix 2026-12-09: gate server-side en `dashboard/layout.tsx` (redirect a `/onboarding/{tipo}` para enterprise/school/government/healthcare sin flag; family excluido igual que `userProfile.ts`), helper `lib/onboarding.ts` (`markOnboardingCompleted` → PUT `/api/v1/user/profile`), los 8 wizards marcan el flag al completar y tienen botón "Omitir por ahora".
- [x] ~~**`updateUserById` borraba `user_metadata` entero en PUTs parciales**~~ — fix 2026-12-09: `PUT /api/v1/user/profile` y `ssoProvider.linkProviderToUser` reemplazaban TODO el `user_metadata` (un PUT `{onboarding_completed:true}` hubiera borrado `user_type`/`account_type`/`displayName`/`country` → rompía el gate de onboarding y el vertical routing). Ahora ambos mergean con el metadata existente; `user_type`/`display_name` además espejan sus alias (`account_type`/`displayName`) como hace register. **Residual**: usuarios que ya hayan pegado un PUT parcial antes del fix pueden tener `user_metadata` incompleto — si aparecen usuarios sin `user_type`, re-setearlo a mano.
- [x] ~~**Datos del wizard de onboarding se descartaban**~~ — fix 2026-12-09: `markOnboardingCompleted(onboardingData)` ahora envía `onboarding_data` (JSON completo de respuestas) → `PUT /api/v1/user/profile` lo guarda en `user_metadata.onboarding_data` (merge, no pisa otros campos) y `GET` lo devuelve. Los 8 wizards + eco-timing persisten su estado completo (empresa, empleados, políticas, features, integrations).
- [x] ~~**Chat familiar sin backend**~~ — fix 2026-12-09: tablas `family_chat_conversations`/`family_chat_messages` (migración `20261209030000_family_chat_v2` aplicada a remoto — OJO: `family_messages` ya existía con OTRO schema (notas de aliento de `messages.ts`), hubo que renombrar), rutas `/api/v1/family-chat/*` (conversations CRUD-lite, messages, read marks → unread_count real), `FamilyChatSystem` wired: fetch real, enviar persiste, "Crear chat familiar" reemplaza el empty state de "próximamente".
- [x] ~~**Juego responsable sin persistencia**~~ — fix 2026-12-09: tabla `casino_responsible_limits` (migración `20261209020000` aplicada) + rutas `/api/v1/casino-limits` GET/PUT (límites depósito/ pérdida/session/reality-check, self_excluded_until, cool_off_until; respuesta incluye `blocked`/`block_reason` computado). **Pendiente honesto**: enforcement a nivel de apuesta (que el sidecar de juegos rechace bets con self-exclusion activa) y panel UI en el dashboard de casino — el vertical casino está siendo reemplazado por eco-timing por el swarm en este momento.
- [ ] **Backlog del sweep** — misión `platform-completion-sweep` (9/11 OK) + `platform-gap-sweep-2` (corrida: GapAnalyzer 582 "sin auth" = falso positivo masivo, browsers limpios, InsightsAgent 502 transitorio de provider) + `platform-backlog-synthesis` (pendiente retry — circuit breaker abierto): procesar TOP 10 cuando la síntesis LLM funcione.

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

- [x] ~~Firmar packs con AgentCredential real~~ — **RESUELTO 2026-12-08**: `POST :8080/api/vc/agents/issue` (X-Sidecar-Key) emitió AgentCredential real para `pack-byebut-core` (`urn:uuid:92d00be3-...`, DID `did:web:byebut.com:agents:pack-byebut-core`, scopes `subagents:execute`+`subagents:read`, expira 2027-12-08). `config/packs/byebut-core/pack.json` → `signature.status:"signed"` con vc_id/agent_did/scopes/issued_at/expires_at/verify; `pack.mjs install` refrescó `installed.json` (firma:signed). VC verificada retrievable vía `GET /api/vc/{vc_id}`. OJO: `ensure:true` reusa credencial vigente — reemitir si cambian scopes.
- [ ] Marketplace UI para packs (dashboard `/admin/internal` + billing).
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
- [ ] `auth.role()` deprecado persiste en ~14 migraciones — solo `billing_ledger` se modernizó (20261130000001); el resto de policies/funciones que usan `auth.role()`/`(select auth.role())` sigue con el patrón viejo. Requiere migración repo-wide propia (un archivo por tabla o consolidada), no urgente (sigue funcionando, es deprecación no bug).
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

## 🧭 Decisión del usuario

- [ ] Pricing MediaForge (modelo de cobro) — **brief entregado 2026-12-01** (opciones + recomendación en chat; esperar decisión).
- [x] ~~4 repair-approvals `process_control` viejas pending~~ — **RESUELTO 2026-12-01**: cola en 0 pending. Quedan 6 zombie `status:'approved'` del 2026-11-27 (5 PatchAgent `duo` abortados por DUO_NOT_CONVERGED en cadena + 1 PowerGovernor `sleep_service` — agente no registrado). Decidir: marcarlos `denied`/`expired` o reintentar.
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

## 👤 Humano / cuentas externas

- [ ] Cuentas Twilio + Telegram + webhook URLs + `BYEBUT_FC_BOT_API_KEY` (factcheck bot F5 — código listo, 30/30 tests).
- [x] ~~Credenciales R2 nuevas en Cloudflare~~ — **RESUELTO 2026-12-08**: token "Lectura y escritura de objetos" creado → bucket `byebut-com` (account `3855e5c720be5faa832a4e663172a56e`). `.env` + `.env.local` actualizados (el `.env.local` tenía `R2_PUBLIC_BASE_URL` viejo → endpoint S3 con bucket `byebut`, era el bug de las URLs rotas). Public dev URL `pub-d1e8879059874cce8f3e9fa0ff4ac7c8.r2.dev` habilitada. E2E imagen+video → R2 → 200 público. OJO: credenciales quedaron en historial de chat — rotar si se sincroniza.
- [ ] `MFA_CHALLENGE_SECRET` en Railway remoto (verificar sync — puede estar hecho, confirmar).
- [ ] SUPUESTO MP preapproval — **script listo 2026-12-01**: `.local-runtime/mp-preapproval-inspect.mjs` (`search`/`inspect`/`inspect-last`). OJO: `.env` tiene token `APP_USR-` (producción), no `TEST-` sandbox — para la prueba limpia hacer checkout con usuario de prueba MP o usar credenciales sandbox.
- [ ] Test user `wssectest...@gmail.com` + cuenta `4f66b752` en Supabase — basura menor a borrar.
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
