# MONETIZATION GAP MAP — qué falta para que el oráculo sea vendible

> Estado: **análisis de gaps** (2026-12-13). Inventario de lo construido:
> `docs/ORACLE_INTELLIGENCE_SPEC.md` (roadmap A-D completo), `docs/STATE.md`.
> Pregunta que responde: para cada modelo de monetización posible, ¿qué
> existe hoy y qué falta construir/probar para cobrar?

## 0. Gaps transversales (aplican a TODOS los productos)

Estos son los que más veces aparecen — resolverlos una vez habilita todo:

| # | Gap | Por qué importa | Esfuerzo |
|---|-----|-----------------|----------|
| T1 | **Prueba de accuracy pública** | Nadie paga por una predicción que no puede verificar. El learning engine ya calcula accuracy/Brier/ECE por dominio — falta PUBLICARLO: leaderboard por dominio, backtests walk-forward, calibration curves. Sin esto todo lo demás es humo. | Bajo (los datos existen) |
| T2 | **API comercial** | Hoy `x-sidecar-key` es interno, sin keys por cliente, sin rate limit por tenant, sin billing. Falta: API keys por cliente, metering de uso, Stripe/MercadoPago, OpenAPI spec, docs públicas, SDK (TS/Python). | Medio |
| T3 | **Disclaimer legal** | Predicciones ≠ consejo financiero/legal/médico. Se necesita ToS + disclaimer por vertical antes de cobrar a terceros. En UY además: no sos BCU/INE/Agesic — sos agregador predictivo (atribución CC-BY de datosuruguay obligatoria). | Bajo |
| T4 | **Madurez de datos UY** | Los 5 oráculos UY tienen días de historia. Las correlaciones UY significativas necesitan semanas/meses de outcomes. No se puede vender "señal UY" antes de eso — honestidad del propio sistema (min_pairs≥10). | Tiempo, no código |
| T5 | **Multi-tenancy / aislamiento** | Hoy es single-tenant interno. Si un cliente quiere SUS outcomes privados (no mezclados con los 300k globales), hace falta namespace por tenant en learning engine + storage. | Medio-alto |
| T6 | **SLA / status page** | Enterprise pregunta uptime. No hay status page público ni compromisos. | Bajo |
| T7 | **Cold-start del cliente** | Un cliente nuevo en un dominio sin datos recibe `insufficient_evidence` (correcto pero invendible). Hace falta "onboarding de dominio": el cliente sube sus outcomes históricos → el dominio se calienta. La infra ya acepta records — falta el pipeline de import. | Medio |
| T8 | **Observabilidad de producto** | Saber qué predicciones se consumen, cuáles fallan, churn de API. Hoy hay métricas internas pero nada orientado a producto. | Medio |

---

## 1. Por modelo de monetización

### 1.1 API de predicción calibrada (la más directa)

| Existe | Falta |
|--------|-------|
| Ensemble con member_votes, trust_score, evidence, conformales, VOI gate, 300k records | T1 (accuracy pública), T2 (API comercial), T3 (disclaimer), T7 (import de outcomes del cliente) |
| Endpoints internos funcionales | Rate limiting por key, quotas por tier, facturación |

**Gap crítico**: nadie externalizó el API — todo es `x-sidecar-key` interno. El producto existe, la góndola no.

### 1.2 Índices propietarios UY

| Existe | Falta |
|--------|-------|
| 5 oráculos UY live (fx, IPC, labor, TPM, GDP) + correlaciones cross-domain | **Metodología publicada** del índice (fórmula, pesos, rebalances) — sin eso no es índice, es opinión |
| Series diarias/mensuales entrando al learning engine | Backtest del índice vs realidad (¿anticipa o solo describe?) — T1 aplicado al índice |
| Endpoint de consulta | Pipeline de publicación (API feed + página pública + metodología PDF) |

**Gap crítico**: un índice sin metodología verificable y sin track record no vale nada — es exactamente lo que KeepHonest ya predica, hay que aplicárselo.

### 1.3 Certificación de calibración (metrology)

| Existe | Falta |
|--------|-------|
| Issuer registry + trust tiers + L1 anchoring + verify endpoint (fase 2 metrology) | W3C VC output, PDF/A+QR, verify público `/verify/[hash]` (pendientes fase 2 del plan metrology) |
| `CalibrationState` con Brier/ECE/drift isotónico | Producto empaquetado: "auditá tu modelo" como servicio con reporte |

**Gap crítico**: el issuer registry es de ByeBut — para vender a terceros hay que soportar issuers externos (ya está el registry, falta el flujo de alta de clientes).

### 1.4 Verticales predectivas (agro, energía, fintech, retail...)

| Existe | Falta |
|--------|-------|
| Dominio DomainType para cada vertical + oráculos base | **Outcome producers por vertical**: hoy los records vienen de oráculos genéricos y self-reports — cada vertical necesita su pipeline de outcomes reales (sensores, ERP, campo) |
| Backends math_* + correlaciones | Features específicas del dominio (suelo, clima local, inventario) — hoy `features` es un HashMap genérico |
| Dashboards por vertical en landing-next | El dashboard existe pero no está conectado al oráculo con datos del cliente |

**Gap crítico**: para agro/energía/etc. el oráculo predice bien solo si el dominio tiene outcomes — y esos outcomes los genera el CLIENTE, no nosotros. Hace falta el producto "conectá tus datos → el oráculo aprende tu operación" (T7 + T5).

### 1.5 Inteligencia de mercado / reports

| Existe | Falta |
|--------|-------|
| Correlation miner con lags + p-values + contrafactuales | **Capa narrativa**: convertir "r=0.74 lag−13d n=12" en "el tipo de cambio anticipa la inflación 2 semanas" — hoy es data cruda, no insight |
| Datos minados en vivo | Suscripción/entrega (newsletter, dashboard, API feed de señales) |
| — | Validación: ¿las correlaciones predicen o solo correlacionan? Backtest con outcomes futuros |

**Gap crítico**: correlación ≠ predicción. Antes de vender "señales" hay que demostrar que las correlaciones tienen poder predictivo out-of-sample (eso es lo que el ensemble + conformal ya sabe medir — conectar las dos cosas).

### 1.6 Prediction marketplace / outcome bounties

| Existe | Falta |
|--------|-------|
| Infra de predictions + accuracy tracking + VCs | **TODO el mercado**: identidad/reputación con staking, resolución por oráculo confiable, legal de apuestas/predicciones, liquidez |
| Oráculos como resolvedores de outcomes | — |

**Gap crítico**: es un producto nuevo entero, no una extensión. Construible pero es el de mayor esfuerzo — dejar para cuando el oráculo core facture.

### 1.7 Gobierno / sector público UY

| Existe | Falta |
|--------|-------|
| Oráculos UY + dominio Economics/Sociology/etc. | Propuesta concreta a organismo específico (BCU, Agesic, ministerios) — pitch, no producto |
| — | Deployment on-prem si lo exigen, SLAs, referente técnico |

**Gap crítico**: no es código — es relación institucional. El oráculo ya puede producir el "panel de warning" que un ministerio pagaría.

### 1.8 Seguros / finanzas de riesgo

| Existe | Falta |
|--------|-------|
| Contrafactuales k-NN + trust_score + intervalos | **Validación actuarial**: un modelo predictivo para underwriting necesita validación estadística formal (no alcanza "se parece a estos casos") |
| Dominios Finance/Health/Economics | Datos del cliente (historial de siniestralidad, cartera) — otra vez T5+T7 |
| — | Review regulatorio BCU/DGI si aplica |

**Gap crítico**: vender "scoring" a una aseguradora exige más rigor que el que el sistema tiene hoy — los intervalos conformales ayudan pero falta validación externa.

### 1.9 AgTech / clima-Agro

| Existe | Falta |
|--------|-------|
| NASA POWER + OpenMeteo + solar_cf + geo | **Feeds agro UY**: INIA, DMG, precios de granos (no están en datosuruguay) — partnership o scraping |
| Correlaciones clima→precio minables | Modelo agronómico específico (rendimiento por cultivo/zona) — hoy el oráculo es genérico |
| — | Datos de campo del productor (T5+T7) |

**Gap crítico**: los oráculos climáticos son globales — para agro UY necesitás fuentes locales de suelo/rendimiento/precios.

### 1.10 Vender el motor (rust-math-engine / EnsembleForecaster)

| Existe | Falta |
|--------|-------|
| Crate puro con 13 primitivas + tests | Packaging: publicar en crates.io o licenciar, docs de API, ejemplos |
| EnsembleForecaster como framework | SDK/docs para "traé tus backends" — hoy es interno |

**Gap crítico**: es el producto más "dev" — vendible a equipos de ML pero requiere pulir la API pública del crate.

---

## 2. Orden de ataque recomendado (qué vender primero)

| Prioridad | Producto | Por qué primero | Bloqueantes |
|-----------|----------|-----------------|-------------|
| **1** | **API de predicción calibrada** | Ya está construida, diferenciador real (conformal+evidence+VOI), precio bajo de entrada | T1, T2, T3 |
| **2** | **Índice UY propietario** | Único en el mercado, oráculos ya live, marketing incorporado | Metodología + backtest |
| **3** | **Certificación de calibración** | KeepHonest como producto, metrology ya tiene issuer registry | Fase 2 metrology (VC/PDF/verify público) |
| **4** | **Verticales con datos del cliente** | Mayor valor pero requiere T5+T7 primero | Onboarding de outcomes |
| **5** | **Reports/señales** | Necesita validar que correlaciones predicen | Backtest out-of-sample |
| **6** | **Mercado de predicciones** | Producto nuevo entero | Todo |

## 3. Lo que NO conviene vender todavía

- **Predicciones financieras/de inversión**: regulatorio + accuracy no probada + disclaimer insuficiente. Esperar a T1 sólido.
- **Scoring crediticio/asegurador**: requiere validación actuarial externa — no es "otro endpoint".
- **Datos crudos de oráculos**: los datos de datosuruguay son CC-BY — revenderlos sin valor agregado es licenciosamente débil y comercialmente flojo. El valor está en la CAPA predictiva, no en el dato.
- **Swarm/agents como servicio**: el swarm es interno — exponerlo requiere auth por agente, rate limits, y es otro producto.

## 4. El gap más importante de todos

**T1 — prueba de accuracy.** Todo lo demás es empaquetado; esto es sustancia. El sistema YA mide su accuracy por dominio (learning engine, Brier, ECE, conformal coverage). Lo que falta es:

1. Un reporte público/endpoint de accuracy por dominio (ya hay métricas internas).
2. Backtests out-of-sample (combination_search ya hace walk-forward — exponerlo como "validation report").
3. Calibration curves publicadas (calibration.rs ya las calcula).

Con T1 resuelto, los productos 1-3 se venden con evidencia en vez de promesas — y eso es literalmente la filosofía KeepHonest aplicada al negocio.

---

## 5. SUPUESTOS A VALIDAR (Claims Doctrine Compliance)

Este documento hace afirmaciones sobre mercado, competencia y oportunidades que requieren validación antes de usarse en material de venta o presentaciones externas:

### Supuestos sobre Diferenciación

| Claim | Estado | Evidencia Faltante |
|-------|--------|-------------------|
| "Único en mercado UY/LatAm con conformal intervals" | ⚠️ **Sin validación competitiva** | Búsqueda sistemática de competidores LatAm (Mercado Libre ML, startups BR/AR, AWS Forecast usage regional) |
| "Diferenciador real vs AWS Forecast/Google AI" | ⚠️ **Supuesto técnico** | Benchmark feature-by-feature con costos reales, encuestas a 5+ clientes target preguntando qué priorizan |
| "Mayor valor porque aprende la OPERACIÓN del cliente" | ⚠️ **Hipótesis no probada** | PoC con 1-2 clientes enterprise medindo improvement vs baseline |

### Supuestos sobre Mercado

| Claim | Estado | Evidencia Faltante |
|-------|--------|-------------------|
| "Único en el mercado [índices UY]" | ⚠️ **Sin búsqueda exhaustiva** | Verificar productos de BCU, INE, consultoras locales (Deloitte/EY/PwC UY), centros de research (UM, ORT) |
| "Nadie paga por una predicción que no puede verificar" | ⚠️ **Suposición razonable pero no validada** | Entrevistas con 5+ prospects preguntando criterios de compra para herramientas predictivas |
| "Vender scoring a aseguradora exige validación externa" | ✅ **Probablemente cierto (regulatorio)** | Consulta con actuario/abogado seguros UY para confirmar requerimientos |

### Supuestos sobre Pricing

| Claim | Estado | Evidencia Faltante |
|-------|--------|-------------------|
| "Precio bajo de entrada" (API predicción) | ⚠️ **Relativo a qué** | Benchmark pricing AWS Forecast/Google AI para workloads comparables + elasticidad precio con 3+ tiers |
| "Producto más dev" (EnsembleForecaster crate) | ⚠️ **Suposición sin validación** | Encuesta a 10+ equipos ML/data science: ¿comprarían un forecaster Rust standalone? ¿A qué precio? |

### Supuestos sobre Timing/Secuencia

| Claim | Estado | Evidencia Faltante |
|-------|--------|-------------------|
| Prioridad 1: API predicción, 2: Índice UY, 3: Certificación | ⚠️ **Juicio interno** | Validar con 3-5 early adopters qué pagarían PRIMERO dado el roadmap actual |
| "Esperar a T1 sólido" (finanzas/inversión) | ✅ **Razonable por riesgo legal** | Confirmar con abogado finanzas UY umbrales para "consejo de inversión" vs "herramienta" |

### Acciones Recomendadas

**Para clasificar oportunidades como "vendibles" vs "hipótesis"**:

1. ✅ **Mantener lenguaje de gap** ("existe", "falta") — correcto como está
2. ✅ Agregar disclaimer: "Claims de diferenciación y mercado son hipótesis pre-validación — requieren entrevistas con prospects target y búsqueda competitiva formal"
3. ⚠️ Reformular "único" → "no identificamos competidor directo al 2026-12-24 (búsqueda preliminar)" hasta tener benchmark formal
4. ⚠️ Cambiar "nadie paga" → "hipótesis: los prospects priorizan verificabilidad (a validar con entrevistas)"

**Estado del documento**: MAYORMENTE CONFORME — usa lenguaje honesto de gaps, pero los supuestos de mercado/diferenciación están implícitos como verdades. Esta sección §5 los hace explícitos.
