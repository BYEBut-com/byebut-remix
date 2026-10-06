# Device Heartbeat E2E Verification Bugfix Design

## Overview

El bugfix aborda la falta de **E2E tests completos** para el flujo de heartbeat de dispositivos. Los endpoints (registro, heartbeat, DB update) están funcionando correctamente, pero no hay cobertura E2E que valide:

1. **Flujo Happy Path**: Device registration → heartbeat → DB update
2. **Offline Detection**: Timeout de 60s para detectar dispositivos offline
3. **Reconexión**: Transición offline → online con reactivación correcta
4. **DRP Integration**: Detección de fallos de heartbeat por el orquestador DRP

Este bugfix entrega un conjunto de E2E tests que cubren estos escenarios y garantiza que el sistema completo funciona end-to-end.

## Glossary

- **Bug_Condition (C)**: Ausencia de E2E tests que validen el flujo heartbeat completo desde el device agent hasta la DB, incluyendo offline detection y DRP integration
- **Property (P)**: Un flujo E2E válido de heartbeat debe: (1) registrar el device, (2) enviar heartbeats periódicos, (3) actualizar `last_heartbeat` en DB, (4) detectar offline tras 60s sin heartbeat, (5) reactivar cuando se reconecta, (6) DRP debe reportar fallos de heartbeat
- **Preservation**: Todos los endpoints existentes deben continuar funcionando exactamente igual (rutas montadas, respuestas HTTP, lógica de autenticación)
- **Device Agent**: Agente Python que se ejecuta en dispositivo del menor, envía heartbeats cada N segundos
- **Heartbeat**: POST a `/api/child-devices/{device_id}/heartbeat` con JWT del device + firma Ed25519
- **Offline Detection**: Sistema que marca device como offline si no recibe heartbeat por 60 segundos
- **DRP Orchestrator**: Rust module que coordina orquestación, detecta anomalías (incluyendo fallos de heartbeat)
- **E2E Test**: Test que valida flujo completo: device agent → Express backend → Postgres → DRP → estado observable

## Bug Details

### Bug Condition

El bug existe cuando no hay tests E2E que cubran el flujo completo de heartbeat. Los endpoints están montados y funcionan en aislamiento, pero no existe una validación integrada que verifique:

- Que un device puede registrarse, obtener token JWT y enviar heartbeat
- Que el heartbeat actualiza `last_heartbeat` en la DB dentro de tiempos razonables
- Que un device inactivo por 60s es marcado como offline
- Que un device vuelve a online cuando reenvía un heartbeat
- Que DRP Orchestrator detecta y reporta fallos de heartbeat

**Formal Specification:**

```
FUNCTION isBugCondition()
  INPUT: none (estado del sistema)
  OUTPUT: boolean

  RETURN NOT (
    EXISTS E2E_test_device_registration_and_heartbeat_flow
    AND EXISTS E2E_test_offline_detection_60s_timeout
    AND EXISTS E2E_test_offline_to_online_reconexion
    AND EXISTS E2E_test_DRP_heartbeat_failure_detection
    AND EXISTS E2E_test_heartbeat_concurrent_handling
  )
END FUNCTION
```

### Examples

**Ejemplo 1 — Flujo Happy Path (FALTA)**:

```
Device: Windows Laptop (device_id: dev-123)
1. Envía POST /api/child-devices/dev-123/heartbeat con JWT válido
   → Response: 200 OK, last_heartbeat = NOW
2. DB check: SELECT last_heartbeat FROM devices_unified WHERE device_id='dev-123'
   → Expected: last_heartbeat ≈ NOW (< 5 segundos de skew)
   ❌ SIN TEST: No existe E2E test que verifique este flujo end-to-end
```

**Ejemplo 2 — Offline Detection (FALTA)**:

```
Device: Android Phone (device_id: dev-456)
1. T=0s: last_heartbeat = NOW, status = 'online'
2. T=30s: Envía heartbeat, last_heartbeat = T+30s
3. T=95s: 65 segundos sin heartbeat (> 60s threshold)
   → Expected: status = 'offline' (detectado por retention service o DRP)
   ❌ SIN TEST: No existe E2E test que valide detección offline tras 60s
```

**Ejemplo 3 — Reconexión (FALTA)**:

```
Device: Tablet (device_id: dev-789)
1. T=0s: online, last_heartbeat = NOW
2. T=70s: offline (sin heartbeat por 70s)
3. T=71s: Envía heartbeat nuevamente
   → Expected: status = 'online', last_heartbeat = T+71s
   ❌ SIN TEST: No existe E2E test que valide transición offline → online
```

**Ejemplo 4 — DRP Integration (FALTA)**:

```
Device: Smart TV (device_id: dev-drp-001)
1. Heartbeat service intenta POST /api/child-devices/dev-drp-001/heartbeat
2. Request falla (timeout, 5xx, etc.)
3. DRP Orchestrator recibe evento de fallo
   → Expected: DRP registra fallo, actualiza health status
   ❌ SIN TEST: No existe E2E test que valide DRP detection de heartbeat failures
```

**Edge Case — Concurrent Heartbeats (FALTA)**:

```
Device: dev-concurrent-001
- 10 heartbeats concurrentes (race condition test)
  → Expected: DB state es consistente, no hay lost updates
  ❌ SIN TEST: No existe E2E test que valide manejo concurrente
```

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

- Endpoint `POST /api/child-devices/{device_id}/heartbeat` debe responder exactamente como hoy (200, 400, 401, 429, 500)
- Endpoint `POST /api/v1/devices/register` debe funcionar igual
- Endpoint `POST /api/v1/devices/heartbeat` (ruta alternativa) debe funcionar igual
- Autenticación device JWT debe validarse igual
- RLS policies deben proteger datos igual
- Rate limiting (10 heartbeats/60s) debe enforcer igual
- Firma Ed25519 debe validarse igual
- Redis cache de heartbeat debe funcionar igual

**Scope:**
Todos los inputs que NO involucren el flujo E2E completo (test de endpoints aislados, unit tests de crypto, etc.) deben estar completamente sin cambios. El fix solo **agrega** E2E tests, no modifica código de producción.

## Hypothesized Root Cause

Basado en el análisis:

1. **Cobertura de Tests Incompleta**: Los tests actuales (`device-agent.test.ts`, `security.test.ts`) son unit/integration tests para endpoints individuales, no E2E end-to-end
   - Validan respuestas HTTP aisladas
   - No validan flujos completos (register → heartbeat → DB → DRP)
   - No tienen scenario de offline detection

2. **Falta de Offline Detection Test**: No existe test que verifique el timeout de 60s
   - El `retentionService.ts` calcula inactiveDevices con `now - 7 * 24 * 60 * 60 * 1000` (7 días)
   - No hay test que simule 60s de inactividad

3. **Falta de DRP Integration Test**: No existe test que verifique que DRP Orchestrator detecta fallos de heartbeat
   - DRP module existe (`rust-sidecar/src/orchestrator/`)
   - No hay E2E test que haga fallo de heartbeat → DRP detection

4. **Falta de Reconexión Test**: No existe test de transición offline → online
   - El código soporta cambio de status
   - Sin test que lo demuestre

5. **Falta de Concurrencia Test**: No existe test que verifique race conditions en heartbeats concurrentes
   - `db.transaction()` debería manejar esto
   - Sin E2E test de validación

## Correctness Properties

Property 1: Device Heartbeat E2E Flow - Complete Happy Path

_For any_ device that (1) se registra exitosamente, (2) obtiene un device token válido, (3) envía un heartbeat válido, la función/flujo E2E SHALL (a) recibir respuesta 200 OK, (b) actualizar `last_heartbeat` en DB dentro de 5 segundos, (c) mantener status como 'online', (d) permitir un heartbeat subsiguiente sin timeout.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Offline Detection - 60 Second Timeout

_For any_ device que no ha enviado heartbeat por más de 60 segundos, el sistema SHALL detectarlo como offline y (a) cambiar status a 'offline', (b) notificar a DRP Orchestrator del estado offline, (c) permitir reactivación cuando envía un nuevo heartbeat válido.

**Validates: Requirements 3.1, 3.2, 3.3**

Property 3: Online Reconexión - Offline to Online Transition

_For any_ device que está en estado 'offline' (no ha enviado heartbeat por >60s), cuando envía un heartbeat válido, SHALL (a) transicionar a 'online', (b) actualizar `last_heartbeat`, (c) estar listo para recibir comandos/reglas nuevamente.

**Validates: Requirements 3.4, 3.5**

Property 4: DRP Heartbeat Failure Detection

_For any_ heartbeat que falla (timeout, error 5xx, conexión rechazada), el DRP Orchestrator SHALL (a) registrar el evento de fallo, (b) incrementar contador de fallos, (c) activar alertas si fallos exceden threshold.

**Validates: Requirements 4.1, 4.2, 4.3**

Property 5: Preservation - Concurrent Heartbeat Handling

_For any_ set de heartbeats enviados concurrentemente (10+ simultáneos) por el mismo device, el sistema SHALL (a) procesar todos sin pérdida de datos, (b) actualizar `last_heartbeat` a la timestamp más reciente, (c) mantener estado consistente en DB (sin race conditions).

**Validates: Requirements 5.1, 5.2**

## Fix Implementation

### Changes Required

**Archivos a crear/modificar**:

1. **Archivo Principal**: `tests/e2e/device-heartbeat-e2e.test.ts` (NUEVO)
   - Suite de E2E tests completa

2. **Archivo de Configuración**: `.kiro/specs/device-heartbeat-e2e-verification/.config.kiro` (NUEVO)
   - Config del spec

3. **Helper Functions**: `tests/e2e/harness.ts` (MODIFICAR si es necesario)
   - Agregar métodos para offline detection y DRP verification

4. **Script de Smoke Test**: `scripts/testing/smoke-heartbeat-e2e.ts` (OPCIONAL, para CI/CD)
   - Test rápido para validar heartbeat antes de deploy

**Asumiendoquedía raíz causa está correcta, específicamente:**

### 1. Create E2E Test Suite (`tests/e2e/device-heartbeat-e2e.test.ts`)

**Descripción**: Suite completa que valida:

- Device registration + heartbeat + DB update
- Offline detection tras 60s de inactividad
- Transición offline → online
- DRP failure detection
- Concurrencia

**Puntos clave**:

- Usar `E2EHarness` para orquestar llamadas
- Medir tiempos reales (no mocks de tiempo)
- Verificar estado en DB post-heartbeat
- Simular timeout de 60s (usando `vi.useFakeTimers()` si es necesario)
- Invocar DRP checks si es accesible

### 2. Update Harness (`tests/e2e/harness.ts`)

**Métodos nuevos requeridos**:

- `async checkDeviceStatus(deviceId): Promise<{status, last_heartbeat}>`
  - Consulta DB para verificar estado actual del device
- `async simulateOfflineTimeout(deviceId, seconds): Promise<void>`
  - Simula passage de tiempo para offline detection
- `async getDRPHealthStatus(deviceId): Promise<{heartbeat_failures, status}>`
  - Consulta DRP Orchestrator por fallos de heartbeat
- `async sendConcurrentHeartbeats(deviceId, count): Promise<{success, failures}>`
  - Envía N heartbeats concurrentes

### 3. Test Categories

**Unit Tests**:

- Validación de nonce (64 hex chars)
- Validación de timestamp (< 60s skew)
- Validación de firma Ed25519
- Validación de rate limiting

**Property-Based Tests** (usando Vitest + fast-check):

- Generar múltiples devices, timestamps, nonces
- Verificar que todos los heartbeats válidos se procesan
- Verificar que todos los heartbeats inválidos se rechacen

**Integration Tests**:

- Device registration (HTTP) → device token JWT
- Heartbeat send (HTTP) → DB update (SELECT verification)
- Rate limiting enforcement (10 heartbeats/60s)
- RLS policy enforcement (device solo ve sus propios heartbeats)

**E2E Tests** (completo):

- Happy path: register → heartbeat → verify DB
- Offline detection: last_heartbeat + 60s → status = offline
- Reconexión: offline → send heartbeat → online
- DRP integration: heartbeat failure → DRP sees it
- Concurrencia: 10 heartbeats simultáneos → DB consistent

### 4. Acceptance Criteria

**Test Execution**:

```bash
npm run test:e2e -- device-heartbeat-e2e.test.ts
npm run test:e2e:offline-detection
npm run test:e2e:drp-integration
```

**Pass Criteria**:

- [ ] All 5 E2E test suites pass
- [ ] 80%+ code coverage for heartbeat paths
- [ ] Offline detection verified (60s timeout enforced)
- [ ] DRP integration verified (failure detection works)
- [ ] No race conditions in concurrent heartbeat test
- [ ] All preservation tests pass (no endpoint behavior changed)

## Testing Strategy

### Validation Approach

La estrategia de testing sigue dos fases: primero, capturar el comportamiento actual en E2E tests (para verificar que los endpoints funcionan), luego ejecutar esos tests en un ciclo de verificación completo que incluya offline detection y DRP integration.

### Exploratory Bug Condition Checking

**Goal**: Confirmar que el sistema heartbeat funciona en endpoints individuales ANTES de escribir E2E tests completos. Esto establece la baseline de qué comportamiento esperamos.

**Test Plan**: Enviar heartbeats individuales a cada endpoint:

- `POST /api/child-devices/{device_id}/heartbeat` (ruta principal)
- `POST /api/v1/devices/heartbeat` (ruta alternativa, si existe)
- Verificar respuestas 200/401/429 según corresponda

**Test Cases** (pre-E2E):

1. **Endpoint Baseline**: Verificar que ambas rutas responden correctamente
2. **Auth Check**: Verificar que device JWT es requerido
3. **Rate Limiting Check**: Verificar que 10 heartbeats/60s es enforced
4. **DB Baseline**: Verificar que `last_heartbeat` es actualizado

**Expected Baseline**: Todos los tests anteriores deben pasar (endpoints ya están funcionales).

### Fix Checking

**Goal**: Verificar que el flujo E2E completo funciona para los casos donde heartbeat debe procesarse correctamente.

**Pseudocode**:

```
FOR ALL device WHERE device_registrado AND device_token_valido AND heartbeat_valido DO
  result := sendHeartbeat(device)
  ASSERT result.status == 200
  db_entry := SELECT last_heartbeat FROM devices WHERE device_id = device
  ASSERT db_entry.last_heartbeat <= NOW (dentro de 5 segundos)
  ASSERT device.status == 'online'
END FOR
```

**Test Cases**:

1. **Happy Path**: Register → Heartbeat → Verify DB (timing < 5s)
2. **Offline Detection**: T=60s sin heartbeat → status = offline
3. **Reconexión**: offline + heartbeat → online
4. **DRP Detection**: Heartbeat failure → DRP reports it
5. **Concurrency**: 10 heartbeats simultáneos → DB consistent

### Preservation Checking

**Goal**: Verificar que para todos los inputs que NO involucren E2E completo (ej: unit tests aislados, otros endpoints), el comportamiento es idéntico al anterior.

**Pseudocode**:

```
FOR ALL test WHERE test IN [existing_unit_tests, existing_integration_tests] DO
  result_original := run_test_on_original_code()
  result_fixed := run_test_on_fixed_code()
  ASSERT result_original == result_fixed
END FOR
```

**Testing Approach**: Property-based testing + regression tests:

- Ejecutar toda la suite de tests existente (`npm test`)
- Comparar resultados pre/post-fix (deben ser idénticos)
- PBT para generar inputs aleatorios y verificar comportamiento preservado

**Test Cases**:

1. **Regression Suite**: Todos los tests existentes deben pasar sin cambios
2. **Auth Preservation**: Device JWT validation funciona igual
3. **Rate Limiting Preservation**: 10 heartbeats/60s enforced igual
4. **RLS Preservation**: Device solo ve sus propios datos
5. **Error Handling Preservation**: Respuestas HTTP igual (400, 401, 429, 500)

### Unit Tests

- Validación de estructura de heartbeat payload
- Validación de nonce (64 hex chars válidos)
- Validación de timestamp (ISO 8601 válido, skew < 60s)
- Validación de firma Ed25519
- Rate limiting counter (Redis)

### Property-Based Tests

- Generar múltiples combinaciones de device_id, timestamp, nonce
- Verificar que todos los heartbeats válidos (isBugCondition = false) se procesan
- Verificar que todos los heartbeats inválidos se rechazan
- Generar offline scenarios y verificar que detection funciona
- Generar concurrent heartbeats y verificar consistencia DB

### Integration Tests

- Device registration (HTTP endpoint)
- Device token generation (JWT signing)
- Heartbeat submission (HTTP + DB verification)
- Rate limiting enforcement
- RLS policy enforcement
- Timestamp validation (skew check)
- Signature validation (Ed25519)

### E2E Tests

- **Happy Path**: Register device → Generate token → Send heartbeat → Verify DB update (timing < 5s) → Verify status = online
- **Offline Detection**: Register device → Send heartbeat → Wait 65s (or mock time) → Verify status = offline
- **Reconexión**: Register device → Offline (no heartbeat 70s) → Send heartbeat → Verify status = online
- **DRP Integration**: Register device → Heartbeat fails (simulate error) → Verify DRP reports failure
- **Concurrency**: Register device → Send 10 concurrent heartbeats → Verify DB has latest timestamp (no lost updates)
- **Full User Flow**: Parent registers child device → Device agent starts → Sends heartbeat every 30s → After 60s no heartbeat → Offline detected → Device online again after heartbeat

---

## Implementation Notes

### Key Decisions

1. **Fake Timers vs Real Time**:
   - Para offline detection (60s), usar `vi.useFakeTimers()` en tests
   - Esto permite validar timeout sin esperar 60 segundos reales

2. **DRP Verification**:
   - Si DRP Rust Sidecar está accesible, consultar `/api/v1/drp/status` o endpoint similar
   - Si no está accesible, simular respuesta o skip tests DRP

3. **Test Isolation**:
   - Cada test E2E debe crear su propio device (único device_id)
   - Limpiar datos post-test (DELETE FROM devices WHERE test=true)

4. **Timing Assertions**:
   - Verificar que DB update ocurre < 5 segundos del heartbeat
   - Permitir pequeño margin por latencia de red/DB

---

_Final del Design Document. Listo para pasar a Phase 3 (Task Creation)._
