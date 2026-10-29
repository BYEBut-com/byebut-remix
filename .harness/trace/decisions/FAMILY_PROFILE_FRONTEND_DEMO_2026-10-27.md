# Decisión — corte frontend y ownership de mutaciones familiares

**Fecha:** 2026-10-27  
**Estado:** validado en pruebas focalizadas.

## Cambios

- El consumer usa `/api/v1/child-profiles` y Next proxya esta ruta a Express antes del catch-all a Rust.
- Se eliminó el fallback silencioso con perfiles ficticios; errores muestran mensaje accionable y botón de reintento.
- Las métricas estáticas de Family Dashboard quedan identificadas con `[DEMO]` y aclaran que no conectan al backend.
- PUT/DELETE de calendario y PUT de acuerdos filtran por ID y `parent_user_id` autenticado. Una fila inexistente o ajena devuelve 404 genérico, manteniendo el formato de error previo; el body de PUT no puede transferir el owner.

## Evidencia/validaciones

- `npm exec -- vitest run --config ../vitest.valuation.config.ts src/test/family-integrity.test.ts src/test/manifest-routes.test.ts` (desde `landing-next`): 2 archivos, 16 pruebas pasaron.
- `npm exec -- vitest run --config vitest.config.ts server/routes/familyOwnership.authorization.test.ts` (raíz): 1 archivo, 5 pruebas pasaron.
- ESLint focalizado para frontend y backend: sin errores. El test backend fue ejecutado con `--no-ignore` para evitar la regla de ignore de tests.
- `git diff --check` sobre archivos rastreados propios: sin errores.

## Límites

No se ejecutaron typecheck/build completos ni se verificó un backend/DB remoto. Las pruebas de ownership usan Express local con Supabase simulado; no son llamadas externas. Se preservaron cambios preexistentes del worktree, incluidos archivos backend y telemetría expresamente excluidos por el usuario.
