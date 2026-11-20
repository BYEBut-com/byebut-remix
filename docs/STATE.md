# STATE — Estado actual del sistema

> **Qué es**: snapshot del estado volátil del repo. **Se reescribe entero** cuando cambia el estado — no se acumula historia.
> **Última verificación contra disco**: 2026-11-20.
> **Regla**: si algo acá contradice el código, gana el código y se corrige este archivo.
> **Historia**: el inventario detallado pre-2026-11-20 (monolito restaurado, _attic, dashboards huérfanos, git) está en `docs/STATE_ARCHIVE_2026-11.md` — snapshot no verificado, usar solo como contexto.

---

## Sidecars y puertos

| Servicio                  | Puerto | Rol                                              | Env override                   |
| ------------------------- | ------ | ------------------------------------------------ | ------------------------------ |
| `server/` (Express)       | 3002   | API pública, proxies a sidecars                  | —                              |
| `rust-sidecar` (monolito) | 8080   | Blockchain L1 RPC, UDLP module, nervio endpoint  | `RUST_SIDECAR_PORT`            |
| Go gateway                | 8081   | Gateway                                          | —                              |
| `rust-media-sidecar`      | 8083   | Fusion engines, asset postprocess                | —                              |
| `rust-autonomous-sidecar` | 8084   | Subagents orchestrator, event hub                | —                              |
| `rust-prediction-sidecar` | 8087   | Prediction engines, factcheck, research, battery | `RUST_PREDICTION_SIDECAR_PORT` |
| `rust-game-dev-sidecar`   | 8090   | Casino games, genre playbooks, asset gen         | —                              |
| `rust-sidecar-core`       | 8091   | Core modules (Nuclear ×6, wellness, etc.)        | `RUST_SIDECAR_CORE_PORT`       |
| dev-core-gateway          | 4040   | Gateway dev                                      | —                              |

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

## Subagentes

- `rust-autonomous-sidecar/src/subagents/`: registry en `mod.rs` (conteo vigente: verificar `GET :8084/health` o `docs/SUBAGENT_REGISTRY.md` — el archivo histórico decía 41 al 2026-11-18). PanelRagAgent ×5, WebSearchAgent/DocumentationAgent (delegan en :8087 research), WiringAuditAgent, RepoInspectorAgent, ObservabilityAgent, battery_hook, nervio_hook.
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
