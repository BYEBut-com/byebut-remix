# Contract - Vincular certificado ESG al usuario autenticado

**Fecha**: 2026-10-07
**Estado**: COMPLETADO para aislamiento por usuario; schema y período siguen fuera de alcance.

## Goal

`POST /api/v1/esg/certificate-claim` solo puede consultar y emitir certificados para el usuario autenticado; `user_id` del body no puede seleccionar otro propietario.

## In-scope

- `server/routes/esg.ts` - sujeto de la consulta y emisión del certificado.
- `server/routes/esg.certificate-claim.test.ts` - regresión cross-user sin DB remota.
- Este contract y su decision log.

## Out-of-scope

- `.harness/trace/contracts/ACTIVE.md` y contracts de Generator/device-token.
- Migraciones, schema y datos remotos de `carbon_logs`/`esg_certificates`.
- Cambios de unidades, Merkle proof, UI y flujo de certificados distinto.

## Non-goals

- Cambiar la fórmula, período o región del certificado.
- Permitir impersonación de usuario por rol admin.
- Afirmar que el endpoint completo está operativo contra el schema desplegado.

## Acceptance

1. [x] Usuario autenticado A que envía `user_id: B` recibe 403.
2. [x] En el caso rechazado no se consulta `carbon_logs` ni se inserta certificado.
3. [x] La identidad usada para cualquier operación deriva de `req.user.id`.
4. [x] Test focalizado y diagnósticos de archivos tocados pasan; no cambia schema ni `ACTIVE.md`.

## Validación y límites

- `npm --prefix server test -- server/routes/esg.certificate-claim.test.ts`
- No consultar Supabase remoto. La integración con el schema versionado queda en un contract separado.

## Rollback

Revertir solo el guard de `server/routes/esg.ts`, el test y este contract/decision log; preservar todos los demás cambios locales.

## Verificación 2026-10-07

- Tras corregir el middleware Zod, la prueba reprodujo respuesta 201 para usuario B solicitada por usuario A.
- Después del fix, `npm --prefix server test -- server/routes/esg.certificate-claim.test.ts`: 2 tests PASS.
- El intento cross-user se rechaza y audita antes de consultar/inserir; el flujo propio consulta e inserta usando el usuario autenticado.
- No se probó el schema remoto. El formato trimestral documentado `YYYY-Q3` también es rechazado por el parser actual y queda pendiente en un contract separado.
