# Decision Log: Heartbeat por ruta Ed25519

**Fecha**: 2026-10-07
**Estado**: Implementado y verificado en agente y backend.
**Contract**: `DEVICE_HEARTBEAT_SIGNED_ROUTE_2026-10-07.md`

## Contexto

El agente Python llamaba a `/api/v1/devices/heartbeat`, que requería Device JWT pero no verificaba firma Ed25519/nonce y devolvía otro DTO. El endpoint firmado existente está montado en `/api/child-devices/:device_id/heartbeat`, verifica clave registrada, skew, nonce replay y firma, y devuelve el token/comandos que consume el agente.

## Decisión

Usar el endpoint firmado existente. Mantener la telemetría base igual; los campos opcionales de actividad se incluyen dentro de `telemetry`, quedan cubiertos por la firma y se escriben en `devices_unified.metadata` solo después de validar la firma. El verifier omite campos opcionales ausentes para conservar compatibilidad con payloads anteriores.

## Evidencia y límites

- Antes: el happy path Python fallaba porque la URL no coincidía con la ruta firmada.
- Después: 9 tests del agente PASS y 15 tests Node entre la ruta firmada y preservación de nonce/skew PASS.
- El type-check del servidor pasa; no se cambió schema.
- No se ejecutó una prueba end-to-end con Supabase real. La persistencia se verifica con el mock del servicio.
