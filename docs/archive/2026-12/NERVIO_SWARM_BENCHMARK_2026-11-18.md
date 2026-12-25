> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Benchmark Nervio ↔ Enjambre — 2026-11-18T21:07:10-0300

Generado por `scripts/benchmark_nervio_pipeline.py`. Todas las cifras
provienen de responses HTTP reales y de `.nervio/*.jsonl` — nada estimado.

## Salud

| servicio        | http |
| --------------- | ---- |
| monolith:8080   | 200  |
| autonomous:8084 | 200  |

## Ejecución del enjambre

| #   | agente             | task_type    | http | wall_s | exec_ms | success |
| --- | ------------------ | ------------ | ---- | ------ | ------- | ------- |
| 1   | ContextAgent       | context      | 200  | 13.492 | 1413    | True    |
| 2   | RepoInspectorAgent | repo_inspect | 200  | 4.787  | 21      | True    |
| 3   | PlanningAgent      | plan         | 200  | 29.412 | 24857   | True    |
| 4   | DebtTrackerAgent   | debt_scan    | 200  | 4.654  | 0       | True    |

## Métricas

- Tasks ejecutadas: **4** | exitosas: **4** (100%)
- Wall time total: **52.345s** | exec_ms promedio: **8763.7ms**
- Eventos Nervio (delta): **6** → {'agent:execute': 4, 'write_intent': 1, 'implement': 1}
- Eventos `agent:execute` recibidos: **4**
- Decisiones médula (delta): **7** → {'parallelize': 5, 'admit': 2}
- Rechazos de la médula: **0**
- Gate probe (`write_intent` docs/): decisión `admit`

## Métricas agregadas (disco, /api/swarm/nervio/metrics)

- Eventos totales: **154** | decisiones: **158**
- Reject rate médula: **0.0949367088607595**
- Swarm success rate (`agent:execute`): **0.6941176470588235**
- Rework (intents repetidos misma célula+paths): **8**
- Gate implement coverage: **0.17857142857142858**

## Notas

- `agent:execute` llega fire-and-forget: puede haber lag entre el
  response HTTP y la aparición del evento en events.jsonl.
- `rejects` incluye rejects legítimos (células sin ownership, cells
  desconocidas) — leer `decisions.jsonl` para detalle.
