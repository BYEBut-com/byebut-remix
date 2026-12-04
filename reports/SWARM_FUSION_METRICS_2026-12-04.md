# Swarm Fusion Metrics — Fusión Exist.ByeBut → ByeBut

> Fecha: 2026-12-04 · Sesión: fusión de las 5 oportunidades rankeadas del
> análisis de `Exist.ByeBut` (exists.global) al monorepo ByeBut.
> Agente usado: `CodeGenerationAgent` (:8084, `x-sidecar-key`).

## Resumen ejecutivo

| Métrica                                  | Valor                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| Tareas delegadas al swarm                | 4 (2 codegen + 2 fix)                                                            |
| Tareas que escribieron archivo           | 4/4                                                                              |
| Archivos que compilaron sin intervención | **0/2**                                                                          |
| Velocidad media submit→finish            | ~11s (rango 8.3–14.1s)                                                           |
| Efectividad real (código usable)         | **0%** — los 2 archivos requirieron reparación manual                            |
| Verificación post-escritura del swarm    | Detectó la corrupción en los fix (rustfmt/unclosed delimiter) — el gate funciona |

## Detalle por tarea

| task_id                   | submit (UTC) | finish (UTC) | duración | resultado                                                    | bytes  |
| ------------------------- | ------------ | ------------ | -------- | ------------------------------------------------------------ | ------ |
| `fusion-web-attestation`  | 01:46:04.083 | 01:46:12.439 | 8.36s    | write ok, archivo corrupto (test truncado `let is_ok = (2`)  | 11.342 |
| `fusion-recovery-shamir`  | 01:46:04.017 | 01:46:18.079 | 14.06s   | write ok, archivo corrupto (`secret_hash` string sin cerrar) | 11.952 |
| `fusion-attestation-fix1` | 01:49:59.103 | 01:50:12.252 | 13.15s   | **FAILED** — post-write rustfmt: unclosed delimiter          | —      |
| `fusion-recovery-fix1`    | 01:49:59.043 | 01:50:12.591 | 13.55s   | **FAILED** — post-write rustfmt: unterminated string         | —      |

`agent_performance_prediction.score` reportado por el swarm: **0.18** (risk:
high, "Review agent fitness before executing") — el predictor ya advertía.

## Análisis de velocidad

- **Extremadamente rápido**: ~8–14s por archivo de ~12KB. El cuello de
  botella no es generación sino **calidad**.
- El swarm escribe directo al path final (`mode: Create`) sin staging —
  la corrupción entra al árbol de trabajo real.
- Los intentos de fix (Overwrite) también fallaron: el agente no corrige
  su propio output corrupto de forma confiable.

## Análisis de efectividad

Patrones de falla observados:

1. **Truncamiento en tests**: ambos archivos cortaron el último test a mitad
   (`let is_ok = (2`, string sin cerrar). Sugiere límite de output tokens
   por archivo — el modelo genera hasta el cap y corta.
2. **API de rand incorrecta**: generó `rand::rngs::OsRng` + `RngCore` que no
   matchea las versiones de rand_core del workspace (2 versiones en el grafo).
   La convención real del repo es `rand::rng()` + `use rand::RngCore`.
3. **`cfg.service(health)` con fn async**: no satisface `HttpServiceFactory`;
   requiere `web::resource().route()`.
4. **Doble `Utc::now()`** en issue_credential: payload firmado ≠ envelope →
   verificación fallaba por drift de timestamp (bug sutil, atrapado por test).

## Conclusión y recomendación

- **CodeGenerationAgent NO es confiable para archivos >~10KB con tests
  incluidos** en este codebase. Success rate real medido: 0% clean.
- Uso recomendado: generación de **módulos chicos sin tests** (<5KB) o
  scaffolding, siempre seguido de `cargo check`/`tsc` inmediato.
- Para trabajo crítico (crypto, wiring) la sesión principal debe escribir
  o revisar línea por línea — como se hizo acá.
- El gate de post-escritura (rustfmt) sí funciona: detectar la corrupción
  antes de merge es viable; el problema es que el fix automático también falla.

## Qué sí funcionó del swarm

- Contratos de misión (`.agents/missions/task-*.json`) con paths y specs
  precisas → archivos estructuralmente correctos (módulos, structs,
  Shamir GF(2⁸), transforms) que solo necesitaban ~30 líneas de reparación.
- Velocidad de iteración: 4 tareas en ~6 minutos wall-clock.

## Costo de reparación manual

- `recovery.rs`: 1 test truncado + `OsRng`→`rand::rng()` (~5 min).
- `web_attestation.rs`: 1 test truncado (~3 min).
- `verifiable_credentials.rs` (escrito por sesión principal): fix timestamp
  doble + imports rand (~10 min, incluido en el trabajo propio).
