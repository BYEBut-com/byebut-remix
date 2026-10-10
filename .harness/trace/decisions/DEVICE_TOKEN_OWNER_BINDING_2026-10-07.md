# Decision Log: Vincular device-token al usuario autenticado

**Fecha**: 2026-10-07
**Estado**: Implementado y verificado con test de ruta.
**Contract**: `DEVICE_TOKEN_OWNER_BINDING_2026-10-07.md`

## Contexto

`POST /api/auth/device-token` permitía que un usuario autenticado eligiera otro `user_id` en el body. La ruta comprobaba ownership contra el valor elegido y lo copiaba al claim del JWT.

## Decisión

Derivar el sujeto únicamente de `req.user.id`. Si el body incluye un `user_id` distinto, auditar el intento bajo el sujeto autenticado y responder 403 antes de consultar o firmar.

## Alternativas descartadas

- Mantener el body como fallback: deja que el cliente seleccione el sujeto de autorización.
- Ignorar silenciosamente un `user_id` distinto: oculta errores de clientes y no deja una respuesta clara ante un intento de override.
- Quitar la validación de ownership: permitiría emitir JWT para dispositivos ajenos.

## Evidencia y límites

- El test HTTP mockeado reprodujo respuesta 200 antes del fix para el usuario B solicitado por A.
- Tras el fix, tests de propiedad y rechazo cross-user pasan; el firmador no se llama en el caso rechazado.
- No se probaron Supabase remoto ni emisión criptográfica real; el JWT y Supabase están mockeados en el test.
