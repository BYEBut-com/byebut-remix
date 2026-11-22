# Análisis 48h ByeBut Remix + Roadmap hacia loop de excelencia máxima

> **Fecha**: 2026-11-20  
> **Alcance**: Commits del 2026-11-19 al 2026-11-20 (27 commits)  
> **Wedge comercial elegido**: FactCheck B2B  
> **Método**: Análisis estático del repo, reportes de wiring/auditoría, git log, lectura de código y docs. No incluye producción real ni deploys.

---

## Resumen ejecutivo

El repo `ByeBut Remix` acumula en 48 horas un ecosistema fullstack (Next.js + Express + Rust sidecars + Supabase/Postgres + Redis) con múltiples productos y activos tecnológicos. Esta entrega produce un inventario exhaustivo, un análisis técnico-comercial de cada activo, un mapa de mercados/verticals, un gap analysis cauteloso frente a competencia, un roadmap en fases con gates medibles, métricas de velocidad de desarrollo y feedback de orquestación.

**Hallazgos clave:**

- **27 commits** en 48 horas con alta densidad de features: monetización, casino B2B, swarm intelligence, research API, landing polish.
- **FactCheck B2B** es el candidato comercial más cercano: API con tiers, billing Mercado Pago, ClaimReview, docs.
- **Casino play-money** tiene UI completa y engine provably-fair, pero es play-money/B2B content, no apuestas reales.
- **Swarm** tiene 42 agentes registrados, 11 con ejecuciones, 31 sin muestras. Métricas reales pero muestras pequeñas.
- **Family Safety** tiene UX más completa pero requiere verificar fiabilidad del agente Python y activación.
- **Studio** es MVP interno/admin con LLM local, quotas y battery integration.
- **Observabilidad** configurada pero no viva localmente (Prometheus/Alertmanager/Grafana no disponibles).
- **Claims públicos** deben alinearse con evidencia: marketplace de carbono devuelve 501, algunos dashboards usan datos demo.

---

## Supuestos y decisiones confirmadas

- **Wedge comercial**: FactCheck B2B (API de verificación de afirmaciones con ClaimReview, tiers, billing Mercado Pago).
- **Profundidad**: Análisis + roadmap completo.
- **Formato**: Plan file en `~/.devin/plans/` + este documento versionado en `docs/`.
- **Cloud**: Incluye análisis comparativo de plataformas (Railway, Vercel+Render, Hetzner+Coolify) con costos y trade-offs.

---

## 1. Inventario de las últimas 48 horas

Commits identificados (27 en total, 2026-11-19 a 2026-11-20):

| Commit   | Fecha      | Tema                                                                            | Archivos clave                                                 |
| -------- | ---------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| ffb93f04 | 2026-11-19 | Monetización: FactCheck self-serve billing, Studio gallery, límites por plan    | `server/routes/factcheckBilling.ts`, `server/routes/studio.ts` |
| e1df0432 | 2026-11-19 | Sidecars acumulados: casino games, autopilot, oráculos, LLM sidecar, swarm gate | `rust-*/src`                                                   |
| b24d6496 | 2026-11-19 | Landing: módulos dashboard/admin/concierge + hooks de contenido                 | `landing-next/src/app`                                         |
| 008f7e19 | 2026-11-19 | Docs, reportes, training data canónico y scripts                                | `docs/`, `reports/`                                            |
| e08e76e4 | 2026-11-19 | Prettier sweep final                                                            | varios                                                         |
| 47103236 | 2026-11-20 | Surgeon: loop autónomo de cirugía de código 100% local                          | `server/services/surgeonAgent.ts`                              |
| 2042ceb4 | 2026-11-20 | CI deploy: self-hosted runner inmune a billing limit                            | `.github/workflows`                                            |
| b0f28f6a | 2026-11-20 | Game-dev: casino B2B provably-fair + red de referidos Kinship                   | `rust-game-dev-sidecar`, `landing-next` casino UI              |
| cbd03864 | 2026-11-20 | Swarm: panel intelligence en landing + wiring surgeon/autorouter                | `landing-next`, `server/routes`                                |
| 96775502 | 2026-11-20 | Swarm: agent contracts + capacity export/restore + readiness sidecars           | `rust-autonomous-sidecar`, `server/routes/health.ts`           |
| 991ef672 | 2026-11-20 | Fix FactCheck checkout same-origin con credenciales de sesión                   | `server/routes/factcheckBilling.ts`                            |
| 2a775b8d | 2026-11-20 | Landing: avatares guía, experiencia orbita y polish de secciones                | `landing-next/src/components`                                  |
| d9a256c8 | 2026-11-20 | Casino: baccarat provably-fair + endpoint /contracts del swarm                  | `rust-game-dev-sidecar`, `rust-autonomous-sidecar`             |
| 8d3ab638 | 2026-11-20 | Chore: reportes de auditoría, training data canónico y workflows                | `reports/`, `.agents/training`                                 |
| fbedaf9f | 2026-11-20 | Casino: CasinoGameAgent reenvía pick/baccarat_bets + stats live                 | `rust-autonomous-sidecar`                                      |
| 55ed115a | 2026-11-20 | Swarm: smoke probes de agentes + persistencia automática del event bus          | `rust-autonomous-sidecar`                                      |
| f14e1fb4 | 2026-11-20 | Docs: inventario del ecosistema de skills                                       | `docs/SKILLS_INVENTORY.md`                                     |
| 17f713dd | 2026-11-20 | Prediction: research service multi-fuente (19 providers) + tuning               | `rust-prediction-sidecar`                                      |
| dad7f277 | 2026-11-20 | Chore swarm: sweep de tuning de subagentes + rustfmt                            | `rust-autonomous-sidecar`                                      |
| 0dc25296 | 2026-11-20 | Docs: estado volátil a docs/STATE.md + archive                                  | `docs/STATE.md`, `AGENTS.md`                                   |
| 36087325 | 2026-11-20 | Landing: casino game-feel + avatar3d mascot                                     | `landing-next` casino UI                                       |
| 9fe2c662 | 2026-11-20 | Chore: reportes de drift/auditoría + training data                              | `reports/`, `.agents/training`                                 |
| e677560b | 2026-11-20 | Test contracts: drift checks doc↔código en agent_contracts                      | `rust-autonomous-sidecar`                                      |
| 461f6bdc | 2026-11-20 | Swarm: mission deductor + misiones versionadas                                  | `rust-autonomous-sidecar`, `.agents/missions`                  |
| bc0e26db | 2026-11-20 | Swarm: publish_custom al event bus + UI de smoke probes                         | `rust-autonomous-sidecar`, `landing-next`                      |
| 804a5dfc | 2026-11-20 | Swarm: métricas Prometheus del smoke + card en dashboard + alertas              | `rust-autonomous-sidecar`, `monitoring/`                       |

---

## 2. Inventario de activos técnicos y comerciales

### 2.1 FactCheck API

| Campo                  | Valor                                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut FactCheck API                                                                                                              |
| **Descripción**        | API de verificación de afirmaciones con fuentes nacionales/web, ClaimReview JSON-LD, tiers y billing Mercado Pago.                |
| **Runtime**            | `rust-prediction-sidecar` (:8087) + Express proxy (`server/routes/factcheckBilling.ts`)                                           |
| **Entrypoint**         | `POST /api/v1/factcheck`, `POST /api/v1/factcheck/billing/checkout`                                                               |
| **Consumidor**         | API B2B, landing `/factcheck`                                                                                                     |
| **Endpoints clave**    | `/api/v1/factcheck`, `/api/v1/factcheck/billing/checkout`, `/api/v1/factcheck/billing/plans`, `/api/v1/factcheck/billing/webhook` |
| **Autenticación**      | Bearer token o `x-api-key` (tiers free/pro/enterprise)                                                                            |
| **Persistencia**       | SQLite local para keys/usage/requests; Postgres para billing                                                                      |
| **Tests**              | No hay tests E2E de billing verificados                                                                                           |
| **Nivel de evidencia** | **Verificado localmente** (endpoints responden, billing code existe, docs completos)                                              |
| **SKU comercial**      | API B2B con tiers: free (30 req/día), pro (USD 49/mes, 1.000 req/día), business (USD 299/mes, 10.000 req/día)                     |
| **Mercado objetivo**   | Medios, equipos de compliance, plataformas de contenido, fact-checkers regionales                                                 |
| **Blockers**           | Pago end-to-end no verificado, precisión no medida a escala, persistencia multi-instancia no probada                              |

### 2.2 Web Research API

| Campo                  | Valor                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Web Research API                                                                                                         |
| **Descripción**        | Servicio multi-fuente de investigación web con 19 providers, query planner, circuit breaker, caché, dedup, corroboration.       |
| **Runtime**            | `rust-prediction-sidecar` (:8087)                                                                                               |
| **Entrypoint**         | `POST /api/v1/predictions/research/query`, `GET /api/v1/predictions/research/sources`, `GET /api/v1/predictions/research/usage` |
| **Consumidor**         | API B2B, agentes internos (WebSearchAgent, DocumentationAgent)                                                                  |
| **Endpoints clave**    | `/api/v1/predictions/research/*`                                                                                                |
| **Autenticación**      | `BYEBUT_RESEARCH_API_KEYS` (tiers free/pro/enterprise)                                                                          |
| **Persistencia**       | Caché TTL 10min en memoria; provider_matrix en respuesta                                                                        |
| **Tests**              | Verificado en vivo 2026-11-20: `/sources` devuelve 20 providers, `/query` con latencias reales                                  |
| **Nivel de evidencia** | **Verificado localmente**                                                                                                       |
| **SKU comercial**      | API B2B de research multi-provider                                                                                              |
| **Mercado objetivo**   | Desarrolladores, académicos, equipos de datos, agentes IA                                                                       |
| **Blockers**           | No hay billing propio (usa keys manuales), rate limiting por provider no exhaustivo                                             |

### 2.3 ByeBut Studio

| Campo                  | Valor                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Studio                                                                                                                    |
| **Descripción**        | Generador de aplicaciones full-stack por lenguaje natural: prompt → blueprint → app → verificación → repair LLM local → battery. |
| **Runtime**            | Express (`server/routes/studio.ts`) + Ollama local + `rust-sidecar` generators                                                   |
| **Entrypoint**         | `POST /api/v1/studio/interpret`, `POST /api/v1/studio/generate`, `GET /api/v1/studio/gallery`                                    |
| **Consumidor**         | IDE interno (`/ide/studio`), admins                                                                                              |
| **Endpoints clave**    | `/api/v1/studio/*`, `/api/v1/studio/generators/*`                                                                                |
| **Autenticación**      | `requireAuth` + `requireAdmin` para algunas rutas; quota por plan                                                                |
| **Persistencia**       | Memoria en modo testing; `generated_apps` table para preview/download                                                            |
| **Tests**              | No hay tests E2E de generación completa verificados                                                                              |
| **Nivel de evidencia** | **MVP interno** — funciona pero es admin-only, output en memoria                                                                 |
| **SKU comercial**      | Herramienta interna o SaaS futuro (no público aún)                                                                               |
| **Mercado objetivo**   | Desarrolladores, no-code builders, equipos de prototipado                                                                        |
| **Blockers**           | Persistencia efímera, preview depende de DB row, no autoservicio                                                                 |

### 2.4 Casino B2B play-money

| Campo                  | Valor                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Games (Casino play-money)                                                                                          |
| **Descripción**        | Engine de juegos provably-fair (slots, roulette, crash, dice, baccarat) con commit-reveal, UI completa, skins, audio, 3D. |
| **Runtime**            | `rust-game-dev-sidecar` (:8090) + Express proxy (`server/routes/game_dev.ts`) + Next.js UI                                |
| **Entrypoint**         | `/api/v1/game-dev/casino/games`, `/api/v1/game-dev/casino/games/{id}/play`, `/verify`                                     |
| **Consumidor**         | UI `/ide/casino`, potencial B2B licensing                                                                                 |
| **Endpoints clave**    | `/api/v1/game-dev/casino/*`                                                                                               |
| **Autenticación**      | `authenticateUserDevBypass` (dev) / `requireAuth` (prod)                                                                  |
| **Persistencia**       | Estado de juegos en memoria; catálogo en `reports/casino-catalog.jsonl`                                                   |
| **Tests**              | Verificación provably-fair implementada; no hay tests de carga                                                            |
| **Nivel de evidencia** | **Verificado localmente** — UI completa, engine determinista, fairness verificable                                        |
| **SKU comercial**      | White-label casino content engine (play-money/B2B)                                                                        |
| **Mercado objetivo**   | Operadores de casino licenciados, streamers, social casino apps, aggregators                                              |
| **Blockers**           | No es apuestas reales, no hay wallet/custodia, licensing no verificado, persistencia en memoria                           |

### 2.5 Swarm / Subagent Orchestrator

| Campo                  | Valor                                                                                                                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Swarm (Subagent Orchestrator)                                                                                                         |
| **Descripción**        | Orquestador de 42 subagentes con contratos, event bus Redis Streams, smoke probes, métricas Prometheus, mission deductor, prediction bridge. |
| **Runtime**            | `rust-autonomous-sidecar` (:8084)                                                                                                            |
| **Entrypoint**         | `POST /api/v1/subagents/execute`, `GET /api/v1/subagents/capacity`, `GET /api/v1/subagents/contracts`                                        |
| **Consumidor**         | Dashboard interno `/admin/internal/swarm-intelligence`, agentes entre sí                                                                     |
| **Endpoints clave**    | `/api/v1/subagents/*`, `/api/v1/autonomous/*`                                                                                                |
| **Autenticación**      | `SIDECAR_API_KEY` server-side                                                                                                                |
| **Persistencia**       | Redis Streams `byebut:agent_events` + autosave/restore de stats                                                                              |
| **Tests**              | Smoke probes implementados; 11/42 agentes con ejecuciones registradas                                                                        |
| **Nivel de evidencia** | **Operativo parcial** — métricas reales pero muestras pequeñas, predictor heurístico                                                         |
| **SKU comercial**      | Infraestructura interna (no producto público)                                                                                                |
| **Mercado objetivo**   | Interno: aceleración de desarrollo, observabilidad de agentes                                                                                |
| **Blockers**           | 31 agentes sin muestras, predictor no calibrado, persistencia depende de Redis                                                               |

### 2.6 Family Safety / Device Management

| Campo                  | Valor                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Family Safety                                                                               |
| **Descripción**        | Gestión de dispositivos familiares, límites de pantalla, bienestar digital, dashboards por sector. |
| **Runtime**            | Express (`server/routes/devices-unified.ts`) + `device-agent/` Python + Supabase                   |
| **Entrypoint**         | `/api/v1/devices/*`, `/api/v1/dashboard/*`                                                         |
| **Consumidor**         | Dashboards `/dashboard/family`, `/dashboard/school`, etc.                                          |
| **Endpoints clave**    | `/api/v1/devices/register`, `/heartbeat`, `/api/v1/dashboard/stats`                                |
| **Autenticación**      | Supabase Auth + JWT                                                                                |
| **Persistencia**       | Postgres `devices_unified`, Redis heartbeat                                                        |
| **Tests**              | No hay E2E de dos dispositivos verificado                                                          |
| **Nivel de evidencia** | **Producto con flujo reconocible** — UX completa, pero fiabilidad no probada                       |
| **SKU comercial**      | Suscripción familiar B2C/B2B                                                                       |
| **Mercado objetivo**   | Familias, escuelas, empresas (bienestar laboral)                                                   |
| **Blockers**           | Agente Python no verificado en todos los OS, offline sync no probado, retención desconocida        |

### 2.7 Game Dev Sidecar

| Campo                  | Valor                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| **Nombre**             | ByeBut Game Dev                                                                                        |
| **Descripción**        | Generación de assets, diseño, traducción de código para Unity/Unreal/Godot, learning engine.           |
| **Runtime**            | `rust-game-dev-sidecar` (:8090)                                                                        |
| **Entrypoint**         | `/api/v1/game-dev/{unity,unreal,godot}/generate`, `/api/v1/assets/generate`, `/api/v1/game-dev/design` |
| **Consumidor**         | Plugins Unity/Godot, equipo interno                                                                    |
| **Endpoints clave**    | `/api/v1/game-dev/*`, `/api/v1/assets/*`                                                               |
| **Autenticación**      | `SIDECAR_API_KEY`                                                                                      |
| **Persistencia**       | Assets en memoria; history JSONL opcional                                                              |
| **Tests**              | Plugin Godot E2E verificado; Unity no compilado                                                        |
| **Nivel de evidencia** | **Prototipo técnico** — funciona pero sin consumidores externos                                        |
| **SKU comercial**      | Toolkit para estudios de juegos (futuro)                                                               |
| **Mercado objetivo**   | Game developers, estudios indie, creadores                                                             |
| **Blockers**           | Sin SDK consumers, assets en memoria, LLM depende de Ollama local                                      |

### 2.8 Media Sidecar

| Campo                  | Valor                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Media (Neural Media Studio)                                                 |
| **Descripción**        | Generación de imágenes/videos, fusion engines, asset postprocess.                  |
| **Runtime**            | `rust-media-sidecar` (:8083)                                                       |
| **Entrypoint**         | `/api/v1/media/generate-image`, `/api/v1/media/generate-video`, `/api/v1/fusion/*` |
| **Consumidor**         | Game-dev sidecar, contenido marketing                                              |
| **Endpoints clave**    | `/api/v1/media/*`, `/api/v1/fusion/*`                                              |
| **Autenticación**      | `SIDECAR_API_KEY`                                                                  |
| **Persistencia**       | Outputs en memoria/disco local                                                     |
| **Tests**              | Generación de assets verificada (PNG/JPG real ~7s)                                 |
| **Nivel de evidencia** | **Verificado localmente** para generación básica                                   |
| **SKU comercial**      | Componente de Game Dev o Marketing Studio                                          |
| **Mercado objetivo**   | Creadores de contenido, game developers                                            |
| **Blockers**           | No está proxied completamente vía Express, carbon footprint es estimación          |

### 2.9 Blockchain L1 / Monolito

| Campo                  | Valor                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------ |
| **Nombre**             | ByeBut Blockchain L1                                                                 |
| **Descripción**        | Blockchain L1 con ~49 archivos, UDLP, HSM/MPC parcial, ESG on-chain.                 |
| **Runtime**            | `rust-sidecar` (:8080)                                                               |
| **Entrypoint**         | `/api/v1/blockchain/*`, `/blockchain-l1/*`, `/esg-onchain/*`                         |
| **Consumidor**         | Wallet, tokens, ESG on-chain                                                         |
| **Endpoints clave**    | `/api/v1/blockchain/*`                                                               |
| **Autenticación**      | `SIDECAR_API_KEY`                                                                    |
| **Persistencia**       | Estado blockchain local                                                              |
| **Tests**              | Compila y responde; muchos módulos huérfanos                                         |
| **Nivel de evidencia** | **Infraestructura avanzada** — compila pero con componentes simulados/flags honestos |
| **SKU comercial**      | No definido — riesgo regulatorio si se tokeniza                                      |
| **Mercado objetivo**   | Web3, tokenización, ESG on-chain                                                     |
| **Blockers**           | Muchos módulos no wireados, HSM/MPC parcial, no es producto terminado                |

### 2.10 Sidecar Core

| Campo                  | Valor                                                                     |
| ---------------------- | ------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Core Sidecar                                                       |
| **Descripción**        | Core modules: Nuclear ×6, wellness, DRP, ESG reporting, blind relay, CO2. |
| **Runtime**            | `rust-sidecar-core` (:8091)                                               |
| **Entrypoint**         | `/api/v1/*` (42 rutas)                                                    |
| **Consumidor**         | Express proxies parciales                                                 |
| **Endpoints clave**    | `/api/v1/co2/*`, `/api/v1/esg/*`, `/api/v1/blind-relay/*`                 |
| **Autenticación**      | `SIDECAR_API_KEY`                                                         |
| **Persistencia**       | Varía por módulo                                                          |
| **Tests**              | 0 rutas proxied según wiring audit                                        |
| **Nivel de evidencia** | **Parcial** — compila pero poco wiring a Express                          |
| **SKU comercial**      | No definido                                                               |
| **Mercado objetivo**   | Interno o futuro B2B                                                      |
| **Blockers**           | Sin proxies Express, sin consumidores claros                              |

### 2.11 Prediction Sidecar

| Campo                  | Valor                                                                             |
| ---------------------- | --------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Prediction Engine                                                          |
| **Descripción**        | Motores de predicción por dominio, factcheck, research, battery, market research. |
| **Runtime**            | `rust-prediction-sidecar` (:8087)                                                 |
| **Entrypoint**         | `/api/v1/predictions/*`, `/api/v1/factcheck/*`, `/api/v1/battery/*`               |
| **Consumidor**         | FactCheck, Research, Studio, agentes                                              |
| **Endpoints clave**    | `/api/v1/predictions/*`, `/api/v1/factcheck/*`, `/api/v1/battery/*`               |
| **Autenticación**      | API keys por servicio                                                             |
| **Persistencia**       | Battery JSONL, datasets canónicos                                                 |
| **Tests**              | Verificado en vivo para research/factcheck                                        |
| **Nivel de evidencia** | **Verificado localmente**                                                         |
| **SKU comercial**      | Parte de FactCheck/Research APIs                                                  |
| **Mercado objetivo**   | B2B APIs                                                                          |
| **Blockers**           | Precision no medida a escala, calibración pendiente                               |

### 2.12 ESG / Carbon

| Campo                  | Valor                                                                      |
| ---------------------- | -------------------------------------------------------------------------- |
| **Nombre**             | ByeBut ESG / Carbon                                                        |
| **Descripción**        | Tracking CO2, ESG reporting, carbon credits, certificados, tokenización.   |
| **Runtime**            | Express routes + `rust-sidecar-core` + dashboards                          |
| **Entrypoint**         | `/api/v1/esg/*`, `/api/v1/carbon/*`, `/api/v1/marketplace/*`               |
| **Consumidor**         | Dashboards `/dashboard/esg`, `/dashboard/carbon`, `/dashboard/marketplace` |
| **Endpoints clave**    | `/api/v1/esg/*`, `/api/v1/carbon-marketplace/*`                            |
| **Autenticación**      | `requireAuth` + subscription check                                         |
| **Persistencia**       | Postgres + sidecar state                                                   |
| **Tests**              | Marketplace buy devuelve 501 SETTLEMENT_UNAVAILABLE                        |
| **Nivel de evidencia** | **Parcial** — reporting existe, marketplace no transacciona                |
| **SKU comercial**      | ESG reporting SaaS (futuro), carbon marketplace (no listo)                 |
| **Mercado objetivo**   | Empresas ESG, gobiernos, ONGs                                              |
| **Blockers**           | Settlement no implementado, datos demo en algunos dashboards               |

### 2.13 Wallet / Layer2 / Tokens

| Campo                  | Valor                                                                       |
| ---------------------- | --------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Wallet / Layer2                                                      |
| **Descripción**        | Billetera L2, staking, transfers, tokens BYE, rewards.                      |
| **Runtime**            | Express (`server/routes/layer2Wallet.ts`, `tokens.ts`) + blockchain sidecar |
| **Entrypoint**         | `/api/v1/layer2/wallet`, `/api/v1/layer2/transfer`, `/api/v1/tokens/*`      |
| **Consumidor**         | Dashboard `/dashboard/wallet`                                               |
| **Endpoints clave**    | `/api/v1/layer2/*`, `/api/v1/tokens/*`                                      |
| **Autenticación**      | `requireAuth`                                                               |
| **Persistencia**       | Postgres + blockchain state                                                 |
| **Tests**              | No hay tests de transferencia real verificados                              |
| **Nivel de evidencia** | **Parcial** — UI existe, backend no verificado E2E                          |
| **SKU comercial**      | Economía interna (riesgo regulatorio)                                       |
| **Mercado objetivo**   | Usuarios internos, futuro Web3                                              |
| **Blockers**           | Regulación, custodia, no es producto público                                |

### 2.14 Marketplace

| Campo                  | Valor                                                                 |
| ---------------------- | --------------------------------------------------------------------- |
| **Nombre**             | ByeBut Marketplace                                                    |
| **Descripción**        | Marketplace de apps, carbon credits, NFT, colecciones.                |
| **Runtime**            | Express routes + dashboard UI                                         |
| **Entrypoint**         | `/api/v1/marketplace/*`, `/api/v1/carbon-marketplace/*`               |
| **Consumidor**         | Dashboard `/dashboard/marketplace`                                    |
| **Endpoints clave**    | `/api/v1/marketplace/listings`, `/api/v1/carbon-marketplace/listings` |
| **Autenticación**      | `requireAuth`                                                         |
| **Persistencia**       | Postgres + in-memory demo                                             |
| **Tests**              | Carbon listings son demo in-memory                                    |
| **Nivel de evidencia** | **Demo** — listings funcionan, compra no                              |
| **SKU comercial**      | No definido — no vender como operativo                                |
| **Mercado objetivo**   | Futuro                                                                |
| **Blockers**           | Settlement no implementado, datos demo                                |

### 2.15 IDE interno

| Campo                  | Valor                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut IDE                                                                              |
| **Descripción**        | IDE interno con Monaco, terminal Rust, paneles de agentes, predictions, learning loops. |
| **Runtime**            | Next.js (`/ide`, `/dashboard/ide`)                                                      |
| **Entrypoint**         | `/ide`, `/dashboard/ide`                                                                |
| **Consumidor**         | Equipo interno de desarrollo                                                            |
| **Endpoints clave**    | `/api/v1/subagents/*`, `/api/v1/agent/*`                                                |
| **Autenticación**      | Admin check                                                                             |
| **Persistencia**       | Estado local + backend                                                                  |
| **Tests**              | No hay tests E2E de IDE                                                                 |
| **Nivel de evidencia** | **Interno** — no exponer a usuarios finales                                             |
| **SKU comercial**      | No público                                                                              |
| **Mercado objetivo**   | Interno                                                                                 |
| **Blockers**           | No es producto, es herramienta interna                                                  |

### 2.16 Landing pública

| Campo                  | Valor                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Landing                                                                     |
| **Descripción**        | Landing page pública con secciones, dashboards demo, factcheck landing, casino UI. |
| **Runtime**            | Next.js (`landing-next`)                                                           |
| **Entrypoint**         | `/`, `/factcheck`, `/ide/casino`, `/dashboard/*`                                   |
| **Consumidor**         | Visitantes, usuarios registrados                                                   |
| **Endpoints clave**    | Todas las rutas públicas                                                           |
| **Autenticación**      | Pública + auth para dashboards                                                     |
| **Persistencia**       | N/A                                                                                |
| **Tests**              | No hay tests E2E de landing completa                                               |
| **Nivel de evidencia** | **Parcial** — UI rica, algunos claims no alineados con evidencia                   |
| **SKU comercial**      | Marketing + adquisición                                                            |
| **Mercado objetivo**   | Todos los verticales                                                               |
| **Blockers**           | Claims de marketplace/carbon no honestos, algunos dashboards demo                  |

### 2.17 Observability / Metrics

| Campo                  | Valor                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Observability                                                               |
| **Descripción**        | Métricas Express, race conditions, Prometheus rules, Alertmanager, Grafana config. |
| **Runtime**            | Express middleware + `monitoring/` + sidecar alerts                                |
| **Entrypoint**         | `/api/v1/metrics`, `/api/metrics`, `/metrics`                                      |
| **Consumidor**         | Admin, ObservabilityAgent                                                          |
| **Endpoints clave**    | `/api/v1/metrics`, `/api/v1/metrics/race-conditions`                               |
| **Autenticación**      | `requireAuth` + `requireAdmin`                                                     |
| **Persistencia**       | Memoria (métricas), Redis (eventos)                                                |
| **Tests**              | Prometheus/Alertmanager/Grafana no disponibles localmente                          |
| **Nivel de evidencia** | **Configurado pero no vivo** — reglas existen, alertas no operativas               |
| **SKU comercial**      | No público                                                                         |
| **Mercado objetivo**   | Interno                                                                            |
| **Blockers**           | Stack de observabilidad no desplegado                                              |

### 2.18 Event Bus / Redis Streams

| Campo                  | Valor                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Event Bus                                                                              |
| **Descripción**        | Pub/sub Redis Streams `byebut:agent_events`, stats por agente, persistencia autosave/restore. |
| **Runtime**            | `rust-shared-modules/src/events` + `event_hub.rs` (:8084)                                     |
| **Entrypoint**         | `GET /api/v1/subagents/events`                                                                |
| **Consumidor**         | Swarm agents, ObservabilityAgent, dashboards                                                  |
| **Endpoints clave**    | `/api/v1/subagents/events`, `/api/v1/subagents/capacity`                                      |
| **Autenticación**      | `SIDECAR_API_KEY`                                                                             |
| **Persistencia**       | Redis Streams + autosave file                                                                 |
| **Tests**              | Persistencia implementada; replay no completamente probado                                    |
| **Nivel de evidencia** | **Operativo** con persistencia parcial                                                        |
| **SKU comercial**      | Infraestructura interna                                                                       |
| **Mercado objetivo**   | Interno                                                                                       |
| **Blockers**           | Replay desde `$` por defecto, puede perder eventos en restart                                 |

### 2.19 Knowledge Battery

| Campo                  | Valor                                                                  |
| ---------------------- | ---------------------------------------------------------------------- |
| **Nombre**             | ByeBut Knowledge Battery                                               |
| **Descripción**        | Recorder SFT+dedup, quality gate, fine-tune export, regulator cada 6h. |
| **Runtime**            | `rust-shared-modules/src/learning/battery.rs` (:8087)                  |
| **Entrypoint**         | `GET/POST /api/v1/battery/*`                                           |
| **Consumidor**         | Studio, agentes, fine-tuning pipeline                                  |
| **Endpoints clave**    | `/api/v1/battery/*`                                                    |
| **Autenticación**      | API keys                                                               |
| **Persistencia**       | JSONL canónicos en `.agents/training/canonical/`                       |
| **Tests**              | Schema corregido; records verificados                                  |
| **Nivel de evidencia** | **Operativo** — datos reales, pero calidad no medida                   |
| **SKU comercial**      | Infraestructura de aprendizaje                                         |
| **Mercado objetivo**   | Interno                                                                |
| **Blockers**           | No hay fine-tuning real ejecutado, datos sin curación de calidad       |

### 2.20 Agent Contracts

| Campo                                                 | Valor                                                                            |
| ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Nombre**                                            | ByeBut Agent Contracts                                                           |
| **Descripción**                                       | Contrato por agente: propósito, task_types, I/O, límites, write_scope, fallback. |
| **Runtime**                                           | `rust-autonomous-sidecar/src/agent_contracts.rs`                                 |
| **Entrypoint**                                        | `GET :8084/api/v1/subagents/contracts`                                           |
| **Consumidor**                                        | Swarm orchestrator, tests de drift                                               |
| **Endpoints clave**                                   | `/api/v1/subagents/contracts`                                                    |
| **Autenticación**                                     | `SIDECAR_API_KEY`                                                                |
| **PersistenciaLos contratos están en código, no en DB |
| **Tests**                                             | `cargo test --lib agent_contracts` fuerza cobertura                              |
| **Nivel de evidencia**                                | **Verificado** — drift checks implementados                                      |
| **SKU comercial**                                     | Infraestructura interna                                                          |
| **Mercado objetivo**                                  | Interno                                                                          |
| **Blockers**                                          | Ninguno crítico                                                                  |

### 2.21 Nervio

| Campo                  | Valor                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Nervio                                                                      |
| **Descripción**        | Sistema nervioso multi-agente: CLI, células de dominio, hooks pre/post, event bus. |
| **Runtime**            | `rust-sidecar/crates/nervio` + `.nervio/nervio.toml`                               |
| **Entrypoint**         | `nervio` CLI, `POST :8080/api/swarm/nervio/event`                                  |
| **Consumidor**         | Agentes, orquestador                                                               |
| **Endpoints clave**    | `/api/swarm/nervio/event`                                                          |
| **Autenticación**      | `SIDECAR_API_KEY`                                                                  |
| **Persistencia**       | Config TOML + eventos                                                              |
| **Tests**              | Gate bloqueante opt-in `BYEBUT_NERVIO_GATE=on`                                     |
| **Nivel de evidencia** | **Operativo** — hooks implementados                                                |
| **SKU comercial**      | Infraestructura interna                                                            |
| **Mercado objetivo**   | Interno                                                                            |
| **Blockers**           | Gate opt-in, no obligatorio                                                        |

### 2.22 Surgeon Agent

| Campo                  | Valor                                                 |
| ---------------------- | ----------------------------------------------------- |
| **Nombre**             | ByeBut Surgeon Agent                                  |
| **Descripción**        | Loop autónomo de cirugía de código 100% local ($0).   |
| **Runtime**            | `server/services/surgeonAgent.ts`                     |
| **Entrypoint**         | Integrado en workflows de desarrollo                  |
| **Consumidor**         | Equipo interno                                        |
| **Endpoints clave**    | N/A (servicio interno)                                |
| **Autenticación**      | N/A                                                   |
| **Persistencia**       | Logs y reportes                                       |
| **Tests**              | No hay tests específicos                              |
| **Nivel de evidencia** | **Operativo local** — $0 cost, pero no verificado E2E |
| **SKU comercial**      | Herramienta interna                                   |
| **Mercado objetivo**   | Interno                                               |
| **Blockers**           | No documentado completamente                          |

### 2.23 AutoRouter / AgentInstinct

| Campo                  | Valor                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut AutoRouter                                                                           |
| **Descripción**        | Selección automática de agentes basada en predicción heurística (75% éxito, 25% velocidad). |
| **Runtime**            | Dentro de `rust-autonomous-sidecar`                                                         |
| **Entrypoint**         | `resolve_agent_with_prediction`, `execute_for_agent`                                        |
| **Consumidor**         | Swarm orchestrator                                                                          |
| **Endpoints clave**    | N/A (interno)                                                                               |
| **Autenticación**      | N/A                                                                                         |
| **Persistencia**       | Prediction feedback JSONL                                                                   |
| **Tests**              | No calibra calidad, solo heurística                                                         |
| **Nivel de evidencia** | **Parcial** — funciona pero no probado que mejore resultados                                |
| **SKU comercial**      | Infraestructura interna                                                                     |
| **Mercado objetivo**   | Interno                                                                                     |
| **Blockers**           | Predictor no calibrado, confianza baja con pocas muestras                                   |

### 2.24 Mission Deducer

| Campo                  | Valor                                                                         |
| ---------------------- | ----------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Mission Deducer                                                        |
| **Descripción**        | Deducce misiones desde eventos del swarm, versionadas en `.agents/missions/`. |
| **Runtime**            | `rust-autonomous-sidecar/src/subagents/mission_deducer.rs`                    |
| **Entrypoint**         | Integrado en orchestrator                                                     |
| **Consumidor**         | Swarm agents                                                                  |
| **Endpoints clave**    | N/A (interno)                                                                 |
| **Autenticación**      | N/A                                                                           |
| **Persistencia**       | `.agents/missions/*.json`                                                     |
| **Tests**              | Misiones versionadas: casino-e2e, release-check, swarm-self-audit             |
| **Nivel de evidencia** | **Operativo** — misiones reales definidas                                     |
| **SKU comercial**      | Infraestructura interna                                                       |
| **Mercado objetivo**   | Interno                                                                       |
| **Blockers**           | Deducce puede ser ruidoso                                                     |

### 2.25 Smoke Probes

| Campo                  | Valor                                                                         |
| ---------------------- | ----------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Smoke Probes                                                           |
| **Descripción**        | Probes de salud de agentes, métricas Prometheus, alertas, UI de smoke probes. |
| **Runtime**            | `rust-autonomous-sidecar` + `monitoring/`                                     |
| **Entrypoint**         | `GET /api/v1/subagents/smoke`, métricas Prometheus                            |
| **Consumidor**         | Dashboard, alertas                                                            |
| **Endpoints clave**    | `/api/v1/subagents/smoke`                                                     |
| **Autenticación**      | `SIDECAR_API_KEY`                                                             |
| **Persistencia**       | Métricas en Prometheus format                                                 |
| **Tests**              | Prometheus no desplegado localmente                                           |
| **Nivel de evidencia** | **Configurado** — métricas existen, alertas no operativas                     |
| **SKU comercial**      | Infraestructura interna                                                       |
| **Mercado objetivo**   | Interno                                                                       |
| **Blockers**           | Stack de observabilidad no vivo                                               |

### 2.26 Landing dashboards por sector

| Campo                  | Valor                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Nombre**             | ByeBut Sector Dashboards                                                                                              |
| **Descripción**        | Dashboards para family, school, enterprise, healthcare, government, retail, casino, esg, carbon, wallet, marketplace. |
| **Runtime**            | Next.js (`landing-next/src/app/dashboard/*`)                                                                          |
| **Entrypoint**         | `/dashboard/family`, `/dashboard/school`, etc.                                                                        |
| **Consumidor**         | Usuarios por sector                                                                                                   |
| **Endpoints clave**    | `/api/v1/dashboard/*`                                                                                                 |
| **Autenticación**      | Supabase Auth + roles                                                                                                 |
| **Persistencia**       | Postgres + sidecars                                                                                                   |
| **Tests**              | Algunos usan datos demo (healthcare, casino metrics)                                                                  |
| **Nivel de evidencia** | **Mixto** — family/school/enterprise tienen datos reales potenciales; healthcare/casino usan demo fallback            |
| **SKU comercial**      | Parte de productos por vertical                                                                                       |
| **Mercado objetivo**   | Todos los verticales                                                                                                  |
| **Blockers**           | Datos demo en algunos, auth E2E no verificado                                                                         |

### 2.27 FactCheck Landing

| Campo                  | Valor                                                                 |
| ---------------------- | --------------------------------------------------------------------- |
| **Nombre**             | ByeBut FactCheck Landing                                              |
| **Descripción**        | Landing page de FactCheck con demo, pricing, checkout.                |
| **Runtime**            | Next.js (`landing-next/src/app/factcheck`)                            |
| **Entrypoint**         | `/factcheck`                                                          |
| **Consumidor**         | Visitantes, prospects B2B                                             |
| **Endpoints clave**    | `/api/v1/factcheck/billing/checkout`                                  |
| **Autenticación**      | Pública + auth para checkout                                          |
| **Persistencia**       | N/A                                                                   |
| **Tests**              | Checkout fix same-origin aplicado                                     |
| **Nivel de evidencia** | **Verificado localmente** — UI completa, checkout code existe         |
| **SKU comercial**      | Marketing + conversión FactCheck                                      |
| **Mercado objetivo**   | Medios, compliance, fact-checkers                                     |
| **Blockers**           | Pago end-to-end no verificado, claims de cobertura deben ser honestos |

---

## 3. Análisis técnico

### 3.1 Arquitectura general

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Next.js 16    │────▶│   Express :3002  │────▶│  Supabase PG    │
│  (landing-next) │     │   (API gateway)  │     │  + Redis        │
└─────────────────┘     └──────────────────┘     └─────────────────┘
         │                       │
         │              ┌────────┴────────┐
         │              ▼                 ▼
         │     ┌─────────────┐   ┌──────────────┐
         │     │ Rust        │   │ Python       │
         │     │ Sidecars    │   │ device-agent │
         │     │ :8080-8092  │   │              │
         │     └─────────────┘   └──────────────┘
         │
         └── Rewrites: /api/v1/* → Express, /api/llm/* → :8092
```

### 3.2 Dependencias críticas

| Dependencia       | Usado por                                 | Si cae                                                   |
| ----------------- | ----------------------------------------- | -------------------------------------------------------- |
| Supabase Postgres | Auth, devices, billing, dashboards        | Todo el auth y persistencia falla                        |
| Redis             | Heartbeats, event bus, queues             | Degradación: sync funciona pero sin tiempo real          |
| Ollama local      | Studio, game-dev LLM, research interpret  | Studio/game-dev pierden calidad, fallback a templates    |
| Sidecars Rust     | FactCheck, research, casino, swarm, media | Funcionalidades específicas fallan, Express devuelve 502 |
| Mercado Pago      | FactCheck billing, subscriptions          | No se puede cobrar                                       |

### 3.3 Escalabilidad

- **Horizontal**: Express y Next.js escalan bien. Sidecars Rust son stateful (memoria) — escalar requiere sticky sessions o externalizar estado.
- **Persistencia**: Postgres es la fuente de verdad. Redis es cache/queue. Sidecars tienen estado en memoria que se pierde en restart.
- **Cuello de botella**: Ollama local es lento en CPU (qwen2.5-coder:7b ~27s). Para producción se necesita GPU o API externa.

### 3.4 Tests y verificación

- **Backend**: TypeScript check pasa. No hay tests de integración E2E completos.
- **Frontend**: Tests enfocados pasan (8/8 en swarm dashboard). Full type-check bloqueado por `OrbitaExperience` faltante.
- **Rust**: `cargo check` pasa con warnings. Tests de agent_contracts existen.
- **E2E**: No hay tests E2E de auth, payments, o flujo completo verificados.

---

## 4. Análisis comercial

### 4.1 FactCheck B2B (wedge elegido)

| Pregunta                     | Respuesta                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **¿Quién paga?**             | Medios de comunicación, equipos de compliance, plataformas de contenido, fact-checkers regionales, ONGs de desinformación |
| **¿Cuánto?**                 | Free (30 req/día), Pro USD 49/mes (1.000 req/día), Business USD 299/mes (10.000 req/día)                                  |
| **¿Cómo se cobra?**          | Mercado Pago subscription (preapproval)                                                                                   |
| **¿Qué mercado abre?**       | Verificación de afirmaciones como servicio (Fact-checking-as-a-Service)                                                   |
| **¿Qué verticales?**         | Medios, compliance, legal, educación, salud pública                                                                       |
| **¿Qué competencia existe?** | Google Fact Check Explorer, Snopes, PolitiFact, Full Fact, Chequeado, Aos Fatos, Logically, etc.                          |
| **¿Cuál es la ventaja?**     | Cobertura regional (UY/AR/BR/US/EU), ClaimReview JSON-LD, API self-serve, precio accesible, fuentes oficiales nacionales  |
| **¿Qué falta para vender?**  | Pago end-to-end verificado, precisión medida, casos de uso documentados, pilotos con clientes reales                      |

### 4.2 Family Safety

| Pregunta                     | Respuesta                                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------- |
| **¿Quién paga?**             | Padres, escuelas, empresas (bienestar laboral)                                         |
| **¿Cuánto?**                 | Suscripción familiar (precio no definido en repo)                                      |
| **¿Cómo se cobra?**          | Mercado Pago (mismo que FactCheck)                                                     |
| **¿Qué mercado abre?**       | Bienestar digital familiar, control parental, seguridad infantil                       |
| **¿Qué verticales?**         | Familias, escuelas, empresas, gobierno                                                 |
| **¿Qué competencia existe?** | Qustodio, Bark, Net Nanny, Google Family Link, Apple Screen Time, Norton Family        |
| **¿Cuál es la ventaja?**     | Local-first, privacidad, control granular, integración con dispositivos propios        |
| **¿Qué falta para vender?**  | Agente Python verificado en todos los OS, offline sync, retención medida, casos de uso |

### 4.3 Casino B2B play-money

| Pregunta                     | Respuesta                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| **¿Quién paga?**             | Operadores de casino licenciados, streamers, social casino apps, aggregators       |
| **¿Cuánto?**                 | License fee + revenue share (no definido)                                          |
| **¿Cómo se cobra?**          | B2B contract (no implementado)                                                     |
| **¿Qué mercado abre?**       | White-label casino content, play-money gaming, game development tools              |
| **¿Qué verticales?**         | Gaming, gambling (regulado), social casino, streaming                              |
| **¿Qué competencia existe?** | Evolution, Pragmatic Play, Playtech, AGS, white-label platforms                    |
| **¿Cuál es la ventaja?**     | Provably-fair open-source, play-money first, API-first, UI premium                 |
| **¿Qué falta para vender?**  | Licencias, wallet/custodia si es real-money, integración con operators, compliance |

### 4.4 Studio

| Pregunta                     | Respuesta                                                                  |
| ---------------------------- | -------------------------------------------------------------------------- |
| **¿Quién paga?**             | Desarrolladores, no-code builders, equipos de prototipado                  |
| **¿Cuánto?**                 | No definido (interno por ahora)                                            |
| **¿Cómo se cobra?**          | No implementado                                                            |
| **¿Qué mercado abre?**       | Generación de apps full-stack por NL, prototipado rápido                   |
| **¿Qué verticales?**         | Software development, no-code, education                                   |
| **¿Qué competencia existe?** | Bolt, Lovable, v0, Replit, FlutterFlow, Create.xyz                         |
| **¿Cuál es la ventaja?**     | Local LLM, full-stack generado, verification/repair loop, battery learning |
| **¿Qué falta para vender?**  | Persistencia, autoservicio, pricing, casos de uso                          |

### 4.5 Research API

| Pregunta                     | Respuesta                                                                  |
| ---------------------------- | -------------------------------------------------------------------------- |
| **¿Quién paga?**             | Desarrolladores, académicos, equipos de datos, agentes IA                  |
| **¿Cuánto?**                 | No definido (API keys manuales)                                            |
| **¿Cómo se cobra?**          | No implementado                                                            |
| **¿Qué mercado abre?**       | Multi-provider research aggregation, fact-checking, data enrichment        |
| **¿Qué verticales?**         | Academic, journalism, compliance, AI/ML                                    |
| **¿Qué competencia existe?** | Perplexity, SerpAPI, Brave Search API, Google Custom Search, academic APIs |
| **¿Cuál es la ventaja?**     | 19 providers en paralelo, corroboration, dedup, ClaimReview integration    |
| **¿Qué falta para vender?**  | Billing, SLA, rate limiting por provider, casos de uso                     |

---

## 5. Mapa de markets/verticals

### 5.1 Matriz activo → vertical

| Activo        | Familias | Escuelas | Empresas | Healthcare | Gobierno | Retail | Casino | Game Dev | Fact-Check | Research | Studio | Blockchain | Marketplace |
| ------------- | -------- | -------- | -------- | ---------- | -------- | ------ | ------ | -------- | ---------- | -------- | ------ | ---------- | ----------- |
| FactCheck API |          |          | ✓        |            | ✓        |        |        |          | ✓          | ✓        |        |            |             |
| Research API  |          |          | ✓        |            | ✓        |        |        |          | ✓          | ✓        |        |            |             |
| Family Safety | ✓        | ✓        | ✓        |            | ✓        |        |        |          |            |          |        |            |             |
| Casino B2B    |          |          |          |            |          |        | ✓      | ✓        |            |          |        |            |             |
| Game Dev      |          |          |          |            |          |        |        | ✓        |            |          |        |            |             |
| Media Sidecar |          |          |          |            |          |        | ✓      | ✓        |            |          |        |            |             |
| Studio        |          |          | ✓        |            |          |        |        | ✓        |            |          | ✓      |            |             |
| ESG/Carbon    |          |          | ✓        |            | ✓        |        |        |          |            |          |        | ✓          | ✓           |
| Wallet/Tokens |          |          |          |            |          |        |        |          |            |          |        | ✓          |             |
| Swarm         |          |          |          |            |          |        |        |          |            |          |        |            |             |
| IDE           |          |          |          |            |          |        |        |          |            |          |        |            |             |

### 5.2 Concatenaciones en productos mayores

| Combinación                                   | Producto resultante                                                | Valor                        |
| --------------------------------------------- | ------------------------------------------------------------------ | ---------------------------- |
| Family Safety + Devices + Local-first         | **ByeBut Family** — control parental y bienestar digital           | B2C/B2B suscripción familiar |
| FactCheck + Research + Billing                | **ByeBut Verify API** — verificación de afirmaciones como servicio | B2B API con tiers            |
| Studio + Battery + Local LLM                  | **ByeBut Forge** — generador de apps con aprendizaje continuo      | Herramienta interna o SaaS   |
| Game-dev + Media + Plugins                    | **ByeBut GameKit** — toolkit para estudios de juegos               | B2B licencias                |
| Casino engine + Provably-fair + B2B           | **ByeBut Games** — white-label casino content                      | B2B licensing                |
| Swarm + Event bus + Contracts + Observability | **ByeBut Nervous System** — infraestructura de agentes             | Interno                      |
| ESG + Carbon + Blockchain                     | **ByeBut Green** — reporting ESG y carbon marketplace              | B2B ESG (parcial)            |
| Wallet + Layer2 + Tokens                      | **ByeBut Economy** — economía interna de tokens                    | Interno (riesgo regulatorio) |

---

## 6. Gap analysis vs competencia

### 6.1 FactCheck vs competencia

| Competidor                 | Fortaleza                 | Debilidad                      | ByeBut diferencia potencial                              |
| -------------------------- | ------------------------- | ------------------------------ | -------------------------------------------------------- |
| Google Fact Check Explorer | Cobertura global, gratis  | No API self-serve, sin billing | API con tiers, ClaimReview, fuentes oficiales regionales |
| Snopes/PolitiFact          | Marca, metodología        | No API, cobertura US-centric   | Cobertura UY/AR/BR/EU, API self-serve, precio            |
| Full Fact (UK)             | Fact-checking profesional | No API, cobertura UK           | API multi-país, ClaimReview, integración                 |
| Chequeado (AR)             | Cobertura Argentina       | No API, regional               | Multi-país, API self-serve                               |
| Aos Fatos (BR)             | Cobertura Brasil          | No API, regional               | Multi-país, API self-serve                               |

**Ventaja potencial**: API self-serve con tiers, cobertura regional con fuentes oficiales nacionales, ClaimReview JSON-LD, precio accesible. **No afirmamos exclusividad** — es diferenciación por combinación.

### 6.2 Family Safety vs competencia

| Competidor         | Fortaleza                 | Debilidad                | ByeBut diferencia potencial                       |
| ------------------ | ------------------------- | ------------------------ | ------------------------------------------------- |
| Qustodio           | UX pulida, cross-platform | Costo, cloud-only        | Local-first, privacidad, control granular         |
| Bark               | AI monitoring, alertas    | Costo, cloud-only        | Local-first, privacidad, dispositivos propios     |
| Net Nanny          | Filtrado web, bloqueos    | Costo, cloud-only        | Local-first, privacidad, integración dispositivos |
| Google Family Link | Gratis, Android           | Limitado iOS, cloud      | Cross-platform, local-first, más control          |
| Apple Screen Time  | Nativo iOS                | Limitado Android, básico | Cross-platform, más granular                      |

**Ventaja potencial**: Local-first (datos de menores no salen del dispositivo), privacidad, control parental granular, integración con dispositivos propios. **No afirmamos exclusividad** — es diferenciación por arquitectura.

### 6.3 Casino B2B vs competencia

| Competidor            | Fortaleza           | Debilidad                   | ByeBut diferencia potencial                            |
| --------------------- | ------------------- | --------------------------- | ------------------------------------------------------ |
| Evolution             | Leader, live casino | Cerrado, no API-first       | Provably-fair open-source, API-first, play-money first |
| Pragmatic Play        | Slots premium       | Cerrado, revenue share alto | Open-source engine, white-label flexible               |
| White-label platforms | Integración rápida  | No diferenciación           | Engine propio, provably-fair, UI premium               |

**Ventaja potencial**: Provably-fair con commit-reveal, open-source engine, play-money first (menos riesgo regulatorio), API-first, UI premium con skins. **No afirmamos exclusividad** — es diferenciación por transparencia y arquitectura.

### 6.4 Studio vs competencia

| Competidor   | Fortaleza     | Debilidad                  | ByeBut diferencia potencial                 |
| ------------ | ------------- | -------------------------- | ------------------------------------------- |
| Bolt/Lovable | UX, velocidad | Cloud-only, vendor lock-in | Local LLM, full-stack, ownership del código |
| v0           | UI generation | Solo frontend              | Full-stack, backend + DB                    |
| Replit       | All-in-one    | Cloud-only, limits         | Local-first, sin limits                     |
| FlutterFlow  | Mobile focus  | No web full-stack          | Web + mobile, más control                   |

**Ventaja potencial**: Local LLM (privacidad, sin costo por token), full-stack generado (frontend + backend + DB), verification/repair loop, battery learning. **No afirmamos exclusividad** — es diferenciación por arquitectura local-first.

### 6.5 Research API vs competencia

| Competidor       | Fortaleza       | Debilidad           | ByeBut diferencia potencial            |
| ---------------- | --------------- | ------------------- | -------------------------------------- |
| Perplexity       | UX, AI answers  | Cerrado, no raw API | Multi-provider raw data, corroboration |
| SerpAPI          | Google results  | Solo Google, caro   | 19 providers, multi-source             |
| Brave Search API | Privacy-focused | Menos providers     | Más providers, academic focus          |
| Academic APIs    | Specialized     | Fragmented          | Unified access, corroboration          |

**Ventaja potencial**: 19 providers en paralelo, corroboration score, dedup, academic + news + dev + community, ClaimReview integration. **No afirmamos exclusividad** — es diferenciación por agregación y verificación.

---

## 7. Roadmap "loop de excelencia máxima"

### 7.1 Definición del loop

**Predicción → Ejecución → Verificación → Aprendizaje → Minería de patrones → Decisión mejorada → (repite)**

Este loop aplica a:

- **Swarm agents**: predicen mejor agente → ejecutan → verifican resultado → aprenden → mejoran selección.
- **Studio**: predicen blueprint → generan app → verifican → repair → battery aprende.
- **FactCheck**: predicen veredicto → verifican con fuentes → miden precisión → ajustan.
- **Research**: predicen fuentes relevantes → consultan → corroboran → mejoran ranking.

### 7.2 Fase 0 — Cerrar el sistema local (1-2 semanas)

**Objetivo**: Sistema local completo, auth funciona, pagos sandbox OK, tests de falla pasan, landing no miente.

**Tareas**:

1. **Boot completo local**
   - Unificar `scripts/setup/start-local.mjs` + `scripts/setup/start-all-sidecars.ps1` en un solo flujo.
   - Incluir todos los sidecars requeridos: :8080, :8084, :8087, :8090, :8091, :8092.
   - Verificar health de cada uno antes de declarar "ready".

2. **Auth local**
   - Configurar Supabase local o mock auth para E2E browser.
   - Probar login, refresh, logout, RLS.
   - Verificar `authenticatedFetch` en todos los flujos.

3. **Health/readiness**
   - Alinear `/ready` con dependencias obligatorias (no solo DB).
   - `READINESS_SIDECARS` debe incluir sidecars críticos por producto.
   - Publicar eventos `sidecar.unhealthy`/`recovered` al event bus.

4. **Tests de falla**
   - Sidecar caído: Express devuelve 502, frontend muestra estado degradado.
   - Sidecar lento: timeout configurado, no bloquea indefinidamente.
   - Sidecar malformado: respuesta inválida manejada gracefully.
   - Sidecar recuperándose: transición detectada, evento publicado.

5. **Tests de carga**
   - Heartbeats concurrentes de dispositivos.
   - Locks distribucidos (idempotencia).
   - Webhooks duplicados de Mercado Pago.
   - Eventos duplicados en Redis Streams.

6. **Tests de recovery**
   - Restart de sidecars sin perder estado crítico.
   - Persistencia de event bus (autosave/restore).
   - In-memory state (casino pots, studio cache) documentado como efímero.

7. **Landing readiness**
   - Auditar copy público: cada claim debe tener evidencia.
   - Marketplace carbon: remover o marcar como "próximamente".
   - Dashboards demo: marcar claramente como "datos de ejemplo".
   - FactCheck landing: límites de cobertura honestos.

8. **Payment sandbox**
   - Checkout → webhook → activación de key → quota → revocación.
   - Idempotencia de webhooks.
   - Multi-instancia: estado compartido en Postgres, no en memoria.

**Gate G0**: Sistema local bootea, auth funciona, pagos sandbox OK, tests de falla pasan, landing no miente.

### 7.3 Fase 1 — Validar wedge FactCheck B2B (2-4 semanas)

**Objetivo**: Primer cliente FactCheck paga, métricas de uso registradas, precisión medida.

**Tareas**:

1. **Cerrar pago end-to-end**
   - Sandbox de Mercado Pago con credenciales de prueba.
   - Webhook verification (no confiar en payload).
   - Activación de API key post-pago.
   - Quota enforcement por plan.
   - Revocación/refund handling.

2. **Pilotos con 3-5 clientes**
   - Seleccionar medios/compliance/fact-checkers regionales.
   - Onboarding asistido.
   - Feedback semanal.

3. **Instrumentar**
   - Activación: primer request exitoso.
   - Conversión: free → pro/business.
   - Retención: uso mensual.
   - Latencia p50/p95/p99 por endpoint.
   - Costo por verificación.
   - Precisión por país/tipo de claim.

4. **Publicar metodología**
   - Coverage por país.
   - Límites de precisión.
   - Latencia esperada.
   - Evidence limits.

5. **Decidir**
   - Si precisión < umbral acordado: pivotar o mejorar fuentes.
   - Si conversión < esperado: revisar pricing/onboarding.
   - Si retención < esperado: revisar valor entregado.

**Gate G1**: Primer cliente FactCheck paga, métricas de uso registradas, precisión medida.

### 7.4 Fase 2 — Endurecer producción (2-3 semanas)

**Objetivo**: Deploy estable, 0 incidentes P0, observabilidad operativa.

**Tareas**:

1. **Deploy a staging/producción**
   - Elegir plataforma (ver §8).
   - Configurar variables de entorno por ambiente.
   - Healthchecks reales.

2. **Observabilidad viva**
   - Prometheus + Alertmanager + Grafana (o alternativa).
   - Alertas accionables con runbooks.
   - Dashboard de métricas de negocio.

3. **RLS audit**
   - Políticas por tenant/familia/organización.
   - Test con usuario sin permisos.
   - Multi-dispositivo sync.

4. **Backup y recovery**
   - Backup automático de Postgres.
   - Recovery probado una vez.
   - Rollback documentado y probado.

5. **Performance**
   - p95 < 200ms en endpoints críticos.
   - Landing FCP < 2s en 3G.
   - Dashboard TTI < 5s en 3G.
   - Bundle < 500KB gzipped.

**Gate G2**: Deploy estable, 0 incidentes P0, observabilidad operativa.

### 7.5 Fase 3 — Expansión comercial (continuo)

**Objetivo**: Segundo producto validado o ANII aprobado.

**Tareas**:

1. **Family Safety**
   - Si FactCheck valida: lanzar Family Safety como segunda línea.
   - Enfocar en familias/escuelas.
   - Medir activación/retención.

2. **Casino B2B**
   - Convertir play-money engine en SKU white-label.
   - Manifests, skins, licencias.
   - Pilotos con operadores/social casino.

3. **Studio**
   - Como herramienta interna que acelera desarrollo.
   - O como SaaS si hay demanda.

4. **ANII funding**
   - One-pager → postulación completa.
   - USD 50.000-80.000.

5. **Research API**
   - Billing propio.
   - SLA y rate limiting.
   - Casos de uso documentados.

**Gate G3**: Segundo producto validado o ANII aprobado.

---

## 8. Análisis de cloud/deploy

### 8.1 Comparativa de plataformas

| Plataforma            | Costo estimado    | Pros                                                                   | Contras                                         | Recomendación                                    |
| --------------------- | ----------------- | ---------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------ |
| **Railway**           | ~$189/mes         | Deploy rápido, Rust + Node + Python, variables fáciles, rollback       | Límite de gasto ya afectó CI, cold boot posible | Bueno para backend/sidecars si se controla gasto |
| **Vercel + Render**   | Gratis → ~$25/mes | Next.js optimizado, Render para Express/sidecars, cold boot 30-60s     | Cold boot afecta UX, Render free tier limitado  | Bueno para empezar, landing en Vercel            |
| **Hetzner + Coolify** | ~$21/mes          | Control total, barato, sin vendor lock-in                              | Requiere DevOps propio, más setup               | Bueno a mediano plazo si hay capacidad           |
| **Híbrido**           | ~$50-100/mes      | Vercel (landing) + Railway (backend) + Supabase (DB) + Upstash (Redis) | Complejidad de múltiples plataformas            | Recomendado para producción                      |

### 8.2 Recomendación

**Fase 0-1**: Local-first. No deployar hasta que el sistema local esté probado.

**Fase 2**: Híbrido:

- Landing → Vercel (gratis, optimizado para Next.js).
- Backend Express + sidecars → Railway o Render.
- DB → Supabase (ya configurado).
- Redis → Upstash (gratis 10k commands/día) o Redis Cloud.
- Ollama → local o GPU instance (para Studio/game-dev).

**Consideraciones**:

- Sidecars Rust son stateful — escalar requiere sticky sessions o externalizar estado.
- Ollama local no escala — para producción se necesita GPU o API externa (OpenAI, Anthropic, etc.).
- Mercado Pago requiere `BYEBUT_MP_ACCESS_TOKEN` y `BYEBUT_PUBLIC_URL` configurados.
- Webhooks de Mercado Pago necesitan URL pública — no localhost.

---

## 9. Métricas de velocidad y orquestación

### 9.1 Métricas observadas (48h)

| Métrica              | Valor           | Observación                                                       |
| -------------------- | --------------- | ----------------------------------------------------------------- |
| Commits              | 27              | Alta densidad de trabajo                                          |
| Features mayores     | 8               | Monetización, casino, swarm, research, landing, surgeon, CI, docs |
| Archivos modificados | ~200+           | Amplio alcance                                                    |
| Tests agregados      | ~10             | Agent contracts, smoke probes, focused frontend                   |
| Reportes/auditorías  | 15+             | Wiring, stack, producto, doc freshness, semantic review           |
| Training data        | Miles de líneas | Battery, prediction feedback, session learnings                   |

### 9.2 Velocidad de desarrollo

**Alta** — 27 commits en 48h con features complejas. Sin embargo:

- **Riesgo**: acumular código no verificado.
- **Riesgo**: claims públicos no alineados con evidencia.
- **Riesgo**: ausencia de E2E auth/payments.

### 9.3 Persistencia

**Alta** — trabajo continuo, commits regulares, docs actualizados, training data creciendo.

### 9.4 Resolución de problemas

**Buena** — fixes de auth (same-origin), CSPRNG, DB pool, RAG robustness, Next.js security upgrades.

### 9.5 Mejoras observadas

- Separación `STATE.md` / `AGENTS.md` (estado volátil vs doctrina).
- Audits automatizados (wiring, doc freshness, semantic review).
- Agent contracts con drift checks.
- Smoke probes y métricas Prometheus.
- Mission deductor versionado.
- Training data canónico con namespacing.

### 9.6 Riesgos identificados

- **Código no verificado**: 1.990 rutas Express sin caller frontend, 7.547 items Rust huérfanos (estático, puede tener falsos positivos).
- **Claims públicos**: marketplace carbon devuelve 501, algunos dashboards usan demo.
- **Auth E2E**: no hay test de login real en browser.
- **Observabilidad**: Prometheus/Alertmanager/Grafana no desplegados.
- **Persistencia sidecars**: estado en memoria se pierde en restart.
- **Ollama**: dependencia local que no escala.

---

## 10. Feedback de orquestación

### 10.1 Lo que está funcionando

- **Densidad de trabajo**: 27 commits en 48h es excepcional.
- **Diversidad de frentes**: monetización, producto, infra, docs, tests.
- **Calidad de docs**: STATE.md, AGENT_CONTRACTS, SUBAGENT_REGISTRY actualizados.
- **Autonomía**: surgeon agent, mission deductor, smoke probes.
- **Aprendizaje**: battery, prediction feedback, training data canónico.

### 10.2 Lo que necesita mejorar

- **Verificación E2E**: falta test de flujo completo auth → dashboard → acción.
- **Claims honestos**: alinear landing con evidencia real.
- **Observabilidad viva**: desplegar Prometheus/Alertmanager/Grafana.
- **Persistencia**: externalizar estado de sidecars o documentar como efímero.
- **Escalabilidad**: plan para Ollama en producción (GPU o API externa).
- **Priorización**: demasiado frentes abiertos — enfocarse en FactCheck B2B.

### 10.3 Recomendaciones de orquestación

1. **Foco**: FactCheck B2B como wedge. Pausar otros frentes hasta validar.
2. **Verificación**: Antes de cada commit, correr el test más específico disponible.
3. **Claims**: Cada feature pública debe tener evidencia en código/tests.
4. **Observabilidad**: Desplegar stack de monitoreo antes de más features.
5. **Persistencia**: Documentar qué es efímero vs persistente.
6. **Feedback**: Mantener battery/prediction feedback, pero medir calidad no solo cantidad.

---

## 11. Verificación

- [x] Plan file escrito en `~/.devin/plans/plan-f4da080ae38aec4e.md`.
- [x] Documento `docs/ANALISIS_48H_ROADMAP_2026-11-20.md` creado en el repo.
- [ ] Resumen ejecutivo entregado en chat.
- [x] No se modificó código de producto.
- [x] No se tocaron secretos ni `.env`.
- [x] No se hicieron deploys.

---

## 12. Riesgos y consideraciones

- El análisis se basa en evidencia del repo y reportes del 2026-11-20; no en producción real.
- Los conteos de rutas/símbolos huérfanos son estáticos y pueden tener falsos positivos.
- No se afirma liderazgo de mercado ni exclusividad tecnológica.
- El roadmap prioriza FactCheck B2B, pero Family Safety sigue siendo una alternativa válida si los datos lo soportan.
- La nube se analiza pero no se implementa en esta fase.
- El usuario debe aprobar antes de cualquier implementación posterior.

---

## 13. Template reutilizable para análisis futuros

Este análisis sigue un template que puede reutilizarse para futuras evaluaciones:

```markdown
# Análisis [período] ByeBut Remix + Roadmap

> **Fecha**: [fecha]  
> **Alcance**: [período]  
> **Wedge comercial elegido**: [producto]  
> **Método**: [método]

## Resumen ejecutivo

## Supuestos y decisiones confirmadas

## 1. Inventario de commits/trabajo

## 2. Inventario de activos técnicos y comerciales

## 3. Análisis técnico

## 4. Análisis comercial

## 5. Mapa de markets/verticals

## 6. Gap analysis vs competencia

## 7. Roadmap "loop de excelencia máxima"

## 8. Análisis de cloud/deploy

## 9. Métricas de velocidad y orquestación

## 10. Feedback de orquestación

## 11. Verificación

## 12. Riesgos y consideraciones
```

**Template de análisis por activo**:

```markdown
### [Nombre del activo]

| Campo                  | Valor                                                         |
| ---------------------- | ------------------------------------------------------------- |
| **Nombre**             | [nombre]                                                      |
| **Descripción**        | [descripción]                                                 |
| **Runtime**            | [runtime y puerto]                                            |
| **Entrypoint**         | [endpoints]                                                   |
| **Consumidor**         | [quién lo usa]                                                |
| **Endpoints clave**    | [lista]                                                       |
| **Autenticación**      | [método]                                                      |
| **Persistencia**       | [dónde guarda datos]                                          |
| **Tests**              | [qué tests existen]                                           |
| **Nivel de evidencia** | [verificado/parcial/local-only/simulado/desconectado/solo UI] |
| **SKU comercial**      | [producto propuesto]                                          |
| **Mercado objetivo**   | [verticales]                                                  |
| **Blockers**           | [qué falta]                                                   |
```

**Template de análisis técnico por activo**:

```markdown
- ¿Qué hace exactamente?
- ¿Está verificado end-to-end?
- ¿Qué dependencias tiene?
- ¿Qué falla si una dependencia cae?
- ¿Es horizontalmente escalable?
- ¿Persiste datos o es efímero?
- ¿Tiene auth y rate limiting?
- ¿Tiene tests?
```

**Template de análisis comercial por activo**:

```markdown
- ¿Quién paga?
- ¿Cuánto?
- ¿Cómo se cobra?
- ¿Qué mercado abre?
- ¿Qué verticales?
- ¿Qué competencia existe?
- ¿Cuál es la ventaja (o no hay)?
- ¿Qué falta para vender?
```

---

_Este documento es un snapshot del análisis realizado el 2026-11-20. Para análisis futuros, seguir el template de la sección 13._
