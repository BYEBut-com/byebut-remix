---
name: benchmark-suite
description: Correr benches reales del repo ByeBut, no scores de modelos. Usar antes de cerrar una tarea, tras un deviation loop, o cuando el humano pide evidencia.
---

# Benchmarks reales

No uses SWE-bench / Coding Agent Index como “listo”. Esos miden el modelo. Acá medimos **este repo**.

## Cómo correr

```bash
python .kiro/harness/sensors/bench.py --suite smoke
python .kiro/harness/sensors/bench.py --suite claims
python .kiro/harness/sensors/bench.py --suite all
```

Suites definidas en `.kiro/harness/benchmarks/suites.json`.

## Suites

| Suite   | Qué prueba                                                               | Cuándo                     |
| ------- | ------------------------------------------------------------------------ | -------------------------- |
| smoke   | python sensores + contract ACTIVE existe + git disponible                | toda tarea                 |
| claims  | claim_scan sobre landings/README/T&C + tests unitarios del scanner        | copy, header, footer, blog |
| harness | scripts del harness corren y escriben trace                              | cambios al harness         |
| web     | comando del repo si existe (lint/typecheck/test) — skip si no hay runner | app web                    |
| agent   | compile/test device agent si el contract lo tocó — skip si no            | device agent               |

Skip ≠ pass. El JSON marca `"status": "skip"` con razón. El reviewer decide si el skip es aceptable según el contract.

## Done criteria

El contract lista las suites. Todas las listadas tienen que ser `pass` o `skip` justificado en el contract. `fail` = no done.
