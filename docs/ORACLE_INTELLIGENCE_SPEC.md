# ORACLE INTELLIGENCE SPEC — Roadmap del predictor/oráculo

> Estado: **roadmap COMPLETO — fases A-D implementadas y deployadas** (2026-12-13), incluida B3 multi-horizonte y los 5 oráculos UY. Ver tabla "Estado de fases". Consumidor primario: `rust-prediction-sidecar` (:8087) — el "oráculo" del sistema. Filosofía madre: `.agents/rules/oracle-first-design.md`.
> Principio: cada pieza debe ser **medible contra datos reales** y **honesta** — si no hay evidencia suficiente, el oráculo declara incertidumbre en vez de inventar confianza.

## 0. Qué ya existe (verificado contra disco, no asumir)

Antes de agregar nada, esto YA está implementado en `EnsembleForecaster` (`src/prediction_modules/ensemble_forecaster.rs`):

- **Pesos por (dominio, método, dim)** con Hedge online + persistencia + replay al restart.
- **Intervalos por dim** (`intervals` en `FusedPrediction`): p50/p80/p95 de |residuo| histórico, solo si ≥20 residuos (`MIN_INTERVAL_SAMPLES`). NO es conforme formal — es cuantil empírico.
- **Drift detection por dim**: media |error| últimos 20 residuos > 1.5× baseline → `drifted_dims`.
- **`contradictory: true`** si miembros divergen (misma semántica que EnsembleValidator).
- **`weights_used`**: pesos normalizados por dim — explicabilidad parcial ya expuesta.
- **Combination search** con walk-forward + learner GA (opt-in `BYEBUT_SEARCH_GA=1`).
- **Calibración isotónica** (PAVA) en `api/calibration.rs`: `CalibrationState::calibrate(p, domain)` — **consumer YA wireado**: `StateCalibrator` → `EnsembleForecaster::set_calibrator` en `predictions.rs:328`; `confidence_pct` sale calibrada con `confidence_raw_pct` + `calibration_scope` expuestos (fase A1 ✅).
- **29 oráculos de datos** en `src/api/oracles/` (clima, finanzas, energía, geo, espacio, código, índices y cinco series de Uruguay); el registry y su estado se verifican en `GET /api/v1/predictions/oracles/status`. Además: Business Oracle y **Viability Oracle** — ver `docs/ORACLE_ECOSYSTEM_AUDIT_2026-12-13.md`.

Las fases A-D que siguen documentan el diseño original; su estado actual está resumido en la tabla de implementación más abajo. Los endpoints de monitoreo y predicción publicados por Express son `GET /api/v1/predictions/oracles/status`, `POST /api/v1/predictions/ensemble/predict` y las rutas de ensemble/calibración documentadas en `docs/API_CONTRACT.md`. El disparo manual `POST /api/v1/predictions/oracles/run` requiere rol admin, super_admin u owner porque puede consultar proveedores y persistir outcomes.

---

## Fase A — Calibrar lo que ya vota (barato, alto impacto)

### A1. Consumer real de `calibrate()` en el ensemble
Hoy `CalibrationState::calibrate` existe pero nadie lo llama. Wirear: en `EnsembleForecaster::predict`, si hay calibración isotónica disponible para el dominio, ajustar `confidence_pct` (y eventualmente los intervalos) antes de devolver `FusedPrediction`.
- **Toques**: `ensemble_forecaster.rs` (inyectar `Arc<CalibrationState>` o callback), `api/calibration.rs` (exponer getter por dominio si falta), init en `domain_predictors.rs`.
- **Done**: una predicción de dominio con ≥30 pares (p,y) devuelve confidence calibrada ≠ raw; test que verifique dirección del ajuste.
- **Riesgo**: calibration state vive en otro módulo — resolver dependencia sin ciclos (mismo patrón lazy que `math_backends`).

### A2. Conformal prediction formal (split-conformal)
Los intervalos actuales son cuantiles de residuos — no garantizan cobertura. Split-conformal: reservar últimos K residuos como calibration set, cuantile ⌈(n+1)(1−α)⌉/n del score no-conforme → cobertura marginal garantizada.
- **Pieza nueva**: `rust-math-engine/src/conformal.rs` — `conformal_interval(scores_calib, alpha) -> half_width`. Determinístico, testeable contra cobertura empírica en simulación.
- **Toques**: `calibration_for` en ensemble — emitir `intervals_conformal` junto a los actuales (no reemplazar: comparación honesta).
- **Done**: test numérico (cobertura ≥ 1−α en serie simulada) + campo nuevo en `FusedPrediction` opt-in por env `BYEBUT_CONFORMAL=1`.

### A3. Data-quality / evidence score por dominio
Score 0-1 por dominio: n de outcomes frescos, diversidad temporal, último outcome hace cuánto, ratio successes/failures balance. Si score < umbral → `evidence: "low"` en la respuesta (o `confidence_pct` penalizada honestamente).
- **Pieza**: `learning_engine.rs` o módulo nuevo `evidence_score.rs` — función pura sobre los residuos/outcomes ya cargados.
- **Done**: dominio frío devuelve `evidence:"low"` + razón; test con dominio sintético.

---

## Fase B — Estructural (lo que evita predecir con el mundo equivocado)

### B1. Detección de régimen (change-point)
Hoy el drift detecta "empeoró" pero no "cambió de régimen". CUSUM o BOCPD bayesiano sobre la serie de residuos/outcomes por (dominio, dim): si hay changepoint en los últimos N → `regime_change: {detected_at, confidence}` en `FusedPrediction` y **marcar predicciones pre-changepoint como stale**.
- **Pieza**: `rust-math-engine/src/changepoint.rs` — CUSUM (simple, determinístico) primero; BOCPD como v2 si CUSUM muestra valor.
- **Done**: serie sintética con salto artificial → detección en ≤ k puntos post-cambio; sin falsos positivos en serie estable (test).

### B2. Trust score compuesto
Un número `trust_score` 0-1 por predicción combinando: n muestras, freshness, disagreement entre backends (CV de miembros), drift activo, error de calibración reciente (Brier/ECE del dominio).
- **Pieza**: función pura en `ensemble_forecaster.rs` o `trust_score.rs` — todos los inputs ya existen (members, residuals, calibration).
- **Done**: score descompuesto (campos por factor, no caja negra) + test de monotonía (más datos frescos → mayor score, ceteris paribus).

### B3. Multi-horizonte coherente
Predicciones a horizontes distintos (hoy implícito t+1) que no se contradigan: si t+1d dice "sube" y t+1w dice "cae", flag `incoherent_horizons`. Requiere que el contexto acepte `horizon` — verificar si `PredictionContext` ya lo soporta; si no, agregarlo.
- **Done**: dos horizontes coherentes → sin flag; contradictorios → flag + razón.

---

## Fase C — Transversal (el cruce de industrias)

### C1. Correlaciones cruzadas entre dominios
`pearson`/`least_squares` (ya en rust-math-engine) sobre series de outcomes de dominios A y B → "cuando X pasa en energía, Y se mueve en fintech con lag k". Almacenar como `cross_domain_signals` consultables.
- **Pieza**: job batch (no online — correlación necesita historia) + endpoint de consulta. Candidato natural para `combination_search` o un `correlation_miner` en learning engine.
- **Done**: minar outcomes reales → top correlaciones con lag, significancia (p-value aprox) y n — honesto: declarar n chico.
- **UY hook**: cruzar dominios existentes con futuros feeds locales (ver C4).

### C2. Contrafactuales / nearest-neighbor outcomes
Con el outcome loop ya registrado: para una predicción nueva, buscar outcomes históricos con features similares → "se parece más al caso que salió bien". Matching por distancia en feature space normalizado.
- **Pieza**: `contrafactual.rs` — k-NN sobre outcomes persistidos; output: distribución de resultados de los vecinos + distancia media.
- **Done**: dominio con outcomes → respuesta incluye `similar_cases: {n, success_rate, mean_distance}`.

### C3. Explicabilidad del ensemble
Hoy `weights_used` muestra pesos pero no *por qué*. Agregar: votos crudos por backend (miembro → valor predicho + confidence), features que más influyeron (si algún backend las usa), y `evidence` resumido.
- **Pieza**: extender `FusedPrediction` con `member_votes: Vec<{method, value_dims, confidence, weight}>` — datos ya en memoria al fucionar.
- **Done**: respuesta de `/predictions/ensemble/predict` incluye votos desglosados — auditable por KeepHonest.

### C4. Oráculos de datos vivos locales (UY)
Los 26 oráculos son globales. Faltan feeds locales: **BCU** (cotizaciones USD/UYU, IPC), **DGI** (datos abiertos), **Agesic** (indicadores), **datos.gub.uy** (CKAN), **Mercado Pago** (datos de actividad si hay API pública). Patrón existente: un archivo por fuente en `src/api/oracles/` + registro en `mod.rs`.
- **Done por oráculo**: fetch con timeout, parse defensivo, cache con TTL, `freshness` declarado en la respuesta.
- **Prioridad sugerida**: BCU cotización USD/UYU primero (impacta fintech/pricing UY directo).

---

## Fase D — Valor de la información (opcional, último)

### D1. Value-of-information gate
Antes de correr una predicción cara (ensemble completo, LLM backends): estimar si el resultado cambiaría una decisión. Barato: si `evidence:"low"` y ningún consumer pidió explícitamente → devolver `insufficient_evidence` en vez de número con confianza inflada.
- **Done**: predicción en dominio sin datos devuelve status honesto, no un punto falso.

---

## Reglas de la spec

1. **Cada fase es independientemente shipeable** — no esperar a "todo el roadmap".
2. **Nada de números sin evidencia**: si n < umbral, declarar (`low_evidence`, `insufficient_samples`) — la honestidad ES la feature.
3. **rust-math-engine primero**: conformal, changepoint, k-NN, correlación → primitivas nuevas en el crate con tests numéricos, no lógica ad-hoc en el sidecar.
4. **Env vars nuevas** van a `.env.example` el mismo commit (wiring-gate).
5. **Oracle-first en la propia spec**: antes de implementar cada fase, consultar al predictor (:8087) si hay datos del dominio que justifiquen el diseño — la regla aplica a este roadmap también.

## Estado de fases

| Fase | Estado | Notas |
|------|--------|-------|
| A1 calibrate() consumer | ✅ implementada | `StateCalibrator` bridge en `api/calibration.rs` + `ConfidenceCalibrator` trait en forecaster; wiring en `PredictionState::build`. `confidence_pct` sale calibrada (isotónica, scope domain→global) con `confidence_raw_pct` + `calibration_scope` expuestos. |
| A2 conformal | ✅ implementada | `rust-math-engine/src/conformal.rs` (`conformal_halfwidth` + `empirical_coverage`, 5 tests). Ensemble emite `conformal_intervals` por dim — opt-in `BYEBUT_CONFORMAL=1`, `BYEBUT_CONFORMAL_ALPHA` (0.10), `BYEBUT_CONFORMAL_TAIL` (200). |
| A3 evidence score | ✅ implementada | `evidence` en `FusedPrediction`: score 0-1 descompuesto (volumen residuos 0.5, consenso 0.2, estabilidad 0.2, intervalos 0.1) + level high/medium/low. Limitación declarada: sin freshness temporal (residuos sin timestamp). |
| B1 régimen | ✅ implementada | `rust-math-engine/src/changepoint.rs` (CUSUM two-sided, 5 tests). Ensemble emite `regime_changes[]` por dim — solo changepoints recientes (≤50 residuos) con direction up/down + score. |
| B2 trust_score | ✅ implementada | `trust_score` en `FusedPrediction`: evidence.score −0.15 contradictory −min(0.20, drift+regime) +0.05 calibrada, clamp [0,1]. |
| B3 multi-horizonte | ✅ implementada | `horizons:[days]` en `POST /ensemble/predict` → una corrida por horizonte con `features["horizon_days"]` inyectado (feature real: viability/business oracles ya la graban) + `multi_horizon.results[]` slim + `coherence` por dim: triple incoherente si max/min>3, dims extra firmadas si cambia signo. Live: [1,7,30] sobre Technology → 3 resultados coherentes (backends no modelan horizonte aún — honesto). |
| C1 correlaciones | ✅ implementada | `prediction_modules/correlation_miner.rs` — series diarias por dominio (media del outcome real), Pearson con lag −90..90d vía `rust_math_engine::stats::pearson`, p-value approx (normal sobre t), `min_pairs` default 10. Endpoint `GET /api/v1/predictions/correlations?dim=&max_lag=&min_pairs=&top=`. Live: 309k records → Environment↔Finance r=0.74 lag −13d (n=12, p≈0.0005). |
| C2 contrafactuales | ✅ implementada | `prediction_modules/contrafactual.rs` — k-NN euclídeo z-normalizado sobre `features` del record (normalización por población del dominio, features constantes no discriminan, missing≠0). Endpoint `POST /api/v1/predictions/contrafactual` {domain,dim,features,k} → success_rate/mean_distance/low_evidence o `insufficient_evidence` honesto. Live: Technology sin features compartidas → insufficient_evidence (correcto). |
| C3 explicabilidad | ✅ implementada | `member_votes` en `FusedPrediction`: por método → `predictions` crudas por dim + `weights` normalizados usados + `confidence` propia. Live verificado: global_stats votó impact=76735 con weight 0.0 (excluido por override — ahora visible). 2 tests nuevos. |
| C4 oráculos UY | ✅ implementada (5 oráculos) | Todos vía datosuruguay.com (espejo JSON declarado de BCU/INE — el BCU directo solo SOAP): `uy_bcu_fx` (25, USD/EUR/BRL→UYU), `uy_ine_inflation` (26, IPC), `uy_ine_labor` (27, desempleo/empleo/activity), `uy_bcu_tpm` (28), `uy_bcu_gdp` (29, nominal — annual_12m puede ser negativo, pct_return no aplica). `uy_indicators.rs` con helper genérico `fetch_latest_series`. Env `BYEBUT_ORACLE_UY*` en `.env.example`. **8 pendings creados en el primer ciclo live**. N/A honesto documentado: DGI/Agesic/datos.gub.uy/MercadoPago no exponen series machine-readable con este patrón. |
| D1 value-of-info | ✅ implementada | VOI gate en `POST /ensemble/predict` (default ON, `BYEBUT_VOI_GATE=0` apaga): pre-fusión `domain_evidence_samples() < BYEBUT_VOI_MIN_SAMPLES` (20) → `insufficient_evidence` sin correr backends; post-fusión `evidence.level=="low"` → mismo status con `fused` incluido (transparencia). Escape explícito: `allow_low_evidence:true` en el body. Live: dominios meta (QaVisual/Valuation/Strategy/Docs) → insufficient_evidence; Technology → ok. |
