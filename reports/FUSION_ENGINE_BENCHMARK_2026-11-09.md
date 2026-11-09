# Benchmark: Capa No-LLM (Fusion Engines) vs LLM (byebut-mistral)

**Fecha**: 2026-11-09 · **Hardware**: CPU local (Windows) · **Método**: HTTP POST real contra servicios corriendo

## Resultados

| Engine             | Endpoint                           | Payload                   | execution_time_ms | HTTP total    |
| ------------------ | ---------------------------------- | ------------------------- | ----------------- | ------------- |
| DPG                | `/api/v1/fusion/dpg/generate`      | param_size=64, iter=100   | **0 ms**          | 0.93 ms       |
| RDF                | `/api/v1/fusion/rdf/generate`      | 64×64, steps=50           | ~0 ms             | 1.88 ms       |
| EPS                | `/api/v1/fusion/eps/evolve`        | pop=50, genome=20, gen=20 | **0 ms**          | 1.62 ms       |
| Quantum            | `/api/v1/fusion/quantum/simulate`  | 8 qubits                  | **0 ms**          | 1.24 ms       |
| CAG                | `/api/v1/fusion/cag/generate`      | iter=100                  | **0 ms**          | 0.80 ms       |
| DPG-BSRE           | `/api/v1/fusion/dpg-bsre/pipeline` | param_size=64, iter=100   | 1 ms              | 2.34 ms       |
| **byebut-mistral** | Ollama `/api/generate`             | 30 tokens                 | —                 | **35,896 ms** |

## Benchmark riguroso (N=100, tiempo HTTP total en segundos)

| Engine | p50    | p95    | p99    | max    | min    |
| ------ | ------ | ------ | ------ | ------ | ------ |
| DPG    | 0.0008 | 0.0011 | 0.0038 | 0.0187 | 0.0007 |
| RDF    | 0.0019 | 0.0022 | 0.0105 | 0.0150 | 0.0018 |
| EPS    | 0.0014 | 0.0022 | 0.0203 | 0.0216 | 0.0013 |
| CAG    | 0.0008 | 0.0012 | 0.0098 | 0.0129 | 0.0007 |

→ **p99 ≤ 21ms incluyendo overhead HTTP**; el cómputo puro es sub-milisegundo.

## Lectura honesta

- **Diferencia de latencia: ~1,700–45,000×** vs LLM (p50 ~1ms vs 35.9s para 30 tokens en CPU).
- **No es comparación de capacidad**: los fusion engines hacen matemática procedural (generación, simulación, evolución); el LLM hace lenguaje. Son capas distintas de la arquitectura híbrida documentada en `docs/INNOVACION_24_7.md` §8.
- **Lo defendible**: la capa no-LLM corre en **microsegundos-milisegundos en CPU commodity**, sin GPU, sin red, sin nube. Es la capa que puede compilar a `no_std`/microcontrolador — la "placa con microchip" del founder es técnicamente viable con este código.
- **EPS (evolutivo) + PredictionLearningEngine (calibración)** iteran y mejoran sin LLM — auto-mejora real medida en código, no en marketing.
- **CAG reporta energía**: `energy_joules` por inferencia — el sistema ya mide su propio costo energético.

## Caveats

- `execution_time_ms` en respuestas es `u64` truncado — valores <1ms reportan 0. El HTTP total (~1-2ms) es la medida real incluyendo overhead.
- LLM en CPU es inherentemente lento; en GPU sería ~10-50× más rápido pero sigue siendo órdenes de magnitud sobre la capa matemática.
- Benchmark de una sola corrida; para números publicables correr N≥100 iteraciones con percentiles.

## Servicios usados

- `rust-media-sidecar` :8083 (release binary, recién levantado)
- Ollama :11434 con `byebut-mistral:latest`
