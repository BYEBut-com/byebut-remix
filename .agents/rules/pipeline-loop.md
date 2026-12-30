# Regla: PIPELINE_LOOP — ejecución determinista por fases

> Creada: 2026-12-30 UYT. Complementa `AGENTS.md` y `.agents/rules/three-lenses-verification.md`.
> Spec completa: `docs/PIPELINE_LOOP.md`. Runner: `scripts/pipeline-loop.mjs`.

## Principio

Ningún cambio que cruce contratos, adaptadores o superficie se da por cerrado solo con narrativa. Se recorre el loop de 6 fases en orden, respetando **fail-fast** en los gates de verificación (fases 1, 4 y 5).

## Las 6 fases obligatorias

1. **`1_configure_normalize`**: validar env, schemas y migraciones antes de tocar estado (`env:audit:strict`, `db:migrate:dry`).
2. **`2_isolate_snapshot`**: fijar estado base y aislar concurrencia (advisory locks/transacciones en DB, ownership en Nervio).
3. **`3_execute_core`**: implementar la lógica en su dominio con entradas/salidas tipadas y sin mutaciones silenciosas.
4. **`4_wire_sync`**: verificar cableado real entre capas (`wiring:gate`, `audit:wiring`, y `sync:canonical` cuando aplique).
5. **`5_compile_verify`**: chequear tipos, unit tests y probes (`type-check:core`, `test:unit`, `keep:honest`, `docs:verify`).
6. **`6_consolidate_observe`**: consolidar evidencia en `docs/STATE.md` y ejecutar mutaciones git vía `GitAgent` (`npm run swarm:git`).

## Gates ejecutables

```bash
npm run pipeline:loop:dry                            # inspeccionar plan
npm run pipeline:loop                                # correr fases 1, 4 y 5 en fail-fast
node scripts/pipeline-loop.mjs --include-optional    # incluir checks de runtime/docs
```

## Límites duros

- **Fail-fast por defecto**: si falla la fase 1, no se corre la fase 4; si falla la 4, no se consolida la 5.
- **No duplicar contratos**: si un tipo/schema ya existe en `supabase/migrations/`, `packages/` o `server/`, reutilizarlo o derivarlo — no copiarlo a mano.
- **Idempotencia en adaptadores**: toda operación mutante con riesgo de retry/concurrencia requiere transacción atómica, advisory lock o clave de idempotencia explícita.
- **Complemento de 3 lentes**: este loop ordena *cuándo* y *en qué secuencia* correr los checks; `three-lenses-verification.md` gobierna *qué* se exige para considerar una afirmación verdadera.
