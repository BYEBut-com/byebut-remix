# Contract - Heartbeat del agente por ruta firmada

**Fecha**: 2026-10-07
**Estado**: COMPLETADO; validación de agente y handler PASS.

## Goal

El agente Python debe enviar heartbeats a la ruta que verifica JWT, replay y firma Ed25519; la actividad contextual debe formar parte de la telemetría firmada y persistirse solo después de verificarla.

## In-scope

- `device-agent/main.py` - URL y payload firmado.
- `device-agent/tests/test_heartbeat.py` - contrato HTTP y verificación de firma.
- `server/types/deviceAgent.ts` - campos opcionales compatibles de telemetría.
- `server/routes/childDevices.ts` - canonicalización y persistencia de contexto firmado.
- `server/routes/childDevices.heartbeat.test.ts` - verificación/persistencia de campos opcionales.
- Este contract y su decision log.

## Out-of-scope

- Cambios en `devices_unified` schema, JWT, claves de registro o vida útil de tokens.
- Cambiar el formato de firma de los clientes que envían solo los tres campos base.
- Activar la verificación de firma en rutas legacy no usadas por el agente.
- Desplegar servicios o modificar contracts activos ajenos.

## Non-goals

- Añadir actividad o resumen de pantalla fuera del payload firmado.
- Prometer análisis de sentimiento; solo se verificará y guardará metadata observada.
- Cambiar el formato de comandos o respuestas del endpoint firmado.

## Acceptance

1. [x] El agente llama `POST /api/child-devices/:device_id/heartbeat` con DTO firmado en la raíz y telemetría anidada.
2. [x] La firma Python se verifica contra los mismos bytes canónicos del handler Node.
3. [x] El handler acepta la telemetría base antigua y la extendida; los campos de actividad se guardan solo tras firma válida.
4. [x] Heartbeat mantiene respuesta compatible (`status`, `token`, `pending_commands`) y tests de ambos lados pasan.
5. [x] Diagnósticos y lint de producción pasan; no se cambia schema.

## Verificación

- `device-agent/.venv/Scripts/python.exe -m pytest device-agent/tests/test_heartbeat.py -q -o addopts=`
- `npm --prefix server test -- server/routes/childDevices.heartbeat.test.ts`
- `npm exec -- eslint server/types/deviceAgent.ts server/routes/childDevices.ts server/routes/childDevices.heartbeat.test.ts`

## Rollback

Revertir solo cambios del producer, DTO, handler firmado y sus tests; preservar otras modificaciones locales.

## Verificación 2026-10-07

- Antes: Python llamaba `/api/v1/devices/heartbeat`; el test contractual esperaba `/api/child-devices/:device_id/heartbeat`, por lo que el request fallaba cerrado.
- `device-agent/tests/test_heartbeat.py`: 9 tests PASS, incluida verificación Ed25519 local de la telemetría emitida.
- `server/routes/childDevices.heartbeat.test.ts` y `server/routes/device-heartbeat-preservation.test.ts`: 15 tests PASS, incluyendo payload base/extendido, firma inválida, skew, nonce y persistencia tras firma válida.
- `npm --prefix server run type-check`: PASS.
- ESLint de `deviceAgent.ts` y `childDevices.ts`: PASS; la config ignora archivos `.test.ts`.
- El runtime de pytest emitió warnings por opciones `timeout` no reconocidas; no afectan los resultados.
