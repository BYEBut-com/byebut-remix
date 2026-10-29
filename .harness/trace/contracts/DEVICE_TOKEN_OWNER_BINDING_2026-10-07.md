# Contract - Vincular device-token al usuario autenticado

**Fecha**: 2026-10-07
**Estado**: COMPLETADO; test focalizado PASS.

## Goal

`POST /api/auth/device-token` solo puede emitir tokens para dispositivos cuyo `owner_id` corresponde al usuario autenticado. Un `user_id` enviado por el cliente no puede cambiar el sujeto del token.

## In-scope

- `server/routes/auth.ts` - validación del sujeto autenticado y ownership.
- `server/routes/auth.device-token.test.ts` - regresiones de emisión propia y override cross-user.
- Este contract y su decision log.

## Out-of-scope

- `.harness/trace/contracts/ACTIVE.md` y el contract Generator existente.
- Registro/heartbeat de dispositivos, cambios de schema o políticas RLS.
- Migraciones, datos remotos, secretos y autenticación global.

## Non-goals

- Cambiar el formato o la vigencia del JWT de dispositivo.
- Permitir impersonación de usuario para admins.
- Refactorizar las demás rutas de autenticación.

## Acceptance

1. [x] Un usuario autenticado obtiene token para un dispositivo propio; el claim `user_id` coincide con `req.user.id`.
2. [x] Si el body intenta proporcionar otro `user_id`, la ruta responde 403 y no firma ningún token.
3. [x] Test focalizado y diagnósticos de los archivos tocados pasan.
4. [x] No se modifica `ACTIVE.md`, el contract Generator ni el schema.

## Validación y límites

- Test unitario de ruta con Supabase y firma mockeados; no necesita conexión a DB.
- `npm --prefix server test -- server/routes/auth.device-token.test.ts`
- `npm --prefix server run type-check`; cualquier fallo ajeno a estos archivos se reporta sin ampliación automática de scope.

## Verificación 2026-10-07

- Reproducción antes del fix: con identidad autenticada A y un dispositivo propiedad de B, enviar `user_id: B` devolvía 200.
- Después del fix, `npm --prefix server test -- server/routes/auth.device-token.test.ts`: 2 tests PASS.
- Los diagnósticos de `server/routes/auth.ts` y `server/routes/auth.device-token.test.ts` no reportan errores.
- El intento de override se audita usando el usuario autenticado, se rechaza antes de consultar el dispositivo y no invoca el firmador JWT.

## Rollback

Revertir solo el guard de `server/routes/auth.ts`, el test y este contract/decision log. Preservar todos los demás cambios locales.
