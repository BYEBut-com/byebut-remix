# PLAN — Oráculo + Predictor :8087 → capacidades desbloqueables de la batería RAG

> Creado: 2026-12-30 (hora UY) · Sesión Devin · Estado: 📋 PLAN (nada ejecutado todavía)
> Consulta oráculo-first (`.agents/rules/oracle-first-design.md`): evidencia LIVE de :8087,
> no de docs. Plan validado con Atenea (PlanningAgent, plan_id `59422a44-6e0e-4ddf-a2ca-a20586b42bc5`,
> risk=45/100, confidence=0.62 — su descomposición salió genérica; la priorización real es la de abajo,
> basada en datos vivos).

## 1. Foto viva del oráculo/predictor (evidencia 2026-12-30 ~20:15 UTC)

### Batería canónica (`.agents/training/canonical/`)

| Métrica | Valor |
|---|---|
| Records totales | 119.279 (47.568 en últimas 24h) |
| legit_ratio | 0.87 (73.266 measured · 25.352 verified · 16.446 synthetic · 4.215 self_reported) |
| Dominios | 484 |
| SFT records | 118.826 |
| fine_tune_eligible | 98.652 |
| verified_ratio (quality) | 0.508 · tiers: verified 83.904 / other 30.897 / agent_reported 3.970 / **llm_distilled 108** |
| Dominios más débiles (battery_sense) | `vertical:norms`(3) · `style:byebut`(4) · `vertical:carbon`(5) · `vertical:schools`(6) · `vertical:casino`(10) |

### Self-play y destilación

- Self-play v2 activo: ciclo cada 180s, ~57-61 probes/ciclo, 20.627 timing samples. OJO: domina la
  batería (`selfplay:timing` 84.790 records, `selfplay:correctness` 11.227) vs `non_selfplay` 15.193 —
  riesgo de desbalance de distribución para fine-tuning.
- Distill scorer: 92 dominios trackeados, exactitud media global 0.755 (8.996 samples de feedback).
- `POST /api/v1/predictions/distill/score` ya existe como gate opcional (decide distill/review/skip).

### Outcome oracles (bucle predicción→realidad, interval 300s)

**33 oráculos enabled**: finanzas (binance_btc/breadth/funding, coingecko, fx_frankfurter, indices_stooq,
metals_xau), clima/desastres (openmeteo, pocketworld, airquality_pm25), geo (usgs_quakes), espacio
(neows, swpc_kp, donki_flares), energía (eia_price, solar_cf, nasa_power), código
(npm_downloads, crates_downloads, github_repos/commits/activity, gharchive_pulse, stackexchange,
hackernews), tech (endoflife), y **UY** (bcu_fx, ine_inflation, ine_labor, bcu_tpm, bcu_gdp).

### Oráculo de negocio / viabilidad

- Business oracle (Monetization): accuracy ~39.9%, calibration `insufficient_real_outcomes`
  (métricas mezcladas con probes self_play — deuda conocida, ver `calibration.note`).
- Viability oracle: pending outcomes — Monetization 1 · SoftwareEngineering 10 · Strategy 1.
  **Backlog de outcomes sin reportar = el loop no cierra solo.**
- Strategies: 660 registradas, 127 promovidas (machine promotion vía autopilot con gates).
- Unknown-unknowns detector activo (detecta errores `time_hours` en dominio Technology).

### Adaptive memory — DESBLOQUEABLE

`/api/v1/battery/adaptive-memory`: `mode:"shadow"`, `records_total:0`, `hits:0`, `built_at:null`,
`index:null`, vector_db sqlite en `.agents/data/adaptive_memory_vectors.sqlite`.
**Construido pero nunca poblado ni activado** — es la capacidad de recuperación semántica
sobre la batería que hoy solo se usa por matching de query.

### Providers LLM (battery_sense 24h)

Gemini 345 req (19.4% de cuota diaria, cache hit 70%), Groq 67 req (4.9%), embed 68 req.
Headroom de cuota alto → hay margen para más destilación LLM.

## 2. Capacidades desbloqueables (ordenadas por leverage)

| # | Capacidad | Estado hoy | Qué desbloquea | Esfuerzo |
|---|---|---|---|---|
| U1 | **Adaptive memory** (búsqueda semántica sobre battery) | shadow, 0 records | RAG contextual real para agentes; hoy `canonical_rag` matchea por dominio/query | bajo-medio: correr build del índice + promover shadow→active con evaluación |
| U2 | **Outcome loop manual→automático** | 12 predictions pending en viability | Accuracy real del business oracle (hoy 39.9% mezclado) → decisiones de producto con datos | medio: scheduler que reporte outcomes de decisiones registradas |
| U3 | **Destilación de dominios débiles** | 5 dominios <10 records | Cobertura vertical (norms, byebut-style, carbon, schools, casino) | bajo: sesiones de destilación dirigidas (esta misma) |
| U4 | **Desbalance selfplay** | 96k/119k records son selfplay | Battery sana para fine-tune: exportar SFT filtrado (`/battery/export/sft` ya existe) | bajo: filtro por `non_selfplay` o tier verified |
| U5 | **Distill gate automático** | `/distill/score` existe, uso manual | Calidad de la battery sin intervención: score→auto-aceptar ≥umbral | bajo: hook en distill.mjs o cron |
| U6 | **Oráculos UY → producto** | 5 oráculos uy_* recibiendo datos, sin consumidor de producto identificado | Dashboards UY (inflación BCU/INE, tipo de cambio, PIB, TPM) para verticales locales | medio: wiring a un vertical (negocios/finanzas UY) |
| U7 | **FactCheck API como producto** | endpoints completos + billing keys | Monetización directa: fact-checking como servicio (claims ledger ya lo usa interno) | medio-alto: ya hay billing/plans — falta superficie pública |
| U8 | **Simulations/duo-scenarios** | `/api/v1/simulations/*` + selfplay | Validación de estrategias antes de promover (ya existe `strategies/validate`) | bajo: usar en pipeline de mejoras |
| U9 | **llm_distilled tier casi vacío** | 108 records vs 83.9k verified | La batería crece por destilación de sesiones, no por auto-report — incentivar el hábito (esta sesión lo hace) | continuo |
| U10 | **Curriculum/gap-analysis endpoints** | responden vacío (GET) — probablemente POST o sin datos | Gap-analysis de la battery para dirigir qué destilar | bajo: probar métodos correctos |

## 3. Plan de acción propuesto (priorizado)

**Sprint A — destrabar capacidad ya construida (esta semana)**
1. U1 Adaptive memory: investigar por qué `records_total:0` (¿falta correr build? ¿flag?),
   populado mínimo viable y evaluación shadow→active. *Candidato a misión swarm.*
2. U5 Distill gate: cablear `distill/score` en `distill.mjs` (hoy opcional, nadie lo llama
   obligatorio) — una tarde.
3. U2 Outcome loop: listar los 12 pending de viability y reportar outcomes históricos
   para destrabar calibration del business oracle.

**Sprint B — explotar lo que ya fluye**
4. U4 Export SFT filtrado (non-selfplay + verified) → dataset sano para fine-tune.
5. U3 Destilación dirigida a los 5 dominios débiles (sesiones cortas, este formato).
6. U8 Usar `strategies/validate` + duo-scenarios antes de promover mejoras del ImprovementDiscovery.

**Sprint C — producto (decisión del humano)**
7. U6 Oráculos UY → vertical de datos Uruguay (mercado local, diferencial real).
8. U7 FactCheck API pública (tiene billing, wallets, keys — es el candidato más "cercano").

## 4. Automatizaciones candidatas (lo que "se puede aprovechar y automatizar")

- `knowledge-harvest` y `canonical-sync` ya son schedulers pm2 — verificar que estén
  destilando los dominios débiles (U3) y no solo rotando.
- Cron `prediction-calibration` existe → extender a auto-report de outcomes (U2).
- `debate-dispatch`/`debate-gen` + duo engine → usar para validar specs antes de Da Vinci.
- Distill score gate en el hook de sesión (session-proof ya verifica writes; agregar
  "records destilados" como señal de cierre cuando la sesión produjo conocimiento).

## 5. Lo que NO conviene (honestidad de datos)

- No promover adaptive_memory a active sin evaluación: shadow existe justamente para medir.
- No fine-tunear sobre la battery cruda: 80% selfplay synthetic contamina el dataset.
- Business oracle accuracy 39.9% con calibration "insufficient_real_outcomes": cualquier
  decisión de producto basada en él hoy es ruido — primero cerrar el outcome loop.
- `vertical:*` débiles probablemente reflejan que nadie escribe para esos dominios —
  destilar a ciegas sin contenido real sería fabricar registros (prohibido por la
  política NO ESPECULACIÓN de Némesis).
