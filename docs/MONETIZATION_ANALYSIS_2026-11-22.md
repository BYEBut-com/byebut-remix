# Análisis de Monetización y Oportunidades — ByeBut Remix

> **Fecha**: 2026-11-22
> **Método**: delegación al swarm (`rust-autonomous-sidecar` :8084, 12 tareas async) + veredictos del predictor (`rust-prediction-sidecar` :8087, 2 strategic-queries deep + 1 research/query LLM) + verificación manual contra disco (pricing SSOT, routes de billing, contracts de agentes).
> **Evidencia cruda**: `.local-runtime/missions-2026-11-22/` (requests `0X-*.json`, responses `result-*.json`).
> **Precedencia**: disco > este documento. Lo marcado [VERIFICADO] se comprobó en código; [INFERENCIA] es deducción; [PREDICTOR] es salida del motor de predicciones (no ground truth).

---

## 1. Resumen ejecutivo

El repo **ya tiene más monetización de la que el análisis anterior sugería**: existe un SSOT de pricing completo (`packages/pricing/src/constants.ts`) con 6 familias de modelos (family B2C, corporate seats, school, performance-based, hybrid, ESG rev-share, data-as-a-service, consulting) y una superficie de billing grande en Express (~30 endpoints en `payments.ts` + `subscriptions.ts` + `factcheckBilling.ts` + `performanceBilling.ts`).

El cuello de botella **no es falta de ideas ni de precios: es que solo FactCheck API tiene el loop de dinero completo y verificado** (checkout → webhook firmado → key provisionada → revocación). El resto del portafolio tiene precios definidos y billing parcial, pero sin checkout funcional o sin producto transable detrás.

**Veredicto del predictor** (2 strategic-queries deep, confidence 0.8 y 0.33 — honesto pero por dominio, no ranking global):

- Media generation: mercado más caliente pero alta competencia (OpenAI/Midjourney), riesgo regulatorio (EU AI Act, copyright) y costos de GPU. Recomendación: API para integradores + watermarking + revenue share con creadores. ~12 semanas, 4 devs, GPU cluster.
- Pricing/packaging: mapear cada producto a un tier replicando el patrón FactCheck, medir ARR real vía billing ledger antes de prometer números, usage-based pricing para APIs, A/B test cuando haya volumen.

**Secuencia recomendada (síntesis)**: FactCheck B2B es el wedge correcto y ya está a una campaña comercial de distancia → Research API checkout es el segundo ingreso más barato (mismo patrón, keys con planes ya existen) → Proof-of-Uptime enterprise → Swarm-as-a-Service → verticales B2B (school/corporate) cuando haya caso real. **No-go**: L1 token/wallet, marketplace, apuestas reales, dashboards demo vendidos como producto.

---

## 2. Lo que el swarm ejecutó (12 tareas, resultados reales)

| #     | Agente                                           | Resultado                                                                                           | Calidad                                                                                                               |
| ----- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1     | WebSearchAgent v1                                | 11 providers consultados, corroboración con DOIs Crossref↔Unpaywall                                 | Real pero fast-path académico — inútil para pricing                                                                   |
| 2     | ContextBrokerAgent                               | Contexto ensamblado 23KB (canónico 5 ejemplos + web findings)                                       | OK, learning registrado                                                                                               |
| 3     | MarketAgent v1                                   | fast-path determinista (sin LLM), 2KB                                                               | Falló funcionalmente                                                                                                  |
| 4     | PlanningAgent                                    | Plan genérico de 3 steps (heurístico)                                                               | Estructuralmente válido, no es análisis de negocio                                                                    |
| 5-6   | RepoInspectorAgent v1                            | 0 matches (pattern literal sin `regex_mode`)                                                        | Falló por params                                                                                                      |
| 7     | PredictionsAgent                                 | Predicción real :8087 (bug 0.3, perf 0.3, confidence 0.75)                                          | Real pero genérica                                                                                                    |
| 8     | Strategic-query #1 (:8087)                       | domain=media_generation, confidence 0.8, risk high, timeline 12 sem                                 | Veredicto útil por dominio                                                                                            |
| 9     | WebSearchAgent v2                                | 0 evidencias web (filtro `sources` + query en español)                                              | Falló                                                                                                                 |
| 10-11 | MarketAgent/InsightsAgent v2 (`mode=llm`)        | **FAILED** — timeout/conn error contra :8092 con 2 tareas LLM en paralelo                           | Saturación de runners                                                                                                 |
| 12-13 | RepoInspectorAgent v2 (`regex_mode:true`)        | 150 matches reales: `BYEBUT_RESEARCH_API_KEYS` con plan+límite diario en `domain_predictors.rs`     | OK                                                                                                                    |
| 14    | Strategic-query #2 (:8087)                       | domain=pricing_packaging, confidence 0.33, risk medium                                              | Veredicto útil                                                                                                        |
| 15    | research/query `mode:"llm"` directo (:8087)      | 19 providers consultados, 13 con datos, síntesis LLM 2 pasadas + self-critique, learning registrado | Real pero sesgado a noticias (Full Fact), no a pricing — el query planner no cubre páginas de pricing SaaS            |
| 16    | InsightsAgent v3 (post-fix, :8092 timeout 1800s) | Completó en 477s pero salida boilerplate genérica                                                   | PanelRagAgent/RAG con byebut-mistral 7B da síntesis pobre para briefs complejos — limitación de calidad, no de wiring |

**Datos de mercado complementarios** (web_search manual, fuentes públicas 2026): ver §4.1.

### Fallos del loop → correcciones aplicadas

1. **`run_research` no forwardeaba `mode`**: el swarm no podía pedir síntesis LLM aunque `:8087` la soporta (`mode:"llm"` o `BYEBUT_RESEARCH_MODE=llm`). **Fix aplicado** en `rust-autonomous-sidecar/src/subagents/search_agents.rs` (passthrough de `parameters.mode`). `cargo check --lib` verde. _Requiere rebuild + restart de :8084 para tomar efecto._
2. **PanelRagAgent ignora `mode` en fast-path**: MarketAgent/InsightsAgent devolvieron "fast-path determinista" sin LLM en v1; en v2 con `mode:"llm"` fallaron por saturación (2 runners en :8092 + research job). **Lección**: serializar tareas LLM del swarm o subir `runners_active` en llm-sidecar.
3. **RepoInspectorAgent**: `regex_mode:true` es obligatorio para patterns `a|b`; `paths` con directorios relativos (`server/routes`) devolvió `files_scanned:0` — posible bug de resolución de paths a investigar.
4. **Strategic-query domain classifier**: mapeó "business"→`media_generation` y "General"→`pricing_packaging`; el `llm_analysis` del primero era templado y contenía errores factuales ("FactCheck falta implementar backend" — falso, billing E2E existe). Usar strategic-query para riesgo/timeline por dominio, **no** como oráculo de ranking.
5. **Web research con queries en español devuelve providers académicos/npm**: el query planner de :8087 favorece inglés/técnico. Para mercado, formular queries en inglés (ver `15-research-llm.json`).

---

## 3. Inventario activo → estado real → encaje comercial

| Activo                                                      | Estado real [VERIFICADO]                                                                                                                                     | SKU posible                                                              | Brecha para cobrar                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| **FactCheck API**                                           | Billing E2E Mercado Pago: checkout, webhook HMAC, keys provisionadas/revocadas, `fc_subscriptions`, `/metrics` con embudo. Plans: free/pro $49/business $299 | API B2B fact-checking (medios, compliance, verificadores)                | Ninguna técnica — falta go-to-market                               |
| **Web Research API**                                        | 20 providers, tiers free/pro/enterprise, auth `BYEBUT_RESEARCH_API_KEYS` con plan + límite diario (`domain_predictors.rs:1329`)                              | API B2B research multi-fuente                                            | **Keys manuales, sin checkout** — replicar patrón factcheckBilling |
| **Proof-of-Uptime**                                         | Cadena SHA-256+Ed25519, `/status` público, uptime 24h/7d/30d, claves estables                                                                                | Status pages enterprise, evidencia SLA, uptime oracle on-chain           | Custom domains, SLAs formales, más historial                       |
| **Media sidecar**                                           | Generación real PNG/JPG ~7s, 7 fusion engines                                                                                                                | API de generación para integradores (no competir con Midjourney)         | Proxy Express completo, storage, billing propio                    |
| **Game-dev sidecar + plugins**                              | Assets reales, GDD/traducción LLM (Godot E2E verificado, Unity sin compilar)                                                                                 | API assets/game-dev para indies, white-label casino content              | SDK consumers, persistencia, billing                               |
| **Casino play-money**                                       | Engine provably-fair completo (slots/roulette/crash/dice/baccarat)                                                                                           | Licensing B2B content a operadores/streamers/social casino               | Contratos, no apuestas reales (correcto)                           |
| **Studio**                                                  | NL→app full-stack, quota por plan, admin-only                                                                                                                | SaaS no-code futuro                                                      | Persistencia, autoservicio, quitar admin-only                      |
| **LLM sidecar (:8092)**                                     | Inferencia llama.cpp + billing + Fusion multi-modelo                                                                                                         | AI inference API (tipo OpenRouter)                                       | Documentación, keys unificadas, pricing por token                  |
| **Swarm 45 agentes**                                        | Contracts, event bus persistente, predictions, battery                                                                                                       | "AI workforce API": research/factcheck/audit/docs como endpoints B2B     | Auth por producto, rate limits, empaque                            |
| **Knowledge battery**                                       | 138K ejemplos canónicos, factcheck_learning, research_learnings                                                                                              | Data moat / fine-tune vertical ES                                        | Curación, consentimiento, packaging                                |
| **Family/corporate/school**                                 | Pricing SSOT completo + `payments.ts` (~30 endpoints: subscriptions, invoices, refunds, proration, revenue metrics)                                          | B2C familia $0-75/mes, corporate $4.8-10/seat, school $25-35/student/año | Verificar qué checkouts transaccionan realmente con MP             |
| **ESG/carbon/performance**                                  | Pricing performance-defined (casino $5k+$300/mes, gov, retail), ESG rev-share                                                                                | Consultoría + certification fees                                         | Medición real de savings (hoy estimaciones)                        |
| **Blockchain L1 / wallet / tokens**                         | Compila, muchos módulos huérfanos, flags honestos                                                                                                            | **No vender** — regulación/custodia                                      | —                                                                  |
| **Marketplace / NFT / carbon credits**                      | Listings demo, buy→501 SETTLEMENT_UNAVAILABLE                                                                                                                | **No vender** como operativo                                             | Settlement completo                                                |
| **Dashboards verticales** (healthcare, gov, retail, casino) | Mezcla real/demo; algunos con datos demo                                                                                                                     | Solo vender verticales con backend real                                  | Auditar claims de landing                                          |

---

## 4. Oportunidades de ingreso omitidas o no visualizadas

Ordenadas por fricción de implementación (menor → mayor):

1. **Research API checkout** [P0]: tiers y auth por plan YA existen; falta el checkout. Es replicar `factcheckBilling.ts` + `factcheckKeyService.ts`. Costo: días. Es el segundo producto más maduro regalando uso.
2. **Developer Platform unificado** [P0]: hoy hay 3 sistemas de keys/planes paralelos (SQLite keys research, `fc_subscriptions`, JWT+planes). Una sola cuenta/API key que habilite factcheck+research+media+uptime = producto más vendible que 4 APIs sueltas. Base: `paymentProviderRouter.ts` ya existe.
3. **WhatsApp/Telegram bot de factcheck** [P1]: el wedge B2B es medios/compliance, pero el usuario final que paga por verificar un forward viral está en WhatsApp. ClaimReview ya existe; falta el canal. Diferenciador LATAM real.
4. **Uptime proof enterprise** [P1]: status pages con dominio custom + evidencia de SLA + anclaje on-chain (ya mencionado en STATE como siguiente paso). Predictors lo clasifican en pricing/packaging como decisión transversal.
5. **Swarm-as-a-Service** [P1-P2]: los 45 agentes ya hacen research, factcheck, doc-freshness, wiring-audit, predictions. Exponerlos como API B2B ("agentes especializados bajo demanda") monetiza infra ya construida. Cuidado: empaque y rate limits.
   5b. **Provider Brave para research** [P2]: el provider_matrix mostró `brave | skipped_no_key` — existe un provider Brave Search sin API key configurada. Agregar `BYEBUT_RESEARCH_API_KEYS` con Brave mejoraría mucho la cobertura web real (hoy solo hay DuckDuckGo instant answer, débil para pricing/SaaS).
6. **ClaimReview/SEO para publishers** [P1]: el factcheck ya emite JSON-LD. Producto: widget/badge "verificado por ByeBut" para sitios de noticias — monetiza por suscripción del medio, no por request.
7. **Plugins como canal de distribución** [P2]: Godot/Unity plugins gratis → API de assets/game-dev paga. El plugin ya existe (MVP); el modelo es freemium de herramienta.
8. **School/corporate B2B** [P2]: pricing ya definido en SSOT ($25-35/student/año, $4.8-10/seat/mes). Family Safety + dashboards school/enterprise son el producto. Requiere caso de uso real, no solo pricing.
9. **Data/battery licensing** [P2-P3]: 138K ejemplos canónicos + learnings de factcheck/research = dataset propietario de verificación en español. Licenciable o base de fine-tune vertical.
10. **Stripe para mercado global** [P2]: hoy solo Mercado Pago (LatAm). FactCheck/Research compiten globalmente; Stripe o Paddle desbloquea USD/EU.
11. **Usage-based pricing en APIs** [P2]: predictor lo recomienda explícitamente; `billing_ledger` ya existe (mencionado como "S8"). Migrar de suscripción fija a credits por request para research/media.
12. **Eco-dimming / energy savings B2B** [P3]: `PERFORMANCE_PRICING` ya define casino/gov/retail con pay-per-savings. CO2 tracker + rule engine existen; falta medición real (hoy estimación CPU). Diferenciador: ahorro medible, no dashboards.

### 4.1 Pricing competitivo real (verificado vía web_search 2026-11-22)

**Fact-checking APIs:**

| Producto                    | Precio                                                      | Notas                                                                                                      |
| --------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Google Fact Check Tools API | **Gratis**, 10k queries/día                                 | Agregador ClaimReview de 100+ checkers — competidor gratis directo para la función "buscar verificaciones" |
| Webcite                     | Free 50 créditos/mes, **$20/mes** 500 créditos              | API fact-check end-to-end, 40+ idiomas                                                                     |
| FactCheckTool               | $14/29/$59/**$299** por mes (30-680 créditos)               | API solo enterprise/custom                                                                                 |
| Factare                     | tiers por volumen (150-600 análisis/mes), enterprise custom | Request-based                                                                                              |
| Originality.ai              | $12.95/mes o $30 único                                      | Content+fact checker, inglés                                                                               |
| ClaimBuster                 | Gratis (académico)                                          | Claim detection, no veredicto                                                                              |
| Perplexity Sonar            | $5/1K requests                                              | Search+citations                                                                                           |

**ByeBut hoy**: free 30 req/día, pro **$49**/mes (1k req/día), business **$299**/mes (10k req/día). Comparación honesta: el tier pro está ~2.5× por encima de Webcite ($20) y ~1.7× de FactCheckTool ($29) en precio nominal, aunque ByeBut ofrece veredicto con fuentes nacionales + ClaimReview + stats oficiales (diferenciador LATAM/soberanía). El tier business ($299) está en línea con enterprise. **Implicancia**: considerar tier de entrada pago más barato (~$15-25) o más cuota free para competir en adquisición, y justificar premium por soberanía de datos/LATAM.

**Media generation APIs:**

| Producto               | Precio por imagen                            | Notas                       |
| ---------------------- | -------------------------------------------- | --------------------------- |
| Replicate flux-dev     | $0.025/img                                   | GPU cloud, miles de modelos |
| Replicate flux-1.1-pro | $0.04/img                                    | Mayor calidad               |
| Replicate flux-schnell | $3/1000 img                                  | El más barato               |
| fal.ai                 | $0.005-0.15/img según modelo                 | Marketplace de modelos      |
| Stability AI           | 2.5-8 créditos/img (1cr=$0.01 → $0.025-0.08) | API tradicional             |

ByeBut media sidecar genera en CPU local (~7s, 512×512) — margen casi cero pero latencia/calidad muy por debajo de flotas GPU. **Veredicto**: no competir como API de generación abierta; viable solo como componente soberano/on-prem o nicho (generación con privacidad de datos, compliance).

### Trampas de costo / no-go (predictor + análisis)

- **Blockchain L1 token/wallet**: regulación de custodia, mercado cripto frío, HSM/MPC parcial. Costo sin ingreso.
- **Marketplace/NFT/carbon credits**: settlement inexistente (501). Venderlo daña credibilidad.
- **Apuestas reales casino**: licencias por jurisdicción. Quedarse en play-money/B2B content licensing.
- **Media generation standalone**: compite con gigantes; solo viable como API nicho integrada (predictor: riesgo alto, 12 sem, GPU cluster).
- **Dashboards verticales demo**: healthcare/gov/retail con datos demo — no vender como operativo.

---

## 5. Dependencias técnicas mínimas por oportunidad

| Oportunidad           | Depende de                                                                                  | Trabajo estimado |
| --------------------- | ------------------------------------------------------------------------------------------- | ---------------- |
| Research API checkout | Patrón factcheckBilling + keys con plan (existe)                                            | Días             |
| Developer Platform    | Unificar auth de keys (3 sistemas) + billing_ledger                                         | Semanas          |
| WhatsApp bot          | Canal WhatsApp Business API + factcheck endpoint + billing por uso                          | Semanas          |
| Uptime enterprise     | Custom domains status page + más historial + on-chain anchor                                | Semanas          |
| Swarm-as-a-Service    | Auth/rate-limit por producto + docs de API + empaquetado                                    | Semanas          |
| School B2B            | Caso de uso real + checkout school (pricing existe, checkoutEnabled:false en institutional) | Meses (ventas)   |
| Media API             | Proxy Express + storage + billing + watermarking (predictor)                                | Semanas-meses    |

---

## 6. Estado del loop del swarm (qué mejorar)

Hallazgos de esta corrida (alimenta `docs/SUBAGENT_REGISTRY.md` y calibration):

- **11/12 tareas devolvieron `success:true`**, pero 3 fueron fast-path sin valor analítico (MarketAgent v1, WebSearchAgent v1/v2) y 2 fallaron por saturación LLM (:8092, 2 runners).
- **Fixes aplicados y VERIFICADOS EN VIVO** (rebuild + restart de :8084 y :8092 el 2026-11-22):
  1. `run_research` ahora forwardea `parameters.mode` → `:8087` acepta `mode:"llm"` (antes imposible desde el swarm).
  2. `RepoInspectorAgent` `file_glob` ahora entiende globs (`*.ts` → suffix match); verificado: `files_scanned` 0→206, matches reales.
  3. `rust-llm-sidecar` timeout HTTP→runner era hardcoded 600s (`main.rs`) — ahora `BYEBUT_LLM_REQUEST_TIMEOUT_SECS` (default 600); swarm `BYEBUT_OLLAMA_TIMEOUT_SECS=1800`. Causa raíz de los fallos "Generación LLM falló: error sending request" en generaciones >10min en CPU.
  4. `.env` documenta el routing LLM (:8092) y los nuevos timeouts.
- **Pendiente**: serializar o limitar concurrencia de tareas `llm_generate` que usan :8092 (2 runners, CPU-bound — en CPU más runners no suma throughput); calidad de síntesis de PanelRagAgent con byebut-mistral 7B es limitada para briefs complejos (usar ContextBroker+research LLM o modelo mayor); taxonomía de domains del strategic-query (hoy infiere mal "business"); query planner de :8087 no cubre pricing pages (considerar Brave provider, hoy `skipped_no_key`).
- **predictor**: usar strategic-query para riesgo/timeline por dominio concreto (media_generation, pricing_packaging), NO para ranking global — su `llm_analysis` es templado y puede contradecir el estado real del repo.

---

## 7. Recomendación de secuencia (síntesis swarm + predictor + disco)

**Fase 0 — Ya (semanas)**: Empujar FactCheck B2B comercialmente. El producto está completo; el bottleneck es distribución, no código. Incluir WhatsApp bot como canal de adquisición del wedge.

**Fase 1 — Mes 1-2**: Research API checkout (réplica del patrón factcheck) + primer paso de Developer Platform (una key, un plan, factcheck+research). Medir ARR real con billing_ledger.

**Fase 2 — Mes 2-3**: Uptime proof enterprise tier (custom domain status pages + SLA evidence). Swarm-as-a-Service en beta cerrada para 2-3 clientes early.

**Fase 3 — Mes 3-6**: Vertical B2B con caso real (school o corporate). Media/game-dev APIs como add-ons del developer platform. Evaluar Stripe.

**No-go hasta nueva evidencia**: L1/wallet/tokens, marketplace, apuestas reales, dashboards demo como producto, media generation como producto standalone.

---

## 8. Evidencia y reproducibilidad

- Requests/responses del swarm: `.local-runtime/missions-2026-11-22/` (`01-*.json` … `15-*.json`, `result-*.json`).
- Strategic queries: `result-08-strategic.json` (media_generation, conf 0.8), `result-14-strategic-2.json` (pricing_packaging, conf 0.33).
- Contratos de agentes: `GET :8084/api/v1/subagents/contracts` (snapshot en `.local-runtime/contracts.json`).
- Pricing SSOT: `packages/pricing/src/constants.ts` (6 familias de modelos).
- Billing surface: `server/routes/{payments,subscriptions,factcheckBilling,performanceBilling,b2bMarketplace}.ts`, `server/services/mercadoPago/*`, `factcheckKeyService.ts`, `paymentProviderRouter.ts`, `paymentReconciliation.ts`, `paymentStateEngine.ts`, `webhookPaymentProcessor.ts`.
