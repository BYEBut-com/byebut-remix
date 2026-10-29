# Decision Log: Tipo de archivo para ChecksumRequest

**Fecha**: 2026-10-07
**Estado**: Implementado y verificado con type-check.
**Contract**: `CHECKSUM_REQUEST_TYPES_2026-10-07.md`

## Contexto

El diff local había sustituido `Request.file` (tipo Multer) por `{ stream: Readable }`. Esa forma más estrecha violaba la extensión de `Express.Request` y producía TS2430.

## Decisión

Componer el tipo con `NonNullable<Request['file']> & { stream: Readable }`: conserva la forma Multer ya declarada por Express y expresa el stream requerido por el middleware.

## Evidencia

- Antes: type-check server fallaba en `ChecksumRequest extends Request` con TS2430.
- Después: `npm --prefix server run type-check` termina en PASS.
- Se mantuvieron el import type-only y los demás cambios locales.
