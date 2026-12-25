> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Benchmark Nervio ↔ Enjambre — 2026-11-18T19:48:59-0300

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
| 1   | ContextAgent       | context      | 200  | 8.923  | 2181    | True    |
| 2   | RepoInspectorAgent | repo_inspect | 200  | 5.168  | 22      | True    |
| 3   | PlanningAgent      | plan         | 200  | 53.689 | 49007   | True    |
| 4   | DebtTrackerAgent   | debt_scan    | 200  | 4.18   | 0       | True    |

## Métricas

- Tasks ejecutadas: **4** | exitosas: **4** (100%)
- Wall time total: **71.961s** | exec_ms promedio: **17070.0ms**
- Eventos Nervio (delta): **9** → {'agent:execute': 7, 'write_intent': 1, 'implement': 1}
- Eventos `agent:execute` recibidos: **7**
- Decisiones médula (delta): **10** → {'parallelize': 8, 'admit': 2}
- Rechazos de la médula: **0**
- Gate probe (`write_intent` docs/): decisión `admit`

## Notas

- `agent:execute` llega fire-and-forget: puede haber lag entre el
  response HTTP y la aparición del evento en events.jsonl.
- `rejects` incluye rejects legítimos (células sin ownership, cells
  desconocidas) — leer `decisions.jsonl` para detalle.
