# ESTRATEGIA DATOS-PREDICCIÓN-MONETIZACIÓN — ByeBut

> Fecha: 2026-12-27
> Visión del usuario: "nos alimentemos de datos, de métricas, todo lo que sea medible para poder monetizarlo. Y que nuestras predicciones o lo que queramos realizar en base a un cálculo somos los que configuramos el sistema para que nos elijan."
> Estado: análisis estratégico con inventario real del repo

---

## 1. La visión: ByeBut como motor de decisiones basado en datos

La idea central es que **ByeBut no es solo una plataforma de control parental** — es un **sistema de inteligencia de negocio que:

1. **Captura datos medibles** de todos los verticales (energía, finanzas, comportamiento familiar, ESG, etc.)
2. **Alimenta modelos predictivos** con outcomes reales (qué pasó vs. qué se predijo)
3. **Genera predicciones calibradas** sobre qué decisiones tomar
4. **Configura el sistema automáticamente** para maximizar el resultado deseado (energía, monetización, seguridad, etc.)
5. **Monetiza la inteligencia** — el cliente paga por la decisión optimizada, no por el dato crudo

### Por qué esto es disruptivo

- **Competidores venden datos** (dashboards, reportes) — ByeBut vende **decisiones optimizadas**
- **El loop predict→measure→learn** ya está implementado — es infraestructura real, no marketing
- **Multi-vertical** = cada vertical alimenta al predictor con datos únicos → mejor modelo
- **Oracle-first design** = ya es doctrina del repo — la consulta al predictor es obligatoria antes de decidir

---

## 2. Inventario real: qué ya existe (verificado contra disco)

### 2.1 Infraestructura de datos y métricas

| Componente | Ubicación | Estado | Qué hace |
|-----------|-----------|--------|----------|
| **Telemetry system** | `docs/loop_telemetry_2026-11-11.md` | ✅ vivo | Captura telemetría de todos los loops del sistema |
| **Swarm metrics** | `rust-autonomous-sidecar/src/swarm_metrics.rs` | ✅ vivo | Métricas de ejecución de agentes (steps, success rate, duration) |
| **Device telemetry** | `devices_unified` tabla + device-agent Python | ✅ vivo | Telemetría parental de dispositivos (psutil, APScheduler) |
| **BEDS energy tracking** | `rust-sidecar` + smart plugs + smart TV | ✅ vivo | Medición real de energía por dispositivo/pantalla |
| **Carbon footprint** | `CO2 Tracker` (superpoder Rust) | ✅ vivo | Cálculo de CO₂e por usuario/dispositivo |
| **ESG metrics** | `INVESTOR_ESG_METRICS.md` | ✅ documentado | GRI 305, SASB TC-SI, TCFD, ESRS E1 |
| **Prometheus metrics** | `rust-prediction-sidecar/src/api/prometheus_metrics.rs` | ✅ vivo | Métricas de observabilidad del sidecar |

### 2.2 Infraestructura de predicción y aprendizaje

| Componente | Ubicación | Estado | Qué hace |
|-----------|-----------|--------|----------|
| **Prediction sidecar** | `rust-prediction-sidecar` (:8087) | ✅ vivo | Oráculo central: ensemble forecaster, domain predictors, oracles |
| **Ensemble forecaster** | `ensemble_forecaster.rs` | ✅ avanzado | Pesos Hedge por (dominio, método, dim), drift detection, intervalos, conformal prediction, evidence score |
| **Learning engine** | `prediction_modules/learning_engine.rs` | ✅ vivo | PredictionExecutionRecord, outcome dims, métricas por dominio |
| **Outcome loop** | `api/outcome_oracles.rs` + `viability_oracle.rs` + `business_oracle.rs` | ✅ vivo | predict → pending → resolve → learn |
| **24+ oráculos externos** | `src/api/oracles/*` | ✅ vivo | Binance, Frankfurter, Open-Meteo, USGS, NASA, código, UY indicators |
| **Calibration** | `calibration.rs` | ✅ vivo | Isotonic regression, JKL-M, anchor signing |
| **Universe sim** | `rust-sim-engine` | ✅ implementado | Simulador determinista de escenarios what-if |
| **Math engine** | `rust-math-engine` | ✅ vivo | Primitivas: conformal, changepoint, correlation miner, contrafactual |
| **Business oracle** | `api/business_oracle.rs` | ✅ vivo | MRR/ARR/usuarios/conversión |
| **Viability oracle** | `api/viability_oracle.rs` | ✅ nuevo | Viabilidad de cualquier DomainType |

### 2.3 Infraestructura de monetización

| Componente | Ubicación | Estado | Qué hace |
|-----------|-----------|--------|----------|
| **Pricing SSOT** | `packages/pricing/src/constants.ts` | ✅ vivo | Single source of truth para precios |
| **Billing** | `/dashboard/billing`, checkout, suscripciones | ✅ parcial | Mercado Pago integrado, dunning/upsell/retention |
| **BEDS pricing** | `TV_SCREEN_PRICING`, performance-based | ✅ vivo | $1.5-12.5/pantalla/mes por industria |
| **Carbon credits** | `marketplace_carbon` | ✅ implementado | Minteo de créditos de carbono en L1 |
| **API metering** | Carbon API B2B | ✅ vendible E2E | Metering + quotas por API key |
| **Ad network** | `AD_NETWORK_STRATEGY.md` | 📋 diseñado | Proof-of-play + CPM verificado |

---

## 3. La arquitectura de datos → predicción → acción → monetización

```
┌─────────────────────────────────────────────────────────────────┐
│ CAPA 1: CAPTURA DE DATOS (Telemetry)                            │
├─────────────────────────────────────────────────────────────────┤
│ • Device telemetry (psutil, screen time, battery)               │
│ • Energy metrics (BEDS, smart plugs, smart TV)                  │
│ • User behavior (onboarding, features used, churn signals)      │
│ • Financial metrics (MRR, ARR, conversion, LTV)                 │
│ • Environmental data (weather, air quality, grid intensity)     │
│ • Market data (crypto, forex, indices, commodities)             │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│ CAPA 2: PROCESAMIENTO Y APRENDIZAJE (Prediction Engine)         │
├─────────────────────────────────────────────────────────────────┤
│ • Ensemble forecaster (multi-backend voting)                    │
│ • Domain-specific predictors (energy, finance, behavior)        │
│ • Learning engine (outcome loop: predict → measure → learn)     │
│ • Calibration (isotonic regression, conformal intervals)        │
│ • Evidence scoring (confidence based on data quality)           │
│ • Drift detection (regime changes, model decay)                 │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│ CAPA 3: DECISIÓN Y ACCIÓN (Oracle-First Design)                 │
├─────────────────────────────────────────────────────────────────┤
│ • Consultar predictor antes de decidir diseño/estrategia        │
│ • Universe sim (what-if scenarios antes de implementar)         │
│ • Multi-horizon predictions (1d, 7d, 30d)                        │
│ • Contrafactual analysis (what happened in similar cases)       │
│ • Correlation mining (cross-domain insights)                    │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│ CAPA 4: MONETIZACIÓN (Revenue Engine)                           │
├─────────────────────────────────────────────────────────────────┤
│ • Subscription tiers (family, B2B, B2G)                         │
│ • Performance-based pricing (pay-per-savings)                   │
│ • Data products (API access, reports, benchmarks)               │
│ • Carbon credits (tokenized environmental impact)               │
│ • Ad network (verified impressions via BEDS)                    │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Cómo monetizar la inteligencia predictiva

### 4.1 Modelo de monetización propuesto: "Decision-as-a-Service"

**No vendemos datos — vendemos decisiones optimizadas.**

| Vertical | Qué predice ByeBut | Cómo se monetiza |
|----------|-------------------|------------------|
| **Familias** | Mejor horario para estudio, screen time óptimo, bienestar | Suscripción $19-75/mes |
| **Casino/Gaming** | Optimización energética de pantallas, peak demand, scheduling | Performance fee: % del ahorro |
| **Enterprise** | Productividad, energía por sede, ESG reporting | Seat-based + performance |
| **Schools** | Rendimiento académico, fatiga estudiantil, energía | Per-student + pilot |
| **Healthcare** | Bienestar del paciente, energía de equipos médicos | Per-bed + consulting |
| **Retail** | Tráfico, conversión, eficiencia energética | Per-store + revenue share |
| **Real Estate** | Tasación predictiva, mercado inmobiliario | API access + per-valuation |
| **Government** | Energía pública, datos abiertos, cumplimiento | Licencia + consulting |

### 4.2 El diferencial: el predictor ES el producto

**Ejemplo concreto — Casino vertical:**

1. **Captura**: 1,000 pantallas reportan consumo real cada minuto (BEDS)
2. **Predicción**: "Si bajás brillo 15% entre 2-4 AM, ahorrás $X/mes sin impacto en audiencia"
3. **Acción**: Sistema ajusta automáticamente (o recomienda al operador)
4. **Medición**: Outcome real vs predicción → learning engine mejora
5. **Monetización**: Cliente paga $12.50/pantalla/mes + 20% del ahorro medido

**Por qué esto vale más que un dashboard:**
- El cliente no quiere ver un gráfico — quiere que el sistema **haga** la optimización
- La predicción calibrada es el activo: "sabemos que esta decisión ahorra Y% con confianza Z%"
- El loop de aprendizaje hace que cada cliente nuevo beneficie al modelo global

### 4.3 Revenue streams propuestos

| Stream | Modelo | Target ARR | Dependencia |
|--------|--------|------------|-------------|
| **SaaS subscriptions** | Flat fee mensual/anual | $300k-1M (año 1) | Producto + GTM |
| **Performance fees** | % del ahorro/compliance | $500k-2M (año 2-3) | Medición real BEDS |
| **API/data products** | Usage-based o tiered | $200k-1M (año 2+) | Dataset maduro |
| **Carbon credits** | Marketplace fees | $100k-500k (año 3+) | Volumen ESG |
| **Ad network** | CPM verificado | $1M-5M (año 3+) | Inventario pantallas |
| **Consulting** | Project-based | $50k-200k/año | Servicios profesionales |

---

## 5. El loop de aprendizaje como moat (ventaja competitiva)

### 5.1 Por qué el loop predict→measure→learn es defendible

1. **Network effects**: cada cliente nuevo genera datos que mejoran el modelo para todos
2. **Domain expertise acumulada**: el ensemble forecaster tiene pesos por (dominio, método, dim) — eso es conocimiento propietario
3. **Calibration real**: isotonic regression + conformal prediction = confianza honesta
4. **Multi-vertical synergies**: datos de energía familiar predicen consumo empresarial, datos de gaming predicen patrones de atención
5. **Temporal moat**: el modelo mejora con el tiempo — un competidor nuevo no puede comprar 2 años de outcomes

### 5.2 Cómo se manifiesta en código

```rust
// Ensemble forecaster (simplificado)
struct FusedPrediction {
    predicted_value: f64,
    confidence_pct: f64,        // Calibrada con isotonic regression
    evidence_score: f64,        // 0-1 basado en calidad de datos
    trust_score: f64,           // Score compuesto
    member_votes: Vec<MemberVote>, // Explicabilidad
    intervals: Intervals,       // p50/p80/p95 + conformal
    drift_detected: bool,
    regime_change: Option<RegimeChange>,
}
```

**Cada predicción lleva su propia evaluación de confianza** — eso es lo que permite cobrar por "decisiones confiables" vs "predicciones baratas".

---

## 6. Brechas y próximos pasos

### 6.1 Lo que falta para monetizar la inteligencia

| Gap | Impacto | Prioridad | Esfuerzo |
|-----|---------|-----------|----------|
| **Outcome loop en verticales reales** | Sin outcomes, el predictor no aprende de usuarios reales | 🔴 Alta | Medio |
| **API pública de predicciones** | Clientes no pueden consumir predicciones programáticamente | 🟡 Media | Bajo |
| **Dashboard de confianza** | Clientes no ven *por qué* confiar en una predicción | 🟡 Media | Medio |
| **Pricing basado en accuracy** | No cobramos más por predicciones más precisas | 🟢 Baja | Alto |
| **Dataset licensing** | No vendemos datasets agregados/anónimos | 🟢 Baja | Medio |

### 6.2 Roadmap propuesto

**Fase 1 — Cerrar el loop de outcomes (2-4 semanas)**
- Implementar outcome reporting en verticales prioritarios (family, casino, enterprise)
- Conectar device telemetry → learning engine
- Primer "prediction vs reality" dashboard interno

**Fase 2 — API de predicciones B2B (4-6 semanas)**
- Exponer `POST /api/v1/predictions/ensemble/predict` a clientes enterprise
- API keys con metering (ya existe para Carbon API)
- Documentation + examples

**Fase 3 — Decision-as-a-Service (8-12 semanas)**
- Vertical-specific decision engines (energy optimization, schedule optimization, etc.)
- "Auto-pilot" mode: sistema ejecuta decisiones sin intervención humana
- Performance-based pricing real (no solo flat fee)

**Fase 4 — Data marketplace (12+ semanas)**
- Anonymized datasets de comportamiento/energía
- Licensing a terceros (investigadores, empresas)
- Carbon credit marketplace maduro

---

## 7. Métricas para medir el éxito de esta estrategia

| Métrica | Definición | Target inicial | Source |
|---------|-----------|----------------|--------|
| **Prediction accuracy** | % de predicciones dentro del intervalo p80 | >70% | Learning engine |
| **Outcome coverage** | % de predicciones con outcome reportado | >50% | PredictionExecutionRecord |
| **Decision adoption** | % de recomendaciones aceptadas por usuarios | >60% | Feature usage tracking |
| **Revenue per prediction** | ARR / predicciones generadas | TBD | Billing + predictions API |
| **Model improvement rate** | Delta accuracy mes a mes | >+2%/mes | Calibration tracking |
| **Customer retention** | % que renueva después de 3 meses | >80% | Subscription data |

---

## 8. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|--------|--------------|---------|------------|
| **Sin datos suficientes** | Media | Alto | Empezar con verticales con más telemetría (family, casino) |
| **Predicciones incorrectas dañan confianza** | Media | Alto | Confidence intervals honestos + fallback a reglas deterministas |
| **Competidores copian el modelo** | Baja | Medio | Network effects + temporal moat + multi-vertical synergies |
| **Regulación de datos (GDPR/COPPA)** | Media | Alto | Local-first processing, consent explícito, anonymization |
| **Overfitting a datos históricos** | Media | Medio | Conformal prediction + drift detection + regular retraining |

---

## 9. Conclusión

**La visión del usuario es correcta y ya está 60% implementada en el repo.**

- ✅ Infraestructura de datos: telemetry, BEDS, carbon, ESG
- ✅ Motor predictivo: ensemble forecaster, learning engine, calibration
- ✅ Outcome loop: predict → measure → learn (ya funciona)
- ✅ Monetización base: subscriptions, performance pricing, carbon credits
- ❌ Falta: conectar outcomes de usuarios reales, API pública de predicciones, decision-as-a-service

**El siguiente paso crítico es cerrar el loop de outcomes en verticales reales.** Sin eso, el predictor entrena solo con datos sintéticos/históricos y no aprende de usuarios reales.

**La monetización de la inteligencia predictiva es el diferenciador** — no vendemos "un dashboard de energía", vendemos "el sistema que optimiza tu energía y te cobra solo cuando ahorra". Eso justifica precios premium y crea switching costs altos.

---

## Referencias

- `docs/ORACLE_INTELLIGENCE_SPEC.md` — Roadmap del predictor
- `docs/ORACLE_ECOSYSTEM_AUDIT_2026-12-13.md` — Auditoría completa del ecosistema oráculo
- `docs/MONETIZATION_STRATEGY.md` — Estrategia de monetización unificada
- `docs/PORTFOLIO_METRICS.md` — Métricas de energía/impacto
- `docs/VALUATION_CURRENT.md` — Estado de valoración actual
- `.agents/rules/oracle-first-design.md` — Doctrina de consultar al predictor antes de decidir
- `docs/UNIVERSE_SIM_SPEC.md` — Simulador de escenarios what-if
