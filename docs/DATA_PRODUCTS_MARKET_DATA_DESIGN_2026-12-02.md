# Data Products — diseño del negocio de datos de mercado en tiempo real

> **Fecha**: 2026-12-02 · **Estado**: diseño v1, sin implementar
> **Disparador**: investigación de tasación ANDA/Marketplace → generalización a "tasar y medir absolutamente todo".

## 1. La tesis

Monte Carlo (montecarlo.ai) vende **confianza en datos** (observability). Nosotros podemos vender algo que ellos no tienen: **datos de mercado propios, frescos y predecibles**, con trazabilidad y certificado. La cadena de valor:

```
Fuentes externas (ML, Amazon, eBay, Alibaba, Avito, ML Chile/ARG, inmobiliarias, APIs públicas)
  → Ingesta normalizada (snapshots inmutables + provenance)
  → Series de tiempo por SKU/métrica
  → Prediction sidecar (ensemble/Hedge) proyecta precio, demanda, inventario
  → APIs de datos + certificados firmados (ZKP/hash-chain existentes)
  → Cobro por suscripción/API key (billing ya existe)
```

Cada capa ya tiene precedente en el repo. Lo nuevo es el **producto**, no la infraestructura.

## 2. Mapa de lo existente (reuso, no reinventar)

| Pieza del diseño                                             | Ya existe en                                                                        | Estado                                                |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Multi-source research (19 providers, circuit breaker, caché) | `rust-prediction-sidecar` `web_research.rs` → `/api/v1/predictions/research/*`      | Producción                                            |
| Predicción con ensemble + calibración + self-play medido     | prediction-sidecar :8087 (`ensemble/predict`, `learning/feedback-scalar`)           | Producción                                            |
| Patrón oráculo externo versionado                            | `oracles/energy_eia_price.rs` (EIA API, env-gated, no-op honesto)                   | Producción — template exacto para oráculos de mercado |
| Scraping/browser                                             | `rust-sidecar` `scrapping_engine.rs`, `web_browser.rs`, `iaea_knowledge_scraper.rs` | Existe, infra de docs — no marketplace                |
| Contrato fuente→sync_run→idempotencia→provenance             | `docs/DATA_HUB_SOURCES_SYNC_CONTRACT.md`                                            | Diseñado, NO implementado                             |
| Vertical marketplace (UI + listings)                         | `landing-next/src/app/dashboard/marketplace/`                                       | Apps/carbon credits — otro dominio                    |
| Certificados / ZKP / hash-chain                              | dashboards `esg-certificates`, `zkp`; `rust-shared-modules` hash_chain/provenance   | Producción parcial                                    |
| Billing / API keys por tiers                                 | research service "billing-ready" tiers; `server/routes/billing`                     | Parcial                                               |
| Observabilidad de pipelines (estilo Monte Carlo)             | `assetSyncService`, UptimeSentryAgent, ServiceGuardian, PowerGovernor               | Orientado a sidecars propios, no a datos de cliente   |

## 3. Arquitectura propuesta

### 3.1 Geo es dimensión de primera clase — NUNCA mezclar fuentes

Regla dura (decisión del usuario 2026-12-02): **las observaciones de un país no se comparan ni promedian con las de otro**. MercadoLibre UY ≠ eBay US ≠ AliExpress global. Cada observación lleva `country` + `currency` + `market` obligatorios, y el tasador solo usa comparables del mismo mercado (o declara explícitamente el tipo de cambio aplicado).

Esto habilita el roadmap comercial por geografía:

| Mercado          | Producto                                                        | Estado                               |
| ---------------- | --------------------------------------------------------------- | ------------------------------------ |
| UY/AR/CL (LatAm) | Tasador local + índice de precios por categoría                 | MVP — foco                           |
| US               | Series de precios/demanda para empresas (retail, pricing intel) | Después — vendible a empresas US     |
| Global/B2B       | Alibaba/AliExpress/Shopify + medición de publicidad             | Después — requiere partnerships/APIs |

"Tabla pública" = fuentes oficiales gratuitas (ANDA/MEF desperfectos, guía de valores automotores, INE, tarifas públicas). Sirven como índice de reposición/oficial, NO como precio de reventa — label explícito siempre.

### 3.2 Ingesta — "Market Oracles"

Extender el patrón `oracles/` del prediction-sidecar. Cada fuente = un oráculo declarativo:

```rust
// oracles/mercadolibre_prices.rs (ejemplo)
// - fuente: ML API pública / scrape autorizado
// - query space: categoría × condición × moneda × país
// - output: Vec<PriceObservation> normalizado
// - provenance: source_url, observed_at, retrieval_method
// - legal: respetar ToS; donde haya API oficial (ML Developers, eBay Browse API, Amazon PA-API, Alibaba afiliados) usarla; scraping solo donde esté permitido
```

**Prioridad de fuentes** (facilidad × valor × legalidad):

1. **APIs oficiales**: MercadoLibre Developers (items/search), eBay Browse API (sold listings = precio real de venta), Amazon PA-API, Google Shopping (serp), fuentes gubernamentales (EIA ya hecho, INE, BCU).
2. **Tablas públicas**: INDA/ANDA/MEF (tasación Uruguay), Guía de valores automotores, matrices de precios de servicios públicos.
3. **Scraping ético**: solo con robots.txt/ToS respetado, rate limits, y preferentemente datos públicos ACTUALIZADOS (inmuebles, vehículos, clasificados). Marcar provenance `scraped` vs `api` — la confianza del dato es parte del producto.

### 3.2 Store — "Market Tape"

- Tabla `market_observations` (Supabase o sidecar store): `(source, dataset_key, external_id, observed_at, payload_hash, price/fields normalizados, currency, geo, provenance)`.
- Inmutable, append-only; dedup por `(source, external_id, observed_at_bucket)`.
- Snapshots agregados por hora/día por categoría → insumo del predictor.

### 3.3 Predicción — el diferencial

- Cada dataset alimenta `unified/predict` (DomainSpecific) + feedback-scalar con resultado real cuando la observación se confirma (ej. precio vendido vs predicho).
- Output por SKU/categoría: rango de precio, tendencia, score de demanda, volatilidad — **con intervalos de confianza** (el PredictionValidator ya produce `ConfidenceInterval`).

### 3.4 Producto — tres formatos de venta

1. **API de datos** (`/api/v1/market-data/*`): queries por categoría/país/ventana temporal. Auth + tier + rate limit (el research service ya tiene el patrón de tiers).
2. **Tasas/Tasaciones**: endpoint "tasá este ítem" (descripción+fotos → precio sugerido con justificación citando observaciones reales). Es el caso ANDA generalizado: tablas públicas + comparables vendidos + deprecación.
3. **Certificados de dato**: "este precio fue observado en T con estas fuentes" — firmado con hash-chain/ZKP existente. Útil para seguros, garantías de alquiler, disputas marketplace, peritajes.

## 4. Qué hace Monte Carlo y qué NO hace (gap)

Monte Carlo observa **datos que la empresa ya tiene** (warehouses, pipelines, BI, agentes IA). No produce datos de mercado ni precios. Competidores y su fortaleza:

| Competidor              | Fuerte en                                                                                                 | Débil / gap nuestro                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Monte Carlo             | Observability + agent trust, lineage campo a campo, Bayes AI                                              | No genera datos propios; enterprise-only, caro |
| Anomalo                 | ML unsupervised sobre valores                                                                             | Sin catálogo de mercado ni producto de datos   |
| Elementary / Soda       | dbt-native, open source                                                                                   | Tooling interno, no data product               |
| Atlan                   | Catálogo + governance unificado                                                                           | No predice ni vende señales                    |
| Validio / Bigeye        | Calidad multi-fuente                                                                                      | Enterprise data teams                          |
| **Nadie en este nicho** | **Series de precios/demanda de mercado LatAm + global en tiempo casi real, con predicción y certificado** | —                                              |

Nuestra ventaja: el prediction sidecar + research multi-fuente + verticales LatAm (UY/AR/CL) donde los global players no operan localmente.

## 5. MVP propuesto (cierre del 25% restante)

**Slice 1 — Oráculo MercadoLibre UY** (1 fuente, 1 país, valor inmediato):

- `oracles/mercadolibre_uY.rs`: ML items search por categorías top (inmuebles, vehículos, electrónica, hogar). `country=UY`, `currency=UYU` fijos — sin mezcla.
- Store mínimo `market_observations` en el Rust sidecar (decisión: sidecar, no Supabase).
- Endpoint `POST /api/v1/market-data/tasacion` → devuelve rango + fuentes citadas. Reusa el flujo del research service.

**Slice 2 — Tasador público**:

- UI mínima en `/dashboard/marketplace` (nueva pestaña "Tasador") o página pública `/tasador`.
- Input: título + descripción + condición + ubicación → output: precio sugerido, rango, comparables (links), confidence.

**Slice 3 — Certificado de tasación**:

- Emitir hash firmado del resultado (provenance bundle) — reusa `rust-shared-modules` hash_chain.
- Endpoint `GET /api/v1/market-data/certificate/:id` verificable públicamente.

**Slice 4 — Segunda fuente MISMO país** (ML Argentina o tabla pública ANDA/MEF) → corroboración cruzada real dentro de UY. eBay/US va en fase posterior como mercado separado (`country=US`), nunca mezclado.

## 6. Riesgos y honestidad

- **Legal/ToS**: scraping de ML/Amazon/eBay tiene restricciones; priorizar APIs oficiales. Marcar provenance y no revender datos personales de vendedores.
- **Freshness**: "tiempo real" real exige workers duraderos; v1 puede ser snapshot cada N horas (honesto en el naming: "casi-real-time").
- **Cold start**: el predictor necesita histórico; las primeras semanas el producto es "índice de observaciones", no predicción. No vender confianza que no existe (doctrina three-lenses).
- **ANDA no es fuente de precio de reventa** — usarla solo como proxy de reposición con label explícito.
- **Anti-copia (decisión del usuario)**: no vender ni exponer el producto hasta que esté pulido — metodología, prompts y pesos del predictor son el foso. El API pública devuelve resultados, nunca el "cómo" (doctrina sellado de superficie ya aplicada al repo). Certificados free-tier = adquisición, no revelan datos crudos.

## 7. Decisiones pendientes (humano)

1. ¿Producto standalone (`/tasador` público) o feature del dashboard marketplace?
2. ¿Primera fuente: ML UY (foco local) o eBay sold listings (precio real de venta, mejor señal)?
3. ¿Store en Supabase (rápido, ya hay RLS/orgs) o sidecar Rust (más barato a escala)?
4. ¿Certificados de tasación se venden o son free-tier de adquisición?
