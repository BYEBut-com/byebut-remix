# CONTRACT: Sprint 1 Testing Infrastructure (1-7 Sep 2026)

**Estado**: 🚧 ACTIVO  
**Fecha inicio**: 2026-09-01  
**Fecha target**: 2026-09-07  
**Ejecutor**: Kiro IMPLEMENTER  
**Milestone**: Heartbeat @ scale + Payments tested

---

## CONTEXTO

**Estado actual (28 Ago 2026):**

- ✅ Heartbeat endpoint funcional (POST /api/v1/devices/heartbeat)
- ✅ Payments Stripe + MercadoPago implementados (85% completo)
- ✅ Python Device Agent funcional (70% completo)
- ❌ NO hay pytest infrastructure en device-agent/
- ❌ NO hay E2E stress test de heartbeat a escala (100+ devices)
- ❌ Payment flow NO está testeado end-to-end

**Objetivo Sprint 1:** Crear infraestructura de testing robusta para validar:

1. Heartbeat a escala (100+ concurrent devices)
2. Payment flow completo (Stripe + MP)
3. Python device agent con pytest suite

---

## SCOPE: Qué se toca

### ✅ TOCAR

#### TEST-A: E2E Heartbeat Stress (100+ devices)

- **tests/stress/heartbeat-stress.test.ts** (NUEVO)
  - Simular 100+ devices concurrentes enviando heartbeats
  - Medir latencia p50, p95, p99
  - Verificar DB updates correctos
  - Verificar RLS enforcement (devices aislados por user_id)
  - Verificar rate limiting NO bloquea requests legítimos

- **scripts/heartbeat-load-gen.ts** (NUEVO)
  - Script CLI para generar carga de heartbeats
  - Flags: --devices, --duration, --interval, --backend-url
  - Output: CSV con timings + success rate

#### TEST-B: Payment Flow Completo

- **tests/e2e/payment-flow-stripe.test.ts** (NUEVO)
  - Flow: Create checkout → Simulate webhook → Verify subscription in DB
  - Test casos: monthly, annual, upgrades, downgrades
  - Test prorating calculations

- **tests/e2e/payment-flow-mercadopago.test.ts** (MEJORAR)
  - Expandir `server/tests/mercadoPago.e2e.test.ts` existente
  - Agregar: refunds, cancellations, webhook idempotency real
  - Agregar: family subscription flow

- **tests/e2e/payment-dual-provider.test.ts** (NUEVO)
  - Test switching entre Stripe y MP para mismo user
  - Verificar external_reference único cross-provider

#### AGENT-A: Python Pytest Suite

- **device-agent/pytest.ini** (NUEVO)
  - Config: testpaths = tests/, markers, coverage config

- **device-agent/conftest.py** (NUEVO)
  - Fixtures: mock backend, mock Redis, mock Supabase
  - Fixture: temporary agent state file
  - Fixture: mock Windows enforcement (no requiere admin)

- **device-agent/tests/test_registration.py** (NUEVO)
  - Test `register_device()` con backend mock
  - Test Ed25519 keypair generation
  - Test error handling (backend down, invalid response)

- **device-agent/tests/test_heartbeat.py** (NUEVO)
  - Test `send_heartbeat()` con signature válida
  - Test fail-closed logic (3 failed heartbeats → block)
  - Test unlock token renewal

- **device-agent/tests/test_enforcement.py** (NUEVO)
  - Test `block_network()` y `unblock_network()` (mocked)
  - Test enforcement rules parsing
  - Test curfew enforcement

- **device-agent/tests/test_screen_time.py** (NUEVO)
  - Test Windows screen time tracker (mocked win32api)
  - Test telemetry reporting

- **device-agent/requirements-dev.txt** (NUEVO)
  - pytest>=8.0.0
  - pytest-asyncio>=0.21.0
  - pytest-mock>=3.12.0
  - pytest-cov>=4.1.0

### 🚫 NO TOCAR

- `server/routes/devices-unified.ts` (ya funcional, NO refactorizar)
- `server/routes/payments.ts` (ya funcional, NO refactorizar)
- `server/routes/stripe.ts` (ya funcional, NO refactorizar)
- `device-agent/main.py` (NO cambiar lógica core, solo tests)
- `supabase/migrations/` (NO crear nuevas migraciones)
- `landing-next/` (NO tocar frontend todavía)
- `rust-sidecar/` (NO tocar)

---

## TICKETS

### T1 — Setup pytest infrastructure (device-agent/)

**Files:**

- `device-agent/pytest.ini`
- `device-agent/conftest.py`
- `device-agent/requirements-dev.txt`

**Success criteria:**

- `pytest` ejecuta sin errores (aunque no haya tests todavía)
- Fixtures básicos definidos: `mock_backend`, `mock_state_file`
- Coverage reporting configurado

**Estimado:** 2h

---

### T2 — Python tests: Registration

**File:** `device-agent/tests/test_registration.py`

**Tests a implementar:**

- `test_register_device_success()` - Happy path
- `test_register_device_generates_keypair()` - Verifica Ed25519 keys
- `test_register_device_backend_error()` - Backend 500
- `test_register_device_missing_parent_id()` - Falla explícitamente
- `test_register_device_saves_state()` - Verifica persistence

**Success criteria:**

- 5 tests passing
- Coverage > 80% de `register_device()` function

**Estimado:** 3h

---

### T3 — Python tests: Heartbeat

**File:** `device-agent/tests/test_heartbeat.py`

**Tests a implementar:**

- `test_send_heartbeat_success()` - Happy path con signature
- `test_send_heartbeat_fail_closed()` - 3 failures → auto-block
- `test_send_heartbeat_token_renewal()` - Unlock token refresh
- `test_send_heartbeat_signature_validation()` - Ed25519 signature correcta
- `test_send_heartbeat_backend_locked()` - Backend response locked

**Success criteria:**

- 5 tests passing
- Coverage > 80% de `send_heartbeat()` function

**Estimado:** 4h

---

### T4 — Python tests: Enforcement

**File:** `device-agent/tests/test_enforcement.py`

**Tests a implementar:**

- `test_block_network_windows()` - Mock Windows Firewall
- `test_unblock_network_windows()` - Mock unblock
- `test_fetch_enforcement_rules()` - Parse backend response
- `test_enforce_curfew()` - Time-based blocking

**Success criteria:**

- 4 tests passing
- NO requiere permisos admin (todo mocked)

**Estimado:** 3h

---

### T5 — Python tests: Screen Time

**File:** `device-agent/tests/test_screen_time.py`

**Tests a implementar:**

- `test_screen_time_tracker_init()` - Inicialización correcta
- `test_screen_time_tracker_records_usage()` - Mock win32api
- `test_screen_time_telemetry_reporting()` - Envía a backend

**Success criteria:**

- 3 tests passing
- Mock win32api correctamente

**Estimado:** 2h

---

### T6 — E2E Heartbeat Stress Test (100+ devices)

**File:** `tests/stress/heartbeat-stress.test.ts`

**Test scenario:**

- Crear 100 test users en Supabase (usar supabaseAdmin)
- Registrar 100 devices (1 por user)
- Enviar heartbeats concurrentes (Promise.all con 100 requests)
- Medir: latency p50/p95/p99, success rate, DB consistency

**Success criteria:**

- 100 devices registrados correctamente
- 100 heartbeats procesados sin rate limiting
- p95 latency < 500ms
- 100% success rate
- DB verification: 100 rows con last_heartbeat actualizado
- RLS verification: user A NO puede ver devices de user B

**Estimado:** 4h

---

### T7 — Load Generator Script (CLI)

**File:** `scripts/heartbeat-load-gen.ts`

**CLI flags:**

- `--devices <number>` - Número de devices (default: 10)
- `--duration <seconds>` - Duración del test (default: 60)
- `--interval <ms>` - Intervalo entre heartbeats (default: 30000)
- `--backend-url <url>` - URL del backend (default: http://localhost:3001)

**Output:** CSV con columnas: timestamp, device_id, latency_ms, success

**Success criteria:**

- Script ejecutable: `tsx scripts/heartbeat-load-gen.ts --devices 10 --duration 30`
- CSV generado con datos correctos

**Estimado:** 2h

---

### T8 — E2E Payment Flow Stripe

**File:** `tests/e2e/payment-flow-stripe.test.ts`

**Tests a implementar:**

- `test_stripe_checkout_monthly()` - Create session → webhook → verify DB
- `test_stripe_checkout_annual()` - Con 20% descuento
- `test_stripe_upgrade_plan()` - De 10 seats a 60 seats (tier change)
- `test_stripe_webhook_idempotency()` - Mismo evento 2 veces → 1 subscription

**Success criteria:**

- 4 tests passing
- Mock de Stripe API (usar `stripe-mock` o nock)
- Verificar tabla `subscriptions` actualizada correctamente

**Estimado:** 4h

---

### T9 — E2E Payment Flow Mercado Pago (mejorar existente)

**File:** `server/tests/mercadoPago.e2e.test.ts` (ya existe, expandir)

**Agregar:**

- Test de refund flow completo
- Test de cancellation con audit log
- Test de family subscription (free → premium upgrade)
- Test de webhook idempotency REAL (no solo Redis mock)

**Success criteria:**

- 4 nuevos tests agregados
- Todos los tests passing (incluidos los existentes)

**Estimado:** 3h

---

### T10 — E2E Dual Provider Test

**File:** `tests/e2e/payment-dual-provider.test.ts`

**Test scenario:**

- User A crea subscription con Stripe (US region)
- User B crea subscription con MercadoPago (LATAM region)
- Verificar external_reference únicos
- Verificar tabla `subscriptions` diferencia payment_provider
- Test edge case: User intenta crear 2 subscriptions (1 Stripe + 1 MP) → debe fallar

**Success criteria:**

- 3 tests passing
- Verificar integridad de external_reference cross-provider

**Estimado:** 3h

---

## SUCCESS CRITERIA - MILESTONE

### ✅ SPRINT 1 COMPLETADO SI:

1. **TEST-A - Heartbeat @ Scale**
   - ✅ `tests/stress/heartbeat-stress.test.ts` passing con 100 devices
   - ✅ Script `heartbeat-load-gen.ts` funcional
   - ✅ p95 latency < 500ms
   - ✅ 100% success rate en stress test
   - ✅ RLS verificado (aislamiento entre users)

2. **TEST-B - Payment Flow**
   - ✅ `tests/e2e/payment-flow-stripe.test.ts` con 4 tests passing
   - ✅ `server/tests/mercadoPago.e2e.test.ts` con 4 nuevos tests
   - ✅ `tests/e2e/payment-dual-provider.test.ts` con 3 tests passing
   - ✅ Total: 11 tests E2E de payments passing

3. **AGENT-A - Python Pytest**
   - ✅ pytest infrastructure setup completo
   - ✅ `tests/test_registration.py` - 5 tests passing
   - ✅ `tests/test_heartbeat.py` - 5 tests passing
   - ✅ `tests/test_enforcement.py` - 4 tests passing
   - ✅ `tests/test_screen_time.py` - 3 tests passing
   - ✅ Total: 17 tests passing
   - ✅ Coverage report: overall > 70%

### Métricas finales:

- **Total tests nuevos:** 11 (E2E payments) + 17 (Python) + 1 (stress) = **29 tests**
- **Coverage Python:** > 70%
- **Heartbeat stress:** 100 devices @ p95 < 500ms

---

## NOTAS

### Prioridades dentro del Sprint 1:

1. **CRÍTICO**: AGENT-A (pytest setup) - Sin esto, no hay base para testing
2. **CRÍTICO**: TEST-A (heartbeat stress) - Valida que el core funciona a escala
3. **IMPORTANTE**: TEST-B (payments) - Valida revenue stream

### Dependencias:

- Backend debe estar corriendo en http://localhost:3001
- Supabase debe estar accessible (DATABASE_URL en .env)
- Redis debe estar corriendo (o fallback a in-memory OK para tests)

### No bloquear en:

- Redis no disponible → usar in-memory fallback (OK para tests)
- Stripe TEST keys → usar stripe-mock o nock
- MercadoPago TEST keys → ya configurado en .env.test

---

**ESTE CONTRATO REEMPLAZA `.kiro/trace/contracts/ACTIVE.md` DURANTE SPRINT 1**

_Última actualización: 2026-08-28_
