> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Strategic Query Pipeline v2 — 2026-11-18

> Reemplaza el `match` de templates hardcodeados de
> `POST /api/v1/predictions/strategic-query` por un pipeline de evidencia
> real con presupuesto de tiempo duro y confianza explicada.

## Arquitectura

`rust-prediction-sidecar/src/prediction_modules/strategic.rs` (`analyze()`):

1. **Domain packs curados** — 16 packs del ecosistema ByeBut: ip_patent,
   factcheck, bicc, prediction_engine, autonomous_swarm, identity_wallet,
   blockchain, esg_sustainability, media_generation, marketplace, udlp,
   byebut_chain_l1, repair_governance, studio, device_agent y
   pricing_packaging + general. Detección por scoring de keywords;
   `domain` explícito en el request tiene prioridad.
2. **Investigación web real** — `WebResearchClient` (10 APIs públicas) en
   paralelo con el snapshot del repo (`tokio::join!`). Solo `quick` lo salta.
3. **Snapshot medido del repo** — `repo_context::snapshot()` (cache 10min).
   Timeout duro de 45s (v2.3): si el scan en frío excede, la task sigue en
   background y cachea igual para la próxima query; la respuesta declara
   `degraded:["repo_context_timeout"]` y `repo_context_used=false`.
   En `quick` no se espera: se precalienta en background (skip por
   diseño, no cuenta como degradación).
4. **Conocimiento interno canónico** — `.agents/training/canonical` por
   keyword overlap.
5. **Filtrado de relevancia** (v2.1) — cada `data_point` de las APIs de
   research debe compartir un término con la query o las keywords del pack;
   fuentes sin puntos ni match en el nombre se descartan. Si el filtro
   vaciaría toda la evidencia, se conserva la original (nunca cero
   evidencia por sobre-filtrado). El conteo se expone en
   `pipeline.sources_filtered`.
6. **Rescate semántico** (v2.2) — los puntos descartados por keywords se
   re-evalúan con embeddings (`ollama_embed`, modelo `BYEBUT_EMBED_MODEL`,
   default `nomic-embed-text`); coseno ≥0.42 los reincorpora. Timeout 10s,
   máx 32 candidatos; si Ollama no responde se conserva el filtro léxico.
7. **Caché de research** (v2.2) — resultados de `WebResearchClient`
   cacheados por query normalizada, TTL 10min, máx 64 entradas con
   evicción de la más vieja. Queries repetidas ~2× más rápidas.
8. **Síntesis determinista** — siempre disponible, sin LLM.
9. **Deep asíncrono** — `background:true` + `analysis_depth:"deep"`
   responde 202 con `job_id` en <1s; el análisis corre en background y el
   resultado (misma `StrategicQueryResponse`) se consulta en
   `GET /api/v1/predictions/strategic-query/{job_id}`. Jobs en memoria,
   máx 32 con evicción del más viejo.
10. **LLM solo en `deep`** — `interpret_opts` (síntesis + autocrítica) con
    deadline global de **240s** para todo el pipeline. Si el modelo
    principal (`BYEBUT_OLLAMA_MODEL`, default byebut-mistral) no llega en su
    mitad de presupuesto, UN retry con modelo rápido
    (`BYEBUT_STRATEGIC_FAST_MODEL`, default `qwen2.5:1.5b-instruct`) de
    pasada única. Si nada responde → `degraded` honesto, nunca bloqueo.

## Confianza explicada (no constante)

`pipeline.confidence_basis` expone la fórmula:

```
confidence = prior(pack × match_score)
           + evidence_bonus (fuentes con datos /10, cap 0.15)
           + internal_bonus (0.05 si hay contexto canónico)
           + llm_adjustment (coherencia autocrítica: ±0.05/0.02)
           + calibration (accuracy histórica del dominio ×0.1)
           - degradation_penalty (0.05 por componente caído)
clamp [0.2, 0.95]
```

## Campos nuevos en la respuesta (`pipeline`, serde-default, no rompe clientes)

`mode` (evidence|llm|degraded), `pipeline_version`, `latency_ms`,
`degraded[]`, `sources[]` (nombre/url/data_points/validated),
`evidence_digest`, `internal_context_used`, `domain_match_score`,
`confidence_basis`.

## Aprendizaje

Cada query se registra en
`.agents/training/canonical/self_generated/strategic_learnings.jsonl`
(domain `prediction:strategic`) y en el `PredictionTrackingSystem`
(`prediction_engine:strategic`) para calibración futura vía feedback.

## Evaluación

`scripts/eval_strategic.py` — 9 casos (6 dominios + unknown + 2 packs
nuevos en quick), mide especificidad anti-boilerplate, evidencia,
dominio, presupuesto de latencia y escribe
`reports/eval_strategic_latest.json`.
`python scripts/eval_strategic.py --deep` agrega caso deep (~200s).

## Resultados verificados (2026-11-18)

- `cargo test -p rust-prediction-sidecar --lib`: 144/144 (incl. fix de
  aislamiento del test `test_agent_performance_loop` — agent_perf.jsonl
  persistía samples entre corridas).
- Eval harness (v2.3): **9/9 OK, score 1.00, 9/9 dentro de presupuesto** —
  reproducible tras acotar snapshot (45s) y rescate semántico (10s/32).
  Latencias standard 9.8–26.7s, quick ~3s. Corrida previa inestable
  (ESG 75–80s, HTTP 408 en query genérica) quedó resuelta: el scan frío
  del repo era el cuello de botella serial.
- Deep en vivo: HTTP 200 en ~198–227s (antes: >280s sin respuesta),
  `mode=llm` vía fallback `qwen2.5:1.5b-instruct` con
  `degraded:["llm_fallback_model"]` declarado honestamente.

## Caveats honestos

- La confianza es **calibrada por fórmula, no probabilidad estadística
  verificada** — el término "verified probability" no aplica todavía;
  la calibración mejora con feedback real acumulado.
- En CPU local, `byebut-mistral` (2 pasadas) no entra en presupuesto; el
  fallback 1.5b produce síntesis más ruidosa (declarado vía
  `llm_fallback_model`). Para calidad LLM plena hace falta GPU o modelo
  más rápido (`BYEBUT_STRATEGIC_FAST_MODEL`).
- Los domain packs son conocimiento curado del repo — sesgan hacia el
  ecosistema ByeBut por diseño; dominios externos caen en `general` con
  confianza penalizada.
- `quick` no hace research web (por diseño): confianza más baja.
