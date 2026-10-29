# Contract — Corrección frontend de perfiles familiares y señalización demo

**Fecha:** 2026-10-27

## Goal

Consumir perfiles por la ruta montada de Express, mostrar errores recuperables sin fixtures ficticios, identificar las métricas estáticas como demo y aislar las mutaciones familiares por owner autenticado.

## In-scope

- `landing-next/src/components/dashboard/dashboard/ChildProfileManager.tsx`
- `landing-next/next.config.ts`
- `landing-next/src/app/dashboard/family/page.tsx`
- `landing-next/src/test/family-integrity.test.ts`
- `server/routes/familyCalendar.ts`
- `server/routes/familyAgreements.ts`
- `server/routes/familyOwnership.authorization.test.ts`

## Out-of-scope

- Middleware/auth, schema/migraciones, deploy y servicios externos.
- `server/routes/analytics.ts`, `server/services/analytics.ts`, `server/routes/loader.ts`, `server/index.ts`, `server/package*`, `server/routes/gamificationEvents.ts`, `server/services/sentry.ts`, `server/services/datadog.ts`.
- Cambios DTO salvo respuesta 404 uniforme para recurso inexistente/no propio; cambios a telemetría y otros componentes familiares.

## Acceptance

- Las pruebas de `family-integrity.test.ts` verifican proxy Express antes del catch-all Rust, consumo del path canónico, datos backend sin cambios y error visible/reintentable sin fixtures.
- La misma prueba verifica el aviso `[DEMO]` visible de la página familiar.
- Pruebas aisladas con Supabase simulado verifican que PUT/DELETE no alteran filas de otro owner y responden 404 sin revelar existencia.
- Ejecutar Vitest focalizado y `git diff --check` sobre los paths propios.

## Rollback

Revertir solo los hunks de los archivos in-scope y retirar este contrato/decisión propios; preservar todo cambio ajeno del worktree.

## Cierre — validado

- La UI consulta `/api/v1/child-profiles`; el rewrite específico va a Express antes del catch-all Rust.
- Fallos/errores de lectura muestran mensaje y reintento sin sustituir la respuesta por perfiles ficticios.
- Family Dashboard identifica sus métricas hard-coded como `[DEMO]`.
- PUT/DELETE de calendario y PUT de acuerdos limitan por `id` y `parent_user_id` autenticado; no filtran ni mutan recursos de otro owner. PUT conserva el owner autenticado ante un `parent_user_id` enviado en el body.
- Vitest frontend: 16/16; Vitest ownership: 5/5; ESLint de aplicación frontend y archivos backend: sin errores; `git diff --check`: sin errores.
- No se ejecutaron typecheck/build de monorepo ni llamadas remotas; no se modificaron auth middleware, schema, migraciones, deploy ni telemetría.
