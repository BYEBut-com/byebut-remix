# Contract - Períodos del certificado ESG

**Fecha**: 2026-10-07
**Estado**: COMPLETADO; 9 tests focalizados PASS.

## Goal

Aceptar los formatos documentados `YYYY`, `YYYY-MM` y `YYYY-Qn`, validando sus rangos y construyendo intervalos UTC semiabiertos correctos para la consulta.

## In-scope

- `server/routes/esg.ts` - parser y límites de fechas.
- `server/routes/esg.certificate-claim.test.ts` - pruebas de período y rangos.
- Este contract y su decision log.

## Out-of-scope

- Ownership, persistencia y schema de `carbon_logs`/`esg_certificates`.
- Cálculos de CO2, formato de certificado, UI y endpoint de demo.
- `.harness/trace/contracts/ACTIVE.md` y otros contracts de seguridad.

## Non-goals

- Aceptar fechas inválidas o normalizarlas silenciosamente.
- Cambiar la zona horaria del sistema.
- Consultar una base remota.

## Acceptance

1. [x] `YYYY-Q1..Q4`, `YYYY-01..12` y `YYYY` producen límites UTC correctos `[inicio, fin)`.
2. [x] Trimestres/meses fuera de rango responden 400 antes de acceso a datos.
3. [x] Test focalizado, ESLint y diagnósticos pasan.
4. [x] No se modifican schema ni contracts activos ajenos.

## Verificación

- `npm --prefix server test -- server/routes/esg.certificate-claim.test.ts`
- `npm exec -- eslint server/routes/esg.ts --no-warn-ignored`

## Rollback

Revertir solo el parser, sus tests y este contract/decision log; preservar cambios locales no relacionados.

## Verificación 2026-10-07

- Antes: `YYYY-Q3`/`YYYY-Q4` respondían 400; `YYYY-13` llegaba a error 500; `YYYY` era rechazado por el mínimo de longitud.
- Después: 9 tests PASS cubriendo año, mes, Q3, Q4, mes 00/13 y Q5, ownership y flujo propio.
- `npx eslint server/routes/esg.ts`: PASS.
- Los límites usan UTC y rangos semiabiertos; Q4 finaliza el 1 de enero del siguiente año.
