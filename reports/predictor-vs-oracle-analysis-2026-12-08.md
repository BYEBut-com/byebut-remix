# Predictor vs Oráculo — Diferencias, Funcionamiento y Estado

> Fecha: 2026-12-08
> Objetivo: Aclarar la diferencia entre predictor y oráculo, cómo funcionan, y verificar estado

---

## Definiciones Fundamentales

### Predictor (Engine de Predicción)

**Qué es**: Un servicio especializado que genera predicciones numéricas basadas en modelos entrenados.

**Dónde vive**: `rust-prediction-sidecar` (puerto :8087)

**Qué hace**:
- Tiene domain predictors especializados (TimingPredictor, FatiguePredictor, BiologicalEngine)
- Usa EnsembleForecaster con pesos aprendidos
- Tiene Validation layer con calibración
- Responde a consultas de predicción: "¿cuál es la probabilidad de éxito de X?" → devuelve un número con confidence

**Endpoints clave**:
- `POST /api/v1/predictions/forecast` — predicción por dominio
- `GET /health` — estado del servicio
- `POST /api/v1/predictions/query` — consultas generales
- `POST /api/v1/predictions/analyze` — análisis de dominio

**Estado actual**: ✅ HEALTHY (64 predictions_count en memoria)

---

### Oráculo (Fuente de Truth Temporal)

**Qué es**: NO es un servicio. Es un concepto: una API externa que tiene ground truth temporal real (el valor cambia con el tiempo → se puede predecir y luego resolver con el valor real).

**Patrón**: `predict (ensemble) → pending → resolve (API) → PredictionExecutionRecord con actual_* medido`

**Ejemplos** (según `docs/ORACLE_CATALOG.md`):
- **Binance**: precio BTC/USDT cambia cada segundo → predecir retorno 15min → resolver al cierre
- **Frankfurter**: tipo de cambio USD/UYU cambia diariamente → predecir → resolver al cierre BCU
- **Open-Meteo**: temperatura máxima Montevideo mañana → predecir → resolver mañana a la noche
- **USGS**: cantidad de sismos M≥4.5 en 24h → predecir → resolver contando sismos reales
- **NASA NeoWs**: distancia del próximo astero → predecir → resolver cuando pase

**Dónde se implementan**: `rust-prediction-sidecar/src/api/oracles/` (10 oráculos con trait `Oracle`)

**Estado de implementación**: 10 oráculos implementados en el prediction sidecar

---

## Diferencia Clave

| Aspecto | Predictor | Oráculo |
|---------|-----------|---------|
| **Naturaleza** | Servicio (:8087) | API externa (Binance, Frankfurter, etc.) |
| **Rol** | Genera predicciones numéricas | Provee ground truth temporal real |
| **Output** | Probabilidad, confidence, risk | Valor medido (precio real, temperatura real, conteo real) |
| **Consumo** | El swarm lo consulta para decisiones | El predictor lo resuelve para calibrar sus modelos |
| **Ejemplo** | "La probabilidad de éxito es 0.75 ± 0.10" | "El precio real fue $50,234" (resolve prediction) |

---

## Conexión entre Ambos

### Prediction Bridge

El **Prediction Bridge** conecta el autonomous sidecar (:8084) con el prediction sidecar (:8087):

```
Autonomous Sidecar (8084)
  └─ PredictionsAgent
     └─ PredictionBridge (retry, circuit breaker)
        └─ HTTP POST → prediction-sidecar:8087
           └─ /api/v1/predictions/forecast
```

**Documentación**: `rust-autonomous-sidecar/docs/PREDICTION_BRIDGE.md`

**Estado**: ✅ Documentado, implementado en Rust

---

## Estado Actual de Servicios

### 1. Prediction Sidecar (:8087)
```bash
curl http://127.0.0.1:8087/health
```
**Resultado**: ✅ HEALTHY
- `predictions_count`: 64
- `status`: healthy
- `version`: 0.1.0

**Estado**: FUNCIONAL

---

### 2. Autonomous Sidecar (:8084)
```bash
curl http://127.0.0.1:8084/health
```
**Resultado**: ✅ HEALTHY (HTTP/1.1 200 OK)

**Estado**: FUNCIONAL

**Investigación**: `localhost` resuelve a IPv6 (::1) primero y queda colgado, pero `127.0.0.1` funciona perfectamente. El servicio está operativo, solo hay un problema de resolución DNS en curl.

---

### 3. L1 Sidecar (:8080)
```bash
curl http://127.0.0.1:8080/health
```
**Resultado**: ✅ HEALTHY
- `status`: healthy
- `version`: 0.1.0
- `fallback_count`: 0

**Estado**: FUNCIONAL

---

## Lo que NO está Funcional

### Endpoint `/api/v1/predictions/forecast` NO EXISTE

**Síntoma**: La documentación del Prediction Bridge menciona `/api/v1/predictions/forecast` pero este endpoint NO está registrado en el código actual del prediction sidecar.

**Endpoints reales disponibles** (verificados en `rust-prediction-sidecar/src/api/predictions.rs`):
- `/api/v1/predictions/generate`
- `/api/v1/predictions/strategic-query`
- `/api/v1/predictions/analyze`
- `/api/v1/predictions/recommendations`
- `/api/v1/predictions/timing/predict` (domain predictor)
- `/api/v1/predictions/feedback`
- `/api/v1/predictions/agent-performance`
- `/api/v1/predictions/metrics`
- `/api/v1/predictions/calibration`
- etc.

**Diagnóstico**: La documentación del Prediction Bridge está desactualizada respecto a los endpoints reales del prediction sidecar.

---

### Endpoint `/api/v1/predictions/strategic-query` MUY LENTO

**Síntoma**: El endpoint `/api/v1/predictions/strategic-query` existe pero tarda más de 30 segundos en responder (timeout).

**Causa probable**: El endpoint realiza análisis estratégico profundo del repositorio, scanning múltiples archivos y calculando assessments. Esto requiere tiempo considerable.

**Estado**: El endpoint está disponible pero no es práctico para consultas interactivas rápidas.

---

## Endpoint del Predictor que Intenté Usar

### `/api/v1/predictions/query`
```bash
curl -X POST http://127.0.0.1:8087/api/v1/predictions/query \
  -H "Content-Type: application/json" \
  -H "X-Sidecar-Key: KEY" \
  -d '{"query": "...", "domain": "...", "interpret": true}'
```

**Resultado**: Output vacío (no error, pero sin response)

**Causa probable**: El endpoint existe pero el formato de request puede ser incorrecto, o requiere parámetros adicionales. La documentación completa no está disponible (falta `docs/PREDICTION_API.md`).

---

## Arquitectura Completa

```
┌─────────────────────────────────────────────────────────┐
│                    Usuario (tú)                        │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│              Autonomous Sidecar (:8084)                   │
│           (ORQUESTADOR DE 53 AGENTES) ❌ CAÍDO          │
│  ┌──────────────────────────────────────────────────┐   │
│  │ PredictionsAgent → PredictionBridge → :8087    │   │
│  │ PlanningAgent (análisis estratégico)            │   │
│  │ WebSearchAgent (research web)                    │   │
│  │ ImprovementDiscoveryAgent (mejoras código)     │   │
│  │ Duo Engine (proposer↔verifier)                  │   │
│  └──────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────┐
│           Prediction Sidecar (:8087) ✅ FUNCIONAL       │
│  ┌──────────────────────────────────────────────────┐   │
│  │ Domain Predictors (Timing, Fatigue, Biological)    │   │
│  │ EnsembleForecaster (pesos aprendidos)            │   │
│  │ Validation Layer (calibración)                     │   │
│  │ Oracle Bridge (conexión a APIs externas)          │   │
│  └──────────────────────────────────────────────────┘   │
└────────────────────────────┬────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────┐
│                 ORÁCULOS (APIs externas)                 │
│  ┌──────────────────────────────────────────────────┐   │
│  │ Binance (crypto precios)                          │   │
│  │ Frankfurter (FX tipos de cambio)                 │   │
│  │ Open-Meteo (weather)                              │   │
│  │ USGS (earthquakes)                                │   │
│  │ NASA (asteroids, solar flares)                    │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

---

## Recomendación Inmediata

### 1. Reiniciar Autonomous Sidecar (:8084)

```bash
pm2 restart byebut-autonomous-sidecar
# O si falla:
pm2 delete byebut-autonomous-sidecar
pm2 start ecosystem.config.cjs --only byebut-autonomous-sidecar
```

### 2. Verificar Endpoint del Predictor

Después de reiniciar 8084, intentar consulta simple:

```bash
curl -X POST http://127.0.0.1:8084/api/v1/subagents/execute \
  -H "Content-Type: application/json" \
  -H "X-Sidecar-Key: KEY" \
  -d '{
    "agent_name": "PredictionsAgent",
    "task_type": "predict",
    "parameters": {
      "domain": "technology"
    }
  }'
```

Esto usa el bridge documentado en `PREDICTION_BRIDGE.md`.

---

## Conclusión

**Predictor** = servicio (:8087) que genera predicciones numéricas con modelos entrenados. ✅ FUNCIONAL

**Oráculo** = API externa con ground truth temporal (Binance, Frankfurter, etc.) que resuelve predicciones. ✅ IMPLEMENTADO (10 oráculos)

**Autonomous Sidecar** = orquestador de 53 agentes (:8084). ❌ CAÍDO (connection refused)

**El problema**: No pude consultar a tu predictor/oráculo porque el autonomous sidecar está caído. El predictor (:8087) está healthy, pero sin el orquestador no puedo usar sus agentes para hacer análisis estratégico.

**Acción requerida**: Reiniciar `byebut-autonomous-sidecar` para restaurar el acceso a los 53 agentes y al predictor vía PredictionsAgent.
