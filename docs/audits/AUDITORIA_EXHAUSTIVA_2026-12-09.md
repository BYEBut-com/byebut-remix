# AUDITORÍA EXHAUSTIVA ByeBut — 2026-12-09

> Metodología: 6 subagentes de auditoría en paralelo (solo lectura) + estudio de mercado con fuentes web + verificación en vivo del enjambre (endpoints reales, pm2, logs, estado en disco). Toda afirmación cita evidencia. Fecha de corte: 2026-12-09 ~17:20 UTC.

---

## 0. RESUMEN EJECUTIVO

**Veredicto**: ByeBut es una de las bases de código más ambiciosas y técnicamente densas que puede tener un proyecto de 6 meses y 1 dev — y eso es simultáneamente su mayor activo y su mayor riesgo. El sistema **mide su propia salud mejor que el 99% de los productos** (Compass, Escuadra, 21 oráculos con resolución real, 68 agentes con contratos forzados por tests, blue-green deploy, auto-remediation) pero **no mide el éxito del producto** (cero telemetría de usuarios, cero revenue real, cero tracción).

**Los 5 números que importan**:

| Métrica | Valor | Lectura |
|---|---|---|
| Agentes ejecutables | **68** (52 contratos canónicos, coverage forzado) | Enjambre real, nodecorativo |
| Ejecuciones registradas | **17.619** en `agent_audit.jsonl` | El ciclo predict→execute→feedback corre de verdad |
| Oráculos con datos reales | **21**, ej. BTC 1.392 creados / 1.378 resueltos | Prediction engine calibrado con resolución externa |
| Verticales funcionales | **10 de 20** públicas + ~22 scaffold TierB | Mitad del portfolio es template |
| Telemetría de producto | **CERO** | No hay DAU, funnels, ni revenue tracking |

**Frase de posición**: nadie en el mercado combina multi-vertical + enjambre de agentes + oráculo de predicción + L1 propio + device-agent edge para LatAm. El riesgo no es técnico: es de foco (20+ verticales para 1 dev) y de tracción (0 usuarios por decisión deliberada).

---

## 1. LO QUE ESTÁ VERIFICADO EN VIVO (evidencia de hoy)

| Componente | Estado hoy | Evidencia |
|---|---|---|
| `byebut-sidecar` :8080 (monolito L1 + chat agentes) | ✅ healthy 20ms | session:check |
| `rust-ws-server` :8085 | ✅ | session:check |
| `rust-media-sidecar` :8083 | ✅ | session:check |
| `rust-autonomous-sidecar` :8084 | ✅ **tras blue-green heal** (estaba wedged, slot :9084 lo rescató) | rebuild log |
| `rust-prediction-sidecar` :8087 | ✅ 21 predicciones activas | `GET /api/v1/predictions` |
| `rust-sidecar-core` :8091 | ⚠️ degraded (DB unavailable, media OK) | `/health` 503→degraded |
| `rust-game-dev-sidecar` :8090 | ✅ | session:check |
| `rust-dev-core-gateway` :4040 | ✅ | session:check |
| `rust-llm-sidecar` :8092 | ✅ router UCB1 | session:check |
| Express :3102 | ⚠️ root 200, `/api/health` database:unhealthy | curl |
| `byebut-landing` :3100 | ❌ **wedged** (TCP acepta, HTTP no responde; RAM 97%) | curl timeout 15s |
| Postgres/Redis docker | ✅ up | session:check |
| scribe :8790 | ✅ up | session:check |
| Compass | observe, campo débil `innovate:0` | session:check |
| Escuadra | squareness=91, 0 críticos | session:check |
| Subagents API | ✅ 68 agentes listados con `X-Sidecar-Key` | curl :8084 |

**Incidente de sesión resuelto**: el slot activo :8084 estaba wedged (proceso online, puerto muerto). `rebuild-sidecar.mjs` detectó el puntero muerto, curó `active-routes.json` → :9084, promovió slot A a full y dejó :9084 silent. **El blue-green implementado hoy en STATE.md funcionó en producción real** — primer uso real del mecanismo.

---

## 2. EVALUACIÓN ACTIVO POR ACTIVO

### 2.1 Verticales públicas (dashboard)

| Vertical | Score | Backend | Persistencia | Notas |
|---|---|---|---|---|
| family | **Funcional** | DRP, devices, challenges | Supabase | La más madura |
| school | **Funcional** | institutions, dashboard | Supabase | |
| enterprise | **Funcional** | organizations multi-org | Supabase | |
| casino | **Funcional** | floor/status, eco-dimming | Supabase+Rust | ⚠️ NO es casino de apuestas — es eco-dimming; onboarding dice `jurisdiction:'nevada'` (inconsistencia) |
| tv-fleet | **Funcional** | smart-tv fleet, eco-dimming | Supabase | Diferenciador real |
| esg | **Funcional** | certificates, MRV | Supabase | Requiere suscripción |
| esg-certificates | **Funcional** | PDF, Merkle proof, claim | Supabase | |
| wallet | **Funcional** | L2 wallet, topup, staking | Supabase | Off-chain determinista, no custodia real |
| carbon | **Funcional** | carbon/* dashboard | Supabase | Enterprise, suscripción |
| billing | **Funcional** | Mercado Pago checkout, trial, dunning | Supabase+MP | Webhooks HMAC reales |
| nft | **Parcial** | mint (Polygon Amoy), marketplace | Supabase+Polygon | `claim-yield` → 501 honesto; Solana "próximamente" |
| zkp | **Demo** | verify Schnorr local | efímero | Sin persistencia |
| marketplace | **Scaffold** | ninguno — PACKS mock | — | |
| referrals | **Pausado** | routes existen | — | UI marca "No disponible" |
| healthcare | **Scaffold** | TierBHubDashboard template | Supabase | Sin compliance de datos de salud |
| government | **Scaffold** | TierBHubDashboard | Supabase | |
| retail | **Scaffold** | TierBHubDashboard | Supabase | |
| office | **Scaffold** | TierBHubDashboard | Supabase | |
| video-studio | Funcional **interno** | media sidecar | — | Gateado admin |
| ide | Funcional **interno** | subagents proxy | — | Gateado admin |

**~22 verticales TierB extra** en disco (ads, agro, api, content, data, energy, fintech, hospitality, identity, legal, logistics, manufacturing, marketing, nonprofit, pricing-intelligence, real-estate, revenue, sales, service, sports, swarm-trainer): todas comparten `TierBHubDashboard` — scaffold con CRUD genérico.

**Lectura**: 10 verticales realmente funcionales es un portfolio serio. El problema es que ~22 son el mismo template — parecen amplitud pero son una sola implementación replicada. Decisión estratégica pendiente: ¿se consolidan como "verticales auto-generadas" (honesto) o se invierte en 2-3 a fondo?

### 2.2 Enjambre de agentes

- **68 agentes ejecutables** en `rust-autonomous-sidecar`, 52 con contrato canónico forzado por test (`agent_contracts.rs`).
- **12 staff agents** organizativos (Néstor, Quirón, Babbage, Galeno, Tesla, Ma'at, Esculapio, Orfeo, Hefesto, Hermes, Belerofonte, Jano).
- **Ejecuciones reales**: 17.619 registros en `.agents/data/agent_audit.jsonl`; SwarmTrainer activo (sesiones con proposer↔verifier, agents "level up").
- **Ciclo predictivo REAL**: `learning_hook` postea métricas por ejecución → `rust-sidecar` las ingiere → MultiAgentCapture + CrossAgentLearning + KnowledgeGraph. PredictionBridge consulta :8087 antes de cada ejecución (visto en logs: `prediction_latency_ms=Some(3)`).
- **Oráculo = Global Oracle Grid**, NO prediction market: 21 oráculos externos (Binance BTC, Frankfurter FX con provider BCU para UYU, Open-Meteo, USGS, NASA DONKI, PocketWorld desastres) con ciclo predict→pending→resolve→`PredictionExecutionRecord` con `actual_*` medido. Health gate: resolve-rate <40% deja de crear pendientes. Datos reales hoy: BTC 1.392/1.378 resueltos, XAU 208/204, SWPC 40/38.
- **Chat con agentes**: `ByeButAgentConsole` → persona del Panteón en prompt (honesto: "hablar con", no "ejecutar tools") + `[DELEGAR?]` → `/api/v1/subagents/execute` real con poll de resultado.

### 2.3 Blockchain (rust-sidecar monolito ~34.9K líneas)

- **43 módulos blockchain**: consenso, MPC (Shamir GF(2^255-19) + FROST RFC 9591 real), HSM PKCS#11 real, SPV, rollups L2, bridge Solana, WASM VM, SVM eBPF, ZK proving, staking, carbon credits on-chain, ESG on-chain.
- **Honestidad del código** (declarada en `blockchain_l1.rs`): HSM/MPC reales; formal verification = static analysis (no formal); Solidity compiler = aproximación local; rollups = proofs locales sin challenge wiring.
- **75 handlers** `/api/v1/blockchain-l1/*` + 17 esg-onchain + endpoints $BYE L1, todo proxeado por Express (`blockchain_l1.ts`, `blockchain.ts`, `rustBridge.ts` 14 métodos).
- **Dependencia crítica**: wallet, NFT, ZKP, carbon, marketplace, identity, IDE dependen del monolito. Borrarlo rompe medio producto.

### 2.4 Repo `byebut-multiverse-blockchain-split` — RESUELTO

**Es una copia duplicada byte a byte del repo principal, sin `.git` propio.** STATE.md del split quedó en 2026-12-04 vs 2026-12-09 del principal. No hay historia que rescatar ni divergencia que integrar. **Recomendación: eliminar la carpeta** (todo el blockchain ya vive en `rust-sidecar/` del principal). Eliminarla NO rompe nada del producto — el producto nunca la referencia; son dos copias del mismo código.

### 2.5 Datos y observabilidad

- **87 migraciones Supabase**, última 2026-12-08. RLS presente. **pgvector NO implementado**.
- **Event bus**: Redis Streams `byebut:agent_events` con envelope AgentEvent (task_id, agent, latencia, repo). Fire-and-forget XADD.
- **Compass** (4 campos: connect/community/coproduce/innovate, modo observe) + **Escuadra** (10 checks, squareness=91 hoy) — miden salud del SISTEMA, no del producto.
- **CERO analytics de producto**: sin PostHog/Mixpanel/funnels/DAU. Tablas `data_analytics_subscriptions` vacías. North-star metrics de negocio inexistentes.
- **Logging no centralizado**: cada servicio a su stdout vía pm2.

### 2.6 Monetización

- **Mercado Pago real**: checkout, webhooks HMAC-SHA256, suscripciones familia (trial 7d), enterprise por seats, dunning cron, trial-end job. Stripe no existe.
- **Pricing**: `@byebut/pricing` package con planes familia/escuela/enterprise/multi-model/ESG/data/consulting + página `/pricing`.
- **Wallet $BYE L2**: balance, staking, transfers, topup packs con checkout MP — funcional (off-chain).
- **NFT**: mint en Polygon Amoy testnet + marketplace con checkout MP. Yield = 501 honesto.
- **Gaps para cobrar**: marketplace packs mock, yield NFT sin implementar, referrals pausado, change-cycle 503, billing LLM con metering pero sin wiring a cobro verificado.

### 2.7 Seguridad y compliance

**Bien**: Supabase Auth + cookie httpOnly, gate admin interno, rate limiting (auth 10/5min), CORS whitelist, Helmet, Zod validation, RLS en DB, sidecars con `X-Sidecar-Key` compartido.

**Hallazgos**:
- 🔴 **XSS en páginas legales**: ~40 `dangerouslySetInnerHTML` en terms/privacy/legal/* sin sanitizar (contenido markdown propio hoy, pero el patrón es una bomba si el contenido pasa a DB/CMS).
- 🔴 **`/api/v1/subagents/*`**: el router proxy exige admin en GETs y POSTs, pero hay que confirmar auth upstream en `loader.ts` — si falta, cualquiera ejecuta agentes (costo LLM + prompt injection).
- 🟠 **Prompt injection**: `req.body` pasa directo al sidecar sin sanitización.
- 🟠 **Vertical "casino" confusa**: es eco-dimming, no juego; onboarding hardcodea `jurisdiction:'nevada'` — riesgo regulatorio si escala como "casino".
- 🟠 **Healthcare/gov/retail/office scaffold** sin compliance de datos sensibles.
- 🟡 `/health` públicos exponen internals; ZKP payload sin schema; `claim-yield` honesto.
- 🟡 ~1.842 `unwrap()/expect()` en rust-sidecar = riesgo de panic en producción.

### 2.8 Ops y deployment

- **NO es PaaS-ready hoy**: docker-compose solo tiene 2 de 9 sidecars; falta `.env.example` en raíz (crítico); DEPLOYMENT.md desactualizado (2026-10-09, no contempla 9 sidecars).
- **21 workflows CI** (ci, rust-ci, e2e, security×4, deploy×3, valuation) — más CI del que un equipo normal tiene.
- **Backups**: scripts de DB backup + DR test existen. **Estado volátil (`.agents/data/`, `.nervio/`) NO está en backups** — riesgo DR.
- **Ranking hosting**: 1) Hetzner+Coolify ~$21/mes docker-compose completo (requiere sysadmin); 2) Railway+compose ajustado ~$130-260/mes; 3) Vercel+Render hybrid (sidecars Rust no encajan); 4) self-hosted.
- **RAM es el cuello real**: 97% en la máquina de dev; boot de sidecars tarda minutos bajo presión. En producción esto define el sizing mínimo (~8-16GB solo para sidecars).

### 2.9 Tests, performance y escala

- **~80+ archivos de test** TS + 9 benchmarks Rust + tests de contratos forzados. **Sin reporte de cobertura** — no se sabe el % real.
- TypeScript strict ON en ambos paquetes; ~6.126 `any`/`@ts-ignore` (ruido incluye falsos positivos).
- Frontend: bundle splitting por vendor (monaco/web3/charts/pdf), imágenes AVIF/WebP, compresión. Turbopack OFF por RainbowKit, service worker OFF.
- **Escala**: ~100 usuarios OK; 10K usuarios NO ready (queries sin paginar evidentes, estado en memoria, sidecars single-instance, Redis opcional).
- **Monolito rust-sidecar**: bomba de complejidad declarada (L1+ML+P2P+WASM+SVM en 34.9K líneas, excluido del workspace). Es el pasivo técnico más grande del repo.

### 2.10 UX/SEO/landing

- Landing con metadata/OG/JSON-LD completa, segment selector por vertical, code-splitting. **Pero**: sin screenshots reales, sin testimonials, sin social proof UY, sin pricing en UYU, sin robots.txt, empty states no sistemáticos, contraste WCAG no auditado, i18n solo es-AR.
- **Brecha promesa vs realidad**: la landing vende "bienestar digital/control parental" pero el portfolio real es mucho más amplio (blockchain, ESG, casino-energy). El copy no cuenta la historia más fuerte: *plataforma de decisiones verificables con IA*.

---

## 3. ESTUDIO DE MERCADO (fuentes web, dic-2026)

### 3.1 Competidores por capa — qué les falta y qué nos diferencia

| Player | Qué es | Fortalezas | Brecha que ByeBut explota |
|---|---|---|---|
| **Devin** (Cognition) | Agente coding autónomo, $20-200/mes | Cloud agents, PRs con tests | Solo coding; sin verticales de negocio, sin predicción verificable, sin device-edge |
| **Copilot** | Coding agent en GitHub, $10-100/mes | Ecosystem GitHub, multi-modelo | Horizontal tool; no plataforma |
| **Claude Code** (Anthropic) | Agente con skills/hooks, background | Extension system, computer use | Herramienta dev, no producto vertical |
| **Codex/ChatGPT** (OpenAI) | Agent + computer use | Modelos frontier, plugins | Provider, no plataforma |
| **Antigravity** (Google) | Desktop agent + Gemini 3.5 Flash | Benchmarks, Firebase | Cloud provider |
| **Grok Build** (xAI) | CLI open-source | Harness abierto, X ecosystem | Atado a X |
| **DeepSeek** | API barata $0.15/M tok | Precio, open weights | Data en China (vs soberanía UY) |
| **Vercel v0/AI SDK** | Prompt→app + agent platform | Deploy instantáneo | App builder, sin verticales ni chain |
| **Supabase** | Postgres+BaaS+MCP GA | DB+vector+auth | Sin prediction engine ni L1 |
| **Docker AI** | Sandboxes + Gordon + MCP gateway | Isolation estándar | Infra, no business logic |
| **Foundry** (Microsoft) | Agent runtime managed | Enterprise controls, M365 | Lock-in Azure |

**Ninguno tiene**: multi-vertical de negocio + enjambre con aprendizaje + oráculo con resolución medida + L1 propio + edge agent para TVs/hogares en LatAm.

### 3.2 Prediction markets / oráculos

- **Polymarket**: APIs maduras (Gamma/CLOB/Data/Relayer + WS), SDK TS — integrable como *fuente de datos*, no como competencia.
- **Kalshi**: exchange regulado CFTC, APIs abiertas.
- **Tendencia 2026**: el espacio se mueve a **agentes AI como traders** (Context V2 en Base, OmniOracle con 5 providers verificando, Gensyn Delphi con settlement por receipts). ByeBut está *alineado* con esta ola: proposer↔verifier duo + prediction engine por dominio + oráculos con resolución real es exactamente el patrón que el mercado está premiando.
- **Oportunidad**: oráculo propio + markets internos por vertical (ej. "¿la escuela X mejorará asistencia este mes?") — prediction interno como feature, no como exchange público.

### 3.3 Blockchain L1 propio vs alternativas — decisión clave

Framework 2026: L1 propio se justifica si necesitás sovereignty de reglas (curfew familiar, ESG verificable, compliance escolar), token economics propios y governance vertical. Costos: validators, bootstrap de liquidez, operación full-time.

**Recomendación del estudio**: con 1 dev y 0 tracción, el L1 completo es riesgo alto como *producto público*. PERO como **infraestructura interna de verificabilidad** (anclaje de claims, ESG proofs, auditoría inmutable) ya está implementado y es usable HOY sin necesidad de mainnet público. Camino sensato: (1) usar el L1 como backend de proofs verificables interno, (2) anclar checkpoints a L2 público (Base/Polygon — ya hay Polygon Amoy en NFT), (3) evaluar appchain/mainnet solo con PMF + funding.

### 3.4 Oportunidades blancas (priorizadas para UY/LatAm)

1. **Family governance con prueba verificable** — curfew, allowances, ESG familiar anclados on-chain. Nadie lo tiene; family trust es alto en LatAm.
2. **ESG/compliance para PYMEs LatAm** — CO2 Tracker + Mercado Pago billing + audit trails criptográficos. Persefoni/Watershed son enterprise-global, gap en PYME local (BCU/DGI).
3. **TV fleet + energía para LatAm** — device-agent en TVs + eco-dimming + predicción de consumo. Samsung/ZDF lo exploran; nadie lo productiza en la región.
4. **RegTech UY** — ZKP + identidad verificable para BCU/DGI/Agesic.
5. **Prediction-as-feature vertical** — scoring predictivo con resolución medida para escuelas (asistencia), casinos responsables (patterns), ESG (claims verificables).
6. **Healthcare LatAm edge** — MedGemma-style on-device + soberanía de datos.

### 3.5 Go-to-market LatAm

- Devtools: la documentación ES el canal de adquisición (40-60% signups). El repo tiene ~700 docs — activo enorme si se cura.
- LatAm: cold outbound flojo; referrals + WhatsApp + pilotos acotados + demo days (Cubo Itaú, ORT, CUTI) funcionan.
- Secuencia sugerida: open-source de componentes core (prediction engine, oracle grid) → contenido técnico → pilotos UY → Chile/Brasil → enterprise gov/health.

---

## 4. OPORTUNIDADES Y DECISIONES ESTRATÉGICAS

### Lo que nadie puede copiar fácil (moat real)

1. **Oracle Grid con resolución medida** — 21 fuentes externas, health gates, `PredictionExecutionRecord` con `actual_*`. Esto es un dataset de calibración que compone con el tiempo. *Ningún competidor tiene esto.*
2. **68 agentes con contratos + trainer proposer↔verifier** — el enjambre entrena y se auto-mide.
3. **Verticales funcionales reales** (family/school/enterprise/casino-energy/tv-fleet/esg/wallet/carbon/billing) — no demos.
4. **Infra de deploy seria** — blue-green con rollback, auto-remediation, Nervio leases. Nivel "equipo de 10".
5. **Patentes registradas** (6 selladas hoy) + IP registry activo.

### Decisiones que solo el humano puede tomar

| # | Decisión | Opciones | Recomendación |
|---|---|---|---|
| 1 | **Foco de verticales** | 20+ vs 2-3 a fondo | Family + School + ESG/Carbon como wedge; el resto scaffold honesto |
| 2 | **Blockchain L1** | mainnet público vs interno vs appchain | Interno verificable + anclas L2; mainnet solo con PMF |
| 3 | **Primer revenue** | MP ya funciona | Cobrar Family Premium o School piloto — el checkout YA existe |
| 4 | **Repo split blockchain** | eliminar vs mantener | **Eliminar** — es copia sin git ni valor |
| 5 | **Telemetría de producto** | seguir midiendo sistema vs producto | Implementar PostHog o similar ANTES del lanzamiento — hoy volás ciego |
| 6 | **Monolito rust-sidecar** | mantener vs split | Mantener mientras sea 1 dev; plan de split por crates cuando duela el build |
| 7 | **Renombrar "casino"** | casino vs energy-displays | Renombrar — el nombre atrae regulación de juego sin serlo |

---

## 5. RIESGOS CONSOLIDADOS (top 10)

1. 🔴 **XSS en páginas legales** (~40 dangerouslySetInnerHTML sin sanitizar) — fix con DOMPurify, horas.
2. 🔴 **Auth en proxy de subagents** — verificar middleware upstream en `loader.ts`; si falta, ejecución de agentes abierta.
3. 🔴 **0 telemetría de producto** — cada decisión de producto es a ciegas.
4. 🟠 **~1.842 unwraps en rust-sidecar** — panics en producción.
5. 🟠 **Deploy no-PaaS-ready** — sin .env.example, compose incompleto, RAM 97% local.
6. 🟠 **Estado volátil sin backup** (`.agents/data`, `.nervio`) — pérdida = pérdida de aprendizaje del enjambre.
7. 🟠 **"Casino" mal nombrado** — riesgo regulatorio gratuito.
8. 🟠 **Scope**: 20+ verticales, ~700 docs, 5.209 TODOs — el costo de contexto es real.
9. 🟡 **Marketplace/yield/referrals incompletos** — features prometidas a medias.
10. 🟡 **pgvector ausente** — la battery RAG no tiene vector search en Postgres (usa JSONL + embeddings Ollama local).

---

## 6. QUÉ HACER PRIMERO (orden sugerido)

**Esta semana (seguridad + foco)**:
1. Sanitizar XSS legal (DOMPurify) + verificar auth en `/api/v1/subagents/*`.
2. Crear `.env.example` raíz — desbloquea deploy y onboarding de cualquier agente/dev.
3. Decidir los 2-3 verticales wedge y marcar el resto como "generadas".

**Antes del primer usuario**:
4. Telemetría mínima: PostHog (o events propios → Supabase) con funnel signup→activation→paid.
5. Landing v2: screenshots reales, demo del oráculo/predictor (el diferenciador más visual), pricing UYU, social proof.
6. Piloto pago: 1 escuela o 1 familia real cobrando por Mercado Pago (el checkout ya existe).

**Después del PMF**:
7. Backup del estado del enjambre (`.agents/data`, `.nervio`) — es el activo que compone.
8. Split de rust-sidecar por crates cuando el build duela.
9. Evaluar appchain/L2 público para proofs; mainnet solo con tracción.

---

## 7. APÉNDICE — EVIDENCIA CLAVE

- Agentes vivos: `curl :8084/api/v1/subagents/agents` → 68 agentes.
- Predicciones: `curl :8087/api/v1/predictions` → 21 items con confidence/cost/time/impact.
- Oráculos: `.agents/state/oracle_stats.json` → BTC 1392/1378, XAU 208/204.
- Auditoría de ejecuciones: `.agents/data/agent_audit.jsonl` → 17.619 líneas.
- Battery canónica: `.agents/training/canonical/self_generated/*.jsonl` (~52 archivos).
- Compass: `.agents/data/compass/` · Escuadra: `.agents/data/square/`.
- Blue-green: `.local-runtime/subagent-active.json` → :8084 activo, :9084 standby.
- Reportes completos de subagentes: en transcript de sesión (6 informes detallados con archivo:línea).
