# ORACLE ECOSYSTEM AUDIT ✅ — iteración 2026-10-13

> Auditoría completa del ecosistema oráculo/predictor, verificada contra disco
> (no contra docs). Pedido del usuario: "una iteración sobre lo que tenemos,
> lo que falta, qué se omitió, qué no se nombra" — foco en aceleración,
> innovación, mejora, escalado y viabilidad de todo lo que se realice.
>
> Convención: **oráculo** = fuente de ground truth temporal que resuelve una
> predicción (predict → pending → resolve → `PredictionExecutionRecord`).
> **Predictor** = motor que genera la predicción. **Outcome** = el actual
> medido que alimenta el learning engine.

---

## A. Inventario REAL

### A.1 Oráculos de ground truth (loop predict→resolve medido)

| # | Pieza | Dónde | Loop | Estado |
|---|-------|-------|------|--------|
| 1 | **Oracle Grid externo** — 24 oráculos | `rust-prediction-sidecar/src/api/oracles/` + engine `api/outcome_oracles.rs`. Scheduler `main.rs:315`, endpoints `/api/v1/predictions/oracles/{run,status}` | Automático (scheduler, fail-soft, health-gate) | ✅ vivo |
| 2 | **Business Oracle** | `api/business_oracle.rs` — MRR/ARR/usuarios/conversión + `custom:*`, hardcodeado `DomainType::Monetization`. `/api/v1/business/*` + proxy Express `groundTruth.ts` → `/api/v1/ground-truth/business/*` | Manual (humano reporta actual) | ✅ vivo |
| 3 | **Viability Oracle** (nuevo, esta sesión) | `api/viability_oracle.rs` — cualquier `DomainType`, on-demand | Manual/on-demand | ✅ nuevo |
| 4 | **Dev-outcome stream** | `POST /api/v1/predictions/dev-outcome` — event_type arbitrario → dominio `dev:<event_type>`. Productores: subagents :8084 | Solo outcome (sin pending) | ✅ vivo |
| 5 | **Self-play medido v2** | `api/self_play.rs` — probes http/tcp/git/file cronometrados | Automático | ✅ vivo |
| 6 | **Agent-performance** | `/api/v1/predictions/agent-performance[/record]` — :8084 reporta ejecuciones | Reporte | ✅ vivo |
| 7 | **Timing/Fatigue** | `prediction_modules/{timing,fatigue}.rs` — predict+actualize propio | Propio | ✅ vivo |

**Detalle del Oracle Grid (24 oráculos, `oracle_codes` 1-24):**

- Finanzas/FX: `finance_binance_btc`, `finance_coingecko`, `fx_frankfurter`, `metals_xau` (XAU+XAG), `indices_stooq` (⚠️ upstream caído, fail-soft)
- Clima/geo/desastres: `weather_openmeteo` (9 ciudades), `geo_usgs_quakes`, `disasters_pocketworld` (volcanoes/storms/wildfires), `env_airquality_pm25`
- Espacio: `astro_neows`, `astro_donki_flares`, `space_swpc_kp`
- Energía: `energy_eia_price` (no-op sin `BYEBUT_EIA_API_KEY`), `energy_solar_cf`, `energy_nasa_power`
- Código (DomainType::SoftwareEngineering): `code_npm_downloads`, `code_crates_downloads`, `code_github_repos`, `code_github_commits`, `code_github_activity`, `code_gharchive_pulse`, `code_stackexchange`, `code_hackernews`
- Tech: `tech_endoflife`

### A.2 Motores predictivos (:8087 `prediction_modules/`)

- **`ensemble_forecaster.rs`** — EnsembleForecaster: pesos Hedge por (dominio, método, dim), drift detection, intervalos p50/p80/p95, conformal opt-in (`BYEBUT_CONFORMAL`), evidence score 0-1, `contradictory`, `weights_used`, **calibración isotónica consumida** (`StateCalibrator` wired en `predictions.rs:328` — fase A1 de ORACLE_INTELLIGENCE_SPEC ✅).
- **Backends**: `statistical_backends` (domain_stats, recent_ema, global_stats), `math_backends` (math_trend least-squares, math_bayes shrinkage — primeros consumidores de rust-math-engine), `energy_backend` (multi-dim EnergySystems: lcoe_usd_mwh, capacity_factor, payback_years[_discounted], energy_price_usd_mwh, annual_generation_mwh), `ml_backend` (ridge/kNN, retrain scheduler).
- **Domain predictors**: timing, fatigue, biological (ARIMA), agro_yield, segment (8 verticales), specialized (ParentalControl/ESG/COPPA/GDPRK/Carbon/DeviceAgent).
- **Engines**: `unified_engine` (orquestador comprehensive), `strategic` (pipeline strategic-query con domain packs), `interpretation` (síntesis + autocrítica Ollama), `web_research` (19 providers), `general_knowledge`, `imperial_intelligence`, `market_research`, `prediction_engine` (MVP), `multi_domain`/`neural_learning_types` (tipos).
- **Learning/ops**: `learning_engine` (PredictionExecutionRecord, outcome dims, métricas por dominio), `validation/` (tracking, backtest, ensemble), `calibration` (isotónica + JKL-M + anchor), `combination_search` (MCTS-lite walk-forward), `strategy_registry` + `autopilot` (governance shadow cada 6h), `distill` (scorer para battery RAG), `battery_*` (sense/regulator/act/balance/adaptive-memory/SFT/legitimacy), `state` KV, `messaging` bus, `meta_orchestrator`, `ollama_inference`, `code_archive` (Software Heritage), `factcheck`, `metrology` (certificación de calibración + anclaje L1), `market_data` (tasador UY), `marketplace` (carbon credits), `crypto_health`.

### A.3 Consumers del predictor

- **:8084** — `PredictionsAgent` → `prediction_bridge.rs` → `POST /api/v1/predictions/generate` (bug_probability/performance_risk; fallback RAG). `PlanningAgent` consulta predictor (degrada sin él). Duo orchestrator → `report_duo_feedback`. Subagents → dev-outcome + agent-performance.
- **Express :3002** — `predictions-rust.ts` proxy (público/B2B), `predictionRoutes` + `predictionLearningRoutes` (auth), `groundTruth`→business oracle, `metrology`, `market-data`, `marketplace_carbon`, `factcheck*`, `avatarCode`, `analytics`, `content-generation`, `blockchain_l1`, `generator`.
- **`goal_pipeline.rs`** → `oracle_briefing` consulta **:8092 (LLM)**, NO :8087 — el briefing de goals no pasa por el predictor.
- **Compass** (`server/services/compass/predictions.ts`) — regresión lineal propia; nota explícita *"Futuro: enchufar :8087 — el endpoint ya existe, falta el adapter"* → consumer documentado NO cableado.
- **Landing/IDE** — PredictionsPanel (7 engines), ContinuousLearningPanel, etc. (interno).

### A.4 "Oráculos" de tooling (NO predictivos — desambiguación)

| Nombre | Qué es realmente |
|---|---|
| `OracleScribeAgent` (Toth) | Agente que escribe actas de decisión en `docs/decisions/` — nombre, no oráculo predictivo |
| `scripts/deploy-oracle.mjs` | Oráculo pre-deploy: checks ponderados → GO/CAUTION/NO-GO |
| `scripts/training_oracle.py` | Loop RAG: preguntas de entrenamiento → respuestas → battery canónica |
| `llm:quota` | Reporte de consumo del LLM sidecar |
| `oracle_briefing` (goal_pipeline) | Briefing LLM (:8092) inyectado en goals del swarm |

---

## B. Lo que falta / se omitió / está sin nombre

1. **Viability Oracle — gap central (RESUELTO esta sesión)**: no existía oráculo de viabilidad/decisión para dominios no monetización. Verificado EN VIVO pre-implementación: `ensemble/predict` domain=CivilEngineering devolvía fused con 5 members, `predicted_impact≈3e-22`, `contradictory:true` — número sin semántica y sin outcomes que lo alimenten.
2. **Compass→:8087 sin adapter** — pendiente documentado por los propios autores; queda como follow-up.
3. **Drift documental corregido esta sesión**: ORACLE_INTELLIGENCE_SPEC §0 decía "26 oráculos" y "calibrate() SIN consumer" (falso: A1 implementado, `set_calibrator` en predictions.rs:328); ORACLE_CATALOG decía 21 (hay 24); STATE.md repetía el claim stale.
4. **Dominios sin oráculo**: de ~60 `DomainType`, solo Finance/Energy/Environment/Geography/Astronomy/SoftwareEngineering/Monetization/Dev:* reciben outcomes. Health, Legal, Housing, Relationships, etc. jamás reciben un outcome — el predictor no puede aprender ahí aunque el usuario reporte resultados. Viability Oracle cubre exactamente este hueco.
5. **Sin "oracle/ask" unificado**: la regla oracle-first dice "consultar :8087 antes de decidir" pero no existe endpoint que rutee una pregunta de viabilidad a la mejor fuente (ensemble vs grid-oracle vs viability vs LLM briefing). Cada consumidor improvisa.
6. **Outcome channels fragmentados**: 4 caminos distintos escriben al learning engine (business_oracle, dev-outcome, outcome_oracles, self-play/agent-performance) sin contrato común ni taxonomía de dominios `dev:*`.
7. **Conocimiento reusable no fluye al predictor**: battery_regulator detecta dominios pobres y dispara research; distill scorer filtra qué entra a la battery — pero nada conecta "dominio frío de viabilidad" con "research que lo caliente".
8. **Fases B/C/D de ORACLE_INTELLIGENCE_SPEC pendientes**: régimen (CUSUM), trust_score, multi-horizonte, correlaciones cruzadas, contrafactuales k-NN, member_votes, oráculos UY (BCU/DGI/Agesic), value-of-information.

---

## C. Variantes de diseño evaluadas (viability)

| Variante | Por qué sí / por qué no |
|---|---|
| **V1 — módulo nuevo `viability_oracle.rs`** ✅ elegida | Patrón business_oracle generalizado a cualquier DomainType + `POST /assess` on-demand que corre el ensemble. La viabilidad la dispara una pregunta, no un ciclo → no va en el scheduler del grid. |
| V2 — extender business_oracle con `domain` | Mezcla semántica monetización/viabilidad y hereda la allowlist de métricas equivocada. |
| V3 — dev-outcome | No tiene pending ni predict side; solo outcomes. Insuficiente. |
| V4 — trait `Oracle` del grid | El trait es para fuentes externas automáticas con cadencia; viability es manual/on-demand → no calza. |

---

## D. Coordinación y wiring

- **Quién pregunta**: agentes :8084 (task viability/assess), humano vía proxy Express `/api/v1/viability/*`, agentes con `x-sidecar-key` directo a :8087.
- **Quién reporta outcomes**: humano post-ejecución real; agentes cuando el trabajo medible no es `dev:*`.
- **Aceleración**: cada outcome → `record_execution` → Hedge weights por (dominio,dim) + ML retrain + calibración isotónica + evidence score + combination_search + autopilot (shadow) → las próximas `/assess` salen más calibradas. battery_regulator puede priorizar dominios fríos.
- **Multi-tenant**: `project_id` en cada registro (default `"default"`), mismo patrón que business_oracle.

---

## E. Recomendaciones de fusión / cohesión

- **NO fusionar los 24 del grid**: un oráculo = una fuente = un scalar → atribución limpia por dim en el ensemble. La fragmentación es feature.
- **`energy_solar_cf` + `energy_nasa_power`**: mantener separados — cross-validation deliberada (Open-Meteo vs NASA POWER).
- **`code_*` ×8**: mantener; documentar familia "señal de código".
- **`business_oracle` vs `viability_oracle`**: viability generaliza el patrón (mismo flujo, cualquier dominio). No fusionar archivos ahora: business tiene allowlist de métricas, proxy y semántica monetización propios. Migración futura posible (business → viability con `domain=Monetization`).
- **Tooling "oráculos"**: no comparten loop predict→resolve → solo desambiguación de nombre (sección A.4).
- **Outcome channels**: candidato futuro a un "OutcomeBus"/contrato común — los 4 canales escriben al mismo learning engine por caminos distintos.

---

## F. Cómo usar el Viability Oracle (post-implementación)

```bash
# 1. Preguntar viabilidad (corre el ensemble del dominio y crea el pending)
curl -X POST :8087/api/v1/viability/assess \
  -H "X-Sidecar-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"domain":"CivilEngineering","subject":"losa maciza span 12m zona sísmica 2","horizon_days":90}'

# 2. Cuando la realidad se conoce, reportar el actual (resuelve y aprende)
curl -X POST :8087/api/v1/viability/outcomes \
  -H "X-Sidecar-Key: $KEY" -H "Content-Type: application/json" \
  -d '{"assessment_id":"<id>","metric":"viability_score","value":0.8,"source":"real"}'
# o sin assessment_id: matchea por domain+subject / domain+metric maduros
# force:true resuelve aunque no haya madurado

# 3. Estado
curl :8087/api/v1/viability/status
```

Dominios válidos: cualquier variante de `DomainType` (`CivilEngineering`,
`MaterialsEngineering`, `Architecture`, `MechanicalEngineering`, `Health`,
`Legal`, ... ~60). El `predicted_value` es el número del ensemble
(`predicted_impact`) o uno manual; `metric` nombra la dimensión de outcome
(default `viability_score`) — cada (dominio, metric) aprende por separado.


---

## Auditoría de frescura — 2026-12-13 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-10-13
> - Último commit del archivo: desconocido
> - Commits del repo en la ventana de auditoría: 446
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-13T08-58-12Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-14 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-10-13
> - Último commit del archivo: desconocido
> - Commits del repo en la ventana de auditoría: 422
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-14T00-03-06Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-16 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-10-13
> - Último commit del archivo: 2026-12-14
> - Commits del repo en la ventana de auditoría: 414
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-16T03-04-03Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-17 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-10-13
> - Último commit del archivo: 2026-12-16
> - Commits del repo en la ventana de auditoría: 411
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-17T00-38-13Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-18 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-10-13
> - Último commit del archivo: 2026-12-17
> - Commits del repo en la ventana de auditoría: 396
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-18T00-09-23Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
