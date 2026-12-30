# PIPELINE_LOOP — Modelo operativo ejecutable de ByeBut Remix

> **Creado**: 2026-12-30 UYT (`America/Montevideo`)
> **Estado**: Vigente · **Runner**: `scripts/pipeline-loop.mjs` (`npm run pipeline:loop`)
> **Regla operativa**: `.agents/rules/pipeline-loop.md`

Este documento aterriza el modelo de **4 capas + loop determinista de 6 fases** sobre las rutas, contratos y scripts reales de ByeBut Remix (sin placeholders).

---

## 1. Arquitectura de 4 capas (real en disco)

| Capa | Qué vive hoy en ByeBut Remix | Términos que gobiernan | Cableado / frontera |
| --- | --- | --- | --- |
| **Config & Contratos** | `supabase/migrations/`, `.env.example`, `.harness/`, `packages/pricing`, `tsconfig.core.json` | Completitud, normalización, determinismo | Fail-fast al arrancar (`env:audit:strict`, `db:migrate:dry`, `hmac:coverage:strict`, `legal:check`) |
| **Core / Motor** | `rust-shared-modules/`, `rust-prediction-sidecar/`, `rust-autonomous-sidecar/`, `rust-sidecar-core/` | Lógica, cohesión, inmutabilidad, autonomía | Entradas/salidas tipadas; tests unitarios por crate (`cargo test`) y `test:unit` |
| **Adaptadores / Sync** | `server/` (Express + `services/rustBridge.ts`), RPCs atómicas Postgres (ej. `eco_points_transfer_atomic`), `device-agent/`, `scripts/canonical-sync/` | Integración, concurrencia, sincronía, idempotencia | Transacciones, advisory locks, circuit breaker, `sync:canonical`, `wiring:gate` |
| **Superficie / App** | `landing-next/` (Next.js App Router: `/dashboard/*`, `/ide` interno), `api/`, `sdk/` | Coherencia, trazabilidad, resiliencia | Contratos HTTP/IPC, `claims:verify`, `test:e2e`, `npm run build` |

---

## 2. Loop End-to-End de 6 fases

| Fase | Objetivo | Comandos / mecanismos reales | Criterio de salida |
| --- | --- | --- | --- |
| `1_configure_normalize` | Validar entorno, migraciones y completitud antes de tocar estado | `npm run env:audit:strict`, `npm run db:migrate:dry`, (opc.) `npm run session:check` | Sin drift de env ni migraciones rotas |
| `2_isolate_snapshot` | Fijar estado base y aislar alcance concurrente | Transacciones Postgres + advisory locks (ej. `eco_points_transfer_atomic`), ownership Nervio | Frame de entrada consistente |
| `3_execute_core` | Ejecutar lógica cohesiva sobre el frame | Crates Rust (`rust-prediction-sidecar`, `rust-shared-modules`) y servicios TS puros | Delta determinista + eventos trazables |
| `4_wire_sync` | Verificar cableado entre capas y sincronización | `npm run wiring:gate`, `npm run audit:wiring`, (opc.) `npm run sync:canonical` | Sin mounts muertos ni desync de contratos |
| `5_compile_verify` | Chequear tipos, correr tests y validar integridad | `npm run type-check:core`, `npm run test:unit`, (opc.) `npm run keep:honest`, `npm run docs:verify` | Verde en tipos, unit tests y probes |
| `6_consolidate_observe` | Consolidar estado, registrar trazas y cerrar ciclo | `npm run claims:verify`, `npm run resilience:drill`, actualización de `docs/STATE.md` + `GitAgent` | Checkpoint trazable y rollback listo |

---

## 3. Especificación parametrizada

```yaml
pipeline_loop:
  meta:
    project: "byebut-remix"
    repo_root: "."
    mode: "end-to-end"

  parameters:
    consistency: "strict"
    concurrency_limit: 4
    idempotency_key_strategy: "entity_version_hash_or_advisory_lock"
    sync_strategy: "cursor_delta_plus_verify"
    fail_mode: "fail_fast_rollback"

  wiring:
    contracts:
      - "supabase/migrations"
      - ".env.example"
      - ".harness"
      - "packages/pricing"
      - "tsconfig.core.json"
    core:
      - "rust-shared-modules"
      - "rust-prediction-sidecar"
      - "rust-autonomous-sidecar"
      - "rust-sidecar-core"
    adapters:
      - "server"
      - "device-agent"
      - "scripts/canonical-sync"
    surface:
      - "landing-next"
      - "api"
      - "sdk"

  verification_runner:
    script: "scripts/pipeline-loop.mjs"
    default_stages:
      - "1_configure_normalize"
      - "4_wire_sync"
      - "5_compile_verify"
    npm_scripts:
      run: "npm run pipeline:loop"
      dry_run: "npm run pipeline:loop:dry"
```

---

## 4. Ejecución del runner (fases 1, 4 y 5)

```bash
npm run pipeline:loop                                  # corre fases 1, 4 y 5 en fail-fast
npm run pipeline:loop:dry                              # imprime el plan sin ejecutar
node scripts/pipeline-loop.mjs --stages=1,4            # subconjunto de fases
node scripts/pipeline-loop.mjs --skip=test:unit        # omite un paso puntual
node scripts/pipeline-loop.mjs --changed               # limita test:unit a `vitest related` sobre git diff
node scripts/pipeline-loop.mjs --include-optional      # suma session:check, sync:canonical, keep:honest, docs:verify
node scripts/pipeline-loop.mjs --no-fail-fast --json   # continúa ante fallos y emite resumen JSON
```

---

## 4.1 Corrida en vivo y tiempos reales por fase (2026-12-30 UYT)

Primera corrida real (`npm run pipeline:loop`, fail-fast):

- **Primer fallo**: `4_wire_sync / wiring:gate` (`exit=1`, `421ms`).
- **Motivo**: respecto del baseline `2026-12-24 (git 953ba957)`, la métrica **`env vars sin definir`** empeoró de `0 → 1 (+1)` (mientras `ítems Rust huérfanos` bajó `713 → 712` y las otras métricas quedaron estables). Al estar activo fail-fast, el loop abortó antes de `audit:wiring` y toda la fase `5_compile_verify`.
- **Advertencias no bloqueantes previas**:
  - `env:audit:strict`: OK (`missing_required: 0`), pero reporta `missing_declared: 169`, `empty_values: 6`, `undeclared: 26`.
  - `db:migrate:dry`: OK, pero advierte **5 migraciones pendientes** (`20261227000001`, `20261230040043`, `20261230120000`, `20261230150000`, `20261230150100`).

| Fase | Paso | Resultado | Tiempo real medido |
| --- | --- | --- | --- |
| `1_configure_normalize` | `env:audit:strict` | OK | `699 ms` |
| `1_configure_normalize` | `db:migrate:dry` | OK | `5.614 ms` |
| `4_wire_sync` | `wiring:gate` | FAIL (`env vars sin definir: 0 → 1`) | `421 ms` |
| `4_wire_sync` | `audit:wiring` | OK (corrida `--no-fail-fast`) | `19.889 ms` |
| `5_compile_verify` | `contracts:check` | OK (corrida `--no-fail-fast`) | `5.883 ms` |
| `5_compile_verify` | `type-check:core` | FAIL (`exit=2`, errores TS en `server/routes/*` y `server/services/*`) | `41.892 ms` |
| `5_compile_verify` | `test:unit` | full / `--changed` | no ejecutado en este turno |

---

## 4.2 Cuándo correr modo rápido vs completo

| Modo | Comando | Cuándo usarlo |
| --- | --- | --- |
| **Rápido (diario)** | `node scripts/pipeline-loop.mjs --changed` | Iteración diaria en una rama/feature: ejecuta fases 1, 4 y 5 pero limita `test:unit` a `vitest related` sobre los archivos JS/TS tocados en `git diff` (y archivos untracked). |
| **Ultrarrápido (solo cableado/tipos)** | `node scripts/pipeline-loop.mjs --stages=1,4` o `--skip=test:unit` | Antes de seguir editando o al tocar env/migraciones/wiring sin lógica unitaria nueva. |
| **Completo (cierre / PR / release)** | `npm run pipeline:loop -- --include-optional` | Antes de cerrar una sesión, abrir PR o consolidar cambios que cruzan contratos, adaptadores o múltiples verticales. Corre la suite `test:unit` completa y suma checks opcionales (`session:check`, `sync:canonical`, `keep:honest`, `docs:verify`). |

---

## 5. Brechas abiertas conocidas (2026-12-30)

1. **Sin `packages/contracts` único**: hoy `packages/` contiene `byebut-games`, `pricing` y `studio-3d-client`; los schemas y tipos siguen repartidos entre `server/`, `landing-next/`, `supabase/migrations/` y crates Rust.
2. **Cobertura parcial de `tsconfig.core.json`**: excluye `landing-next/`, `device-agent/`, `rust-sidecar/` y `*.test.ts`.
3. **Idempotencia desigual entre adaptadores**: hay patrones sólidos en puntos críticos (`eco_points_transfer_atomic`), pero falta verificación transversal en todas las rutas mutantes.

---

## 6. Reglas de cableado al escalar

1. **Una sola fuente de verdad por contrato**: si frontend, backend y sidecars duplican tipos a mano, la coherencia se rompe en el segundo cambio.
2. **Sincronía con verificación posterior**: todo sync necesita cursor/versión y check de integridad (`wiring:gate`, `keep:honest`).
3. **Autonomía acotada**: cada módulo o agente decide dentro de su dominio y reporta con eventos trazables.
4. **Consolidación explícita**: cerrar ciclo actualizando `docs/STATE.md` y registrando evidencia antes de commitear vía `GitAgent`.
