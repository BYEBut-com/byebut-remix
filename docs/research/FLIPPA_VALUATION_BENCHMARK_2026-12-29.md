# Flippa Valuation Benchmark & Teardown — Vertical de Tasación

> **Fecha**: 2026-12-29 21:25 UYT (`America/Montevideo`)
> **Fuente**: snapshot HTML/texto de `https://flippa.com/es` provisto por el usuario
> **Dataset estructurado**: `.agents/data/tasacion/flippa-comps-2026-12-29.json`
> **Regla de honestidad**: los deals en vivo son **asking prices** (no precios de cierre). Los múltiplos de la tarjeta `Gardenmax.com.au` son un ejemplo ilustrativo de UI de Flippa. Los totales declarados ("1.9M+ compradores", "1M+ búsquedas/mes") quedan etiquetados como `claimed_by_platform`, no verificados independientemente.

---

## 1. Resumen Ejecutivo

Flippa no vende únicamente "un número de valoración": vende un **pipeline completo de liquidez y confianza** que combina:

1. **Tasación algorítmica con rango** (bajo / medio / alto + múltiplos de ganancia y de ingresos + señales operativas).
2. **BrokerAI** (6 módulos automatizados: Valoración, Constructor P&L, Generador de CIM, Emparejamiento de Compradores, Deal Room, Data Room).
3. **Capa de verificación y cierre** (identidad, LinkedIn, Proof of Funds, anuncios verificados, integraciones de datos, Escrow, legal, financiación).
4. **Inteligencia de mercado en vivo** (intención de búsqueda, tendencias, tiempo de venta, liquidez de compradores).
5. **Distribución híbrida**: self-serve + brokers humanos dedicados que reciben el deal room ya avanzado por IA.

Para **ByeBut**, la oportunidad real no es clonar un marketplace global de 1.9M de usuarios, sino **absorber el modelo de valoración por comps + múltiplos + señales + readiness/data-room** dentro de nuestro **Motor de Tasación** (`/api/v1/tasacion/*`), **Business/Viability Oracles** y **Predictor (`:8087`)**.

---

## 2. Datos Extraídos — Múltiplos y Comps (14 Deals en Vivo)

### 2.1 Estadísticas agregadas por tipo de activo (asking multiples)

| Tipo de activo | n | Asking USD (min–max) | Múltiplo Ganancia (min / med / avg / max) | Múltiplo Ingresos (min / med / avg / max) | Margen neto implícito (avg) | Deals en LOI |
|---|---:|---|---|---|---|---:|
| **SaaS** | 3 | $275,114 – $2,520,000 | **2.4x / 3.3x / 3.50x / 4.8x** | **1.3x / 1.4x / 1.53x / 1.9x** | 49.3% | 0 / 3 |
| **iOS App** | 3 | $180,612 – $840,000 | **2.1x / 3.2x / 3.00x / 3.7x** | **1.0x / 1.2x / 1.20x / 1.4x** | 42.6% | 2 / 3 |
| **Ecommerce** | 7 | $41,770 – $4,999,986 | **1.3x / 2.4x / 2.27x / 2.8x** | **0.2x / 0.6x / 0.83x / 1.8x** | 36.2% | 2 / 7 |
| **Amazon KDP** | 1 | $895,000 | **2.3x** | **1.3x** | 56.5% | 0 / 1 |

**Lectura clave para el predictor**:
- La fórmula base de valoración implícita en Flippa es `Valuation ≈ Annual_Net_Profit × Profit_Multiple` (y en paralelo `Annual_Revenue × Revenue_Multiple`).
- **Dispersión por modelo de negocio**:
  - **SaaS** obtiene los múltiplos más altos (`3.3x` mediana ganancia, hasta `4.8x` en negocio maduro de 12 años). El deal SaaS más joven (1 año, $273k ARR, 71% margen, 76% anual) se lista a `2.4x` ganancia / `1.9x` revenue — señal clara de que **antigüedad + track record** expanden el múltiplo de ganancia, mientras que **recurrencia/margen** sostienen el múltiplo de ingresos.
  - **iOS Apps** con suscripción + ratings altos (`4.7–4.8★`) mueven **LOI rápido** (2 de 3 en LOI en esta muestra) en banda `2.1x–3.7x` ganancia.
  - **Ecommerce** tiene menor múltiplo mediano (`2.4x` ganancia, `0.6x` revenue) y el rango más amplio (`1.3x` en tienda chica de Australia hasta `2.8x` en marca skincare con suscripción de $418k/mes).
  - **Amazon KDP** (`2.3x` ganancia, `1.3x` revenue) aparece como categoría propia con bajo tiempo operativo declarado (`10 hrs/wk`, workflow IA de ads).

### 2.2 Tabla completa de los 14 deals en vivo

| ID | Tipo / Nicho | Asking USD | Profit/mes | Profit/año | Múlt. Gan. | Múlt. Ing. | Edad | País | Estado | Broker |
|---|---|---:|---:|---:|---:|---:|---:|---|---|---|
| `14718740` | Ecommerce / Salud y Belleza | $4,999,986 | $146,734 | $1,760,808 | 2.8x | 0.5x | 1 año | EE.UU. | LOI en curso | Nick Carlucci |
| `12899223` | Ecommerce / Hogar y Jardín | $700,000 | $21,932 | $263,184 | 2.7x | 0.4x | 2 años | EE.UU. | Abierto | Nick Carlucci |
| `12669306` | iOS App / Educación | $840,000 | $21,595 | $259,140 | 3.2x | 1.4x | 4 años | Reino Unido | Abierto | Goran Duskic |
| `11816135` | SaaS / Internet | $2,520,000 | $43,680 | $524,160 | 4.8x | 1.4x | 12 años | Canadá | Abierto | Nick Carlucci |
| `11825535` | Ecommerce / Diseño y Estilo | $525,000 | $21,326 | $255,912 | 2.1x | 1.2x | 9 años | EE.UU. | LOI en curso | Jared Lauber |
| `13365450` | SaaS / Internet | $419,100 | $14,432 | $173,184 | 2.4x | 1.9x | 1 año | EE.UU. | Abierto | Nick Carlucci |
| `14581044` | Ecommerce / Comida y Bebida | $239,987 | $8,895 | $106,740 | 2.2x | 0.6x | 12 años | EE.UU. | Abierto | Lazlo Cocheba |
| `12899521` | SaaS / Negocios (ESG/Carbon) | $275,114 | $7,005 | $84,060 | 3.3x | 1.3x | 4 años | Países Bajos | Abierto | Goran Duskic |
| `13926755` | Ecommerce / Diseño y Estilo | $250,000 | $8,667 | $104,004 | 2.4x | 1.1x | 25 años | EE.UU. | Abierto | Lazlo Cocheba |
| `13317216` | iOS App / Comida y Bebida | $180,612 | $7,086 | $85,032 | 2.1x | 1.2x | 2 años | EE.UU. | LOI en curso | Jared Lauber |
| `12098914` | Ecommerce / Diseño y Estilo | $182,997 | $6,472 | $77,664 | 2.4x | 1.8x | 8 años | Reino Unido | Abierto | Sebastien Stanley Jones |
| `11854259` | iOS App / Electrónica | $750,000 | $16,737 | $200,844 | 3.7x | 1.0x | 11 años | Canadá | LOI en curso | Nick Carlucci |
| `14651783` | Amazon KDP / Entretenimiento | $895,000 | $32,888 | $394,656 | 2.3x | 1.3x | 5 años | Alemania | Abierto | Jared Lauber |
| `13812296` | Ecommerce / Deportes | $41,770 | $2,665 | $31,980 | 1.3x | 0.2x | 6 años | Australia | Abierto | Lawrence Fidel |

*(Nota: el deal `12899521` es una plataforma SaaS EU/UK de sostenibilidad/impacto de carbono para PyMEs — muy similar conceptualmente a la vertical ESG/Carbon de ByeBut — listada a `3.3x` ganancia / `1.3x` revenue con 4 años.)*

### 2.3 Muestra de operaciones cerradas (testimonios en home)

| Activo | Tipo | Precio de cierre | Vendedor → Comprador |
|---|---|---:|---|
| Plataforma de entrenamiento de fútbol con IA | Sitio web | $130,000 | Australia → EE.UU. |
| Plataforma de ofertas con descuento | Sitio web | $120,000 | EE.UU. → Vietnam |
| Marca D2C moda premium para bebés (10 años) | Ecommerce | $3,300,000 | Australia → EE.UU. |
| App de galería de alto rendimiento | App | $1,250,000 | India → EE.UU. |
| Cartera de canales YouTube | YouTube | $750,000 | Dinamarca → EE.UU. |
| Tienda online artículos para el hogar | Ecommerce | $314,000 | Pakistán → Francia |

**Patrón**: 6 de 6 cierres mostrados son **cross-border** (en su mayoría compradores de EE.UU. adquiriendo activos fuera de EE.UU. o viceversa). Eso valida que el mercado de M&A digital pequeño/mediano es global desde el día 1.

### 2.4 Estructura de un perfil de comprador calificado (muestra de 6)

Flippa muestra 3 badges obligatorios de confianza + 3 variables de matching:
- **Confianza**: `Verificado en LinkedIn` + `Identidad` + `Prueba de Fondos (Proof of Funds)`.
- **Matching**: `Presupuesto total` ($1M–$100M en muestra), `Rango de ticket` ($50K–$15M), `Tesis/foco` (SaaS holding, apps, ecommerce, suscripciones) + `Track record` (N transacciones por $X total).

---

## 3. Cómo Funciona el Motor de Tasación de Flippa (UI + BrokerAI)

### 3.1 Inputs de la tarjeta de valoración (`Gardenmax.com.au` — ejemplo UI)

La salida combina **rango en moneda elegible** + **múltiplos** + **signals explicativas**:
- **Rango de valoración**: Bajo (`€828k`) — Medio (`€1,104k`) — Alto (`€1,380k`), en banda `~±25%` alrededor del punto medio.
- **Banda de múltiplos**: Bajo (`1.8x`) — Medio (`2.2x`) — Alto (`2.8x`).
- **Signals que alimentan la estimación**:
  1. `Industria` y `Categoría` (ej. Hogar / Comercio Electrónico)
  2. `ARR` (ingresos anuales recurrentes / TTM)
  3. `Margen de ganancia` (`profit margin %`)
  4. `Tráfico` (`page views / mes`)
  5. `Churn / Tasa de abandono` (`10%`)
  6. `Ubicación geográfica` (`country`)
- **En el flujo real de M&A también pesan** (observado en los títulos/descripciones de los 14 deals):
  7. `Antigüedad` (`age_years`)
  8. `Crecimiento YoY` (`growth_yoy_pct`, ej. `289%` o `2x YoY`)
  9. `Dedicación del fundador` (`owner_hours_per_week`, ej. `10 hrs/wk`)
  10. `Concentración / defensibilidad`: marca registrada, % planes anuales, clientes repetidos (`31%`), ratings (`4.8★`), inventario incluido.

### 3.2 Los 6 módulos de **BrokerAI**

| # | Módulo Flippa | Función exacta |
|---|---|---|
| 1 | **Valoración de negocio** | Estima rango bajo/medio/alto con comps reales, demanda de mercado y análisis financiero |
| 2 | **Constructor P&L** | Normaliza ingresos, costos, margen y add-backs en formato estándar de venta |
| 3 | **Generador de CIM** | Arma el *Confidential Information Memorandum* (tesis, métricas, riesgos, potencial) |
| 4 | **Emparejamiento de compradores** | Scoring buyer↔asset por industria, ticket, presupuesto, historial y PoF |
| 5 | **Deal Room** | Negociación estructurada, Q&A, manejo de ofertas y LOIs |
| 6 | **Data Room** | Bóveda de due diligence (financieros, legal, analítica, IP, compliance) |

### 3.3 Capas de confianza, inteligencia y monetización

- **Market Insights** (4 vistas): `Intención de búsqueda`, `Tendencias`, `Tiempo de venta`, `Liquidez de compradores`.
- **Servicios M&A**: Brokers representados, Legal, Verificación y Evaluación, Financiación, Directorio de Partners.
- **Infraestructura de cierre**: Multidivisa, Escrow, Integraciones financieras/analítica, Verificación de fondos e identidad.
- **Monetización**: fee de listado / suscripción + comisión de éxito (success fee) + add-ons de verificación/brokers/legal/financiación.

---

## 4. Mapeo Directo a ByeBut (Tasador + Oráculo + Predictor)

Qué ya tenemos en disco vs. qué nos aporta absorber el modelo de Flippa:

| Capacidad | Estado actual en ByeBut | Gap / Mejora propuesta |
|---|---|---|
| **Tasación por costo de replicación / DCF interno** | ✅ `scripts/ground-truth/collect.mjs` + `docs/VALUATION_CURRENT.md` (`piso_usd`, `realizable_usd`, `wedges`) | Agregar **capa de valoración por comps de mercado** (múltiplos `profit` y `revenue` por categoría/edad/margen/churn) |
| **API pública de Tasación** | ✅ `server/routes/tasacion.ts` (`/forecast`, `/predict`, `/domains`, `/accuracy`, `/usage`) + `server/routes/tasacion-appraisal.ts` | Sumar endpoint futuro `POST /api/v1/tasacion/business-valuation` (caja negra: devuelve rango low/mid/high, múltiplos banda, factores de ajuste y readiness score — sin exponer pesos ni fórmulas internas) |
| **Business Oracle** | ✅ `rust-prediction-sidecar/src/api/business_oracle.rs` (`mrr_usd`, `arr_usd`, `churn_rate_pct`, etc.) | Incorporar métricas de salida/M&A (`custom:asking_usd`, `custom:closing_usd`, `custom:profit_multiple`, `custom:revenue_multiple`, `custom:time_to_sell_days`) para que el oráculo aprenda el delta *asking → closing* |
| **Viability Oracle** | ✅ `rust-prediction-sidecar/src/api/viability_oracle.rs` | Usarlo para evaluar viabilidad/exit-readiness de activos digitales con horizonte 90–365d |
| **Predictor (`:8087`)** | ✅ `EnsembleForecaster` + `calibration` + `conformal` + `trust_score` + `contrafactual` (k-NN) | El módulo `contrafactual.rs` (k-NN) encaja directo para **comparable deals (comps)**: dado un vector `{asset_type, arr, profit_margin, churn, age_years, growth_yoy, owner_hrs}`, encontrar los K deals históricos más parecidos y devolver mediana + rango |
| **Anti-Hype / Compliance** | ✅ S13 Deuda + S14 Claims Audit + S15 Readiness + `chain.jsonl` hash-chain | Esta es nuestra **ventaja diferencial** sobre Flippa: nuestro tasador **verifica contra código/evidencia y sella con hash-chain**, en lugar de depender solo de PDFs declarativos |
| **P&L / CIM / Data Room** | ❌ No existe como producto para clientes | Oportunidad de **F2/F3**: generador automático de P&L + **CIM verificable** + **Checklist de Exit Readiness** (compliance, IP, ownership, contratos, métricas auditables) |
| **Emparejamiento de Compradores** | ❌ No existe | Oportunidad futura: scoring `buyer↔asset` con filtro de PoF (Proof of Funds) y ticket |

---

## 5. Modelo Matemático Prior (v1) para el Tasador de Activos Digitales

Para que el tasador pueda estimar un rango **honesto y explicable** desde hoy (etiquetado siempre como `benchmark_prior` mientras no tengamos cierres propios verificados):

1. **Base**:
   - `annual_profit = monthly_net_profit × 12` (o SDE para negocios operados por dueño).
   - Seleccionar banda de múltiplo base según `asset_type` desde `.agents/data/tasacion/flippa-comps-2026-12-29.json`:
     - `saas`: low `2.4x`, mid `3.3x`, high `4.8x` (sobre ganancia); rev `1.3x–1.9x`.
     - `ios_app`: low `2.1x`, mid `3.2x`, high `3.7x`; rev `1.0x–1.4x`.
     - `ecommerce`: low `1.3x`, mid `2.4x`, high `2.8x`; rev `0.2x–1.8x`.
     - `kdp_content`: low `2.0x`, mid `2.3x`, high `2.6x`; rev `1.0x–1.5x`.
2. **Ajustes cualitativos/cuantitativos (factores observables)**:
   - `+` Antigüedad > 3–5 años (track record probado).
   - `+` Crecimiento YoY positivo sostenido y baja estacionalidad.
   - `+` Alta recurrencia (% suscripción / planes anuales) y bajo churn (`<5–10%`).
   - `+` Baja dependencia del fundador (`owner_hrs/wk` ≤ 10–15h).
   - `+` Marca registrada, IP propia, canales diversificados (evitar single-channel risk).
   - `−` Dependencia de un único canal/proveedor o cliente (>25% revenue).
   - `−` Deuda técnica / claims no verificables / falta de contabilidad limpia (integrar con S13/S14/S15).
   - `−` Descuento por liquidez en mercados emergentes / LatAm si no factura en USD ni tiene estructura exportadora.
3. **Regla de honestidad (OBLIGATORIA en ByeBut)**:
   - Si el activo tiene **ARR = $0** (pre-revenue), NO aplicar múltiplos de profit/revenue de Flippa: usar `costo de replicación / piso técnico` (como ya hace `ground-truth`) y declarar `evidence: "pre_revenue"`.
   - Si la muestra de comps para la categoría es `n < 5` (ej. `Amazon KDP` n=1, `SaaS` n=3), reportar `evidence: "low"` explícito.

---

## 6. Opciones Estratégicas para Potenciar la Vertical de Tasación

1. **Opción A — Tasador de Activos Digitales B2B (rápida, alto encaje)**: añadir `/api/v1/tasacion/business-valuation` usando el prior de Flippa + ajustes de S13/S14/S15 + k-NN `contrafactual.rs` cuando haya historial. Producto ideal para fundadores/agencias/brokers en Uruguay y LatAm (y cross-border en USD).
2. **Opción B — Exit Readiness Suite ("BrokerAI propio")**: automatizar **P&L normalizado + CIM + Data Room hash-chained** (con `chain.mjs`) + **score de deuda/claims**. Diferenciador claro: "Due diligence pre-verificado".
3. **Opción C — Oráculo de Comps y Liquidez**: crear un collector periódico (respetando ToS, o alimentado por submissions/partners) + métricas de cierre en `BusinessOracle` (`asking_usd` vs `closing_usd` vs `time_to_sell_days`) para calibrar el error real del tasador con Brier/MAE.
4. **Opción D — M&A / Spin-off de Verticales de ByeBut**: usar este mismo marco para evaluar qué verticales propias (ej. `ESG/Carbon`, `Enterprise`, `Studio`) tienen mejor perfil de múltiplo si algún día se empaquetan como SaaS independientes.

---

## 7. Próximos Pasos Concretos

- [ ] Definir contrato Zod + tests para `POST /api/v1/tasacion/business-valuation` (sin romper endpoints actuales ni violar regla de caja negra `stripInternalKeys`).
- [ ] Agregar campos opcionales de `exit/comps` en `BusinessOracle` (`asking_usd`, `closing_usd`, `profit_multiple`, `revenue_multiple`, `time_to_sell_days`).
- [ ] Conectar `flippa-comps-2026-12-29.json` como seed de comps (con flag `source: "asking_benchmark"`, `evidence: "low"` cuando `n < 5`).
- [ ] Seguir acumulando comps reales (Ideal: Acquire.com, FE International, Quiet Light, Empire Flippers, + cierres verificados propios) para reemplazar priors de asking por cierres reales.
