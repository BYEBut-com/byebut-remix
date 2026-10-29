# Contract - Compatibilidad de reglas de validación con Zod 4

**Fecha**: 2026-10-07
**Estado**: COMPLETADO; 4 tests focalizados PASS.

## Goal

`validateBody`, `validateQuery` y `validateParams` deben preservar los campos permitidos y aplicar las reglas declaradas usando la API pública de Zod 4.

## In-scope

- `server/middleware/validation.ts` - combinación de schemas creados por `rules`.
- `server/middleware/validation.test.ts` - pruebas de preservación y rechazo.
- Este contract y su decision log.

## Out-of-scope

- `.harness/trace/contracts/ACTIVE.md` y los contracts Generator, device-token y ESG.
- Cambios en reglas de negocio o contratos de endpoints.
- Migraciones, acceso a DB y actualización de Zod.

## Non-goals

- Cambiar la validación de schemas Zod pasados directamente.
- Ampliar o relajar campos permitidos.
- Refactorizar todos los middlewares de validación.

## Acceptance

1. [x] Body, query y params válidos conservan los campos definidos por reglas combinadas.
2. [x] Un body inválido sigue respondiendo 400.
3. [x] Los tests focalizados y diagnósticos del middleware pasan.
4. [x] No se modifican contratos de endpoints ni `ACTIVE.md`.

## Verificación

- `npm --prefix server test -- server/middleware/validation.test.ts`
- `npm exec -- eslint server/middleware/validation.ts --no-warn-ignored`

## Rollback

Revertir solo la lectura del shape de Zod, el test y este contract/decision log; conservar otros cambios locales.

## Verificación 2026-10-07

- Antes del fix, body válido era convertido a `{}` y body incompleto respondía 200.
- Después del fix, `npm --prefix server test -- server/middleware/validation.test.ts`: 4 tests PASS para body, query y params.
- Zod instalado: 4.4.3; se reemplazó el campo privado `_shape` por la API pública `ZodObject.shape`.
