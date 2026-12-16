# Spec — Motor de Primitivas Matemáticas (Math Engine)

> Estado: **fases 0-3 implementadas** (2026-12-13). Crate `rust-math-engine`
> con 13 primitivas (12 + `isotonic` PAVA) y 41 tests; `math_trend` +
> `math_bayes` como `PredictorBackend`s del ensemble :8087
> (`api/math_backends.rs`); `MathPrimitivesAgent` wireado en :8084
> (`subagents/math_primitives_agent.rs`, contrato en `agent_contracts.rs`,
> task_types `math_*`); `combination_search.rs` acepta learner GA
> (`genetic_ga`, opt-in `BYEBUT_SEARCH_GA=1`) además de Hedge replay;
> `api/calibration.rs` expone calibración isotónica por scope
> (`isotonic` en snapshot + `CalibrationState::calibrate`).
> Fase 4 (sidecar dedicado) queda condicionada a métricas — no aplica hoy.
> Roadmap del oráculo → spec propia: `docs/ORACLE_INTELLIGENCE_SPEC.md` (2026-12-13).
> Origen: pedido del humano — "kit de herramientas algorítmicas donde una misma
> ecuación resuelva problemas en distintas industrias" (software, finanzas,
> videojuegos, mecánica, electricidad).

## 1. Qué es y qué NO es

Un **motor de primitivas matemáticas ejecutables**: funciones puras,
determinísticas y seedables que el swarm invoca como tools para optimizar,
simular y descubrir patrones cruzando verticales.

- **Es**: una librería Rust de cómputo consumida por la capa de predicción
  (:8087) y expuesta al swarm como agente.
- **NO es**: un sidecar nuevo con estado propio, ni una base de conocimiento
  (eso ya existe en `rust-autonomous-sidecar/src/algorithms.rs`, que es solo
  texto para agentes — este motor ES ejecutable).
- **NO es**: un reemplazo de los prediction engines (:8087, `rust-prediction-sidecar`)
  ni del consensus engine — es la capa de primitivas que esos engines consumen.

## 2. Arquitectura propuesta

```text
              ┌──────────────────────────────────────────┐
              │ Consumidor PRIMARIO (siempre vivo):      │
              │ rust-prediction-sidecar (:8087)           │
              │  EnsembleForecaster / PredictorBackend /  │
              │  statistical_backends / calibration /     │
              │  combination_search                      │
              └───────────────────┬──────────────────────┘
                                  │ dependencia de crate
   ┌──────────────────────────────▼───────────────────────┐
   │ rust-math-engine/  (crate nuevo, lib only)            │
   │   primitivas puras f64/f32 + serde_json + rand seeded │
   └───────────────┬────────────────────────┬─────────────┘
                   │ dependencia            │ dependencia
   ┌───────────────▼────────────────┐  ┌─────▼──────────────────────┐
   │ rust-prediction-sidecar (:8087)│  │ rust-autonomous-sidecar    │
   │ backends math_* nuevos para el │  │ (:8084) MathPrimitivesAgent│
   │ ensemble + calibration         │  │ expone math_* vía          │
   │                                │  │ /api/v1/subagents/*        │
   └────────────────────────────────┘  └────────────────────────────┘
```

### Consumidor primario: la capa de predicción/oráculo (:8087)

**Decisión del usuario (2026-12-13)**: el motor no depende de que cada
vertical lo consuma — su consumidor permanente es el predictor/oráculo, que
ya es transversal. En la práctica:

- `rust-math-engine` es **dependencia de `rust-prediction-sidecar`**: las
  primitivas se vuelven `PredictorBackend`s nuevos del `EnsembleForecaster`
  (`bayes`, `least_squares`, `montecarlo_interval`), insumos de
  `calibration.rs` (isotonic/Platt vía regresión logística) y herramienta
  del `CombinationSearcher` para evaluar combinaciones.
- **Consecuencia**: cada predicción que cualquier vertical pida puede mejorar
  sola — sin que la vertical sepa que el motor existe. Es la diferencia entre
  "biblioteca huérfana" y "infraestructura del core predictivo".
- `MathPrimitivesAgent` (:8084) queda como **segunda superficie**: para
  callers que quieren una primitiva suelta sin pasar por el ensemble (ej:
  el IDE simulando un lazo de control PID).

### Por qué crate + subagente (y no sidecar propio)

- Las primitivas son cómputo puro: sin DB, sin red, sin estado. Un sidecar
  propio agregaría un puerto, un pm2 entry y health checks para ganar nada.
- El patrón existente ya soporta ambas superficies: `PredictorBackend` para
  el ensemble (:8087) y `SubagentOrchestrator` + `agent_contracts.rs` + proxy
  Express `/api/v1/subagents/*` para el swarm (:8084).
- Si en el futuro una primitiva necesita GPU/pesado (FFT grande, Monte Carlo
  masivo), se extrae a sidecar sin cambiar los contratos.

### Dependencias del crate

Mínimas y ya presentes en el workspace: `serde`, `serde_json`, `rand`
(seeded — determinismo obligatorio), `thiserror`. **Prohibido** agregar
`nalgebra`/`ndarray`/`argmin` en v1: las primitivas se implementan en `f64`
plano; si una primitiva crece (álgebra lineal densa), se evalúa `ndarray`
(feature-gated como en `rust-shared-modules`).

## 3. Catálogo de primitivas (tools)

Cada tool = una función pura con firma JSON. Convención de I/O:

```jsonc
// Request
{ "task_type": "math_<tool>", "parameters": { ... }, "seed": 42 }
// Result (outputs del contrato)
{ "result": { "value": ..., "iterations": ..., "converged": ... } }
```

| task_type              | Primitiva                          | Inputs clave                                              | Outputs                              | Verticales que la consumen                          |
| ---------------------- | ---------------------------------- | --------------------------------------------------------- | ------------------------------------ | --------------------------------------------------- |
| `math_optimize_gd`     | Descenso de gradiente              | `objective` (ver §3.1), `theta0`, `lr`, `max_iter`, `tol` | `theta`, `loss_history`, `converged` | Logística, pricing-intelligence, energy             |
| `math_bayes`           | Actualización Bayesiana            | `prior`, `likelihood`, `evidence`                         | `posterior`                          | Fraud detection, diagnóstico, predictions           |
| `math_least_squares`   | Regresión / ajuste por mínimos     | `xs`, `ys`, `degree`                                      | `coeffs`, `r2`, `residuals`          | Forecasting cruzado (energía↔finanzas)              |
| `math_npv`             | Valor actual neto                  | `cashflows[]`, `rate`                                     | `npv`, `irr?`                        | Fintech, billing, energy ROI                        |
| `math_kelly`           | Criterio de Kelly                  | `p_win`, `odds`                                           | `fraction`, `half_kelly`, `warnings` | Eco-timing, trading, apuestas responsables          |
| `math_montecarlo`      | Simulación Monte Carlo             | `dist` (normal/uniform/…), `n`, `statistic`, `seed`       | `mean`, `p5`, `p50`, `p95`, `samples`| Riesgo financiero, supply chain, falla de sistemas  |
| `math_integrate`       | Euler / Verlet (cinemática)        | `state0`, `forces`, `dt`, `steps`, `method`               | `trajectory[]`, `energy_drift`       | Games engine, simuladores mecánicos                 |
| `math_vector`          | Producto escalar/vectorial, norma  | `a[]`, `b[]`, `op`                                        | `result`                             | Física 3D, torque, campos, lighting                 |
| `math_fft`             | FFT (Cooley-Tukey, radix-2)        | `signal[]`, `sample_rate`                                 | `frequencies[]`, `magnitudes[]`, `peaks` | Fallas mecánicas, audio, ciclos de mercado, energía |
| `math_pid`             | Paso de controlador PID            | `setpoint`, `measurement`, `state{integral,last_error}`, `Kp/Ki/Kd`, `dt` | `output`, `new_state`         | Control de dispositivos, TV fleet, domótica         |
| `math_kirchhoff`       | Solver de redes (MNA)              | `nodes`, `edges{from,to,impedance}`                       | `voltages[]`, `currents[]`           | Circuitos, flujos de datos/dinero (analogía)        |
| `math_genetic`         | Algoritmos genéticos               | `genes`, `fitness_fn` (param), `pop`, `gens`, `seed`      | `best`, `pareto?`, `history`         | Diseño mecánico, tuning de agentes, studio          |
| `math_bigint`          | Aritmética de precisión arbitraria | `op` (Pow/AddPow/SubPow/CmpPow/ModPow), `base`, `exp`     | `value` (string), `digits`, `comparison?` | Near misses de Fermat, criptografía, potencias gigantes |

### 3.1 `objective` en `math_optimize_gd`

El descenso de gradiente necesita una función objetivo. v1 soporta dos modos:

- `mode: "builtin"` — biblioteca de objetivos predefinidos:
  `quadratic`, `rosenbrock`, `sphere`, `rastrigin` (test/reference).
- `mode: "expression"` — **prohibido en v1** (evaluar expresiones arbitrarias
  = riesgo de inyección/DoS). Si se necesita, va como segunda fase con un
  parser propio whitelist o un sidecar aislado.

Gradientes: analíticos para builtins; numéricos (diferencias finitas) solo
para `rosenbrock`/`rastrigin` en v1 — documentar error de truncamiento.

### 3.2 Determinismo (contrato duro)

- Todo tool estocástico (`montecarlo`, `genetic`, `integrate` con ruido)
  **exige `seed`** y la devuelve en el result para reproducibilidad.
- Mismo input + mismo seed = mismo output, bit a bit. Test de regresión por
  tool con vectors fijos.

## 4. Contrato del subagente

En `rust-autonomous-sidecar/src/agent_contracts.rs` (espejo de `AgentRegistry`):

```rust
Contract {
    name: "MathPrimitivesAgent",
    purpose: "Primitivas matemáticas ejecutables: optimización, simulación, FFT, control. Read-only, determinístico.",
    task_types: &["math_optimize_gd","math_bayes","math_least_squares","math_npv",
                 "math_kelly","math_montecarlo","math_integrate","math_vector",
                 "math_fft","math_pid","math_kirchhoff","math_genetic","math_bigint"],
    inputs: &["parameters", "seed"],
    outputs: &["result"],
    limits: &[
        "max_iter=10_000", "montecarlo.n<=1_000_000",
        "fft.signal.len<=2^20 (radix-2)", "timeout=30s",
        "expression objectives: deshabilitado",
    ],
    write_scope: WriteScope::ReadOnly,
    fallback: Some("responder sin resultado + flag math_engine_unavailable"),
    references: &["docs/MATH_PRIMITIVES_ENGINE_SPEC.md"],
}
```

- **write_scope `read_only`**: no toca filesystem ni servicios → no requiere
  intent de Nervio. Es compute puro.
- **Límites duros** enforced en el crate (no solo en el contrato): caps de
  iteraciones, tamaño de señal, población genética. El contrato declara,
  el código enforcea.

## 5. Mapeo disruptivo (la razón de ser)

La tabla §3 ya insinúa el patrón: **la misma primitiva, distinta industria**.
Ejemplos concretos dentro de ByeBut:

| Primitiva            | Vertical A                        | Vertical B                              | El cruce                              |
| -------------------- | --------------------------------- | --------------------------------------- | ------------------------------------- |
| `math_fft`           | Fallas en motores (manufacturing) | Ciclos de mercado (fintech)             | Frecuencias de falla ≈ frecuencias de mercado → detector anticipado |
| `math_pid`           | Control de heladeras (energy)     | Trading bot (eco-timing)                | Mismo lazo de control, distinto setpoint |
| `math_montecarlo`    | Riesgo crediticio (fintech)       | Disponibilidad de flota TV (tv-fleet)   | Misma cola de distribución, distinto evento |
| `math_kirchhoff`     | Circuito impreso (hardware)       | Flujo de dinero entre wallets           | MNA sobre grafos de impedancia abstracta |
| `math_genetic`       | Diseño de piezas (game-dev)       | Tuning de prompts de agentes (studio)   | Fitness function distinta, mismo motor |
| `math_bigint`        | Near misses de Fermat (educativo)  | Verificación de firmas criptográficas    | Potencias gigantes, módulo, comparación |

**Regla de diseño**: ninguna primitiva puede hardcodear semántica de
vertical. Reciben números, devuelven números. La semántica la pone el caller.

## 6. Fases

| Fase | Alcance                                                        | Verificación                                  |
| ---- | -------------------------------------------------------------- | --------------------------------------------- |
| 0    | ✅ Crate `rust-math-engine` + primitivas core — implementado completo (las 12, no solo 4) | `cargo test -p rust-math-engine` 36/36 |
| 1    | ✅ Primer consumo real: dep en `rust-prediction-sidecar` + `math_trend` (least_squares) y `math_bayes` (GaussianShrink) como backends del ensemble | `cargo check`/`test` sidecar verde (1 fallo preexistente ajeno) |
| 2    | ✅ Resto del catálogo como tools + `MathPrimitivesAgent` en :8084 | 4 tests del agente verdes; contrato + routing + orchestrator wireados |
| 3    | ✅ CombinationSearcher con learner GA (`genetic_ga`, `BYEBUT_SEARCH_GA=1`) + calibration isotónica (PAVA) en `api/calibration.rs` | 15/15 tests search + 7/7 calibration verdes |
| 4    | (Opcional) Sidecar dedicado si latencia/contención lo exige    | Solo si métricas de la fase 3 lo justifican   |

## 7. Criterios de done (por fase)

- [ ] Test numérico por primitiva contra valores de referencia publicados
- [ ] Determinismo: test seed→output idéntico en dos corridas
- [ ] Límites enforceados: input fuera de cap → error tipado, no panic
- [ ] Contrato registrado + test de cobertura de `agent_contracts.rs` verde
- [ ] `docs/STATE.md` actualizado cuando el agente quede wireado
- [ ] `docs/AGENT_CONTRACTS.md` + `docs/SUBAGENT_REGISTRY.md` regenerados

## 8. Riesgos

| Riesgo                                        | Mitigación                                            |
| --------------------------------------------- | ----------------------------------------------------- |
| FFT radix-2 rechaza señales no-potencia-de-2  | Zero-padding documentado + error tipado `InvalidSize` |
| Gradiente numérico diverge en funciones raras | `max_iter` + `tol` + devolver `converged:false`, no NaN silencioso |
| Monte Carlo lento con n grande               | Cap 1M + early exit por error estándar objetivo       |
| Agente se usa como "oráculo" sin entender I/O | `purpose` del contrato + examples en `references`     |
| Scope creep hacia "motor de IA general"       | Prohibido `expression` objectives en v1 (§3.1)        |
