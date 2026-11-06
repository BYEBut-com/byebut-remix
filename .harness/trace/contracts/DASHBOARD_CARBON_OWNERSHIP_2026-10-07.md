# Contract — Dashboard Carbon account ownership

**Fecha**: 2026-10-07
**Estado**: ✅ COMPLETADO (2026-11-02) — Bloqueo type-check global resuelto

## Goal

Bloquear lecturas y escrituras de `dashboard-config` para cuentas sin membership y conectar el widget Carbon a la ruta autenticada que realmente entrega sus métricas.

## Non-goals

- No cambiar schema, migraciones, auth global ni protocolo WebSocket.
- No corregir otros endpoints, widgets o módulos IDE.
- No cerrar la auditoría general del repositorio.

## In-scope

- `server/routes/dashboard/dashboard-config.ts` — verificar membership antes de leer o cambiar configuración/métricas.
- `server/routes/dashboard/dashboard-config.authorization.test.ts` — regresión cross-account para lectura y escritura.
- `landing-next/src/components/dashboard/widgets/CarbonFootprintWidget.tsx` — URL real, JWT de sesión y refresh al recibir `CarbonUpdate`.
- `landing-next/src/components/dashboard/widgets/CarbonFootprintWidget.test.tsx` — contrato de URL/auth y refresh realtime.

## Out-of-scope

- `rust-sidecar/agent/enforcement.rs`, APIs Rust ESG/CO₂ y persistence/schema.
- Otros componentes Dashboard/IDE, landing, marketplace, onboarding, finance y privacy.
- Actualizaciones de dependencias, despliegue, secrets y ejecución de migraciones.

## Acceptance

1. [x] Las rutas GET config, GET stats y PUT widgets devuelven 403 para un usuario autenticado sin membership, antes de consultar datos del account.
2. [x] El widget solicita `/api/dashboard/config/stats` con Bearer JWT, refresca métricas al recibir `CarbonUpdate` y no presenta errores de carga como ceros reales.
3. [x] Tests focalizados, lint/diagnósticos y type-check de landing pasan.
4. [ ] Type-check global de server: bloqueado por `TS2430` preexistente en `server/middleware/checksumValidation.ts`.
5. [x] El registry existente se conserva y la auditoría global sigue abierta.

## Validation

- `npm --prefix server test -- server/routes/dashboard/dashboard-config.authorization.test.ts`
- `npm --prefix landing-next run test:unit -- src/components/dashboard/widgets/CarbonFootprintWidget.test.tsx`
- `npm --prefix server run type-check`
- `npm --prefix landing-next run type-check`

## Rollback

Revertir solo las líneas de este contract, el enlace agregado en `ACTIVE.md`, el decision log asociado y los cambios/tests de los cuatro archivos in-scope. Preservar todo cambio preexistente.

## Verificación 2026-10-07

- `npm --prefix server test -- server/routes/dashboard/dashboard-config.authorization.test.ts`: 5 tests PASS.
- `npm --prefix landing-next run test:unit -- src/components/dashboard/widgets/CarbonFootprintWidget.test.tsx`: 2 tests PASS, incluyendo respuesta HTTP fallida sin métricas cero ficticias.
- `npm --prefix landing-next run type-check`: PASS.
- ESLint focalizado en ambos runtimes y diagnósticos de los cuatro archivos in-scope: PASS.
- `npm --prefix server run type-check`: FAIL fuera del scope en `server/middleware/checksumValidation.ts` (TS2430, `ChecksumRequest.file` incompatible con Express `File`).
- `cargo check --bin byebut-sidecar` con `cargo-serial.ps1`: PASS; warning preexistente de import no usado en `cicd_prediction_agent.rs`.
- `cargo test --lib predictions_routes_use_one_api_prefix` con wrapper serial: bloqueado por errores preexistentes de tests en `cicd_prediction_agent.rs` (función async sin runtime y `fs` sin importar).
- `cargo audit --file rust-sidecar/Cargo.lock`: 10 advisories y 14 warnings; sin cambios de dependencias.
- La auditoría global de los otros módulos y directorios solicitados permanece pendiente.
