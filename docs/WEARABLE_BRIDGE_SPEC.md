# WEARABLE BRIDGE — Spec de Implementación

> Estado: ✅ Fase A implementada (2026-12-19) — migration
> `20261219000001_device_telemetry.sql`, `POST/GET /api/v1/devices/:device_id/telemetry`,
> `server/schemas/telemetry.ts`, `server/services/deviceTelemetry.ts`,
> `DeviceTypeEnum + 'wearable'`, tests 11/11 verdes, tsc limpio.
> Pendiente: aplicar migración en Supabase + Fases B/C.
> Origen: brainstorm wearable/chip + consulta al Viability Oracle (:8087).
> Prioridad: **P0 del vertical wearables** — desbloquea BEDS-2026 wearables,
> family/healthcare monitoring, voice assistant y edge TinyML.

## 1. Qué es

Un bridge (puente) que lleva datos de un wearable de hardware real
(nRF52/ESP32 con HR, acelerómetro, batería) al stack ByeBut existente,
reutilizando el pipeline device-agent → Express → Supabase → dashboards.

**No fabricamos chips**: se usa hardware commodity (~USD 20-80) y toda la
contribución es software: firmware, contratos, endpoints, persistencia y UI.

## 2. Por qué este primero (decisión)

El Viability Oracle (:8087) confirmó viabilidad alta del dominio
SoftwareEngineering pero **no discrimina entre candidatos** (ensemble
insensible a subject/features para `custom:*` — ver §7). Decisión por
criterio de reuso: Wearable Bridge reutiliza ~80% de infra existente
(enrollment, heartbeat firmado, rules, Redis, dashboards) y es prerequisito
de los otros 4 proyectos.

Ranking esfuerzo/impacto (estimación manual registrada en el oráculo):

| Proyecto | Esfuerzo (1-5) | Reuso | Bloquea a |
|---|---|---|---|
| **Wearable Bridge** | 1 | 0.85 | todos |
| BEDS-2026 wearables | 2 | 0.70 | — |
| Family/health monitoring | 2 | 0.60 | depende del bridge |
| Voice assistant | 3 | 0.50 | depende del bridge |
| Edge TinyML | 5 | 0.30 | fase tardía |

## 3. Arquitectura

```text
[nRF52/ESP32 wearable] --MQTT/HTTPS--> [firmware bridge]
      |                                    |
      | sensors: hr, acc, battery, temp    | Ed25519 signature
      v                                    v
[deviceEnrollment/register] --> [devices_unified] (device_type='wearable')
      |                                    |
      +--> [POST /api/v1/devices/heartbeat] (existente, metadata extendida)
      +--> [POST /api/v1/devices/:id/telemetry] (NUEVO)
                    |
                    v
device_telemetry (Supabase, series temporales)
                    |
                    v
[:8087 prediction oracles] --> dashboards (/dashboard/family|healthcare|energy)
```

## 4. Contratos existentes a REUSAR (no romper)

| Pieza | Ubicación | Contrato |
|---|---|---|
| Registro device | `server/routes/devices-unified.ts` `POST /api/v1/devices/register` | `DeviceRegistrationSchema` (Zod), upsert por `device_id`, auth JWT usuario |
| Heartbeat | `POST /api/v1/devices/heartbeat` | `requireDeviceAuth` (Device JWT), `{status, battery_level, metadata}`, Redis→Postgres eventual |
| Telemetry firmada | `server/routes/childDevices.ts` `verifyHeartbeatSignature` | canonical `device_id\|ts\|nonce\|sha256(telemetry_json)`, Ed25519, claves orden lexicográfico |
| Device JWT | `server/lib/device-jwt.ts` + `middleware/deviceAuth.ts` | emisión/verificación device token |
| Rules/comandos | `server/routes/deviceRules.ts` | polling de enforcement rules |
| Agent Python ref | `device-agent/main.py`, `register_and_heartbeat.py` | patrón de referencia para el bridge |

## 5. Trabajo a implementar (por fase)

### Fase A — Backend (swarm: codegen + tests)

1. **Migration Supabase**: `device_type` admite `'wearable'` — revisar
   constraint DB de `devices_unified` y `DeviceTypeEnum` en
   `server/schemas/device.ts` (hoy: laptop|tv|tablet|phone|other).
2. **Nueva tabla `device_telemetry`**: `device_id` (FK lógica), `ts`,
   `metric` (hr_bpm|acc_mg|battery_pct|temp_c|steps), `value` (float),
   `unit`, `metadata` JSONB. Índice `(device_id, metric, ts DESC)`.
   Particionar/batch si el volumen lo exige — heartbeat NO es para esto.
3. **Endpoint `POST /api/v1/devices/:device_id/telemetry`**:
   - Auth: `requireDeviceAuth` (device JWT, no user JWT).
   - Body batch: `{samples: [{ts, metric, value, unit?}]}` máx ~100/lote.
   - Validación Zod, rate-limit por device, rechazo de ts futuro >60s skew
     (mismo `MAX_TIMESTAMP_SKEW_MS` que childDevices).
   - Firma Ed25519 opcional pero recomendada (reusar canonical de
     `verifyHeartbeatSignature` con `telemetry_json` extendido).
4. **`GET /api/v1/devices/:device_id/telemetry`**: query `metric`,
   `from`, `to`, `limit` — auth user JWT, verificar ownership.
5. **Tests**: `server/routes/devices-unified.telemetry.test.ts`
   (patrón de `childDevices.heartbeat.test.ts`): register wearable,
   ingest batch, rechazar metric desconocida, ownership 403.

### Fase B — Firmware bridge (swarm: propuesta + scripts; HW manual)

6. **`firmware/wearable-bridge/`** (dir nuevo): proyecto PlatformIO o
   Arduino-CLI para nRF52840 (u otro MCU con BLE). Mínimo viable:
   - Sensores: MAX30102 (HR) o BHI160, batería vía ADC.
   - Transporte fase 1: HTTPS POST directo a `/api/v1/devices/telemetry`
     (más simple que MQTT; MQTT queda como opción config).
   - Fase 2 opcional: gateway BLE→smartphone→API (para no exponer el
     wearable a internet).
   - Ed25519 en firmware: firma con clave embebida provisionada en
     manufacturing (NO hardcodear secretos en repo — usar
     `device-agent/generate_ed25519_keys.py` como referencia de formato).
7. **`device-agent` NO se modifica**: el wearable no corre Python. El
   bridge firmware implementa el contrato HTTP, no el agente.

### Fase C — Superficie (post-bridge, fases siguientes del roadmap)

8. `/dashboard/healthcare` o `/dashboard/family`: panel de telemetría
   wearable (HR timeline, anomalías → oráculo :8087).
9. BEDS-2026: predecir batería/duty-cycling con `smart_tv_sessions` como
   patrón de tabla de sesiones.

## 6. Restricciones (AGENTS.md / honesty)

- Nada de datos simulados presentados como reales: si no hay hardware,
  el endpoint existe pero el dashboard muestra empty-state honesto.
- `device_type='wearable'` requiere migración — no hardcodear bypass.
- Secretos de dispositivo: NUNCA en repo. Provisioning por enroll token.
- Three lenses: wiring (endpoint montado en `server/index.ts`),
  freshness (timestamps del device), claims (tests E2E reales).

## 7. Notas del oráculo (trazabilidad)

- Assessments ensemble registrados 2026-12-19 en
  `.agents/state/pending_viability.json` (5 candidatos, metric
  `custom:effort_impact_ratio`, ids `ac4882d4…`, `fe1ec7ca…`,
  `fc5c1e1b…`, `2c882bdc…`, `6303ac5e…`).
- **Hallazgo**: ensemble devuelve `predicted_impact` idéntico para los 5
  (32.881.180) — el scoring es domain-level. Features custom no mueven
  el needle. Reportar `/api/v1/viability/outcomes` cuando el bridge
  esté deployado para que el oráculo aprenda.
- Predicciones manuales (mío, method `manual:devin-brainstorm`):
  WearableBridge=0.85, BEDS=0.70, VoiceAssistant=0.50,
  FamilyMonitoring=0.60, EdgeTinyML=0.30 (impact score normalizado).

## 8. Criterio de Done (Fase A)

- [x] `device_type='wearable'` aceptado end-to-end (schema + DB).
- [x] `POST /devices/:id/telemetry` ingest batch con auth device +
      validación + tests verdes.
- [x] `GET /devices/:id/telemetry` con ownership check.
- [x] Migración creada en `supabase/migrations/` (aplicar a Supabase
      remoto queda como paso operativo).
- [x] `tsc --noEmit` limpio en server.
- [x] Spec actualizado con estado real al cerrar la fase.
