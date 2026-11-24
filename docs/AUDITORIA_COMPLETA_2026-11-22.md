# Auditoría Completa del Stack — ByeBut Remix

> **Fecha**: 2026-11-22
> **Alcance**: repo completo — productos, servicios, agentes, monetización, infra, IP. Auditoría nueva desde cero contra disco (no basada en auditorías previas).
> **Método**: 5 exploraciones paralelas de código (landing, Express, sidecars Rust, agentes/docs, infra) + relevamiento propio de git/raíz. Toda afirmación cita evidencia en código; lo no verificable se marca explícitamente.
> **Advertencia de método**: niveles de evidencia basados en inspección de código, no en ejecución (salvo donde se indica verificación en vivo previa registrada en STATE.md). "Verificado" = código real completo y wireado; no implica testeado E2E en este momento.

---

## 1. Resumen ejecutivo

**Qué es ByeBut Remix hoy, en una frase**: una plataforma fullstack masiva (Next.js + Express + 8 sidecars Rust + Supabase) que combina (a) verticales de cuidado familiar/escolar/enterprise con dashboards reales, (b) una API B2B de fact-check con billing funcional, (c) un swarm de ~45 agentes Rust con gobernanza, (d) infraestructura blockchain L1 propia, crypto/NFT/ESG, y (e) un IDE interno de desarrollo agéntico.

**Hallazgos clave**:

1. **El núcleo transaccional funciona**: MercadoPago end-to-end (suscripciones familiar/enterprise, fact-check planes+créditos, Code Clone Army $49, carbon orders) con webhooks firmados, idempotencia y fulfillment automático. Es lo más "vendible" hoy.
2. **La amplitud es desproporcionada a la madurez**: ~150 páginas públicas, ~160 routers Express, ~200 módulos Rust, 45 agentes — pero grandes zonas son placeholders (government/retail/office), stubs con datos fake (healthcare fallback, casino DEMO, esg `/demo`), o demos públicas sin gate.
3. **Riesgos de seguridad accionables encontrados**: `POST /payments/subscription-plan` con `optionalAuth` y precios que vienen del body (vector de abuso); endpoints `/agent` públicos que proxean al sidecar con `'dev-mode-jwt'`; dos middlewares `requireAdmin` incompatibles; webhook dLocal que no exige firma; defaults `'change-me'` en tokens internos.
4. **Deploy fragmentado**: 26 workflows de GitHub Actions, 4 plataformas configuradas (Vercel/Railway/Render/Hetzner) con docs contradictorios; `docker-compose.yml` tiene un servicio `backend` que no buildea (referencia `Dockerfile.backend` inexistente); `ci.yml` tiene pasos deploy con `echo` placeholder.
5. **IP: programa interno serio pero sin filings evidenciados**: registro de 28 innovaciones "patent pending" auto-declarado, Patent Forge con draft + sello Merkle, estrategia de trade-secret/defensive publication. Valorizaciones en docs (ej. UDLP USD 1.088B) son especulativas, no verificadas.

**Riesgos principales**: (a) superficie de ataque por endpoints sin auth correcta; (b) drift doc↔código masivo que hace difícil saber qué es real; (c) costo operativo de 8+ sidecars Rust + Ollama en CPU (~0.3 tok/s — generación LLM grande inviable); (d) conocimiento operativo clave gitignored (`.agents/skills`, `.nervio`, `.agents/data`) — no versionado ni respaldado.

---

## 2. Supuestos y decisiones

- **Supuestos**: el código es la verdad; docs solo contexto. No se ejecutó nada (auditoría estática) salvo indicaciones de STATE.md sobre verificaciones en vivo previas.
- **Fuera de scope**: no se auditaron los ~100+ archivos sueltos de la raíz (videos, JSONs de prueba, logs) más allá de notar la higiene del repo; no se verificó estado runtime actual de los sidecars; no se leyeron los ~400 docs en profundidad.
- **Decisión**: se clasificó cada activo por nivel de evidencia (verificado/parcial/stub/desconectado/solo UI/placeholder) para que el roadmap posterior se apoye en datos, no en claims.

---

## 3. Arquitectura real (verificada contra código)

```
┌─ landing-next (Next.js 16, :3000) ─ ~150 páginas App Router, rewrites a APIs
├─ server/ (Express, :3002) ─ ~160 routers, proxy-orquestador, auth Supabase JWT
├─ Supabase ─ Auth + Postgres (~43 tablas, 40 migraciones) + RLS
├─ Redis ─ cache, rate limits, stream byebut:agent_events, locks
├─ rust-sidecar (:8080) ─ monolito ~400K líneas: Blockchain L1, UDLP, Nervio, ~95 routers
├─ rust-sidecar-core (:8091) ─ 5 Superpoderes, DRP, ESG, wellness, nuclear lib
├─ rust-media-sidecar (:8083) ─ Sovereign Render (procedural, NO IA generativa), fusion engines
├─ rust-autonomous-sidecar (:8084) ─ 45 subagentes + contracts + gates + Proof-of-Uptime
├─ rust-prediction-sidecar (:8087) ─ predictions, web research (19 providers), factcheck, battery RAG
├─ rust-game-dev-sidecar (:8090) ─ casino provably-fair (7 juegos), game dev LLM, plugins Godot/Unity
├─ rust-llm-sidecar (:8092) ─ inferencia llama.cpp propia, ByeBut Fusion multi-modelo, billing MP
├─ ws-server (bin de rust-sidecar) ─ WebSocket /ws :8085
├─ rust-dev-core-gateway ─ gateway/gobernanza :4040
└─ rust-shared-modules ─ librería común (BICC, DIANA/SPARK/NEXUS/CHRONOS/GUARDIAN, fusion, battery)
```

**Nota de discrepancia**: STATE.md lista "Go gateway :8081" — **no existe ningún `go.mod` ni código Go en el repo**. Drift doc↔código.

---

## 4. Inventario de productos y servicios

### 4.1 Superficies de producto (landing-next)

| Producto/ruta              | Qué es                                                                                                                            | Nivel de evidencia                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `/` home multi-segmento    | Landing con 12 segmentos, pricing real, telemetría                                                                                | verificado                                          |
| `/family`, `/families`     | Vertical familiar (2 landings distintas)                                                                                          | verificado (duplicado)                              |
| `/school`, `/schools`      | Vertical educativo                                                                                                                | verificado (duplicado)                              |
| `/enterprise`, `/office`   | Vertical empresas                                                                                                                 | verificado / office solo UI                         |
| `/healthcare`              | Landing healthcare                                                                                                                | solo UI (dashboard parcial)                         |
| `/government`, `/retail`   | Landings + dashboards "Módulo en preparación"                                                                                     | placeholder                                         |
| `/casino`, `/games`        | Landing casino + vitrina B2B                                                                                                      | solo UI / parcial                                   |
| `/video-studio`            | App real tabbed (player, composer, galería, generadores)                                                                          | verificado                                          |
| `/factcheck`               | Landing de API B2B de verificación factual                                                                                        | parcial (producto real detrás)                      |
| `/code-clone-army`         | Producto pago único $49 USD → MP checkout                                                                                         | verificado                                          |
| `/pricing`, `/checkout`    | Pricing SSOT + checkout MP/dLocal                                                                                                 | verificado                                          |
| `/status`                  | Status page real (Proof-of-Uptime)                                                                                                | verificado                                          |
| `/dashboard/*` (~30 rutas) | Dashboards por vertical + wallet/NFT/marketplace/carbon/billing                                                                   | mixto (ver §5)                                      |
| `/ide/*`                   | IDE interno agéntico (Monaco, paneles, studio)                                                                                    | interno, gated en prod                              |
| `/admin`                   | Dashboard admin (payments, finance, reports)                                                                                      | verificado, gated                                   |
| Demos públicas sin gate    | `/resonance`, `/orbita`, `/tv`, `/mobile`, `/energy-discovery`, `/predictions`, `/innovation`, `/landing`, `/components-showcase` | solo UI/demo — **riesgo: expuestas en prod**        |
| Auth duplicado             | `/auth/*`, `/(auth)/login                                                                                                         | register`, `/signup` — 3 implementaciones paralelas | verificado (deuda) |
| Legal duplicado            | `/privacy` vs `/privacy-updated` vs `/legal/*`; `/terms` ×3; `/refund-policy` ×2                                                  | solo UI (deuda)                                     |

### 4.2 Backend Express (server/)

~160 routers montados en `/api/v1` **y** `/api` (alias duplicado con headers de deprecación que vencen 2026-12-31). `apiV2Router` existe vacío.

| Dominio                                                                                                              | Estado                    | Evidencia                                                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------- |
| Auth (Supabase JWT, cookies, WebAuthn, SSO, KYC, consent, age-verification)                                          | verificado                | `routes/auth.ts`, `middleware/auth.ts`                                                       |
| Familia/dispositivos/gamificación (devices, child-profiles, curfew, screen-time, simulator, leaderboard, challenges) | verificado                | ~20 routers                                                                                  |
| Organizaciones/tenants (`/organizations`, white-label, dashboard/*)                                                  | verificado                | multi-tenant real vía `account_members`                                                      |
| Pagos (MercadoPago completo, dLocal, subscriptions, dunning, refunds, reconciliation, revenue ledger)                | verificado con salvedades | `services/mercadoPago.ts` (~40 exports), `dlocal.ts`                                         |
| FactCheck (keys, billing, credits wallet, bot WhatsApp/Telegram)                                                     | verificado                | `factcheckKeyService.ts`, `factcheckBot/`                                                    |
| Proxies a sidecars (:8080/:8083/:8084/:8087/:8090/:8091)                                                             | verificado                | `rustBridge.ts`, `subagents.ts`, `predictions-rust.ts`, etc.                                 |
| ESG/carbon/marketplace/NFT/tokens/L2                                                                                 | parcial                   | ledger Postgres real; L2 wallet es pseudónimo off-chain (SHA-256 de user_id, NO cripto real) |
| Marketing (campaigns, queue, referrals, A/B, retention, upsell)                                                      | verificado                | `marketing/`, jobs internos                                                                  |
| `b2bMarketplace.ts`                                                                                                  | **stub**                  | API key no validada (TODO :98), devuelve datos de ejemplo (:136)                             |
| GraphQL casero                                                                                                       | **stub**                  | regex parser, un solo field (`graphql/handler.ts:53`)                                        |
| `subscriptions/change-cycle`                                                                                         | **roto honesto**          | 503 permanente                                                                               |
| ~40 endpoints 501                                                                                                    | honestos                  | speech, gif, metaverse, parts de neural_media, autonomous-rust (7)                           |

### 4.3 Sidecars Rust (capacidades reales)

| Sidecar                                 | Puerto    | Rol                                                | Capacidades clave                                                                                                                                                                                                                                                            | Estado                                                                                                 |
| --------------------------------------- | --------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `rust-sidecar`                          | :8080     | Monolito (~400K líneas, ~95 routers, ~200 módulos) | Blockchain L1 propia (chain_id 8884, ~49 archivos: consensus, DHT, rollups, validators, bridges SOL, HSM/MPC, formal verification, SVM), UDLP (~964 líneas), Nervio endpoint, nuclear IAEA APIs, WS relay, landing generator, devtools gated, WebAuthn/VC, Proof-of-Reserves | verificado (con stubs honestos: HSM/MPC/formal/SVM `"simulated": true`; UDLP sin firma crypto visible) |
| `rust-sidecar-core`                     | :8091     | Superpoderes + dominio                             | intelligence_engine, crypto_envelope, co2_tracker, security_sentry, energy_discovery_v2, blind_relay, wellness, drp_orchestrator, esg_reporting, ZKP, imperial_intelligence, swarm-harness (X25519/Ed25519). Nuclear modules = lib huérfana sin rutas                        | verificado                                                                                             |
| `rust-media-sidecar`                    | :8083     | Generación de assets                               | Sovereign Render Engine = renderer **procedural por hash del prompt** (NO IA generativa), video via ffmpeg, 7 fusion engines matemáticos, postprocess, adaptive video                                                                                                        | verificado (quality-check/cache-status = stubs con datos fake)                                         |
| `rust-autonomous-sidecar`               | :8084     | Swarm de agentes                                   | 45 agentes registrados, 44 contratos, gates (repair_policy + strategy + capability), chains multi-agente, Proof-of-Uptime Ed25519, missions, training endpoints, UX orchestrator                                                                                             | verificado                                                                                             |
| `rust-prediction-sidecar`               | :8087     | Predicción + research + factcheck + battery        | ~150 rutas, 19 providers de web research, factcheck pipeline (~110 países vía fuentes oficiales/World Bank), ML propio (Ridge/kNN), 10 oráculos de outcome, autopilot shadow, battery RAG canónica                                                                           | verificado (era OFFLINE en AGENTS.md — STATE.md lo verifica corriendo)                                 |
| `rust-game-dev-sidecar`                 | :8090     | Casino + game dev                                  | 7 juegos provably-fair reales (ChaCha20+commit-reveal blake3), asset gen → :8083, LLM design/translate/consistency via Ollama, plugins Godot (E2E verificado) + Unity, SDK FFI sin consumidores, learning → battery                                                          | verificado                                                                                             |
| `rust-llm-sidecar`                      | :8092     | Inferencia LLM propia                              | llama.cpp runner pool (protocolo Ollama drop-in + OpenAI-compat), registry de modelos, API keys+planes en SQLite, billing MP, ByeBut Fusion multi-modelo con delegación                                                                                                      | verificado (0 tests visibles)                                                                          |
| `rust-dev-core-gateway`                 | :4040     | Gateway/gobernanza                                 | reverse proxy + MemorySentinel + TaskDispatcher + MetaOrchestrator                                                                                                                                                                                                           | verificado                                                                                             |
| `rust-intelligent-cache`                | CLI       | BICC cache semántico                               | bin `bicc` para CI/CD                                                                                                                                                                                                                                                        | verificado                                                                                             |
| `rust-patent-forge`                     | CLI+serve | IP generation                                      | tree-sitter → invariants → prior art → claims → vault Merkle+RFC3161                                                                                                                                                                                                         | verificado                                                                                             |
| `ai_predictor`                          | CLI       | Predicción + fine-tuning                           | one-shot predictor + `fine_tune_byebut` (candle)                                                                                                                                                                                                                             | verificado (herramienta)                                                                               |
| `byebut-lab`                            | lib       | Laboratorio                                        | omniscient_tester, predictive_debugger, quantum_*, sentinel_security                                                                                                                                                                                                         | scaffold/lab por diseño                                                                                |
| `ws-server` (bin :8080 en rust-sidecar) | :8085     | WebSocket                                          | `/ws`, `/broadcast`, metrics                                                                                                                                                                                                                                                 | verificado                                                                                             |

**Crates muertos/deuda Rust**: `prediction_hub` (dependencia sin imports), `_attic/` ya no existe pero ~6 archivos lo citan, `AgentRegistry` duplica lista vs orchestrator (33 vs 42), `MetaOrchestrator` puede correr vacío con fallback silencioso en 5 sidecars, ~32 bins demo/test en rust-sidecar, nuclear duplicado (rutas en :8080, lib huérfana en :8091).

### 4.4 Capa de agentes (tres sistemas sin plano de control unificado)

1. **Swarm :8084** — 45 agentes con contratos (`agent_contracts.rs`), write_scope, gates de aprobación humana, hooks a battery/learning/nervio. Calibration 2026-11-22: 17/44 con ejecuciones → tras maintenance sweep 17/17 probes OK y agentes con exec 17→34/45; quedan ~11 gated a propósito. `cargo test --lib agent_contracts` 7/7.
2. **Motores compartidos** (`rust-shared-modules`): DIANA (debt), SPARK (self-healing), NEXUS (mesh CRDT), CHRONOS (deps), GUARDIAN (SAST), OMNI-TEST, BICC, fusion engines, canonical_rag, battery.
3. **Harness de gobernanza** (`rust-sidecar-core/crates/swarm-harness`): PolicyEnvelope, sensores, GateDecision — integrado de verdad.

**Skills del repo** (`.agents/skills/`): byebut-nervio, knowledge-distill, domain, excellence, asset-forge, skill-forge + supabase ×2. **⚠️ gitignored** — no versionadas.

**Battery RAG canónica** (`.agents/training/canonical/`): commiteada, viva. Conteos reales medidos: `self_generated/` ~24K records con task_id (battery_inbox ~8.6K, prediction_feedback ~15K, session_learnings ~375); dataset_examples reportado ~142K (incluye docs indexados). MANIFEST.md stale por órdenes de magnitud. 14 vías de crecimiento documentadas y consistentes con scripts.

### 4.5 Monetización — qué se puede cobrar HOY

| Flujo                                             | Estado                                                  | Cadena                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Suscripción familiar** (preapproval MP)         | verificado                                              | `/checkout` → MP → webhook → activación                                                                          |
| **Suscripción enterprise**                        | verificado                                              | `/payments/subscription-plan` → MP preapproval (⚠️ ver §6)                                                       |
| **FactCheck planes** pro $49 / business $299      | verificado                                              | checkout → webhook → key provisioning en :8087                                                                   |
| **FactCheck créditos** (packs $10/$40/$120)       | verificado (implementado, activación comercial parcial) | checkout → webhook validado server-side → wallet ledger :8087                                                    |
| **Code Clone Army** $49 lifetime                  | verificado                                              | checkout público → webhook → licencia auto-fulfillment (verifica pago contra API MP)                             |
| **Carbon marketplace orders**                     | parcial                                                 | listing :8087 → MP Checkout Pro → webhook marca completed; **sin settlement on-chain real**                      |
| **dLocal**                                        | parcial                                                 | integración real pero `sandbox.dlocal.com` default + webhook sin firma obligatoria                               |
| **Performance/ESG/data/consulting subscriptions** | stub comercial                                          | crean registros/ledger pero **no cobran** (sin checkout)                                                         |
| **$BYE token / L2 / staking / BICC**              | parcial/stub                                            | ledger Postgres real pero wallet L2 = SHA-256 pseudónimo off-chain; BICC metering en memoria; no hay cripto real |
| **NFT / carbon credits**                          | parcial                                                 | depende de sidecars y contratos; ZK proofs `"simulated": true`                                                   |

**Veredicto comercial**: hay UN rail de dinero real y completo (MercadoPago) con 4 productos cobrables end-to-end (family sub, factcheck planes+créditos, code-clone-army, carbon orders). Todo lo demás es ledger/contrato sin checkout o demo.

---

## 5. Estado por vertical (dashboard + backend)

| Vertical       | Landing                      | Dashboard                                                                    | Backend real                         | Veredicto                               |
| -------------- | ---------------------------- | ---------------------------------------------------------------------------- | ------------------------------------ | --------------------------------------- |
| Familias       | ✓ (×2)                       | ✓ real (devices, children, challenges, DRP, inactive-rewards)                | ✓                                    | **el más maduro — candidato a wedge**   |
| Escuelas       | ✓ (×2)                       | ✓ real (institutions, classrooms, students)                                  | ✓                                    | maduro                                  |
| Empresas       | ✓                            | ✓ real (orgs, departments, employees)                                        | ✓                                    | maduro                                  |
| Healthcare     | ✓                            | parcial (fallback datos hardcodeados; departments/professionals placeholder) | parcial                              | **riesgo: muestra métricas inventadas** |
| Gobierno       | ✓                            | placeholder                                                                  | strings de segmento solamente        | solo UI                                 |
| Retail         | ✓                            | placeholder                                                                  | idem                                 | solo UI                                 |
| Office         | ✓                            | placeholder                                                                  | —                                    | solo UI                                 |
| Casino         | ✓ + `/games` + `/ide/casino` | parcial (fallback `DEMO` const)                                              | ✓ play-money provably-fair en :8090  | backend real, producto sin dinero real  |
| ESG/Carbon     | segmento home                | ✓ (pero `/api/v1/esg/report/demo` — endpoint "demo")                         | ✓ engines + marketplace parcial      | parcial                                 |
| Fact-check     | ✓                            | —                                                                            | ✓ API B2B completa + bot             | **producto más vendible hoy**           |
| Research API   | — (sin landing)              | —                                                                            | ✓ :8087 (19 providers, tiers, usage) | backend listo, sin producto/packaging   |
| Video Studio   | ✓ app real                   | interno                                                                      | ✓ (procedural, no IA)                | parcial                                 |
| Web3/NFT/ZKP   | dev-only                     | parcial                                                                      | parcial (simulated markers)          | early                                   |
| Game Dev (B2B) | `/games`                     | —                                                                            | ✓ assets/design/translate + plugins  | parcial (sin SDK consumers)             |

---

## 6. Hallazgos críticos (seguridad y corrección)

### Seguridad — accionables

1. **`POST /api/payments/subscription-plan` con `optionalAuth` y `totalAmount` del body** (`routes/payments.ts:202-264`) — cualquiera puede crear planes MP preapproval con montos arbitrarios sin auth ni validación server-side de precio. **Prioridad alta.**
2. **`/api/agent` y `/api/v1/agent` sin auth de montaje** — solo `optionalAuth` interno; endpoints no-admin (`/chat`, `/status`, `/capabilities`, `/monetization`, `/history`) públicos que proxean al sidecar con `'dev-mode-jwt'` hardcodeado (`routes/agent.ts:24-36`). El propio código comenta que debería ser requireAuth en prod.
3. **Dos `requireAdmin` incompatibles**: `middleware/auth.ts:396` (lee app_metadata/role) vs `middleware/adminAuth.ts:18` (lee claim `role` de Supabase). Routers como agent/generator/studio/preview/appSecrets usan el segundo → probablemente 403 para todos en prod, o bypass según el caso.
4. **dLocal webhook**: firma validada SOLO si viene el header (`routes/dlocal.ts:211-230`); `notificationUrl` apunta a `FRONTEND_URL/api/dlocal/webhook` (probablemente mal configurado — debería ser backend).
5. **`INTERNAL_QUEUE_TOKEN`/`x-internal-broadcast-secret` default `'change-me'`** — definir en prod.
6. **`b2bMarketplace.ts`**: API key solo chequea presencia + devuelve datos de ejemplo.
7. **Rate limiter fail-open** sin Redis (`passOnStoreError`) — en multi-instancia los límites son por proceso; `DISABLE_RATE_LIMITING=true` en `.env` actual.
8. **`server/render.yaml:27`** expone URL del proyecto Supabase real en repo.
9. **`spec_candidates.jsonl`** contiene prompts literales del usuario (gitignored pero sensible — verificar redacción como hace `capture.mjs`).
10. **Dev bypasses**: `requireAuthDevBypass`, `authenticateUserDevBypass`, `requireAdmin` bypasea todo en `NODE_ENV=development`; agent.ts ejecuta shell/file ops en sidecar bajo ese bypass.

### Corrección / drift

- **Rutas muertas en docs**: `/dashboard/my-apps`, `/dashboard/5apps` no existen en `src/app`. "Go gateway :8081" no existe. `_attic/` citado pero eliminado.
- **Datos fake en dashboards "reales"**: healthcare fallback hardcodeado, casino `DEMO`, esg `/demo` — riesgo de mostrar métricas inventadas a usuarios.
- **Demos públicas sin gate**: ~10 rutas demo/experimentales accesibles en prod sin auth.
- **Duplicaciones**: auth ×3, landings ×2 por vertical, legal ×2-3, `/api` alias duplica toda la superficie v1, `secretManager.ts` vs `secretsManager.ts`, `publicApi.js` huérfano.
- **Compose roto**: `docker-compose.yml` referencia `Dockerfile.backend` inexistente.
- **CI roto**: `ci.yml` espera puerto 3001 (real 3002), check de artefacto `dist/` que no existe (build es Next), deploy steps con `echo`. 26 workflows solapados, mayoría probablemente rotos.
- **Supabase**: `seed.sql` faltante (db reset falla), `project_id` con underscore inválido para CLI, README obsoleto (referencia archivos inexistentes), URL real hardcodeada en render.yaml.
- **Rust**: `cargo audit` reportó **56 vulnerabilidades RustSec + 43 warnings** (pendiente triage); `rust-llm-sidecar` sin tests; Ollama en CPU ~0.3 tok/s hace inviable generación grande (CodeGenerationAgent no viable para archivos ~750 líneas).
- **Raíz del repo**: ~100+ archivos sueltos (tmp__.json/ps1, videos mp4, logs, test__.db) — higiene.
- **Git**: 107 archivos modificados sin commitear; branches posiblemente no mergeados (`develop`, `feat/control-plane-rust-gateway`, etc.).

### Conocimiento no versionado

`.agents/skills/`, `.agents/rules/`, `.nervio/`, `.agents/data/`, `.devin/skills/` están **gitignored** — doctrinas, skills, estado nervioso y event stream solo existen en disco local. Si se pierde la máquina, se pierde el sistema operativo del swarm.

---

## 7. Análisis comercial

### Qué tiene valor de mercado real

1. **Fact-check API B2B** — el producto más completo comercialmente: pipeline real (19 providers, ~110 países, ClaimReview JSON-LD, veredictos), billing MP con planes+créditos, wallet, metrics de calidad, bot WhatsApp/Telegram (freemium instrumentado, pendiente credenciales). **Competencia**: ClaimBuster, Full Fact, Google Fact Check Tools, GPTZero-ish. **Diferenciación**: verificación multi-fuente con corroboración DOI/URL + fuentes estadísticas nacionales + pricing por créditos + canal bot. **Falta para vender**: landing de pricing pública clara, docs de API para developers (existe `docs/FACTCHECK_API.md`), activar bot, case studies.
2. **Research API** — 19 providers en paralelo con query planner, circuit breaker, corroboración. Backend listo y verificado; **no tiene producto/packaging** (sin landing, sin billing propio — comparte tiers con factcheck). **Falta**: decidir si es feature de factcheck o producto separado.
3. **Familias** — vertical más maduro (dashboard real + gamificación + dispositivos + DRP). Monetización: suscripción familiar MP verificada. **Falta**: app móvil/dispositivo real (child_devices enforcement existe pero el agente de dispositivo es Python legacy), contenido, marca.
4. **Escuelas/Empresas** — dashboards reales, orgs multi-tenant. **Falta**: features profundos (attendance, grades, HR), casos de uso concretos.
5. **Casino provably-fair** — backend real con RNG criptográficamente verificable, 7 juegos, plugins Godot/Unity. Play-money only. **Valor**: como white-label B2B (vitrina `/games`) o como base del vertical casino con dinero real (regulación pesada — Uruguay tiene régimen de juegos). **Falta**: pasarela de pago para apuestas reales, licencia/jurisdicción, KYC/AML.
6. **ByeBut Fusion** — multi-modelo local con delegación. Diferenciación: inferencia local-first soberana. **Falta**: benchmarks públicos, pricing (:8092 tiene billing MP implementado), caso de uso claro.
7. **Swarm de agentes + battery RAG** — la infraestructura de "desarrollo agéntico propio" es real y funciona (gates, contratos, calibración, missions). **Valor**: herramienta interna formidable; como producto (dev-tools agénticos) hay competidores fuertes (Devin, Cursor, etc.) — la diferenciación sería el stack completo integrado.
8. **Blockchain L1 + UDLP** — chain propia funcional (chain_id 8884), UDLP para govtech Uruguay con disclosure+pitch deck. **Riesgo**: mantener una L1 propia es costo enorme; UDLP sin firma crypto visible es débil para el pitch "chain vote integrity". La valuación USD 1.088B del doc es especulativa — no usar en material externo.
9. **Proof-of-Uptime** — checkpoint firmado Ed25519 + hash-chain + status page pública. Producto B2B2C de confianza. **Falta**: historial suficiente, anclaje on-chain (pendiente, bien priorizado), pricing.
10. **Patent Forge** — pipeline código→patente con prior art + sello Merkle. Meta-producto interesante. El draft generado (2026-11-12) es auto-declarado; claims genéricos sobre structs del repo — **valor real como herramienta interna, no como patente fuerte**.

### Ideas patentables (estado real)

- **28 innovaciones** en `docs/IP_REGISTRY_INDEX.md` con status "Trade Secret + Patent Pending" — **auto-asignado, sin evidencia de filing real** ante INPI/USPTO/EPO.
- Lo genuinamente distintivo y defendible: (a) el **sistema nervioso multi-agente con gates de aprobación + contracts + battery learning loop** (Nervio + swarm-harness + canonical RAG); (b) **UDLP** si se completa la firma criptográfica; (c) **BICC** (cache semántico con compresión+dedup+predicción) si hay prior art search serio; (d) **ByeBut Fusion** (delegación multi-modelo con compactación por swappeo) — espacio concurrido pero combinación interesante.
- Estrategia doc'd = defensive publication + trade secret. Razonable para pre-seed; si se busca patentes reales, priorizar 1-2 claims fuertes con abogado de PI, no 28 disclosures.

### Monetización — brechas

- Solo 4 flujos cobran de verdad. Los "productos" performance-billing, ESG certification, data subscription, consulting son **contratos/ledger sin checkout**.
- $BYE token/L2/staking: infra de ledger pero sin cripto real ni utilidad clara — riesgo de ser "blockchain theater" si se vende como tal.
- Pricing existe como SSOT (`pricing.ts`, `pricingMultiModel`) pero la mayoría de verticales no tiene checkout propio (usan el genérico family/enterprise).

---

## 8. Mapa verticales × activos

| Activo            | Fam        | Esc | Emp | Health | Gov | Retail | Casino | ESG | FactCheck | Research | Studio | GameDev | Chain |
| ----------------- | ---------- | --- | --- | ------ | --- | ------ | ------ | --- | --------- | -------- | ------ | ------- | ----- |
| Landing+Dashboard | ●          | ●   | ●   | ◐      | ○   | ○      | ◐      | ◐   | ●(API)    | ○        | ●      | ◐       | ○     |
| Express routers   | ●          | ●   | ●   | ○      | ○   | ○      | ○      | ●   | ●         | ●        | ●      | ●       | ●     |
| Prediction :8087  |            |     |     |        |     |        |        | ◐   | ●         | ●        |        |         |       |
| Autonomous :8084  | ●(interno) | ●   | ●   | ●      | ●   | ●      | ●      | ●   | ●         | ●        | ●      | ●       | ●     |
| Game-dev :8090    |            |     |     |        |     |        | ●      |     |           |          |        | ●       |       |
| Media :8083       |            |     |     |        |     |        | ◐      |     |           |          | ●      | ●       |       |
| LLM :8092         | ●          | ●   | ●   | ●      | ●   | ●      | ●      | ●   |           |          | ●      | ●       |       |
| Sidecar :8080     | ●          | ●   | ●   | ●      | ●   | ●      | ●      | ●   |           |          | ●      |         | ●     |
| Core :8091        | ●          | ●   | ●   | ●      | ●   | ●      |        | ●   |           |          |        |         | ●     |

● = soporte real · ◐ = parcial/demo · ○ = ausente. El swarm (:8084) es horizontal: sirve a todo internamente.

---

## 9. Brechas y priorización (insumo para el roadmap)

Ordenadas por (impacto comercial × urgencia × esfuerzo):

**P0 — Tapar riesgos antes de vender/exponer**

1. Cerrar `subscription-plan` (requireAuth + precio server-side).
2. Auth en `/agent` + unificar `requireAdmin`.
3. Firma obligatoria webhook dLocal + fix notificationUrl.
4. Gatear o quitar las ~10 demos públicas sin auth; quitar datos fake de dashboards (o etiquetar "demo").
5. `INTERNAL_QUEUE_TOKEN` y secrets en prod; revisar `render.yaml`.

**P1 — Activar lo que ya está construido** 6. FactCheck: credenciales del bot, `FACTCHECK_SELF_SERVE_PAID`, landing/pricing pública, primer cliente/design partner. 7. Research API: decidir packaging (standalone o bundled con factcheck). 8. Decidir vertical wedge: Familias (más maduro) vs FactCheck (más vendible) vs Casino B2B. 9. Commit de los 107 archivos pendientes + limpieza de raíz.

**P2 — Deuda estructural** 10. Unificar auth admin, deduplicar rutas (`/api` alias, auth ×3, landings ×2, legal ×2). 11. Deploy: elegir UNA plataforma, borrar workflows rotos, arreglar compose/ci.yml. 12. Versionar `.agents/`, `.nervio/` (sacar de gitignore lo que debe ser SSOT) o backup explícito. 13. `cargo audit fix` + triage de las 56 vulns; tests para `rust-llm-sidecar`. 14. Supabase: seed.sql, project_id, README, decidir tablas de servicios internos.

**P3 — Decisiones estratégicas** 15. IP: de 28 disclosures auto-declarados → elegir 1-2 para filing real con abogado. 16. L1/blockchain: ¿mantener chain propia con costo alto o usar la existente solo para Proof-of-Uptime/ESG on-chain y externalizar el resto? 17. Swarm: 11 agentes gated sin ejecución — decidir cuáles valen la pena vs apagar. 18. Ollama CPU: para producción real hace falta GPU o API externa (el LLM sidecar :8092 con llama.cpp tiene el mismo problema en CPU).

---

## 10. Métricas del repo (medidas)

| Métrica                          | Valor                                                   |
| -------------------------------- | ------------------------------------------------------- |
| Páginas Next.js                  | ~150                                                    |
| Routers Express                  | ~160 (montados en `/api/v1` + alias `/api`)             |
| Archivos routes/ server          | ~140                                                    |
| Servicios server/                | ~140                                                    |
| Tests TS (vitest)                | ~100 archivos, ~1.716 casos server + ~554 landing + e2e |
| Tests Rust                       | ~2.550+ `#[test]` en 14 crates                          |
| Sidecars Rust                    | 8 servicios + gateway + libs                            |
| Agentes swarm                    | 45 registrados / 44 contratos / ~34 con ejecución       |
| Migraciones Supabase             | 40 archivos, ~43 tablas                                 |
| Skills repo                      | 8 canónicas (+supabase ×2)                              |
| Workflows CI                     | 26 (mayoría solapados/rotos)                            |
| Docs en docs/                    | ~400+ .md (+archive ~100)                               |
| Archivos sin commitear           | 107                                                     |
| Vulns cargo audit                | 56 RustSec + 43 warnings                                |
| Providers web research           | 19 + Unpaywall                                          |
| Juegos casino provably-fair      | 7                                                       |
| Battery records (self_generated) | ~24K (dataset ~142K c/docs)                             |

---

## 11. Verificación de esta auditoría

- [x] 5 exploraciones paralelas sobre código real (no docs)
- [x] Inventario de rutas Express vs mounts reales
- [x] Inventario de sidecars vs Cargo workspace (14 members)
- [x] Monetización trazada hasta webhook/fulfillment
- [x] Claims de docs contrastados contra disco (my-apps, Go gateway, _attic, seed.sql)
- [x] No se modificó código de producto
- [x] No se tocaron secretos (solo categorías de env vars)
- [ ] Pendiente para el roadmap: verificación runtime de sidecars, triage cargo audit, revisión de los 107 archivos sin commitear

## 12. Riesgos y consideraciones de este análisis

- **Estático**: "verificado" = código wireado y completo, no ejecutado ahora. STATE.md registra verificaciones E2E previas (2026-11-20/22) que este análisis no repitió.
- **Falsos negativos posibles**: módulos marcados "sin rutas" pueden ser consumidos por otros crates; endpoints 501 pueden tener implementación parcial.
- **Claims IP**: todo el registro de patentes es interno/auto-declarado — tratar como invention disclosures, no como derechos conferidos.
- **Valuaciones**: cualquier cifra monetaria en docs (ej. UDLP) es especulativa interna.
- **Sidecars OFFLINE/ONLINE**: STATE.md (2026-11-22) verifica :8087 corriendo; AGENTS.md aún dice OFFLINE — gana STATE.md. Estado actual no re-verificado.
