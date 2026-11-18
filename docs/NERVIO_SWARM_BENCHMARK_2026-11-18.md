# Benchmark Nervio ↔ Enjambre — 2026-11-18T18:20:04-0300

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
| 1   | ContextAgent       | context      | 200  | 6.587  | 1527    | True    |
| 2   | RepoInspectorAgent | repo_inspect | 200  | 4.678  | 1       | True    |
| 3   | PlanningAgent      | plan         | 200  | 7.323  | 3195    | True    |
| 4   | DebtTrackerAgent   | debt_scan    | 200  | 4.181  | 0       | True    |

## Métricas

- Tasks ejecutadas: **4** | exitosas: **4** (100%)
- Wall time total: **22.77s** | exec_ms promedio: **1574.3ms**
- Eventos Nervio (delta): **5** → {'agent:execute': 4, 'write_intent': 1}
- Eventos `agent:execute` recibidos: **4**
- Decisiones médula (delta): **5** → {'parallelize': 4, 'admit': 1}
- Rechazos de la médula: **0**
- Gate probe (`write_intent` docs/): decisión `admit`

## Notas

- `agent:execute` llega fire-and-forget: puede haber lag entre el
  response HTTP y la aparición del evento en events.jsonl.
- `rejects` incluye rejects legítimos (células sin ownership, cells
  desconocidas) — leer `decisions.jsonl` para detalle.
