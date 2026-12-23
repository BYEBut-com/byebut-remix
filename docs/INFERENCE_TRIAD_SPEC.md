# Inference Triad — razonamiento tipado para ByeBut

**Estado**: spec · **Fecha**: 2026-12-21
**Origen**: texto del usuario sobre los 3 tipos de inferencia (deductiva, inductiva, abductiva) → "dame lo mejor de esto, pasalo por el oráculo y el swarm". La consulta live de esta sesión ES la evidencia fundacional del spec.

## 1. La tesis

Los 3 tipos de inferencia no son un catálogo filosófico: son **3 semánticas de verdad distintas**, cada una con su modo de fallo y su mecanismo de corrección. ByeBut ya tiene maquinaria para las tres, pero **desconectadas y sin tipado** — el sistema no declara qué tipo de verdad necesita cada tarea, así que rutea por agente/especialidad y no por semántica de confianza.

| | Deductiva | Inductiva | Abductiva |
|---|---|---|---|
| Pregunta | ¿Es cierto por reglas? | ¿Qué tan probable? | ¿Por qué pasó esto? |
| Semántica | certeza (premisas verdaderas → conclusión segura) | probabilidad calibrada | explicación más plausible |
| Modo de fallo | premisa falsa o stale | la distribución cambia | plausibilidad ≠ verdad |
| Corrección | verificar fuente + freshness | outcomes + recalibrar | falsifier + verificación adversarial |
| Confianza | ~binaria | `confidence` calibrada contra outcomes | ranking + `falsifier` obligatorio |

## 2. Maquinaria existente (verificado en disco 2026-12-21)

| Pata | Pieza | Dónde |
|---|---|---|
| Deductiva | Rule Engine, `policy_validator.rs`, `compliance.rs`, `staging_validator.rs` | `rust-sidecar-core/src/` |
| Deductiva | norms→checks (ISO→checks), evidence packs hasheados | `server/routes/ipTrust.ts`, `square/`, `compass/` |
| Inductiva | Prediction sidecar: domain predictors + ensemble + calibration | `rust-prediction-sidecar` :8087 |
| Inductiva | `env_beliefs` + `external_signal_snapshots` (pipeline live) | `server/services/envSignals.ts`, `/api/v1/env-signals/*` |
| Inductiva | `actor_beliefs` (spec Mind Model, Fase 1 pendiente) | `docs/MIND_MODEL.md` |
| Abductiva | Duo engine (proposer↔verifier, veredicto determinista) | `rust-autonomous-sidecar/src/subagents/duo/`, `docs/DUO_ENGINE.md` |
| Abductiva | IP Trust auto-triage (3 lentes paralelos) | `server/services/ipTrustTriage.ts` |
| Abductiva | Fact-checker + research multi-fuente :8087 | `docs/FACTCHECK_API.md`, `docs/RESEARCH_API.md` |

## 3. Evidencia live de la consulta (2026-12-21 ~23:16 UTC)

La consulta pedida por el usuario se ejecutó y produjo datos reales:

- **Oráculo :8087** (`/api/v1/business/oracle/status`, dominio Monetization): 62 predicciones ejecutadas, `prediction_accuracy_pct=26.5`, `confidence_calibration=-0.17` (negativa = peor que azar en ranking), `impact_estimate_accuracy_pct=9.6`. 24 predicciones pendientes (wedge ARR a confidence 35–45%). → **La pata inductiva existe pero no es confiable: le falta el outcome loop.**
- **Swarm :8084** (`POST /api/v1/autonomous/execute`, task_type `analysis`): routéo a `CodeAnalysisAgent`, que ignoró el goal de diseño y devolvió análisis estático genérico de `./src` (190 archivos). → **El swarm ejecuta especialidades, no razona sobre diseño.**
- **Dúo `analysis-duo`** (`POST /api/v1/subagents/duo`, `duo_analysis`): `final_verdict=revise_exhausted` — el proposer repitió análisis estático, los verifiers no produjeron señal positiva y el engine rechazó aprobar sin evidencia (fail-honest correcto). → **No existe maquinaria para "responder una pregunta de diseño con razonamiento"; solo ejecución + verificación.**

Conclusión de la evidencia: el hueco no es de agentes sino de **tipado de inferencia** — nadie clasifica qué tipo de verdad necesita una tarea antes de rutearla.

## 4. La pieza que falta: Inference Router

Antes de ejecutar cualquier tarea de razonamiento (submit al swarm, decisión de diseño, endpoint de producto), clasificarla:

```
pregunta/tarea → classify(inference_type)
  deductiva  → regla/compliance/check (barato, determinista, sin LLM)
  inductiva  → predictor del dominio (confidence calibrada, exige outcome plan)
  abductiva  → duo o triage multi-lente (caro — solo si el costo del error lo justifica)
```

Regla de escalación (selection-pressure aplicada a razonamiento): **no quemar el dúo en preguntas que una regla o un predictor responden**. El tipo de inferencia también define qué evidencia mínima exige el resultado:

- deductiva → premisas citadas + freshness de cada premisa
- inductiva → confidence + `resolve_after` + plan de outcome
- abductiva → ≥2 hipótesis rankeadas + falsifier por hipótesis

## 5. Extensión: `inference_type` en beliefs (Mind Model)

`actor_beliefs` y `env_beliefs` (`docs/MIND_MODEL.md` §4) ganan un campo:

```sql
inference_type text check (inference_type in ('deductive','inductive','abductive'))
```

- `env_belief` "MP UY cobra X%" → `deductive` (fuente T1, confidence ~1, freshness dura)
- `actor_belief` "usuarios prefieren dashboards oscuros" → `inductive` (confidence por outcomes, recalibrable)
- `env_belief` "el churn subió por la landing nueva" → `abductive` (falsifier: "si churn no baja al revertir, refutada")

Esto unifica Mind Model + three-lenses + oracle-first en un solo marco: toda creencia declara no solo su falsador sino **cómo se obtuvo**.

## 6. Fases

- **Fase 0 (este spec)**: taxonomía + mapping a maquinaria + evidencia live. ✅ 2026-12-21
- **Fase 1 — Tipado de beliefs**: `inference_type` en `actor_beliefs`/`env_beliefs`; declarar tipo al crear beliefs en `envSignals.ts`. Barato, sin endpoints nuevos.
- **Fase 2 — Clasificador**: `POST /api/v1/inference/classify` (Express) que etiqueta texto/tarea y devuelve maquinaria sugerida + evidencia mínima exigida. LLM sidecar :8092 para la clasificación, reglas para los casos obvios.
- **Fase 3 — Calibración por tipo**: deductiva no se calibra; inductiva SÍ (el oracle reporta calibration -0.17 → prioridad real, ver cacería de calibración); abductiva trackea falsifiers cumplidos/incumplidos.
- **Fase 4 — Router en swarm**: `task_type` inferido → par de dúo o agente, con `BYEBUT_DUO_AUTO` solo para abductivas de alto costo-de-error.

## 7. Límites (heredados de MIND_MODEL §6 + three-lenses)

- El router **sugiere**, no fuerza: una tarea puede overridear el tipo declarado por el humano.
- Nada de esto presenta una inferencia abductiva como certeza — siempre "hipótesis rankeada, confidence X%, falsifier: Y".
- La calibración inductiva se mide contra outcomes reales (`/api/v1/business/outcomes`), nunca contra intuición.

## 8. Relación con otras specs

- `docs/MIND_MODEL.md` — el loop hipótesis→predicción→evidencia→creencia es el substrato; la tríada tipa cada creencia.
- `.agents/rules/oracle-first-design.md` — el oráculo es en sí mismo una regla deductiva de workflow; la Fase 3 es su cura.
- `docs/DUO_ENGINE.md` — el dúo es el ejecutor natural de la pata abductiva.
- `docs/KEEP_HONEST.md` — las 3 lentes se aplican por tipo: freshness (deductiva), calibration (inductiva), falsifier (abductiva).
