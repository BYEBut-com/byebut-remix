> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# CAPABILITY_VALUATION_2026-11-19 — Inventario exhaustivo de producto y mercados

> Generado 2026-11-19 a pedido del owner: "analizá TODO lo que vale, todas las
> capacidades únicas, todos los mercados no evaluados". Basado en 4 barridos
> profundos del disco (legal/IP, wellness/carbono/dispositivos, game-dev/media,
> superficies de negocio) + verificación en vivo de byebut.com.
>
> **Regla del repo**: disco > doc. Este archivo distingue IMPLEMENTADO /
> PARCIAL / MOCK / DOC-ONLY en cada ítem.

---

## 0. HEADLINE

| Lente                                                           | Rango USD                   | Base                                |
| --------------------------------------------------------------- | --------------------------- | ----------------------------------- |
| Costo de reemplazo total (916K líneas)                          | $2.75M – $5.5M (mid $4.12M) | ground-truth engine, verificado     |
| Equivalente best-of-breed (comprar cada capacidad por separado) | $15M – $35M                 | benchmarks de mercado citados abajo |
| Valor estratégico M&A (plataforma + IP trade secret + equipo)   | $5M – $15M                  | solo si hay ARR o acquisition logic |
| Con ARR real ($1–3M)                                            | $10M – $30M+                | comps SaaS 5–10x ARR                |

**ARR medido hoy: $0** (billing_ledger vacío, 2 subscriptions, 0 eventos).

---

## 1. SUPERFICIES DE INGRESO — ~45 catalogadas

### LIVE / cableado (código real)

| #   | Superficie                            | Modelo                                                         | Estado                                                                                   |
| --- | ------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1   | Suscripciones Familia                 | Free/$19/$35/$75 mes (SSOT `packages/pricing`)                 | LIVE MercadoPago + webhooks + dunning                                                    |
| 2   | Corporate seat-based                  | $10→$6/seat/mes por tier                                       | LIVE                                                                                     |
| 3   | School pricing                        | Pilot $1K/60d, $25–35/student/año                              | PARCIAL (checkout institutional off)                                                     |
| 4   | Performance billing                   | setup + base + % por kWh/tCO₂ ahorrado                         | IMPLEMENTADO                                                                             |
| 5   | Hybrid pricing                        | base + seat + % ahorro energético                              | IMPLEMENTADO                                                                             |
| 6   | ESG certification revenue-share       | fee + 20–30% del ahorro + renovación                           | IMPLEMENTADO (W3C VC + Merkle + ZKP)                                                     |
| 7   | DaaS analytics                        | $50–500/mes + $0.01/llamada                                    | IMPLEMENTADO                                                                             |
| 8   | Consulting                            | $3K–10K proyectos, $2K/día training                            | IMPLEMENTADO                                                                             |
| 9   | **Code Clone Army license**           | **$49 lifetime MP, licencias SHA-256**                         | **LIVE — primer producto vendible real**                                                 |
| 10  | Pagos multi-provider                  | MP + dLocal (UY: OCA/Lider/Abitab) + PIX* + Solana Pay*        | *Pix estático, *Solana sin verificación on-chain                                         |
| 11  | Carbon credits purchase               | compra en Verra/Gold Standard/ClimateTrade/Puro.earth          | IMPLEMENTADO (verificar service real vs stub)                                            |
| 12  | Carbon offset marketplace             | eco_points + NFT Carbon Miner                                  | PARCIAL — `/nft/claim-yield` y `/retire` = MOCK hardcodeado                              |
| 13  | NFT marketplace                       | eco_points interno (no fiat)                                   | PARCIAL (Supabase real en dashboard)                                                     |
| 14  | $BYE token economy                    | rewards, staking APY, transfers, pay-subscription              | IMPLEMENTADO off-chain; **"Layer2/L1" = ledger Postgres privado, NO blockchain pública** |
| 15  | Referral program                      | VIP days + $BYE + eco_sprouts por tiers                        | LIVE (engine Rust + API)                                                                 |
| 16  | Insurance wellness                    | descuento prima hasta 50% (B2B2C aseguradoras)                 | Score implementado, sin póliza real                                                      |
| 17  | Marketing machine                     | upsells, sponsored challenges, gamificación                    | LIVE infra; sponsors MOCK                                                                |
| 18  | Marketing connectors + factcheck gate | publicación autónoma X/LinkedIn/IG/YT/Email                    | IMPLEMENTADO                                                                             |
| 19  | Leads/CRM                             | captación → pipeline B2B                                       | LIVE                                                                                     |
| 20  | Smart TV / DOOH                       | **$12.5/pantalla/mes** + ahorro energético                     | IMPLEMENTADO (pairing/telemetry reales; falta app en TV)                                 |
| 21  | Dashboards verticales                 | family/school/enterprise/carbon/esg/kyc/wallet/ide/monitoring  | LIVE UI                                                                                  |
| 22  | B2B Public API + White-label          | API keys por org + branding por dominio                        | IMPLEMENTADO                                                                             |
| 23  | **Factcheck API B2B**                 | free 10/día, pro 1000/día, enterprise ∞; webhooks; ClaimReview | **LAUNCH-READY** — benchmark 47 claims 100%                                              |
| 24  | Prediction-as-a-Service               | $500/$2K/$10K mes + overage                                    | IMPLEMENTADO (metering in-memory)                                                        |
| 25  | BICC-as-a-Service                     | $5K/$15K/$50K mes + usage                                      | PROTOTIPO (ledger in-memory)                                                             |

### Candidatos documentados (código existe, sin SKU/billing)

DIANA debt-scanner ($499/mes), SPARK APM ($799/mes), NEXUS mesh ($1.999/mes),
GUARDIAN SAST ($1.499/mes), OMNI-TEST ($999/mes), CHRONOS ($699/mes),
ESG Reporting Engine ($2.999/mes), Neural Media Studio ($0.01/img, $199/mes),
ZK envelope messaging, content-safety API, **41-agent platform** ($2.999/mes),
ByeBut Chain L1 ($0.001/tx + nodos $50K), **Nuclear IAEA modules** ($2.5K–150K/mes),
RAG-as-a-Service ($4.999/mes), post-quantum crypto ($9.999/mes KMS),
5 vertical stacks ($2.5K–10K/mes), 5 vertical packages ($5K–25K/mes),
certificados digitales (TAM proyección $50K→$25M/año — doc, no implementado),
Legal Tech India (₹315 crore proyección — idea), Construction/Healthcare/
Manufacturing/Emerging Markets AI (TAMs $24B–$1.8T — solo investigación),
**Game Dev SDK open-core** ($20–200/mes studios — sidecar live, sin storefront),
Studio NL→app (admin-only, falta billing), impact bonds/slashing.

### Señales honestas de NO-revenue

- **Stripe: CERO código** — solo env vars documentadas. `MONETIZACION_CERTIFICACIONES` lo afirma erróneamente.
- `api/v1/generator` de landing-next = MOCK en memoria.
- `api/marketplace/credits` proxea a Go :8081 probablemente muerto.
- `.agents/carbon_credits_market_research.md` referenciado pero NO existe en disco.

---

## 2. BIENESTAR DIGITAL / CONTROL PARENTAL / CARBONO

### Device agent (`device-agent/` Python, ~8.5K líneas + 2.5K tests)

- **Windows: prototipo avanzado → candidato a producción controlada.** Flujo E2E real: enrollment QR/token → device JWT → heartbeat Ed25519 firmado c/15s → comandos ack → screen time → rewards.
- Enforcement Windows: firewall, hosts, kill procesos, curfew, pause/resume.
- Anti-tampering (watchdog+hashes), auto-updater con firma Ed25519 + SHA-256 (apunta a `updates.byebut.com`), tray icon + Flask UI.
- macOS/Linux: código existe, NO validado. Android/iOS: sin agente nativo.
- **Riesgos**: DPAPI hardcodeado OFF (estado en plaintext), E2E salt fijo + fallback plaintext, doble `res.status(200)` en heartbeat unified, dos modelos de dispositivos (`devices_unified` vs `child_devices` legacy).

### Motores Rust

- `co2_tracker.rs` 2.728 líneas: kWh por device-type, intensidad de red por región, `EsgAuditCertificate` con Merkle root + sello criptográfico, `Co2PolicyEngine` (Allow/Warn/Enforce).
- `esg_reporting_engine.rs` 871 líneas: reportes GRI 305, SASB TC-SI, TCFD, ESRS E1.
- Reportes ESG on-chain: Merkle proof + ZKP + W3C Verifiable Credentials.
- Dashboards: carbon enterprise/consumer, ESG con radar/trend/Merkle.

### Verticales dashboard

| Vertical   | Madurez                                                            |
| ---------- | ------------------------------------------------------------------ |
| Family     | CORE REAL                                                          |
| Schools    | Real (institutions/classrooms/sessions/reports semanales)          |
| Enterprise | Backend CRUD real orgs/employees/departments + metrics             |
| Healthcare | UI + defaults hardcodeados — DEMO                                  |
| Government | Placeholder "en preparación" — NO PRODUCTO                         |
| Casino     | NO es gambling — eco-dimming B2B energía (riesgo regulatorio bajo) |

---

## 3. GAME-DEV / MEDIA — VEREDICTO PARA LICENCIAR A ESTUDIOS

**Respuesta honesta: HOY NO es vendible a Epic/Rockstar/Blizzard.**

- `rust-game-dev-sidecar` (:8090): facade delgado, madurez 2.5/10 como producto.
  - Genera vía BSRE = renderer procedural abstracto (Voronoi/FBM/plasma), NO sprites semánticos.
  - Unity/Unreal/Godot endpoints = wrappers idénticos; `blueprint_support` cosmético.
  - `byebut-game-dev-sdk` FFI = STUBS TODO. Cero plugins reales.
- `rust-media-sidecar` (:8083): 4/10. Lo licenciable:
  - **`asset_postprocess`** (chroma_key/trim/resize/slice_grid determinista + auditoría `ops_applied`) — mini tech-art utility real.
  - **Proveniencia**: manifest + history + lineage de assets (prompt→ops→output).
  - Adapters a SD local/RIFE/Real-ESRGAN/video IA (dependencia de terceros + licencias de modelos por verificar).
- `media_generation/` en rust-sidecar (~26 módulos): DALL-E adapter, LTX-Video HF, local_sd (SD-Turbo+AnimateDiff ~110s/img CPU), upscaler, interpolator, character_consistency (landmarks sintéticos, NO ML), style_transfer, brand_identity.
- `fusion/` 7 engines: matemáticamente correctos pero nivel toy/demo (DPG=gradient descent manual, QSP=simulated annealing renombrado).
- **Overclaims detectados**: `API_ENDPOINTS.md` dice DPG/"ML-based"/Unreal blueprint — falso; `quality_check`/`cache_status` devuelven hardcodeado.
- **Gaps fatales**: sin modelo generativo propio, sin 3D (ni meshes/PBR/rigs/anim/LOD/UV), sin engine/plugins, sin multiplayer/física/audio middleware.
- **Swarm-harness** (gate/sensors/trace/zkp) SÍ es licenciable pero es agent-governance, no games.
- `byebut_notebook` (research local-first), `presentation_agent` (slides+RAG), `extraordinary` (12 engines), `code_evolution` — vendibles en otros verticales.

---

## 4. LEGAL / PATENTES / TOKEN — ESTADO REAL

### Los 4 bloqueos del launch gate ($BYE) — encontrados y confirmados

Fuente: `guardian_briefing_agent.rs` `launch_checklist()` + reporte vivo
`reports/swarm-observation/GuardianBriefingAgent.json` (2026-11-19, `incomplete`):

1. **Términos específicos del token** — 0 menciones a $BYE/staking/cripto en TODAS las páginas legales.
2. **Risk disclosure page** — no existe `legal/risk-disclosure|token-risks|risks`.
3. **`BYE_TREASURY_ADDRESS`** — unset en env.
4. **`BYE_TOKEN_RATE_PER_USD`** — unset (cae a default 10 $BYE = 1 USD).

Las 7 páginas legales base (ToS/privacy/cookies/DPA/refund/security/SLA) = DONE.

### Análisis regulatorio real (documentado, NO ejecutado)

`research/legal_requirements/`: 9 docs — Securities_law (Howey test aplicado:
"utility si no promete profits"), MiCA, GENIUS Act, AML/CFT, VASP checklist,
Travel Rule, Sanctions, Tax, GDPR/CCPA. **Todos "Draft para implementación"**.

### Patentes — LA VERDAD

- `IP_REGISTRY_INDEX.md`: 28 "innovaciones", ~100 claims, valuación declarada
  $440M–$910M = **marketing interno, no tasación**.
- `IP_REGISTRY_V4.md` §0 literal: **"NO existe ningún número de aplicación
  USPTO, ni receipt, ni serial number verificado en disco."** Priority date
  2026-10-28 es fecha declarada por el equipo.
- Único draft de filing: `UDLP_US_PROVISIONAL_FILING_DRAFT_2026-12-01.md`
  — "Application Number: [TO BE ASSIGNED]", target futuro NO presentado.
  ⚠️ Reclama métricas no verificadas ("87.4% accuracy") — riesgo de inequidad.
- Madurez real de las 28: ~6 PROD, ~14 PARCIAL, ~4 HUÉRFANO, ~4 ASPIRACIONAL,
  2 no localizadas. BICC (IP #15) = la más sólida y production-verified.
- `rust-patent-forge/` crate real (AST extractor, prior-art, claims synthesis).
- **Cierre IP: BAJO** — trade secret sin enforcement hasta que haya filings.

### Cumplimiento privacidad

- Páginas legales completas + docs honestos (~60%).
- Backend consentimiento parental ~30-50% (metadata IP/UA/hash en user_consents).
- **KYC = MOCK TOTAL**: `server/routes/kyc.ts` placeholder con auto-aprobación
  en Map en memoria. Sin Onfido/Jumio/Sumsub. Bloquea tiers enterprise/fintech.
- ⚠️ Doc>disco: `LEGAL_COMPLIANCE_STATUS.md` afirma ConsentModal/
  PaymentConsentGate/CookieBanner que el grep NO encontró — verificar.

### Riesgo regulatorio OCULTO (el menos documentado)

- **`server/routes/predictions.ts` + `predictionMarketService.ts`**: prediction
  markets con `amount_usd`, odds, payouts = **APUESTAS con dinero real, CERO
  marco de gambling**. Si se opera así, exposición legal seria por jurisdicción.

### Contratos Solidity (4, ~580 líneas, testnet only)

- `ByeButToken.sol` ERC-20 Polygon Amoy: max 1B, burn 0.5%/transfer, mint por
  POD_MINTER_ROLE, staking APY 3.2–18%.
- `CarbonNFT.sol` (hand-rolled ERC-721) + `ByeByButCarbonNFT.sol` (OZ) —
  DUPLICACIÓN, ninguna canónica clara.
- `CarbonMarketplace.sol` no-custodial 5%+2.5% royalty.
- **Sin mainnet config, sin audit externo.**

---

## 5. MERCADOS — benchmarks y competidores

| Mercado                | Tamaño/crecimiento      | Líderes                                                               | Tu wedge                                                        |
| ---------------------- | ----------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------- |
| Parental control       | $1.7–2.8B, CAGR ~10–15% | Qustodio $55–138/año, Bark $99/año, GoGuardian $6–18/device/año       | ESG+energía+local-first (único)                                 |
| Fact-check API         | emergente               | DeepInquiry $59–719/mes, iSubstrate $750–2.5K/mes, Webz.io $0.15/call | Soberano, stats nacionales 110 países, sin API key, ClaimReview |
| Vibe coding            | ~$4–5B 2027             | Bolt/Lovable/v0 ($10M+ raises)                                        | Studio + swarm propio + repair loop local                       |
| Carbon/ESG SaaS        | creciente (CSRD)        | CarbonTool €2–7.5K/año, Sustainalytics $5–20K, GRI €3–5.5K            | Revenue-share 20–30% (nadie lo tiene)                           |
| Energy performance B2B | ESCO deals $2.5M+       | ESCOs tradicionales 15–18 años                                        | $5K setup software-first                                        |
| Agent governance       | emergente               | AutoGen/CrewAI enterprise                                             | swarm-harness + nervio + 41 agentes                             |
| Insurance wellness     | Vitality/John Hancock   | payout 50% prima                                                      | score implementado, falta aseguradora                           |
| Digital signage/DOOH   | ScreenCloud/STRATA      | $12.5/pantalla/mes                                                    | + ahorro energético medible                                     |

---

## 6. CORRECCIONES A VALORACIONES PREVIAS

| Claim viejo                        | Realidad disco                                       |
| ---------------------------------- | ---------------------------------------------------- |
| "28 patentes patent pending"       | Trade secret, 0 filings USPTO                        |
| "Stripe integration"               | No existe código Stripe                              |
| "crypto Layer2/L1 settlement"      | Ledger Postgres privado con naming crypto            |
| "game-dev genera assets"           | BSRE procedural abstracto + postprocess determinista |
| "KYC completo"                     | Mock con auto-aprobación                             |
| "government/healthcare verticales" | Placeholder / defaults hardcodeados                  |
| "carbon credits verificados"       | PoD propio, sin validación VCMI/terceros             |
| "prediction markets"               | Implementado con dinero real SIN marco de apuestas   |

---

## 7. QUICK WINS DE MONETIZACIÓN (implementado, falta cobrar)

1. **Factcheck API** — launch-ready, solo falta GTM.
2. **Studio** — sacar `requireAdmin` + billing.
3. **Game Dev SDK** — open-core storefront.
4. **PublicApi/WhiteLabel** — pricing ya existe.
5. **Prediction-SaaS / BICC-SaaS** — billing real en vez de in-memory.
6. **DIANA/SPARK/NEXUS/GUARDIAN/OMNI-TEST/CHRONOS** — agentes reales, falta wrapper SKU.

## 8. RIESGOS LEGALES PRIORIZADOS

1. 🔴 Prediction markets con dinero real sin licencia de apuestas.
2. 🔴 $BYE token — 4 blockers + research docs sin ejecutar + naming crypto engañoso.
3. 🟠 KYC mock — bloquea enterprise/fintech.
4. 🟠 Carbon credits/NFTs sin validación de terceros.
5. 🟠 Smart contracts testnet sin audit.
6. 🟡 DPAPI off / plaintext fallback en device-agent.
7. 🟡 Consentimiento COPPA backend parcial.
