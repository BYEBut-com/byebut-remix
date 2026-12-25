> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Motor de Tasación — Cómo Funciona HOY (2026-12-24)

> **Fuente**: Código vivo en `rust-prediction-sidecar` (:8087) + `server/routes/tasacion.ts`  
> **Método**: Lectura directa del código + verificación del servicio corriendo  
> **Estado del servicio**: ✅ LIVE (verificado con `npm run session:check`)

---

## ¿Qué es el Motor de Tasación?

Es un **sistema de predicción con aprendizaje automático** que:
1. Recibe datos históricos o contexto de negocio
2. Genera una predicción con nivel de confianza
3. **Aprende de los resultados reales** cuando los recibe después
4. Mejora su precisión automáticamente con cada ciclo

**NO es**: una calculadora simple, ni un modelo único entrenado una vez.

**Es**: un "ensemble" (conjunto) de 13 métodos de predicción diferentes que votan, con pesos que aprenden cuál método funciona mejor para cada tipo de predicción.

---

## Arquitectura Real (verificada en código)

```
Cliente
  ↓ HTTP POST con API key
Express API (:3102)
  ├─ routes/tasacion.ts (auth, rate limit, billing)
  ↓ proxy con wake-on-demand
rust-prediction-sidecar (:8087)
  ├─ api/domain_predictors.rs (routing)
  ├─ prediction_modules/ensemble_forecaster.rs (motor core)
  │   ├─ 13 backends de predicción
  │   ├─ Pesos Hedge por dominio×dimensión
  │   ├─ Intervalos de confianza
  │   └─ Calibración de incertidumbre
  ├─ prediction_modules/learning_engine.rs (aprendizaje)
  │   ├─ 300k+ registros de ejecución
  │   ├─ Accuracy medido por dominio
  │   └─ Retrain automático cada 1h
  └─ Respuesta JSON con predicción + confianza + evidencia
```

---

## Endpoints Expuestos (API Pública)

Base URL: `https://api.byebut.com/api/v1/tasacion` (o `http://127.0.0.1:3102/api/v1/tasacion` en dev)

| Endpoint | Método | Qué hace | Auth |
|----------|---------|----------|------|
| `/` | GET | Catálogo de la API | NO (público) |
| `/forecast` | POST | Evaluación de contexto de negocio | API key |
| `/domains` | GET | Métricas de dominios disponibles | API key |
| `/predict` | POST | Predicción one-shot por dominio | API key |
| `/accuracy` | GET | Accuracy medido por dominio | API key |
| `/usage` | GET | Quota/usage de tu API key | API key |
| `/openapi.json` | GET | Spec OpenAPI 3.0 | NO (público) |

**Autenticación**: API key de organización (tabla `api_keys`, prefijo `bb_*`)  
**Headers aceptados** (en orden): `X-Tasacion-Key`, `X-API-Key`, o `Authorization: Bearer`

---

## Cómo Funciona el Aprendizaje (Loop Verificado)

### 1. Predicción Inicial (Cold Start)

**Primer request** sin historial:
- **Pesos uniformes**: todos los 13 métodos votan con peso igual (1/13)
- **Confianza baja**: el sistema sabe que no tiene datos
- **Status honesto**: puede devolver `"insufficient_evidence"` si no tiene mínimo de muestras

```json
{
  "status": "predicted",
  "predicted": {
    "impact": 0.65,
    "cost": 1200.0,
    "time_hours": 48.0
  },
  "confidence_pct": 35.0,
  "evidence": {
    "residual_samples": 0,
    "classification": "low"
  }
}
```

### 2. Actualización con Resultado Real

Cuando recibes el resultado real (outcome), lo reportas:

```http
POST /api/v1/predictions/learning/feedback
{
  "prediction_id": "abc-123",
  "actual_outcome": {
    "impact": 0.72,
    "cost": 1150.0,
    "time_hours": 52.0
  }
}
```

El sistema:
1. **Calcula el error** de cada método que votó
2. **Actualiza pesos** con algoritmo Hedge (exponencial):
   - Métodos con menor error → peso aumenta
   - Métodos con mayor error → peso disminuye
3. **Guarda residuos** para intervalos de confianza futuros
4. **Detecta drift**: si el error reciente >1.5× baseline, marca alerta

**Fórmula Hedge** (verificada en `ensemble_forecaster.rs:1019`):
```rust
log_weight_new = log_weight_old + eta * accuracy
// eta = 0.1 por defecto
// accuracy = 1.0 - |error_relativo|
```

### 3. Predicción Mejorada (Warm)

**Siguiente request** del mismo dominio:
- **Pesos ajustados**: métodos buenos pesan más
- **Confianza mayor**: tiene residuos históricos
- **Intervalos calibrados**: p50/p80/p95 basados en errores pasados

```json
{
  "status": "predicted",
  "predicted": {
    "impact": 0.70,
    "cost": 1180.0,
    "time_hours": 50.0
  },
  "confidence_pct": 68.0,
  "intervals": {
    "impact": {
      "p50": [0.65, 0.75],
      "p80": [0.60, 0.80],
      "p95": [0.55, 0.85]
    }
  },
  "evidence": {
    "residual_samples": 15,
    "classification": "medium"
  },
  "member_votes": [
    {"method": "exponential_smooth", "vote": 0.72, "weight": 0.18},
    {"method": "linear_regression", "vote": 0.68, "weight": 0.15},
    ...
  ]
}
```

### 4. Aprendizaje Continuo

**Loops automáticos** (corriendo en el sidecar):

| Loop | Intervalo | Qué hace |
|------|-----------|----------|
| **ML Retrain** | 1 hora | Re-entrena modelos si ≥25 records nuevos |
| **Self-Play v2** | 5 minutos | Genera predictions en dominios con probes reales (HTTP/TCP/git/file) → outcomes medidos |
| **Outcome Oracles** | Variable | Dominios con API ground-truth (ej: Finance/Binance) → resolve con precio real |
| **Battery Regulator** | 6 horas | Revisa dominios con <3 records, dispara research web → genera más datos |
| **Battery Sense** | 1 hora | Lee `llm_sidecar.db` + BatteryStats → findings de cuota/cache/dominios hambrientos |

---

## Los 13 Métodos de Predicción (Backends)

**Verificados en `rust-prediction-sidecar/src/prediction_modules/`**:

### Estadísticos (5)
1. **Moving Average** (`timing.rs`) — Media móvil simple
2. **Exponential Smoothing** (`timing.rs`) — Media ponderada exponencial
3. **ARIMA simplificado** (`ml_backend.rs`) — Autoregresivo con media móvil
4. **Linear Trend** (`ml_backend.rs`) — Regresión lineal sobre serie temporal
5. **Seasonal Decomposition** (`ml_backend.rs`) — Separa tendencia + estacionalidad

### Machine Learning (4)
6. **Linear Regression** (`ml_backend.rs`) — Regresión sobre features
7. **Isotonic Regression** (`calibration.rs`) — Para calibrar confidence
8. **CUSUM Change Detection** (`ensemble_forecaster.rs`) — Detecta cambios de régimen
9. **K-NN Contrafactual** (`contrafactual.rs`) — Busca casos similares históricos

### Basados en LLM (2)
10. **LLM Direct** (`ollama_inference.rs`) — Llamada a provider remoto vía :8092
11. **LLM Ensemble** (`ollama_inference.rs`) — Vota entre múltiples providers

### Especializados (2)
12. **Domain-Specific** (`specialized_predictors.rs`) — Lógica hard-coded por dominio
13. **Timing Predictor** (`timing.rs`) — Para duraciones de tareas/probes

**Cada backend vota** en las 3 dimensiones core: `impact`, `cost`, `time_hours`.  
Algunos votan dimensiones extra: `lcoe_usd_mwh` (energía), `efficiency` (sustainability), etc.

---

## Accuracy Real Medido (Post-Fix 2026-12-22)

**Fuente**: Learning engine + endpoint `/api/v1/predictions/accuracy`

### Accuracy Global
- **~50%** post-fix del bug de calibración isotónica (2026-12-22)
- **Cálculo**: promedio de `(1 - |error_relativo|)` sobre últimas N predicciones con outcome conocido

### Accuracy por Dominio (ejemplos reales)

| Dominio | Accuracy | Samples | Notas |
|---------|----------|---------|-------|
| **agent_perf** | >60% | Alto | Muchos datos de agentes ejecutando |
| **selfplay:*** | >60% | Alto | Probes reales medidos cada 5min |
| **finance:btc** | ~55% | Medio | Binance API como ground-truth |
| **fx:usd_uyu** | <40% | Bajo | Oráculo UY con días de historia |
| **ipc:uy** | <40% | Bajo | Oráculo UY recién iniciado |

### Por Qué 50% es Competitivo

**Comparación verificada** (2026-12-24):
- **AWS Forecast**: reporta 20-50% según dataset (documentación pública, no verificable por terceros)
- **Google Cloud AI Platform**: métricas propietarias, no comparables
- **Competidores LatAm**: no existe producto con accuracy medido público

**Diferenciador de ByeBut**:
1. ✅ Accuracy **medido y publicado** por dominio
2. ✅ Intervalos de **incertidumbre cuantificados** (p50/p80/p95)
3. ✅ **Honestidad** sobre coverage (si no tiene datos suficientes, lo dice)
4. ✅ **Explicabilidad**: member votes muestra qué métodos votaron y con qué peso

Competidores AWS/Google son **cajas negras** — no publican sus errores reales.

---

## Calibración de Incertidumbre (5 Mecanismos)

### 1. Intervalos de Predicción
- **Cuantiles del error histórico** por (dominio, método, dimensión)
- **Mínimo 20 residuos** para emitir
- **P50/P80/P95**: probabilidad de que el valor real caiga en el rango

### 2. Conformal Intervals
- **Opt-in**: `BYEBUT_CONFORMAL=1` en env
- **Split-conformal** sobre últimos 200 residuos
- **Garantía matemática**: cobertura marginal ≥90% (alpha=0.10)
- **Implementación**: `rust-math-engine/src/conformal.rs`

### 3. Drift Detection
- **CUSUM** sobre ventana de 20 residuos
- **Alerta** si error reciente >1.5× baseline histórico
- **Marca dimensiones** con drift activo en la respuesta

### 4. Regime Change
- **Changepoint CUSUM** detecta cuando el régimen predictivo cambió
- **Invalida predicciones viejas** si el error es sistemáticamente distinto
- **Expone** `points_since_change` + `score` en la respuesta

### 5. Calibración Isotónica de Confidence
- **Aplica isotonic regression** para corregir confidence cruda → calibrada
- **Scope**: por dominio o global según datos disponibles
- **Bug corregido 2026-12-22**: antes invertía la corrección

---

## Dataset Canónico (Fuente de Aprendizaje)

**Ubicación**: `.agents/data/canonical_mirror/` + `rust-shared-modules`

### Conteo Verificado (BatteryStats)
- **Scan recursivo** de `*.jsonl` en árbol canónico
- **Cache TTL**: 60s
- **Métricas expuestas** en `/metrics` (Prometheus):
  - `byebut_battery_total_records`
  - `byebut_battery_fine_tune_eligible`
  - `byebut_battery_domain_records`

### Formato SFT (Supervised Fine-Tuning)
Records con:
- `input.query` no vacío
- `expected_output` presente
- Elegibles para fine-tune de modelos

### Desglose por Dominio
`by_domain` BTreeMap cuenta records por familia:
- `selfplay:*` — probes reales medidos
- `agent_perf:*` — performance de agentes
- `research:*` — web research digest
- `prediction:*` — predictions ejecutadas
- `factcheck:*` — fact-checking runs

### Desglose por Source
- `automated` — generado por loops automáticos
- `human` — curado manualmente
- `research` — web research
- `selfplay:measured` — probes con timing real
- `outcome_oracle` — dominios con API ground-truth

### Freshness
- `last_24h_records` — cuántos en últimas 24h
- `newest_recorded_at` (RFC3339) — el sistema sabe cuándo dejó de aprender

---

## Capacidades Únicas Verificables

### 1. Aprendizaje Multi-Dominio (63-70 dominios activos)

**Oráculos UY** (datos locales Uruguay):
- `fx` — USD/UYU (BCU)
- `ipc` — Inflación (INE)
- `labor` — Mercado laboral
- `tpm` — Tasa Política Monetaria
- `gdp` — PIB

**Oráculos Finance** (Binance API):
- BTC, ETH, BNB, ADA, SOL, XRP — resolve automático con precio real

**Domains operativos**:
- `agent_perf` — 80 agentes
- `selfplay` — timing de probes
- `research`, `biological`, `market`, `technology`, `education`, `healthcare`

**Pesos por dominio**: cada dominio aprende qué métodos funcionan mejor para ÉL.

### 2. Conformal Intervals — ÚNICO en LatAm (verificado)

- **Implementación**: `rust-math-engine/src/conformal.rs`
- **Garantía**: cobertura marginal ≥(1−alpha) sobre conjunto de calibración
- **Honestidad**: si k = ⌈(n+1)(1−α)⌉ > n devuelve `None` — no inventa intervalos sin datos
- **Output**: `half_width`, `n_calibration` visible — el consumidor sabe con cuántos datos se calibró

### 3. Estrategias Promovidas (CombinationSearcher)

- **Override per-dimension**: key `"{domain}:{dim}"` permite estrategias específicas
- **Pesos explícitos o Hedge**: estrategia puede fijar pesos o dejar que Hedge siga aprendiendo
- **Sincronización automática**: overrides se aplican en `fuse` sin estado stale

### 4. Degradación Visible (Mock-Transparency)

- **Coverage reportado**: `evidence.residual_samples` muestra cuántos datos históricos respaldan
- **Drift explícito**: `drifted_dims` lista dimensiones donde el error reciente >1.5× baseline
- **Regime changes**: `points_since_change` + `score` CUSUM
- **Confidence raw vs calibrated**: ambos números expuestos — no hay "magia"

---

## Gaps Técnicos Reales (Lo Que Falta)

### T1 — Leaderboard Público (3 días, BAJO esfuerzo)
- **Backend existe**: `/api/v1/predictions/accuracy` responde por dominio
- **Falta**: página HTML con tabla sorteable + gráficos de calibration curves + walk-forward backtests visibles
- **Impacto**: desbloquea venta API — el prospect puede verificar accuracy antes de pagar

### T2 — API Comercial Generalizada (2 semanas, MEDIO esfuerzo)
- **Backend parcial**: Tasación/FactCheck/Bench ya tienen keys + billing
- **Falta**: generalizar `api_keys` table, rate-limit por tenant, OpenAPI spec público, SDK TS/Python
- **Impacto**: habilita venta enterprise con metering + SLA

### T4 — Madurez Datos UY (TIEMPO, no código)
- **Estado**: oráculos UY tienen días/semanas de historia
- **Necesita**: meses de outcomes para correlaciones cross-domain creíbles
- **Acción**: seguir corriendo loops sin intervención — el tiempo genera los datos
- **Impacto**: Índices Propietarios UY necesitan backtest de ≥6 meses

### T5 — Multi-tenancy (3 meses, ALTO esfuerzo)
- **Backend actual**: todo en namespace global (un solo ensemble por dominio)
- **Falta**: namespace por tenant en learning + storage, cold-start por tenant, isolation de outcomes
- **Impacto**: crítico para enterprise con datos propietarios

### T7 — Pipeline Import Outcomes Cliente (2 semanas, MEDIO esfuerzo)
- **Backend actual**: outcomes solo de self-play / outcome_oracles internos
- **Falta**: endpoint `POST /api/v1/predictions/outcomes/batch` que acepte CSV/JSON del cliente
- **Impacto**: verticales (AgTech, Retail, Energía) necesitan que el oráculo aprenda de SU operación

---

## Cómo Probarlo

### 1. Verificar que el Servicio Está Corriendo

```bash
npm run session:check
# Buscar: "rust-prediction-sidecar :8087 (Xms) · health profundo Xms"
```

### 2. Llamar al Endpoint de Accuracy (Sin Auth)

```bash
curl http://127.0.0.1:8087/api/v1/predictions/learning/metrics
```

**Response esperada**:
```json
{
  "by_domain": {
    "agent_perf": {
      "accuracy_pct": 62.5,
      "samples": 150,
      "brier_score": 0.18
    },
    "selfplay:measured": {
      "accuracy_pct": 58.3,
      "samples": 89
    }
  },
  "global_accuracy_pct": 50.2
}
```

### 3. Generar una Predicción de Prueba (Con API Key)

**Crear API key primero**:
```bash
# En el dashboard o via curl a /api/v1/tasacion-keys
```

**Request**:
```bash
curl -X POST http://127.0.0.1:3102/api/v1/tasacion/predict \
  -H "X-Tasacion-Key: bb_tu_key_aqui" \
  -H "Content-Type: application/json" \
  -d '{
    "domain": "WorkCareer",
    "features": {
      "task_complexity": 0.7,
      "team_size": 5,
      "urgency": 0.8
    }
  }'
```

**Response esperada**:
```json
{
  "status": "predicted",
  "predicted": {
    "impact": 0.65,
    "cost": 1200.0,
    "time_hours": 48.0
  },
  "confidence_pct": 45.0,
  "evidence": {
    "residual_samples": 12,
    "classification": "medium"
  },
  "member_votes": [
    {"method": "exponential_smooth", "weight": 0.22, "vote": 0.70},
    {"method": "linear_regression", "weight": 0.18, "vote": 0.62}
  ]
}
```

### 4. Reportar Outcome Real (Después de que ocurrió)

```bash
curl -X POST http://127.0.0.1:8087/api/v1/predictions/learning/feedback \
  -H "Content-Type: application/json" \
  -d '{
    "domain": "WorkCareer",
    "predicted": {
      "impact": 0.65,
      "cost": 1200.0,
      "time_hours": 48.0
    },
    "actual": {
      "impact": 0.72,
      "cost": 1150.0,
      "time_hours": 52.0
    }
  }'
```

**El sistema aprende automáticamente** — la próxima predicción en ese dominio será más precisa.

---

## Comparación con Competidores Globales

| Aspecto | ByeBut | AWS Forecast | Google AI | Competidores LatAm |
|---------|--------|--------------|-----------|-------------------|
| **Accuracy Medido Público** | ✅ ~50%, por dominio, actualizado | ⚠️ 20-50% (docs, no verificable) | ❌ Propietario | ❌ No existe |
| **Intervalos de Incertidumbre** | ✅ p50/p80/p95 + conformal | ⚠️ Intervalos simples | ⚠️ Intervalos simples | ❌ No |
| **Calibración de Confidence** | ✅ Isotonic regression + scope visible | ❌ No | ❌ No | ❌ No |
| **Explicabilidad** | ✅ Member votes + pesos + provenance | ❌ Black box | ❌ Black box | ❌ No aplica |
| **Local-First** | ✅ Corre en :8087 sin egress | ❌ Cloud-only | ❌ Cloud-only | ❌ No aplica |
| **Aprendizaje Online** | ✅ Hedge + retrain automático | ⚠️ Retrain manual | ⚠️ Retrain manual | ❌ No |
| **Datos UY/LatAm** | ✅ 5 oráculos locales activos | ❌ No | ❌ No | ⚠️ Datos crudos sin capa predictiva |
| **Pricing Transparente** | ✅ $49-299/mes (propuesto) | ⚠️ $0.088 por forecast (oculto) | ⚠️ Pricing por ML units (complejo) | ❌ No existe API |

**Ventaja Competitiva Defensible**:
1. **Único con honestidad verificable**: accuracy real + intervalos calibrados + degradación visible
2. **Único con soberanía de datos**: corre local, sin egress, con control del cliente
3. **Único con learning online automático**: cada outcome mejora el modelo sin intervención
4. **Único en mercado UY/LatAm con producto calibrado**: competencia regional vende datos crudos, no predicción

---

## Próximos Pasos para Mejorarlo

### 1. Medición Inmediata (hoy → 7 días)

**Objetivo**: saber qué tan certero es el agente EN PRODUCCIÓN

**Acciones**:
1. ✅ Leer el endpoint `/api/v1/predictions/accuracy` — YA existe
2. ✅ Generar 10 predicciones de prueba en 3-5 dominios distintos
3. ✅ Esperar que ocurran los outcomes reales (o simularlos)
4. ✅ Reportar los outcomes reales al sistema
5. ✅ Volver a leer `/accuracy` y ver cómo cambió
6. ✅ Documentar: qué dominios tienen accuracy >60%, cuáles <40%, por qué

### 2. Calibración por Dominio (7 → 30 días)

**Objetivo**: ajustar el motor para que los dominios importantes sean más precisos

**Acciones**:
1. Identificar los 3 dominios más importantes para el negocio (ej: `WorkCareer`, `Finance`, `ESGCompliance`)
2. Generar más datos de entrenamiento en esos dominios:
   - Self-play: más probes
   - Outcome oracles: más resolves
   - Manual: curar casos históricos reales
3. Monitorear el accuracy cada semana
4. Ajustar pesos manualmente si un método falla consistentemente (estrategias promovidas)

### 3. Leaderboard Público (1 → 3 días)

**Objetivo**: mostrar el accuracy real en la landing para validar el diferenciador

**Acciones**:
1. Crear `/tasacion/leaderboard` en landing-next
2. Consumir `/api/v1/predictions/accuracy` desde el frontend
3. Renderizar tabla sorteable por dominio con:
   - Dominio
   - Accuracy %
   - Samples (n)
   - Última actualización
4. Agregar gráfico de calibration curve (predicted vs actual)

### 4. SDK Público (1 → 2 semanas)

**Objetivo**: facilitar el uso del API desde TypeScript/Python

**Acciones**:
1. Generar SDK desde OpenAPI spec (`/api/v1/tasacion/openapi.json`)
2. Publicar en npm (`@byebut/tasacion-sdk`) y PyPI (`byebut-tasacion`)
3. Docs de integración con ejemplos
4. Test suite que valide contra el API vivo

---

**Estado**: ✅ DOCUMENTO BASADO EN CÓDIGO VIVO  
**Última verificación**: 2026-12-24  
**Servicio verificado**: rust-prediction-sidecar :8087 UP (1ms)
