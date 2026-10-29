# Contract - Prefijo de rutas Predictions

**Fecha**: 2026-10-07
**Estado**: En curso

## Goal

La ruta solicitada por `predictionsIntegration` (`/api/v1/predictions/:engine/analyze`) debe coincidir con la ruta efectiva montada por Actix.

## In-scope

- `rust-sidecar/src/main.rs` - prefijo del scope Predictions dentro de `/api`.
- `rust-sidecar/src/api/generator_predictions.rs` - prefijo compartido y test de composición.
- Este contract y su decision log.

## Out-of-scope

- `.harness/trace/contracts/ACTIVE.md` y el contract CI activo.
- Cambio del consumer Express, engines, payloads o comportamiento de fallos.
- El scope `/api/v1/automation` y otros posibles prefijos duplicados.
- Desplegar el sidecar o ejecutar requests a servicios remotos.

## Non-goals

- Afirmar que los siete engines funcionan; solo verificar montaje y prefijo.
- Reescribir o revertir otros hunks locales de `main.rs`.
- Cambiar contratos HTTP distintos de la ruta de Predictions.

## Acceptance

1. [ ] Actix responde distinto de 404 en `/api/v1/predictions/code_analysis/analyze`.
2. [ ] `/api/api/v1/predictions/code_analysis/analyze` no queda registrado.
3. [ ] Test Rust focalizado y `cargo check --bin byebut-sidecar` pasan con `cargo-serial.ps1`.
4. [ ] El consumer Express mantiene su path actual y el diff local ajeno se conserva.

## Verificación

- Test unitario Actix de composición de scopes.
- `& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" test --bin byebut-sidecar <filtro>`
- `& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" check --bin byebut-sidecar`

## Rollback

Revertir solo el prefijo/constante, test y este contract/decision log; preservar todos los demás hunks locales de `main.rs`.