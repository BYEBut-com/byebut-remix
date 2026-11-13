# ByeBut — Monetización, Certificaciones, Garantías, Predicciones e Industrias

**Fecha**: 2026-11-11 · Complementa `CAPABILITY_INVENTORY_2026-11-11.md`.
**Principio**: solo se afirma lo que existe en disco o está documentado; lo propuesto está marcado como **[PROPUESTA]**.

---

## 1. MONETIZACIÓN — lo que YA existe cableado

| Flujo                   | Dónde                                                                                                                            | Mecánica                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Suscripciones           | `server/routes/subscriptions.ts`, `layer2Subscription.ts`, `landing-next` checkout                                               | Planes recurrentes; L2 subscription settleable on-chain                                       |
| Billing por performance | `performanceBilling.ts` (`calculatePerformanceBill` = SSOT pricing, dataset `pricing/pricing_calculations.jsonl`)                | Cobrar por resultado medido, no por asiento                                                   |
| Pagos LatAm             | `dlocal.ts` + `stripe.ts` + webhooks retry                                                                                       | Stripe global + dLocal (UY/LatAm)                                                             |
| Wallet/tokens L2        | `layer2Wallet.ts`, `tokens.ts`, `contracts/ByeButToken.sol` ($BYE ERC-20 Polygon)                                                | Economía de tokens propia                                                                     |
| Code Clone Army         | `codeCloneArmyLicenseService.ts` + `server/routes/codeCloneArmy.ts`                                                              | **$49 lifetime, Mercado Pago, licencias SHA-256 en Supabase** — primer producto vendible real |
| Marketplace B2B         | `b2bMarketplace.ts`, `marketplace_carbon.ts`, `nftMarketplace.ts`, `enterpriseNFT.ts`                                            | Comisiones de marketplace + NFTs de impacto                                                   |
| White-label             | `whiteLabel.ts`                                                                                                                  | Plataforma licenciable a terceros                                                             |
| Upsell/gamificación     | `upsell.ts`, `sponsoredChallenges.ts`, `rewards.ts`, `ecoPoints.ts`, `medals.ts`, `leaderboard.ts`, `challenges.ts`, `quests.ts` | ARPU expansion + engagement que retiene                                                       |
| Prediction SaaS         | `prediction-saas.ts`, `/dashboard/predictions`                                                                                   | API de predicciones como producto                                                             |
| Insurance               | `insurance.ts`                                                                                                                   | Riesgo parametrizable (ver §5)                                                                |
| ESG/certificados        | `esg.ts`, `esgCertification.ts`, `carbonCredits.ts`                                                                              | Venta de certificación + créditos                                                             |

**Modelo de precios existente** (de `pricing_calculations.jsonl`): corporate tiers, ROI calculator (`/roi-calculator`), ESG share.

---

## 2. GARANTÍAS — lo que el sistema puede ofrecer HOY

| Garantía                           | Mecanismo real en repo                                                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Integridad de datos**            | Blockchain L1 Proof-of-Impact (`consensus_engine.rs`), Merkle Patricia Trie, state_db, audit routes, `tampering.ts` (anti-tampering) |
| **Verificabilidad sin exposición** | `zkp.ts` + `verifiable_credentials.ts` + `zk_proving_system.rs` — ZKP real en Rust (módulo huérfano pero compilado)                  |
| **Continuidad operativa**          | DRP plugin (`drp.ts`, disaster recovery & predictability), backups S3 multi-región, restore automático, alertas Prometheus 15 reglas |
| **Trazabilidad forense**           | OpenTelemetry→Jaeger, `audit.ts`, `timeline-health.ts`, logs Loki/Promtail                                                           |
| **Corrección verificable**         | `formal_verification.rs` (módulo blockchain), tests co-localizados en `server/routes/*.test.ts` (~60+ archivos de test)              |
| **Anti-simulación**                | Regla canónica: outputs `[SIMULATED]` rechazados del dataset; honesty-first en skills                                                |
| **SLA de predicción**              | PredictionValidator + backtesting (`prediction_modules/validation/`) — base para "garantía de precisión" futura                      |

**[PROPUESTA]** Garantía comercial nueva posible: _"impact bond"_ — si la predicción certificada falla el backtest, slashing del NFT/credito (usa `bug_bounty.rs` + `impact_dao.rs` ya compilados).

---

## 3. PREDICCIONES — superficie de producto

`rust-prediction-sidecar` :8087 `/api/v1/predictions/*`:

- **12+ predictores**: unified, multi-domain, biological (ARIMA), timing, fatigue, imperial intelligence, market research, learning engine, metrics/optimizer, validator/backtesting, web research (7 APIs), interpretation LLM (2 pasadas, Ollama `byebut-mistral`).
- **`POST /research/query`**: investigación web real multi-fuente + interpretación + destilación al dataset canónico.
- **UDLP flags**: `has_agesic_pdi`, `digital_nations_uruguay`, `uruguay_case_value` — valuación legislativa ya modelada.
- **Consumo interno**: autonomous-sidecar usa `/agent-performance` + PredictionBridge; WebSearchAgent/DocumentationAgent delegan en `/research/query`.

**Productos derivables**: prediction-saas ya existe como ruta; verticalizar por industria = multiplicar líneas de ingreso sin reescribir engines.

---

## 4. CERTIFICACIONES — estado real y oportunidad

### 4.1 Lo que existe

- UI: `/dashboard/esg-certificates`, `esg-certificates` section, `enterpriseNFT`, `nftMarketplace`.
- Backend: `esgCertification.ts` (+test), `verifiable_credentials.ts`, `zkp.ts`, `esg.certificate-claim.test.ts`.
- Datos: `.agents/training/canonical/research/esg_unified_dataset.jsonl` (27 records), `esg_research_context.jsonl` (10), `.agents/esg_certifications_research_report.md` (46KB), `.agents/carbon_credits_market_research.md` (42KB).
- Blockchain: `carbon_credits.rs`, `carbon_marketplace.rs`, `impact_verification.rs`, `impact_dao.rs`, `proof_of_reserves.rs` — **todos huérfanos** (compilan, sin API).

### 4.2 Posición correcta en el mercado de certificación

ByeBut **no puede emitir** ISO 14001/B Corp (solo bodies acreditados). Pero puede emitir **credenciales de impacto verificables** (ZKP + ancladas a PoI) que _complementan_ — y eventualmente _preceden_ — la auditoría formal:

| Capa                       | Quién                                      | ByeBut                                        |
| -------------------------- | ------------------------------------------ | --------------------------------------------- |
| Medición continua          | ByeBut (carbon-log, co2, energy_discovery) | ✔ ya existe                                   |
| Gap analysis predictivo    | PredictionEngine                           | ✔ existe                                      |
| Credencial verificable ZKP | `verifiable_credentials` + `zkp`           | ⚠️ rutas Express existen, emisión no cableada |
| Ancla inmutable            | PoI chain / NFT                            | ⚠️ módulos huérfanos                          |
| Auditoría formal           | Bodies acreditados (ISO/B Corp/SBTi)       | ByeBut genera el expediente                   |

**La disrupción**: pasar de "consultora que prepara auditorías" (mercado saturado) a **"infraestructura de prueba de impacto en tiempo real"** — cada claim ESG se vuelve un ZKP verificable on-chain. Eso es lo que ningún Big4 ni plataforma actual ofrece a precio SME.

### 4.3 Certificados otorgables por ByeBut (credenciales propias, no acreditadas)

- **Impact Credential**: huella de carbono verificada por período (ZKP).
- **Prediction Credential**: accuracy track record on-chain de un predictor (backtest público).
- **Agent Credential**: rendimiento auditado de un subagente (agent-performance ya medido).
- **Supply-chain Impact Pass**: claims de proveedores verificados (marketplace_carbon).
- **Legislative Integrity Receipt** (UDLP): cada voto/documento con PoI — patent-pending.

---

## 5. GARANTÍAS DE PREDICCIÓN → PRODUCTO DE SEGURO

`insurance.ts` + prediction engine + `performanceBilling` = **seguro paramétrico de predicción**:

- Predicción de entrega/obra (construction dataset existe: `construction_ai_training_dataset.jsonl`) → si falla, payout automático.
- Predicción de cosecha/clima para agro (industria no evaluada, ver §6) → índice paramétrico.
- Riesgo de fraude KYC ya medido → prima dinámica.

Esto convierte el motor de predicción en **suscripción + prima de seguro**, no solo SaaS.

---

## 6. INDUSTRIAS — evaluadas vs NO evaluadas

### Ya tienen landing/dashboard en `landing-next`

government, healthcare, retail, school(s), enterprise, tech-startups, casino, web3-dev, families/family, communications, community, mobile, tv, energy-discovery, resonance, innovation, marketplace, office, ide, video-studio, ESG/NFT/wallet/zkp. + construction (dataset), legal-tech India (investigación de mercado), ESG verticals.

### NO evaluadas aún — oportunidades ordenadas por encaje con assets existentes

| #   | Industria                  | Por qué encaja con lo ya construido                                                                       | Monetización                            |
| --- | -------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1   | **Agro/alimentos**         | Predicción climática (biological_engine ARIMA), water intelligence (NWI module), carbon credits agrícolas | prediction-saas + seguros paramétricos  |
| 2   | **Logística/supply chain** | TimingPredictor + FatiguePredictor + marketplace_b2b + carbon tracking                                    | SLA billing + offsets                   |
| 3   | **Energía/utilities**      | energy_discovery + nuclear suite IAEA (¡reactor!) + carbon accounting                                     | B2B enterprise                          |
| 4   | **Construcción**           | Dataset construction_ai ya existe + timing/fatigue predictors                                             | performanceBilling                      |
| 5   | **Minería/extractivas**    | ESG crítico, water intelligence, impact verification                                                      | Enterprise + compliance                 |
| 6   | **Pesca/acuicultura**      | ESG + water + carbon — casi sin competencia digital                                                       | marketplace_carbon                      |
| 7   | **Farma/salud animal**     | healthcare vertical ya existe; ZKP para trials (privacidad)                                               | enterpriseSSO + ZKP                     |
| 8   | **Aviación/marítimo**      | Carbon intenso, ETS regulatorio, seguros paramétricos                                                     | Premium enterprise                      |
| 9   | **Inmobiliario**           | ESG buildings (LEED), energy discovery, NFTs de activos                                                   | whiteLabel                              |
| 10  | **Hospitalidad/turismo**   | carbon footprint por huella, gamificación (ecoPoints)                                                     | B2C suscripción                         |
| 11  | **Medios/deportes**        | broadcast + video + gamificación (medals/leaderboard/quests) + casino vertical                            | ads + fan tokens                        |
| 12  | **ONGs/fundaciones**       | impact_dao + proof_of_reserves + donations con receipt ZKP                                                | Grants + SaaS                           |
| 13  | **Municipios/regiones**    | UDLP ya apunta a gobierno digitalUY; escalar a LATAM                                                      | Gov contracts (fondo ANII pitch existe) |
| 14  | **Educación superior**     | schools vertical existe; credentials verificables para diplomas                                           | B2B institutions                        |
| 15  | **Telecom**                | device-agent + screenTime infra reutilizable para enterprise mobility                                     | whiteLabel                              |

---

## 7. SÍNTESIS — el reactor

```
MEDICIÓN (carbon-log, devices, energy) ──┐
PREDICCIÓN (12 engines, :8087)          ├──► CREDENCIAL ZKP (verifiable_credentials)
FUSIÓN (7 engines, :8083)               │         │
AGENTES (29 subagents, :8084)           │         ▼
BLOCKCHAIN PoI (L1, contracts)          └──► MERCADO (NFT, carbon marketplace,
                                                   b2bMarketplace, insurance)
```

Cada flecha ya tiene código. Lo que falta es **cablear** — y eso es exactamente lo que el prompt maestro de `PROMPT_MAESTRO_CHUVEN_END2END_2026-11-11.md` ordena hacer.
