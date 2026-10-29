# Contract - Compatibilidad de ChecksumRequest con Express

**Fecha**: 2026-10-07
**Estado**: COMPLETADO; type-check del backend PASS.

## Goal

Mantener el acceso tipado al stream de Multer sin hacer que `ChecksumRequest` deje de ser compatible con `Express.Request` ni bloquear el type-check del servidor.

## In-scope

- `server/middleware/checksumValidation.ts` - tipo de `req.file`.
- Este contract y su decision log.

## Out-of-scope

- Lógica de checksum, uploads, Redis, Supabase y auditoría.
- `.harness/trace/contracts/ACTIVE.md` y los demás contracts del IDE, Generator, auth y ESG.
- Otros errores de type-check no relacionados.

## Non-goals

- Relajar tipos de upload a `any`.
- Cambiar contratos HTTP o configuración de Multer.
- Revertir el import type-only local de `Readable`.

## Acceptance

1. [x] `ChecksumRequest` conserva compatibilidad con `Request`.
2. [x] `req.file?.stream` mantiene tipo `Readable`.
3. [x] Type-check del servidor ya no reporta TS2430 en este archivo.
4. [x] No se altera el resto del diff preexistente.

## Verificación

- `npm --prefix server run type-check`
- Diagnósticos focalizados de `server/middleware/checksumValidation.ts`.

## Rollback

Revertir solo la anotación de `file`, este contract y su decision log; preservar los demás hunks locales del archivo.

## Verificación 2026-10-07

- `npm --prefix server run type-check`: PASS después de usar `NonNullable<Request['file']> & { stream: Readable }`.
- Se preservó el import type-only y los demás cambios locales del archivo.
