# Contract — Segunda pasada de integridad familiar, PWA y backend

**Fecha:** 2026-10-27  
**Autor:** auditoría ByeBut

## Goal

Evitar que el dashboard familiar muestre datos ficticios como reales, hacer visible un fallo de lectura de perfiles en lugar de sustituirlo por fixtures, y asegurar que la ruta de acceso rápido del manifest activo exista.

## In-scope

- `landing-next/src/app/dashboard/family/page.tsx` — aviso visible de demo y controles actualmente sin handler desactivados.
- `landing-next/src/components/dashboard/dashboard/ChildProfileManager.tsx` — consumidor de perfiles: endpoint canónico y estado de error explícito.
- `landing-next/next.config.ts` — proxy específico de perfiles al Express backend antes del rewrite genérico a Rust.
- `landing-next/src/app/manifest.ts` — destino de shortcut existente.
- `landing-next/src/test/family-integrity.test.ts` — regresiones de UI, consumidor y rewrites.
- `landing-next/src/test/manifest-routes.test.ts` — destinos de shortcut e iconos publicados.

## Out-of-scope

- No integrar CRUD de perfiles, calendario o acuerdos sin confirmar relaciones/ownership y DTO de creación.
- No modificar auth, schema, RLS, migraciones, endpoints del backend, service worker ni workflows.
- No leer `.env*`, usar credenciales, realizar llamadas externas, desplegar ni añadir dependencias.
- No tocar archivos del worktree modificados por el usuario fuera de los paths anteriores.

## Hipótesis y aceptación

1. `/dashboard` redirige cuentas familiares a una pantalla con datos hard-coded y sin fetch; renderizarla debe exponer claramente que son datos demostrativos y no ofrecer controles sin handler.
2. `ChildProfileManager` llama un path sin proxy, y reemplaza errores de API con perfiles ficticios; el consumer debe pedir `/api/v1/child-profiles`, el rewrite debe apuntar al backend y un fallo debe mostrarse sin fixtures.
3. El manifest activo contiene un shortcut a una ruta no montada; todos sus accesos directos deben resolver a una página App Router e iconos existentes.

Validaciones: tests focalizados con `vitest.valuation.config.ts`, ESLint limitado a archivos propios y `git diff --check` acotado. No se afirma verificación de servicios remotos.

## Rollback

Revertir únicamente los hunks de estos archivos de producto y retirar los tests propios si alguna prueba contradice las hipótesis. Mantener intactos todos los cambios preexistentes.

## Cierre — parcial, no PASS

Se cierra la investigación por instrucción del usuario; no se completó el alcance ni la aceptación del contrato. El shortcut del manifest quedó corregido y su test focalizado pasó (12/12). Las tres regresiones familiares fallaron y confirman que el consumer sigue sin proxy/ruta canónica y que no muestra error ante fallos de API; no se implementaron esos cambios. Quedan pendientes aviso/controles de demostración en la página familiar, validación de lint/build y verificación de runtime remoto. La autorización/ownership de PUT/DELETE familiar queda bloqueada y no se modifica. PostHog server-side y sus rutas quedan fuera de esta pasada por instrucción expresa.
