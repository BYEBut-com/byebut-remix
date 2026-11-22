# STATE — Estado actual del sistema

> **Qué es**: snapshot del estado volátil del repo. **Se reescribe entero** cuando cambia el estado — no se acumula historia.
> **Última verificación contra disco**: 2026-11-20.
> **Regla**: si algo acá contradice el código, gana el código y se corrige este archivo.
> **Historia**: el inventario detallado pre-2026-11-20 (monolito restaurado, _attic, dashboards huérfanos, git) está en `docs/STATE_ARCHIVE_2026-11.md` — snapshot no verificado, usar solo como contexto.

---

## Sidecars y puertos

| Servicio                  | Puerto | Rol                                                                          | Env override                   |
| ------------------------- | ------ | ---------------------------------------------------------------------------- | ------------------------------ |
| `server/` (Express)       | 3002   | API pública, proxies a sidecars                                              | —                              |
| `rust-sidecar` (monolito) | 8080   | Blockchain L1 RPC, UDLP module, nervio endpoint                              | `RUST_SIDECAR_PORT`            |
| Go gateway                | 8081   | Gateway                                                                      | —                              |
| `rust-media-sidecar`      | 8083   | Fusion engines, asset postprocess                                            | —                              |
| `rust-autonomous-sidecar` | 8084   | Subagents orchestrator, event hub                                            | —                              |
| `rust-prediction-sidecar` | 8087   | Prediction engines, factcheck, research, battery                             | `RUST_PREDICTION_SIDECAR_PORT` |
| `rust-game-dev-sidecar`   | 8090   | Casino games, genre playbooks, asset gen                                     | —                              |
| `rust-sidecar-core`       | 8091   | Core modules (Nuclear ×6, wellness, etc.)                                    | `RUST_SIDECAR_CORE_PORT`       |
| `rust-llm-sidecar`        | 8092   | "ByeBut Engine": inferencia llama.cpp, Ollama+OpenAI compat, billing, Fusion | `BYEBUT_LLM_SIDECAR_PORT`      |
| `ws-server` (bin :8080)   | 8085   | WebSocket `/ws`, `/landing/ws` (101), `/broadcast`, `/landing/metrics`       | `WS_PORT`/`WS_HOST`            |
| dev-core-gateway          | 4040   | Gateway dev                                                                  | —                              |

## Capacidades verificadas (2026-11-20)

- **Web Research service** (`rust-prediction-sidecar/src/prediction_modules/web_research.rs`): 19 proveedores en paralelo (académico, noticias, dev, datos, comunidad), query planner, circuit breaker, caché TTL 10min, dedup DOI/URL, corroboration score, provider_matrix. Endpoints `:8087 /api/v1/predictions/research/{query,sources,usage}` + proxy Express. Auth `BYEBUT_RESEARCH_API_KEYS` (tiers free/pro/enterprise). Spec: `docs/RESEARCH_API.md`. **Verificado en vivo 2026-11-20**: `/sources` devuelve 20 providers, `/query` con plan academic (arxiv/S2/OpenAlex/EuropePMC/Crossref + web) devuelve provider_matrix con latencias reales, corroboration con DOIs compartidos OpenAlex↔Unpaywall, cache_hit en segunda llamada, `/usage` operativo. NOTA: el sidecar :8087 corre el binario debug rebuildeado desde esta sesión — si se reinicia la máquina, relanzar `target/debug/rust-prediction-sidecar.exe` (carga `.env` solo).
- **Fact-checker** (`prediction_modules/factcheck.rs` + `api/factcheck.rs`): pipeline claim→estadísticas nacionales (UY/BR/US/DE sin keys)→World Bank→RSS→WebResearch→veredicto. `POST /api/v1/factcheck`, tiers `BYEBUT_FACTCHECK_API_KEYS`, ClaimReview JSON-LD, webhook_url, `docs/FACTCHECK_API.md`.
- **Knowledge battery** (`rust-shared-modules/src/learning/battery.rs`): recorder SFT+dedup, `GET/POST /api/v1/battery/*`, quality gate, fine-tune export. Regulator cada `BYEBUT_BATTERY_INTERVAL_SECS` (default 6h).
- **Fusion engines**: 7 reales en `rust-shared-modules/src/fusion/` expuestos vía `rust-media-sidecar` `/api/v1/fusion/*`. Los 10 scaffold dirs de `modules/fusion/` fueron eliminados 2026-11-13.
- **Casino games** (`rust-game-dev-sidecar/src/modules/casino/games/`): slots, roulette, crash, dice, baccarat.
- **Event bus + Observability** (`rust-shared-modules/src/events/` + `event_hub.rs` :8084): pub/sub Redis Streams `byebut:agent_events`, stats por agente, `GET /api/v1/subagents/events`. **Persistencia (2026-11-20)**: autosave `BYEBUT_STATS_AUTOSAVE_SECS`, restore `BYEBUT_STATS_AUTORESTORE` (<30 días), archivo `BYEBUT_STATS_FILE` (default `.local-runtime/event-stats.json`), escritura atómica tmp+rename, status `persistence` en el endpoint.
- **Agent contracts** (`agent_contracts.rs`): contrato por agente (propósito/task_types/I/O/límites/write_scope/fallback), `GET :8084/api/v1/subagents/contracts`, test `cargo test --lib agent_contracts` fuerza cobertura.
- **Nervio** (`rust-sidecar/crates/nervio` + `.nervio/nervio.toml`): CLI `nervio` (init/status/pulse/handoff/event/...), células de dominio, `nervio_hook.rs` en :8084 (intent pre + reporte post), `POST :8080/api/swarm/nervio/event`. Gate bloqueante opt-in `BYEBUT_NERVIO_GATE=on`.
- **ByeBut Studio** (`server/routes/studio.ts` → `/api/v1/studio`): generador full-stack NL→app vía `GeneratorEngine`, LLM repair loop, graba en battery domain `studio`. UI `/ide/studio/`. `docs/STUDIO.md`.
- **Repo namespacing**: campo `repo` en records/eventos (default `byebut-remix`), filtros por repo en dataset/battery, `BYEBUT_REPO`. Detalle: `.agents/training/canonical/MANIFEST.md` §17.
- **Dominio canónico**: `byebut.com` — resolver `BYEBUT_PUBLIC_URL`→`https://{BYEBUT_DOMAIN}`→`https://byebut.com`, nunca hardcodear. `docs/DOMAIN.md`.
- **Wiring audit** (`scripts/wiring-audit/audit-wiring.mjs`, `npm run audit:wiring`): auditoría estática rutas Express/Next↔sidecars↔env. Último reporte 2026-11-13: 17 gaps reales de endpoints. Endpoint `GET /api/v1/wiring-audit` en Express.
- **ByeBut Fusion** (`rust-llm-sidecar/src/fusion.rs`, 2026-11-20): sesiones multi-modelo main+sidekick (default coder:7b + 1.5b-instruct), delegación `[DELEGATE]`, compactación con rotación de modelo, costo proxy, routing aprendido en `/api/v1/route` (columna `llm_requests.task_type`). Puente `FusionDelegateAgent` en :8084. Doc: `docs/FUSION.md`.

## Verificación E2E Fase 0 (2026-11-20, stack local completo)

Stack verificado en vivo: 12/12 puertos (Express :3002 con `FORCE_SIMULATION_MODE=true` + `READINESS_SIDECARS=media,factcheck`, Next :3000, sidecars :8080-:8092 + ws-server :8085, Supabase remoto para auth/PostgREST, Redis :6379 en WSL, pg pool → Supabase local :54322).

**Auth E2E (remoto)**: login/refresh con rotación/logout(204)/401 sin credenciales — OK. Wallet L2 persiste post-restart (mismo address+created_at).

**Readiness**: `/ready` 200→503→200 al tirar/levantar media-sidecar; eventos `sidecar.unhealthy`/`sidecar.recovered` publicados en `byebut:agent_events` (throttle por transición). OJO: `READINESS_SIDECARS` espera URLs base sin `/health` (el checker lo agrega).

**Falla/carga**: media-sidecar caído → proxy 503 honesto en ~9-28ms, readiness lo refleja. 20 heartbeats concurrentes OK. Rate limit Redis-backend verificado: exactamente 100×200 luego 429 (ventana 60s/IP).

**Pago sandbox E2E (Mercado Pago simulation)**: checkout `fcsub_*` → webhook firmado HMAC-SHA256 (`/api/payments/webhook`) → key FactCheck provisionada en :8087 + `factcheck_key_owners` → fact-check real con key (veredicto+ClaimReview+fuentes) → webhook `refunded` → key revocada en DB y sidecar (admin list vacío). Revocación degrada a tier `open` (free), no bloqueo total — decisión de producto. Helper: `.local-runtime/mp-webhook-sim.mjs`.

**Schema drift CERRADO (2026-11-20)**: `public.users` nunca existió en remoto — ~13 archivos server usaban `from('users')`; refactorizado a `from('profiles')` (canónica). Migración `supabase/migrations/20261120000002_schema_drift_core.sql` aplicada en LOCAL y REMOTO: columnas extra en profiles (age_verified, last_active, company_*, onboarding_completed...), tablas nuevas `family_state`, `child_profiles` (schema unión: childProfiles.ts + metaverse.ts), `screen_time_logs`, `device_rules`, `videos`. Endpoints revividos: `/settings`, `/user/profile`, `/leaderboard`, `/child-profiles`, `/video` (este último además tenía verifyAuth que no seteaba req.user → ahora `optionalAuth` + fallback dev).

**Fixes de runtime**: `REDIS_URL` sin username → node-redis HELLO fallaba (Redis 7 exige AUTH en HELLO) → agregado `default:` en `.env`; rate limiting distribuido ACTIVO. Job interno `/marketing/queue/process` recibía 401 (JWT middleware antes que x-internal-token) → bypass por path en loader; ahora 200 con token / 403 sin él.

**Auditoría de tablas CERRADA (2026-11-22)**: inventario `.from('tabla')` en `server/` → 196 tablas referenciadas, 119 faltantes en remoto. Clasificación: 82 con deps en routes/services, ~34 dead/test-only (`abcdef`, `foo`, `bar`, `mytable`, `yolo`...), resto interno de servicios (MercadoPago OAuth/dunning/MFA/insurance — solo se tocan si el feature corre). Migración `supabase/migrations/20261122000001_missing_tables_runtime_audit.sql` aplicada LOCAL+REMOTO: ~45 tablas nuevas + columnas/FKs/vistas (`categories`/`tags` reales con `content_*` como vistas, `blog_post_tags`, cluster Carbon NFT, cluster simulator/familia, community con FKs a profiles). Endpoints revividos y verificados 200: content/blog+guides+categories+tags, community/groups, consent/status, webhooks/logs, family-calendar, permission-requests, reports, carbon/transactions, special-modes, family-agreements, nft/marketplace+stats, curfew/rules, simulator/{challenges,habits,rewards,messages,quests,medals}. Sweep final 26/26 OK (`.local-runtime/final-sweep.mjs`). OJO: schemas inferidos del código — revisar tipos antes de prod; `eco-points/balance` devuelve 500 con UUIDs inválidos (debería ser 400, robustez menor).

**Batería agresiva (2026-11-22)**: readiness con sidecars lentos/malformados verificado — mock slow (3s) → `unreachable/timeout` a 1520ms (probe timeout 1.5s), mock 503 → `http_503`, `/ready` 503 + eventos `sidecar.unhealthy` en bus por cada uno. **Hallazgo**: mock que devuelve 200 con body basura cuenta como `healthy` — readiness solo valida status HTTP, no payload. Carga: 50/100/200 concurrentes sobre 14 endpoints mixtos → 0 errores, ~139 req/s, p50 ~1s (latencia uniforme por auth Supabase por request). Redis caído: API 100% funcional (rate limiter fail-open por `passOnStoreError`, `/ready` sigue 200 — degradación, no falla). Redis restaurado desde container Docker `byebut-redis` (redis:7-alpine, volumen appendonly — stream de eventos intacto); Express reconecta solo si no llegó a max-reconnects (si llegó, restart requerido). Rate limit re-verificado post-restore: 99×200→429 con `DISABLE_RATE_LIMITING=false`. **OJO**: `.env` tiene `DISABLE_RATE_LIMITING=true` (dev) — el rate limit está apagado salvo override.

**Readiness body-validation (2026-11-22)**: `checkSidecar` en `health.ts` ahora exige JSON válido en el body — un sidecar que devuelve 200 con HTML/garbage cuenta `invalid_body` → `/ready` 503 + evento `sidecar.unhealthy`. Verificado con mock :18092. Typecheck OK.

**Research API circuit breaker VERIFICADO EN VIVO**: `POST :8087/api/v1/predictions/research/query` sin auth (tier free) → `provider_matrix` muestra `reddit` y `semanticscholar` en `skipped_breaker` — 3 fallos consecutivos → skip 300s (constantes `BREAKER_THRESHOLD=3`, `BREAKER_COOLDOWN=300s` en `web_research.rs`). Queries siguen respondiendo con 10 providers consultados y corroboración/DOIs reales. Helper: `.local-runtime/research-probe.mjs`.

**Gaps conocidos**: `video-streaming-client.ts` es código muerto (apunta a ruta inexistente en ws-server); claim factcheck "~110 países" VERIFICADO 2026-11-22 (iso3() mapea 132 códigos → World Bank; fuentes nacionales propias solo UY/AR/BR/US/MX*/CL*/UE — *condicionales a env vars) y copy de `FactCheckLanding.tsx` corregido para no prometer "fuentes oficiales nacionales" en todos los países; `children` table existe pero vacía (child-profiles POST requiere child previo); INTERNAL_QUEUE_TOKEN default `change-me` (definir en prod); tablas de servicios internos aún faltantes y solo se crearán cuando esos features se activen (MFA, dunning, retention campaigns, MercadoPago OAuth real, insurance).

## Subagentes

- `rust-autonomous-sidecar/src/subagents/`: registry en `mod.rs` (conteo vigente: verificar `GET :8084/health` o `docs/SUBAGENT_REGISTRY.md` — el archivo histórico decía 41 al 2026-11-18). PanelRagAgent ×5, WebSearchAgent/DocumentationAgent (delegan en :8087 research), WiringAuditAgent, RepoInspectorAgent, ObservabilityAgent, FusionDelegateAgent (→ fusion :8092), battery_hook, nervio_hook.
- `investigation.rs` y ~27 archivos muertos están en `_attic/` (fuera del build).

## Monolito `rust-sidecar/`

- Miembro del workspace, compila standalone (`cargo check --lib` verde al 2026-11-11). ~34.9K líneas blockchain L1 con 3 superficies API (`/api/v1/blockchain/*`, `/blockchain-l1/*`, `/esg-onchain/*`); HSM/MPC/formal/SVM reales o parciales según flags honestos (`"hardware_backed"`, `"distributed"`, `"simulated"`).
- **Muchos módulos son huérfanos** (compilan, sin wiring en main.rs): engines divinos, presentation_agent, swarm/, extraordinary/, code_evolution/, UDLP (~900 líneas con stubs de auth), meta_learning, self_play, training_engine, etc. Detalle en `docs/STATE_ARCHIVE_2026-11.md` §0.3.
- `_attic/` NO está commiteado (gitignored) — única copia de mobile Flutter, backend Go, wrapper Tauri.

## Training data

- Canónico: `.agents/training/canonical/` — ver `MANIFEST.md` (incluye §17 repo namespacing).
- Learnings: research LLM → `self_generated/research_learnings.jsonl`; feedback → `prediction_feedback.jsonl`; battery → `battery_regulated.jsonl`.

## Git (verificar — dato del 2026-11-11)

- `origin/main` estaba ~100+ commits atrás del `main` local. Branches con trabajo posiblemente no mergeado: `develop`, `feat/control-plane-rust-gateway`, `migration-execute-verify`, `feature/6-week-timeline-setup`, `sandbox/subagent/*`.
- Working tree: cambios recientes sin commitear (research service, event_hub persistence, agent_contracts, etc.).

## Deploy

- Opciones históricas en `docs/DEPLOYMENT.md` (snapshot 2026-10-09, puede estar viejo). Trabajo reciente referencia Railway — confirmar plataforma real antes de deployar.
