# Device Heartbeat E2E Verification - Implementation Tasks

**Spec ID**: 359e8075-52f5-40ea-8356-a30704284a99  
**Workflow**: Requirements-First (Bugfix)  
**Status**: 🚀 Ready for Execution  
**Created**: 2026-10-01  
**Last Updated**: 2026-10-01

---

## Overview

Este documento contiene la lista de tareas para implementar E2E tests completos del flujo de heartbeat de dispositivos, incluyendo:

- Setup y verificación de endpoints
- Helpers para testing (harness.ts)
- Tests exploratorios de Bug Condition
- Tests de preservación de comportamiento existente
- Unit tests de validación
- E2E tests (happy path, offline detection, reconexión, DRP integration, concurrencia)
- CI/CD integration

**Total de tareas**: 11 (setup + helpers + exploration + preservation + unit + e2e + ci/cd)  
**Time budget total**: ~8-10 horas (incluye despliegue y verificación)

---

## Phase 1: Setup & Environment Verification

### ✅ Task 1: Setup - Verificar Endpoints Base

**Status**: `[ ]`  
**Time Budget**: 45 minutos  
**Owner**: QA/Test Engineer

**Descripción**:
Verificar que todos los endpoints heartbeat están funcionales y accesibles antes de escribir tests. Esta es la línea base que los E2E tests van a validar end-to-end.

**Acceptance Criteria**:

- [ ] Endpoint `POST /api/child-devices/{device_id}/heartbeat` responde con 200 (válido) o 401 (sin JWT)
- [ ] Endpoint `POST /api/v1/devices/heartbeat` responde correctamente (si existe)
- [ ] Device JWT está siendo generado correctamente
- [ ] Rate limiting está activo (manual test: enviar 11+ heartbeats en 60s, debe fallar con 429)
- [ ] DB tabla `devices_unified` tiene columnas: `device_id`, `status`, `last_heartbeat`

**Sub-tasks**:

- [ ] 1.1 Ejecutar `npm run dev` (Next.js + Express) y verificar que servidores arrancan
- [ ] 1.2 Crear un device de test: `POST /api/v1/devices/register` con User JWT válido
- [ ] 1.3 Obtener device JWT: `POST /auth/device-token` con device_id
- [ ] 1.4 Enviar heartbeat válido: `POST /api/child-devices/{device_id}/heartbeat` con Device JWT
- [ ] 1.5 Verificar respuesta HTTP 200 con campos: `device.status`, `cached`
- [ ] 1.6 Revisar schema DB: `psql -d <db> -c "SELECT column_name FROM information_schema.columns WHERE table_name='devices_unified'"`
- [ ] 1.7 Completar: Todos los endpoints responden correctamente en baseline

**Dependencies**: Server running (Express port 3002), Supabase connected

**Reference**: `bugfix.md` §1.1-1.5, `design.md` §Glossary

---

### ✅ Task 2: Setup - Configurar Test Environment

**Status**: `[ ]`  
**Time Budget**: 30 minutos  
**Owner**: Test Engineer

**Descripción**:
Asegurar que el test environment está listo (vitest config, test helpers, fixtures).

**Acceptance Criteria**:

- [ ] `vitest.config.ts` tiene configuración para E2E tests (`testTimeout: 30000`, `threads: 1` para isolation)
- [ ] Archivo `tests/e2e/fixtures.ts` existe con device/user fixtures
- [ ] Archivo `tests/e2e/setup.ts` existe con setup/teardown hooks
- [ ] `.env.test` tiene credenciales de DB test (Supabase dev)
- [ ] Comando `npm run test:e2e` ejecuta tests en directorio `tests/e2e/`

**Sub-tasks**:

- [ ] 2.1 Verificar/crear `vitest.config.ts` con config E2E
- [ ] 2.2 Crear `tests/e2e/fixtures.ts` (device, user, JWT generation functions)
- [ ] 2.3 Crear `tests/e2e/setup.ts` (beforeAll: connect DB, afterAll: cleanup)
- [ ] 2.4 Crear `tests/e2e/constants.ts` (timeouts, thresholds, URLs)
- [ ] 2.5 Verificar `.env.test` con DATABASE_URL y credenciales
- [ ] 2.6 Test: `npm run test:e2e` debe poder encontrar tests (sin fallos aún)

**Dependencies**: Vitest installed, Express running

**Reference**: `design.md` §Fix Implementation

---

## Phase 2: Harness & Helper Functions

### ✅ Task 3: Create Harness Helpers - E2E Testing Library

**Status**: `[ ]`  
**Time Budget**: 90 minutos  
**Owner**: Test Engineer

**Descripción**:
Crear librería de helpers (`tests/e2e/harness.ts`) con funciones reutilizables para:

- Registrar devices
- Enviar heartbeats
- Consultar estado de devices
- Simular offline timeouts
- Verificar DRP status
- Enviar heartbeats concurrentes

**Acceptance Criteria**:

- [ ] `tests/e2e/harness.ts` exporta: `E2EHarness` class con 7+ métodos
- [ ] Todos los métodos tienen JSDoc con parámetros y tipos TypeScript
- [ ] Métodos usan fixtures para JWT generation
- [ ] DB queries usan connection pool (no inline queries)
- [ ] Error handling: throws con mensajes descriptivos
- [ ] Métodos son testables con unit tests simples

**Methods Required**:

1. `async registerDevice(userId, deviceType): Promise<{device_id, device_uuid}>`
   - Registra device en DB y obtiene IDs únicos
   - Time budget: 100ms

2. `async generateDeviceJWT(userId, deviceId, secret?): Promise<string>`
   - Genera Device JWT firmado con DEVICE_JWT_SECRET
   - Time budget: 50ms

3. `async sendHeartbeat(deviceId, deviceJWT, payload?): Promise<{status, last_heartbeat}>`
   - POST a `/api/child-devices/{device_id}/heartbeat` con JWT
   - Retorna respuesta HTTP + timestamp de respuesta
   - Time budget: 500ms (incluye red latency)

4. `async checkDeviceStatus(deviceId): Promise<{status, last_heartbeat, updated_at}>`
   - SELECT en DB: `SELECT status, last_heartbeat FROM devices_unified WHERE device_id = ?`
   - Retorna estado actual
   - Time budget: 100ms

5. `async simulateOfflineTimeout(deviceId, secondsInactive: number): Promise<void>`
   - Si es fake timers: `vi.advanceTimersByTime(secondsInactive * 1000)`
   - Si es real: Espera (no recomendado para 60s)
   - O trigger background job de offline detection
   - Time budget: 5000ms (60s simulated + processing)

6. `async getDRPHealthStatus(): Promise<{status, heartbeat_failures, critical_devices}>`
   - GET a `/api/v1/drp/status` (Rust Sidecar)
   - Retorna health status actual
   - Time budget: 200ms
   - Fallback: Si no accesible, retorna `{status: 'unavailable'}`

7. `async sendConcurrentHeartbeats(deviceId, count: number, delayMs?: number): Promise<{success, failures, errors}>`
   - Envía N heartbeats en paralelo (`Promise.all`)
   - Retorna cuántos tuvieron éxito
   - Time budget: 500ms + network latency

**Sub-tasks**:

- [ ] 3.1 Crear archivo `tests/e2e/harness.ts` con clase `E2EHarness`
- [ ] 3.2 Implementar método 1: `registerDevice` con INSERT en DB
- [ ] 3.3 Implementar método 2: `generateDeviceJWT` con librería `jsonwebtoken`
- [ ] 3.4 Implementar método 3: `sendHeartbeat` con fetch/axios
- [ ] 3.5 Implementar método 4: `checkDeviceStatus` con DB SELECT
- [ ] 3.6 Implementar método 5: `simulateOfflineTimeout` con fake timers
- [ ] 3.7 Implementar método 6: `getDRPHealthStatus` con fetch a DRP
- [ ] 3.8 Implementar método 7: `sendConcurrentHeartbeats` con Promise.all
- [ ] 3.9 Agregar error handling y logging a todos los métodos
- [ ] 3.10 Escribir JSDoc completo para cada método
- [ ] 3.11 Crear unit test simple de harness.ts: verificar que methods no crash

**Dependencies**: vitest, @supabase/supabase-js, jsonwebtoken, axios

**Reference**: `design.md` §Fix Implementation §2

---

## Phase 3: Exploratory Bug Condition Tests

### ✅ Task 4: Write Bug Condition Exploration Test

**Status**: `[ ]`  
**Time Budget**: 120 minutos  
**Owner**: QA/Test Engineer

**Descripción**:
Escribir test que **encapsula el Bug Condition** (ausencia de E2E tests). Este test debe:

1. Correr en código SIN FIX (debe FALLAR actualmente)
2. Verificar que los endpoints heartbeat existen y responden
3. Intentar un flujo E2E simple: register → heartbeat → verify DB
4. Documentar qué pasa (qué assertions fallan, por qué)

**Purpose**: Confirmar que el bug existe y entender el estado actual.

**Test Name**: `device-heartbeat-e2e.test.ts` - Suite "Bug Condition: Heartbeat E2E Missing"

**Pseudocode (from bugfix.md)**:

```
FUNCTION isBugCondition()
  RETURN NOT (
    EXISTS E2E_test_device_registration_and_heartbeat_flow
    AND EXISTS E2E_test_offline_detection_60s_timeout
    AND EXISTS E2E_test_offline_to_online_reconexion
    AND EXISTS E2E_test_DRP_heartbeat_failure_detection
    AND EXISTS E2E_test_heartbeat_concurrent_handling
  )
END FUNCTION
```

**Acceptance Criteria**:

- [ ] Test escrito en `tests/e2e/device-heartbeat-e2e.test.ts`
- [ ] Test suite: "Bug Condition: Heartbeat E2E Missing"
- [ ] Test intenta 5 escenarios E2E básicos (register, heartbeat, offline, DRP, concurrency)
- [ ] Test corre con `npm run test:e2e -- device-heartbeat-e2e.test.ts`
- [ ] Test FALLA (esperado - bug exists actualmente) O PASA SI algún endpoint ya funciona
- [ ] Documentado: qué assertions fallan y por qué (en comentarios o console.log)
- [ ] Counterexamples documentados: ej "registerDevice + sendHeartbeat esperaba DB update pero no ocurrió"

**Sub-tasks**:

- [ ] 4.1 Crear archivo `tests/e2e/device-heartbeat-e2e.test.ts`
- [ ] 4.2 Importar `E2EHarness` desde `harness.ts`
- [ ] 4.3 Escribir describe block: "Bug Condition: E2E Missing"
- [ ] 4.4 Test 4.4a: "EXPLORE - Endpoint baseline (endpoints exist and respond)"
  - Register device
  - Generate JWT
  - Send heartbeat
  - Assert HTTP 200
  - Document: "endpoints respond OK"
- [ ] 4.5 Test 4.5b: "EXPLORE - DB update after heartbeat (expected: last_heartbeat updated)"
  - Register device
  - Send heartbeat with timestamp T
  - Query DB: SELECT last_heartbeat
  - Assert: last_heartbeat ≈ T (< 5 segundos skew)
  - Document: Si falla, qué pasó (NULL, old timestamp, etc)
- [ ] 4.6 Test 4.6c: "EXPLORE - Offline detection (expected: status = offline after 60s)"
  - Register device
  - Use fake timers: vi.useFakeTimers()
  - Advance time 65 segundos
  - Query DB: SELECT status
  - Assert: status = 'offline'
  - Document: Si falla, qué pasó (status still 'online', tabla no existe, etc)
- [ ] 4.7 Test 4.7d: "EXPLORE - DRP can detect heartbeat failure"
  - Register device
  - Simulate heartbeat failure (404, 500)
  - Query DRP status
  - Assert: DRP reports failure
  - Document: Si falla, qué pasó (DRP not accessible, doesn't track, etc)
- [ ] 4.8 Test 4.8e: "EXPLORE - Concurrent heartbeats (expected: DB consistent)"
  - Register device
  - Send 10 heartbeats concurrently
  - Query DB last_heartbeat
  - Assert: last_heartbeat = max timestamp (no lost updates)
  - Document: Si falla, qué pasó (race condition, locks, etc)
- [ ] 4.9 Agregar console.log de counterexamples para documentación
- [ ] 4.10 Ejecutar test: `npm run test:e2e -- device-heartbeat-e2e.test.ts`
  - Expected: Test puede PASAR (si endpoints ya funcionan) o FALLAR (si falta algo)
  - Documentar resultado: qué pasa, cuál es el estado actual
- [ ] 4.11 Mark task complete con notas: "Exploration DONE - Bug Condition identified as: [X test missing]"

**Expected Outcome**:

- Test runs sin crashes (incluso si assertions fallan)
- Se identifica qué funciona y qué no
- Se documentan counterexamples que muestran el gap actual

**Dependencies**: Harness from Task 3, Express running

**Reference**: `design.md` §Bug Details §Examples, `bugfix.md` §1.1-1.5

**Requirements Validated**: 1.1, 1.2, 1.3, 1.4, 1.5

---

## Phase 4: Preservation Tests

### ✅ Task 5: Write Preservation Property Tests (Before Fix)

**Status**: `[ ]`  
**Time Budget**: 120 minutos  
**Owner**: QA/Test Engineer

**Descripción**:
Escribir tests que validen el comportamiento existente (preservation requirements) que DEBE mantenerse igual.

**Purpose**: Establecer baseline de lo que NO debe romperse cuando se agreguen E2E tests.

**Key Concept**: Los tests deben correr en código SIN FIX y PASAR (confirman baseline works).

**Acceptance Criteria**:

- [ ] Tests escritos en suite separada: "Preservation: Existing Heartbeat Behavior"
- [ ] 5 property-based tests para los 5 preservation requirements
- [ ] Todos los tests PASAN en código actual (sin fix)
- [ ] Usa `fast-check` o similar para property-based testing
- [ ] Genera múltiples combinaciones de inputs (device_id, JWT, timestamps, nonces)
- [ ] Assertions corresponden a `design.md` §Preservation Requirements

**Property-Based Tests Required** (from `design.md` §Preservation Requirements):

1. **Property 1: Auth Preservation - Device JWT Validation**
   - _Requirement 3.1: Device JWT debe ser requerido y validado_
   - Property: `FOR ALL heartbeats_invalid_jwt, endpoint MUST reject with 401`
   - fast-check: genera JWTs con diferentes secretos/malformations
   - Assert: response.status === 401

2. **Property 2: Response Format Preservation - Valid Heartbeat Response**
   - _Requirement 3.1: Response debe tener campos `device.status` y `cached`_
   - Property: `FOR ALL heartbeats_valid, response MUST have {device.status, cached}`
   - fast-check: genera valid JWTs, múltiples device IDs
   - Assert: response.body.device.status exists, response.body.cached is boolean

3. **Property 3: Rate Limiting Preservation - 10 Heartbeats/60s**
   - _Requirement 3.1: Rate limiting debe enforcer 10 hb/60s_
   - Property: `FOR ALL 11_heartbeats_in_60s, endpoint MUST return 429 on 11th`
   - fast-check: genera secuencias de heartbeats
   - Assert: primeros 10 = 200, 11° = 429

4. **Property 4: Validation Preservation - Invalid Payload Rejection**
   - _Requirement 3.3: battery_level > 100 or < 0 MUST be rejected_
   - Property: `FOR ALL battery_level_invalid, endpoint MUST return 400`
   - fast-check: genera battery_level values (< 0, > 100, negative, >100)
   - Assert: response.status === 400, error message mentions "battery_level"

5. **Property 5: Timestamp Skew Preservation - Anti-Replay Protection**
   - _Requirement 3.4: Timestamp > 60s MUST be rejected_
   - Property: `FOR ALL timestamps_skew_gt_60s, endpoint MUST reject`
   - fast-check: genera timestamps con >60s de skew
   - Assert: response.status === 400 or 401, error mentions "timestamp"

**Sub-tasks**:

- [ ] 5.1 Instalar `fast-check` si no está (`npm install fast-check`)
- [ ] 5.2 Crear archivo `tests/e2e/device-heartbeat-preservation.test.ts` (o agregar suite a device-heartbeat-e2e.test.ts)
- [ ] 5.3 Describe block: "Preservation: Existing Heartbeat Behavior"
- [ ] 5.4 Test 5.4a: Property 1 - Auth Preservation
  - Usar `fc.string()` para generar JWTs inválidos
  - Enviar heartbeat con JWT inválido
  - Assert: 401 Unauthorized
- [ ] 5.5 Test 5.5b: Property 2 - Response Format Preservation
  - Generar valid heartbeats
  - Assert: response tiene `device.status` y `cached`
- [ ] 5.6 Test 5.6c: Property 3 - Rate Limiting Preservation
  - Usar `fc.integer()` para generar timestamps
  - Enviar 11 heartbeats en 60s
  - Assert: 10 pasan (200), 11° falla (429)
- [ ] 5.7 Test 5.7d: Property 4 - Validation Preservation
  - Generar payloads con battery_level inválido
  - Assert: 400 Bad Request
- [ ] 5.8 Test 5.8e: Property 5 - Timestamp Skew Preservation
  - Generar timestamps con >60s skew
  - Assert: 400 or 401 Unauthorized
- [ ] 5.9 Ejecutar tests: `npm run test:e2e -- device-heartbeat-preservation.test.ts`
  - Expected: TODOS LOS TESTS PASAN (confirms baseline)
- [ ] 5.10 Mark task complete: "Preservation baseline established"

**Expected Outcome**:

- 5 property-based tests escritos
- Todos pasan en código SIN fix (baseline)
- Serviran como regression tests post-fix

**Dependencies**: Harness from Task 3, fast-check library

**Reference**: `design.md` §Preservation Requirements, `bugfix.md` §3.1-3.6

**Requirements Validated**: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6

---

## Phase 5: Unit Tests

### ✅ Task 6: Write Unit Tests - Payload Validation & Crypto

**Status**: `[ ]`  
**Time Budget**: 90 minutos  
**Owner**: Test Engineer

**Descripción**:
Tests unitarios para validación de heartbeat payload y firma Ed25519 (sin HTTP calls).

**Acceptance Criteria**:

- [ ] Tests en `tests/unit/heartbeat-validation.test.ts` (NUEVA)
- [ ] 6+ test cases para validación
- [ ] Tests usan módulos que validan heartbeat payload (location: `server/routes/device-heartbeat.ts` o similar)
- [ ] Todos los tests PASAN
- [ ] Coverage >= 80% para validation logic

**Unit Tests Required**:

1. **Nonce Validation**
   - Nonce debe ser 64 caracteres hexadecimales
   - Assert: `valid_nonce = '0a1b2c...'` ✓, `invalid_nonce = 'xyz'` ✗

2. **Timestamp Validation**
   - Timestamp debe ser ISO 8601 válido
   - Timestamp no debe tener > 60s skew desde NOW
   - Assert: `timestamp = Date.now()` ✓, `timestamp = Date.now() - 70s` ✗

3. **Battery Level Validation**
   - battery_level debe estar [0, 100]
   - Assert: `battery = 50` ✓, `battery = 150` ✗, `battery = -1` ✗

4. **Signature Validation (Ed25519)**
   - Firma debe ser válida para el payload + nonce + timestamp
   - Assert: valid signature ✓, altered payload + valid signature ✗

5. **Device ID Validation**
   - Device ID debe existir en DB
   - Assert: `device_id = 'dev-123'` (exists) ✓, `device_id = 'dev-invalid'` (not exists) ✗

6. **Rate Limit Counter**
   - Redis counter debe incrementarse por heartbeat
   - Assert: counter = 1 after 1st, counter = 11 after 11th → 11th rejected

**Sub-tasks**:

- [ ] 6.1 Crear archivo `tests/unit/heartbeat-validation.test.ts`
- [ ] 6.2 Importar validation functions desde server code (ej: `validateNonce`, `validateTimestamp`)
- [ ] 6.3 Test 6.3a: Nonce validation (valid + invalid)
- [ ] 6.4 Test 6.4b: Timestamp validation (valid + skew > 60s)
- [ ] 6.5 Test 6.5c: Battery level validation (valid + out of range)
- [ ] 6.6 Test 6.6d: Signature validation (Ed25519)
- [ ] 6.7 Test 6.7e: Device ID validation (exists + not exists)
- [ ] 6.8 Test 6.8f: Rate limit counter (1st-10th pass, 11th fail)
- [ ] 6.9 Ejecutar: `npm run test -- tests/unit/heartbeat-validation.test.ts`
- [ ] 6.10 Verificar coverage: `npm run test:coverage` (>= 80%)
- [ ] 6.11 Mark complete: "Unit tests passing, coverage [X]%"

**Dependencies**: Server code modules, Redis (for rate limit test)

**Reference**: `design.md` §Testing Strategy §Unit Tests

---

## Phase 6: E2E Integration Tests

### ✅ Task 7: Write E2E Test - Happy Path

**Status**: `[ ]`  
**Time Budget**: 90 minutos  
**Owner**: QA/Test Engineer

**Descripción**:
E2E test completo del happy path: device registration → heartbeat → verify DB update within 5 seconds.

**Acceptance Criteria**:

- [ ] Test escrito en `tests/e2e/device-heartbeat-e2e.test.ts` (o mismo archivo)
- [ ] Test name: "E2E: Device Heartbeat Happy Path (Register → Heartbeat → DB Update)"
- [ ] Test verifica: HTTP 200, `last_heartbeat` updated, `status = 'online'`
- [ ] Timing assertion: DB update < 5 segundos
- [ ] Test PASA con harness helpers

**Test Flow**:

```
1. await harness.registerDevice(userId, 'phone')
   → device_id, device_uuid
2. await harness.generateDeviceJWT(userId, device_id)
   → JWT token
3. await harness.sendHeartbeat(device_id, JWT, {battery_level: 85, ...})
   → HTTP 200, response.device.status = 'online'
4. await harness.checkDeviceStatus(device_id)
   → SELECT last_heartbeat, status
   → Assert: last_heartbeat is recent (< 5s old), status = 'online'
5. Pass test ✓
```

**Sub-tasks**:

- [ ] 7.1 Crear test "E2E: Device Heartbeat Happy Path"
- [ ] 7.2 Register device via harness
- [ ] 7.3 Generate device JWT
- [ ] 7.4 Send heartbeat with valid payload
- [ ] 7.5 Assert HTTP response 200
- [ ] 7.6 Query DB and verify last_heartbeat updated
- [ ] 7.7 Assert last_heartbeat < 5 segundos old
- [ ] 7.8 Assert device.status = 'online'
- [ ] 7.9 Ejecutar test: `npm run test:e2e`
- [ ] 7.10 Mark complete: "Happy path E2E PASSING"

**Dependencies**: Harness, Express running, DB connected

**Reference**: `design.md` §Correctness Properties §Property 1, `bugfix.md` §2.1-2.3

**Requirements Validated**: 2.1, 2.2, 2.3

---

### ✅ Task 8: Write E2E Test - Offline Detection

**Status**: `[ ]`  
**Time Budget**: 90 minutos  
**Owner**: QA/Test Engineer

**Descripción**:
E2E test para offline detection: Device inactivo por 60+ segundos debe ser marcado como offline.

**Acceptance Criteria**:

- [ ] Test escrito en device-heartbeat-e2e.test.ts
- [ ] Test name: "E2E: Offline Detection (60s Timeout)"
- [ ] Test verifica: status = 'offline' después de 60s+ sin heartbeat
- [ ] Usa fake timers para simular 60s
- [ ] No espera 60 segundos reales

**Test Flow**:

```
1. vi.useFakeTimers()
2. await harness.registerDevice(userId, 'tablet')
   → device_id, last_heartbeat = NOW
3. await harness.sendHeartbeat(device_id, JWT) [T=0]
   → status = 'online'
4. vi.advanceTimersByTime(65 * 1000) [T=65s, simulated]
5. Trigger offline detection (background job or manual check)
   → simulating passage of time
6. await harness.checkDeviceStatus(device_id)
   → SELECT status, last_heartbeat
   → Assert: status = 'offline', last_heartbeat timestamp > 65s old
7. Pass test ✓
8. vi.useRealTimers() (cleanup)
```

**Sub-tasks**:

- [ ] 8.1 Crear test "E2E: Offline Detection (60s Timeout)"
- [ ] 8.2 Setup fake timers: `vi.useFakeTimers()`
- [ ] 8.3 Register device and send initial heartbeat
- [ ] 8.4 Record initial timestamp
- [ ] 8.5 Advance timers: `vi.advanceTimersByTime(65000)` (65 segundos)
- [ ] 8.6 Trigger offline detection (mechanism depends on code)
  - Si hay background job: esperar a que corra (puede requerir trigger manual)
  - Si es on-demand: llamar función directamente
- [ ] 8.7 Query DB: check device status
- [ ] 8.8 Assert: status = 'offline'
- [ ] 8.9 Assert: last_heartbeat > 65s old (ahora - last_heartbeat >= 65s)
- [ ] 8.10 Cleanup: `vi.useRealTimers()`
- [ ] 8.11 Ejecutar test
- [ ] 8.12 Mark complete: "Offline detection E2E PASSING"

**Dependencies**: Harness, Vitest fake timers, offline detection service running

**Reference**: `design.md` §Correctness Properties §Property 2, `bugfix.md` §2.2

**Requirements Validated**: 3.1, 3.2, 3.3

---

### ✅ Task 9: Write E2E Test - Reconexión (Offline → Online)

**Status**: `[ ]`  
**Time Budget**: 90 minutos  
**Owner**: QA/Test Engineer

**Descripción**:
E2E test para reconexión: Device offline debe volver a online cuando envía nuevo heartbeat.

**Acceptance Criteria**:

- [ ] Test escrito en device-heartbeat-e2e.test.ts
- [ ] Test name: "E2E: Device Reconexión (Offline → Online)"
- [ ] Test verifica: status transiciona de 'offline' a 'online'
- [ ] Usa fake timers para simular offline period

**Test Flow**:

```
1. vi.useFakeTimers()
2. Register device, send heartbeat [T=0]
   → status = 'online'
3. Advance timers 65s [T=65s]
   → Device marked offline (status = 'offline')
4. Send NEW heartbeat [T=65.5s]
   → Request includes new timestamp, valid JWT
   → Response: 200 OK, status = 'online'
5. Query DB
   → Assert: status = 'online', last_heartbeat = T+65.5s
6. Pass test ✓
7. vi.useRealTimers()
```

**Sub-tasks**:

- [ ] 9.1 Crear test "E2E: Device Reconexión (Offline → Online)"
- [ ] 9.2 Setup fake timers
- [ ] 9.3 Register, send heartbeat, mark offline (use Task 8 flow)
- [ ] 9.4 Verify status = 'offline'
- [ ] 9.5 Send NEW heartbeat while offline
- [ ] 9.6 Assert response HTTP 200
- [ ] 9.7 Assert response.device.status = 'online'
- [ ] 9.8 Query DB, assert status = 'online'
- [ ] 9.9 Cleanup timers
- [ ] 9.10 Ejecutar test
- [ ] 9.11 Mark complete: "Reconexión E2E PASSING"

**Dependencies**: Harness, fake timers, offline detection

**Reference**: `design.md` §Correctness Properties §Property 3, `bugfix.md` §2.3

**Requirements Validated**: 3.4, 3.5

---

### ✅ Task 10: Write E2E Test - DRP Integration & Concurrency

**Status**: `[ ]`  
**Time Budget**: 120 minutos  
**Owner**: QA/Test Engineer

**Descripción**:
Dos E2E tests finales:

1. DRP detects heartbeat failures (simular fallo de heartbeat, verificar DRP lo reporta)
2. Concurrent heartbeats from same device (verificar consistencia DB, no race conditions)

**Test 10A: DRP Heartbeat Failure Detection**

**Acceptance Criteria**:

- [ ] Test escrito: "E2E: DRP Detects Heartbeat Failure"
- [ ] Simula heartbeat failure (mock endpoint to return 500)
- [ ] Verifica DRP status via `/api/v1/drp/status`
- [ ] Assert: DRP reports heartbeat failure for this device

**Test Flow**:

```
1. Register device
2. Mock/intercept heartbeat endpoint to return 500 error
3. Attempt heartbeat send
   → Error 500
4. Query DRP status: GET /api/v1/drp/status
   → Assert: includes heartbeat_failures for this device_id
5. Pass test ✓
```

**Sub-tasks (DRP Test)**:

- [ ] 10A.1 Crear test "E2E: DRP Detects Heartbeat Failure"
- [ ] 10A.2 Register device
- [ ] 10A.3 Mock heartbeat endpoint to return 500 (use vi.mock or intercept)
- [ ] 10A.4 Call harness.sendHeartbeat, expect error
- [ ] 10A.5 Call harness.getDRPHealthStatus()
- [ ] 10A.6 Assert: DRP reports heartbeat failures
- [ ] 10A.7 Ejecutar test
- [ ] 10A.8 Mark complete: "DRP Integration E2E PASSING"

**Test 10B: Concurrent Heartbeats Isolation**

**Acceptance Criteria**:

- [ ] Test escrito: "E2E: Concurrent Heartbeats (Race Condition Prevention)"
- [ ] Envía 10+ heartbeats concurrentes desde mismo device
- [ ] Verifica: DB update consistente, last_heartbeat = max timestamp
- [ ] No lost updates

**Test Flow**:

```
1. Register device
2. Call harness.sendConcurrentHeartbeats(deviceId, 10)
   → Envía 10 heartbeats en paralelo (Promise.all)
   → Cada uno con timestamp distinto (T, T+1ms, T+2ms, ..., T+9ms)
3. Query DB
   → Assert: last_heartbeat = max(T+9ms)
   → Assert: status = 'online'
   → No "lost updates" (all 10 processed)
4. Pass test ✓
```

**Sub-tasks (Concurrency Test)**:

- [ ] 10B.1 Crear test "E2E: Concurrent Heartbeats (Race Condition Prevention)"
- [ ] 10B.2 Register device
- [ ] 10B.3 Generate 10 distinct JWTs (same device, different nonces)
- [ ] 10B.4 Call harness.sendConcurrentHeartbeats(deviceId, 10)
- [ ] 10B.5 Query DB, get last_heartbeat
- [ ] 10B.6 Assert: last_heartbeat = max of all timestamps
- [ ] 10B.7 Assert: no DB errors, all requests processed
- [ ] 10B.8 Ejecutar test
- [ ] 10B.9 Mark complete: "Concurrency E2E PASSING"

**Dependencies**: Harness, Express, DB, DRP (for DRP test), vi.mock (for error simulation)

**Reference**: `design.md` §Correctness Properties §Property 4-5, `bugfix.md` §2.4-2.5

**Requirements Validated**: 4.1, 4.2, 4.3, 5.1, 5.2

---

## Phase 7: CI/CD & Verification

### ✅ Task 11: CI/CD Integration & Full Test Run

**Status**: `[ ]`  
**Time Budget**: 60 minutos  
**Owner**: DevOps/Test Engineer

**Descripción**:
Asegurar que todos los E2E tests se ejecutan en CI/CD pipeline (GitHub Actions o equivalente).

**Acceptance Criteria**:

- [ ] Comando `npm run test:e2e` ejecuta todos los heartbeat tests
- [ ] CI/CD workflow (ej: `.github/workflows/e2e.yml`) incluye heartbeat tests
- [ ] Todos los tests pasan en CI/CD (no flakiness)
- [ ] Test report generado (coverage, timing)
- [ ] Documentación actualizada (README, docs)

**Sub-tasks**:

- [ ] 11.1 Verificar `npm run test:e2e` en package.json apunta a `tests/e2e/**/*.test.ts`
- [ ] 11.2 Ejecutar localmente: `npm run test:e2e` (todos pasan)
- [ ] 11.3 Revisar CI/CD workflow: `.github/workflows/e2e.yml` (o similar)
- [ ] 11.4 Si necesario, actualizar workflow para incluir heartbeat tests
- [ ] 11.5 Configurar test timeout (30s por test, 5 min total)
- [ ] 11.6 Configurar DB test connection string en secrets
- [ ] 11.7 Test coverage report: `npm run test:coverage -- tests/e2e/device-heartbeat-e2e.test.ts`
- [ ] 11.8 Crear documentación: `docs/HEARTBEAT_E2E_TESTING.md`
  - Qué tests existen
  - Cómo ejecutarlos localmente
  - Cómo debuggear si fallan
  - Timeouts esperados
- [ ] 11.9 Agregar a README: Link a heartbeat testing docs
- [ ] 11.10 Run final validation:
  - `npm run type-check` (TypeScript)
  - `npm run lint` (linting)
  - `npm run test:e2e` (E2E tests, all PASS)
  - `npm run build` (production build, if applicable)
- [ ] 11.11 Mark complete: "CI/CD Integration COMPLETE - Ready for Production"

**Dependencies**: npm, GitHub Actions (or CI system), test fixtures

**Reference**: `design.md` §Acceptance Criteria

---

## Test Execution Summary

| Task ID   | Task Name                  | Status | Time Budget            | Owner    | Dependencies |
| --------- | -------------------------- | ------ | ---------------------- | -------- | ------------ |
| 1         | Setup - Verify Endpoints   | `[ ]`  | 45 min                 | QA       | Server       |
| 2         | Setup - Configure Test Env | `[ ]`  | 30 min                 | Test Eng | Vitest       |
| 3         | Create Harness Helpers     | `[ ]`  | 90 min                 | Test Eng | Vitest, DB   |
| 4         | Bug Condition Exploration  | `[ ]`  | 120 min                | QA       | Harness      |
| 5         | Preservation Tests         | `[ ]`  | 120 min                | QA       | fast-check   |
| 6         | Unit Tests - Validation    | `[ ]`  | 90 min                 | Test Eng | Server code  |
| 7         | E2E - Happy Path           | `[ ]`  | 90 min                 | QA       | Harness      |
| 8         | E2E - Offline Detection    | `[ ]`  | 90 min                 | QA       | Harness      |
| 9         | E2E - Reconexión           | `[ ]`  | 90 min                 | QA       | Harness      |
| 10        | E2E - DRP & Concurrency    | `[ ]`  | 120 min                | QA       | Harness, DRP |
| 11        | CI/CD Integration          | `[ ]`  | 60 min                 | DevOps   | CI system    |
| **TOTAL** |                            |        | **~1100 min (18 hrs)** |          |              |

**Realistic Time**: ~8-10 horas (ejecutión lineal con paralelización limitada)

---

## Execution Notes

### Prerequisites

- [ ] Server (Express) running on port 3002
- [ ] Supabase Postgres connected
- [ ] Device JWT secret configured in `.env.test`
- [ ] Redis available (optional, can fallback to DB)
- [ ] DRP Orchestrator running (optional for DRP tests)

### Running Tests

**Local execution**:

```bash
# Setup
npm install
npm run dev &  # Start Express in background

# Run all tests
npm run test:e2e

# Run specific test file
npm run test:e2e -- device-heartbeat-e2e.test.ts

# Run with coverage
npm run test:coverage -- tests/e2e/device-heartbeat-e2e.test.ts

# Cleanup
npm run test:e2e:cleanup  # (if script exists, else manual DB cleanup)
```

**CI/CD execution**:

```bash
# In .github/workflows/e2e.yml or similar
npm run test:e2e
```

### Debugging Tips

- **Fake timers not working?**: Verify vitest config has `globals: true`
- **DB queries timeout?**: Check DATABASE_URL in `.env.test`
- **JWT validation fails?**: Verify DEVICE_JWT_SECRET matches server config
- **Concurrent test interference?**: Isolate each test (unique device_id per test)
- **DRP tests fail?**: Check if Rust Sidecar is running (`curl localhost:8080/health`)

### Cleanup

After running tests, cleanup test data:

```bash
# SQL cleanup (remove test devices)
DELETE FROM devices_unified WHERE device_id LIKE 'test-%' OR metadata->>'is_test' = 'true';
DELETE FROM verification_codes WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE 'test-%');
```

---

## Verification Checklist (Before Marking Complete)

- [ ] All 11 tasks completed and marked `[x]`
- [ ] All E2E tests pass: `npm run test:e2e` = ALL GREEN
- [ ] All unit tests pass: `npm run test` = ALL GREEN
- [ ] No TypeScript errors: `npm run type-check` = PASS
- [ ] No linting errors: `npm run lint` = PASS
- [ ] Test coverage >= 80% for heartbeat paths
- [ ] No flaky tests (run tests 3x, all pass consistently)
- [ ] CI/CD integration verified (tests run in GitHub Actions)
- [ ] Documentation updated (`docs/HEARTBEAT_E2E_TESTING.md` created)
- [ ] Preservation tests confirm no regressions (all old behavior unchanged)
- [ ] Bug condition tests confirm E2E coverage now exists
- [ ] Concurrent heartbeat test confirms no race conditions
- [ ] Offline detection test confirms 60s timeout works
- [ ] Reconexión test confirms offline→online transition works
- [ ] DRP integration test confirms failure detection works
- [ ] Ready for Production ✅

---

## References

- **Spec Bugfix**: `.kiro/specs/device-heartbeat-e2e-verification/bugfix.md`
- **Spec Design**: `.kiro/specs/device-heartbeat-e2e-verification/design.md`
- **Server Heartbeat Routes**: `server/routes/` (grep for `heartbeat`)
- **Device Agent**: `device-agent/main.py`
- **DRP Orchestrator**: `rust-sidecar/src/orchestrator/`
- **Test Fixtures**: `tests/e2e/fixtures.ts` (created in Task 2)
- **Harness**: `tests/e2e/harness.ts` (created in Task 3)

---

_Tasks created: 2026-10-01 | Ready for execution | Follow AGENTS.md Protocol of Tarea for execution order._
