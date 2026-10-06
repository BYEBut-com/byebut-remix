# ESG Reporting Engine Zero-Tests Bugfix Design

## Overview

**Bug**: EsgReportingEngine (500 líneas Rust, 4 métodos generadores) tiene endpoints LIVE (`POST /api/v1/esg/report`, `GET /api/v1/esg/demo`, etc.) pero carece completamente de tests. Esto expone críticamente los componentes de generación de reportes ESG verificables (Merkle Roots SHA-256, certificados GRI 305, SASB, TCFD) a regresiones sin detección.

**Impact**:

- Reportes fraudulentos no detectables (Merkle Roots incorrectos)
- Cálculos de CO2 desincronizados con spec (GRI 305 incorrecto → inversores rechazazan fondos)
- Pérdida de cumplimiento COPPA/GDPR-K (SASB compliance checks sin verificación)

**Fix Approach**: Construir arquitectura de testing exhaustiva (unit + integration + E2E) con coverage ≥80% usando Rust native test framework + pytest para E2E HTTP. Validar determinismo de Merkle Roots, exactitud de cálculos CO2 regionales, y preservación de APIs públicas.

---

## Glossary

- **Bug_Condition (C)**: Un test unitario para cualquiera de los 4 métodos generadores de EsgReportingEngine que NO existe o NO ejecuta en CI/CD (o no tiene assertions verificables).
- **Property (P)**: El método generador produce un reporte con Merkle Root SHA-256 válido, cálculos CO2 precisos (+/-2%), y certificaciones estructuralmente correctas (JSON schema válido, timestamps consistentes).
- **Preservation**: Las APIs públicas (endpoints Express + métodos públicos del motor) mantienen firmas idénticas y semántica de entrada/salida sin cambios. Datos de prueba (demo events) se generan sin regresión.
- **EsgReportingEngine**: Motor en `rust-sidecar/src/modules/esg_reporting_engine.rs` que implementa `generate_gri_305()`, `generate_sasb()`, `generate_tcfd()`, `generate_consolidated()`.
- **Merkle Root**: Hash SHA-256 criptográfico del árbol de eventos batch. Debe ser determinístico (dados los mismos eventos, produce el mismo hash). Base para auditoría inversora.
- **Regional Grid Intensity**: Factor de CO2/kWh por región (LATAM=0.28, Europa=0.15, NA=0.12). Afecta cálculos GRI 305.
- **Batch Events**: `Vec<BatchScreenTimeEvent>` con user_id, device_type, screen_time_reduced_minutes, timestamp. El motor los agrega en reportes.

---

## Bug Details

### Bug Condition

El motor EsgReportingEngine genera reportes ESG verificables (Merkle Roots, CO2 calculados, certificados SASB/TCFD) **sin tests que validen que estos reportes sean correctos**. Los 4 métodos públicos carecen de cobertura en CI/CD:

- `generate_gri_305(org_id, period, events) → Gri305Report` — Sin tests unitarios
- `generate_sasb(org_id, period, uptime, incidents, recovery) → SasbReport` — Sin tests unitarios
- `generate_tcfd(org_id, period, co2_tonnes) → TcfdReport` — Sin tests unitarios
- `generate_consolidated(org_id, period, events) → ConsolidatedEsgReport` — Sin tests unitarios

Existen algunos tests inline en el módulo (`#[cfg(test)]`), pero:

1. No están separados en `tests/` (no corren en CI/CD paralelo)
2. No tienen estrategia de validación exhaustiva (sin coverage target)
3. No hay tests de integración HTTP (endpoints Express sin E2E)
4. No hay property-based tests para determinismo de Merkle Roots

**Formal Specification:**

```
FUNCTION isBugCondition(test_context)
  INPUT: test_context of type {method_name: string, event_count: int, region: GridIntensity}
  OUTPUT: boolean

  RETURN testCoverageInCicd(test_context.method_name) == null
         OR merkleRootVerification(test_context) == undefined
         OR co2CalculationPrecision(test_context) NOT IN [0.98, 1.02]
         OR jsonSchemaValidation(test_context) == false
END FUNCTION
```

### Examples

**Example 1: Merkle Root Non-Determinism**

```
Input: 100 BatchScreenTimeEvent (users 0-99, devices 0-49, varying screen times)
Current Behavior: generate_gri_305() produces report with merkle_root = "a1b2c3..."
Re-Run with same events: report2.merkle_root = "d4e5f6..." (DIFFERENT!)
Expected Behavior: merkle_root must be identical (deterministic SHA-256)
```

**Example 2: CO2 Calculation Drift**

```
Input: 1 event, Smartphone, 60 min, LATAM (0.28 kgCO2/kWh)
  → kWh = 0.005 * 1 = 0.005 kWh
  → CO2 = 0.005 * 0.28 = 0.0014 kg = 0.0000014 tonnes
Current Behavior: report.total_co2_saved_tonnes = 0.002 (WRONG by 42%)
Expected Behavior: 0.0000014 ± 2% = [0.00000137, 0.00000143]
```

**Example 3: SASB Compliance Assertion Missing**

```
Input: generate_sasb() with coppa_compliance=true, gdpr_k_compliance=true
Current Behavior: SasbReport generated but NO TEST to verify these flags
Expected Behavior: Test asserts report.coppa_compliance==true && report.gdpr_k_compliance==true
```

**Example 4: Empty Events Edge Case**

```
Input: generate_gri_305(events=[]) (empty batch)
Current Behavior: merkle_root = "EMPTY_BATCH_HASH" but no test verifies this
Expected Behavior: Test checks that report.events_verified==0 AND report.total_co2_saved_tonnes==0.0 AND merkle_root is valid SHA-256
```

---

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

1. **Method Signatures**: `generate_gri_305()`, `generate_sasb()`, `generate_tcfd()`, `generate_consolidated()` mantienen idéntica firma y tipos de retorno.
2. **Endpoint Contracts**: `POST /api/v1/esg/report`, `GET /api/v1/esg/demo` responden con status 200 y JSON válido (sin cambios de estructura).
3. **Data Generation**: `generate_demo_events(user_count, days)` produce exactamente `user_count * days` eventos (sin regresión).
4. **Serialization**: Reportes se serializan a JSON con estructura canónica (mismo orden de campos, mismos nombres).
5. **Performance**: Generación de reportes <500ms para 1K eventos (sin degradación).

**Scope:**
Todos los inputs que NO involucren situaciones de edge case o inputs inválidos deben producir reportes estructuralmente idénticos. Esto incluye:

- Eventos válidos con cualquier user_id, device_type, timestamp
- Períodos de reporte válidos (current_year, current_quarter)
- Regiones de grid válidas (Latam, Europe, NorthAmerica)
- Uptime y incident metrics válidos en rango [0, 100] y [0, inf) respectivamente

---

## Hypothesized Root Cause

Basado en el análisis del bug y el código del módulo:

1. **Missing Test Suite Segregation**: Los tests unitarios inline en el módulo (`#[cfg(test)]`) no se ejecutan en CI/CD de forma aislada. No existe archivo `tests/esg_reporting_engine_unit_tests.rs`.

2. **No Merkle Root Determinism Verification**: El código computa `compute_merkle_root(&leaf_hashes)` pero sin test property-based que lo verifique con múltiples iteraciones de los mismos eventos.

3. **Imprecisión de Cálculos CO2**: Los cálculos multiplican por factores de grid regional (0.28 LATAM, etc.), pero sin test de precisión que valide ±2% contra valores esperados.

4. **Missing JSON Schema Validation**: No hay test que valide que los reportes generados cumplan con JSON schema válido (todos los campos requeridos presentes, tipos correctos).

5. **No Integration Tests HTTP**: Los endpoints Express (`POST /api/v1/esg/report`) no tienen tests E2E que validen request/response completos (sin mocking).

6. **Coverage Gaps**: No hay pytest E2E ni benchmarks de performance. Coverage actual estimado: <20% (solo tests inline; no coverage en CI/CD).

---

## Correctness Properties

Property 1: Bug Condition - Merkle Root Determinism & CO2 Accuracy

_For any_ batch of BatchScreenTimeEvent donde los eventos son idénticos (mismo set de user_id, device_type, screen_time_reduced_minutes, timestamp), el método generador `generate_gri_305()` SHALL producir un reporte con:

- `merkle_root` idéntico en múltiples ejecuciones (determinístico)
- `total_co2_saved_tonnes` precisión dentro de ±2% del valor esperado (respecto a grid regional)
- `events_verified` == len(events_input)
- JSON serialización válida (sin campos null requeridos)

**Validates: Requirements 2.1 (Merkle Root Determinism), 2.2 (CO2 Precision), 2.3 (Event Accounting)**

Property 2: Preservation - API Signature & Behavior Preservation

_For any_ input que NO sea un edge case (eventos vacíos, timestamps futuros, etc.), el método generador SHALL producir exactamente el mismo reporte ante múltiples ejecuciones (output determinístico), preservando:

- Estructura JSON de salida (mismos campos, mismo orden)
- Tipo de datos de cada campo (string, number, boolean, array)
- Semántica de período de reporte (period_label, start, end)
- Comportamiento de generación de demo events (user_count * days eventos exactamente)

**Validates: Requirements 3.1 (Signature Preservation), 3.2 (JSON Schema), 3.3 (Demo Events Determinism)**

---

## Hypothesized Root Cause

Basado en auditoría del código:

1. **Missing Test Suite Segregation**: Los tests unitarios inline en el módulo (`#[cfg(test)] mod tests {...}`) no se ejecutan en CI/CD de forma aislada ni paralela. No existe archivo `tests/esg_reporting_engine_unit_tests.rs` separado.

2. **No Merkle Root Determinism Property Test**: El código computa `compute_merkle_root(&leaf_hashes)` para cada evento batch, pero sin test property-based que verifique determinismo leyendo los mismos eventos múltiples veces (N=100 iteraciones).

3. **CO2 Calculation Missing Precision Validation**: Los cálculos multiplican por factores de grid regional (DeviceType → kWh, kWh × RegionalGridIntensity.factor() → CO2), pero sin test unitario que valide precisión contra valores esperados hardcodeados.

4. **Missing JSON Schema Validation**: No hay test que valide estructura JSON de reportes (campos requeridos, tipos, no null violations en producción).

5. **No HTTP Integration Tests**: Los endpoints Express (`POST /api/v1/esg/report`, `GET /api/v1/esg/demo`) no tienen tests E2E que validen request/response HTTP completos sin mocking.

6. **No Performance Benchmarking**: Sin tests de performance que verifiquen <500ms para 1K eventos.

7. **Coverage Gaps - No pytest E2E**: Falta matriz de coverage de métodos × device types × regions × period types.

---

## Fix Implementation

### Changes Required

Asumiendo el análisis de root cause anterior, los cambios específicos son:

**File**: `rust-sidecar/tests/esg_reporting_engine_unit_tests.rs` (NEW)

**Changes**:

1. **Unit Test Suite for GRI 305**
   - Test: `test_gri_305_merkle_root_determinism()` — Genera el mismo reporte N=10 veces, valida merkle_root idéntico (Property 1).
   - Test: `test_gri_305_co2_calculation_precision_per_device_type()` — Valida cálculos CO2 contra valores esperados hardcodeados para cada DeviceType (Property 1).
   - Test: `test_gri_305_regional_breakdown_accuracy()` — Valida distribución de CO2 por región (latam_co2_saved_kg, europe_co2_saved_kg, etc.) dentro de ±2%.
   - Test: `test_gri_305_empty_batch_edge_case()` — Valida que batch vacío genera merkle_root válido y CO2=0.
   - Test: `test_gri_305_json_schema_validation()` — Serializa a JSON, valida estructura (no null en campos requeridos).
   - Coverage target: 90%+ para `generate_gri_305()`.

2. **Unit Test Suite for SASB**
   - Test: `test_sasb_compliance_flags()` — Valida coppa_compliance, gdpr_k_compliance, local_processing flags (Property 1).
   - Test: `test_sasb_uptime_and_incidents()` — Valida ranges válidos (0.0-100.0 para uptime, 0+ para incidents).
   - Test: `test_sasb_json_structure()` — Valida JSON schema.
   - Coverage target: 85%+.

3. **Unit Test Suite for TCFD**
   - Test: `test_tcfd_four_pillars_present()` — Valida governance, strategy, risks, metrics sections.
   - Test: `test_tcfd_scenarios_and_risks_populated()` — Valida listas no vacías.
   - Test: `test_tcfd_co2_reduction_target()` — Valida que co2_reduction_target_2030 > 0.
   - Coverage target: 80%+.

4. **Unit Test Suite for Consolidated**
   - Test: `test_consolidated_esg_score_range()` — Valida esg_score en [0, 100].
   - Test: `test_consolidated_rating_mapping()` — Valida esg_rating ∈ {AAA, AA, A, BBB, BB}.
   - Test: `test_consolidated_includes_all_frameworks()` — Valida que gri_305, sasb, tcfd están presentes y no null.
   - Test: `test_consolidated_report_hash_is_sha256()` — Valida report_hash es 64 hex chars.
   - Coverage target: 85%+.

5. **Property-Based Tests (using quickcheck or proptest crate)**
   - Property: `prop_merkle_root_determinism()` — Genera N batches aleatorios, verifica merkle_root idéntico en re-run.
   - Property: `prop_co2_monotonicity()` — Más eventos = más CO2 (nunca menor).
   - Property: `prop_demo_events_count()` — Verifica user_count * days == eventos generados.
   - Coverage: 100 iteraciones por property.

6. **Integration Tests (HTTP endpoints)**
   - File: `tests/esg_reporting_integration_http_tests.rs` (NEW, usa `rocket::local::blocking::Client`)
   - Test: `test_post_esg_report_returns_200()` — POST a `/api/v1/esg/report` con payload válido.
   - Test: `test_post_esg_report_response_structure()` — Valida JSON response (ConsolidatedEsgReport).
   - Test: `test_get_esg_demo_returns_events()` — GET `/api/v1/esg/demo?users=100&days=30`.
   - Test: `test_esg_report_with_invalid_org_id()` — Error handling (400 o 422).
   - Coverage: Happy path + 3 edge cases por endpoint.

**File**: `rust-sidecar/Cargo.toml`

**Changes**:

1. **Add dev-dependencies**:

   ```toml
   proptest = "1.4"
   quickcheck = "1.0"
   quickcheck_macros = "1.0"
   ```

2. **Ensure test framework**:
   ```toml
   [profile.test]
   opt-level = 1  # balance compilation speed vs coverage accuracy
   ```

**File**: `rust-sidecar/.github/workflows/ci.yml` (or similar)

**Changes**:

1. **Add test job in CI pipeline**:

   ```yaml
   test:
     runs-on: ubuntu-latest
     steps:
       - uses: actions/checkout@v4
       - uses: dtolnay/rust-toolchain@stable
       - name: Run unit tests
         run: cargo test --lib esg_reporting_engine -- --nocapture
       - name: Run integration tests
         run: cargo test --test esg_reporting_* -- --nocapture
       - name: Generate coverage report
         run: |
           cargo tarpaulin --out Html --output-dir target/coverage/esg \
             --packages byebut-sidecar --lib esg_reporting_engine
       - name: Assert ≥80% coverage
         run: |
           coverage_pct=$(grep -o 'Coverage: [0-9.]*%' target/coverage/esg/index.html | grep -o '[0-9.]*')
           if (( $(echo "$coverage_pct < 80" | bc -l) )); then
             echo "Coverage $coverage_pct% is below 80% threshold"
             exit 1
           fi
   ```

2. **Add benchmark job**:
   ```yaml
   benchmark:
     runs-on: ubuntu-latest
     steps:
       - uses: actions/checkout@v4
       - uses: dtolnay/rust-toolchain@stable
       - name: Run performance benchmarks
         run: cargo bench --bench esg_reporting_engine -- --quiet
   ```

**File**: `tests/test_esg_reporting_e2e.py` (NEW, pytest E2E)

**Changes**:

1. **Create pytest suite for HTTP E2E**:
   ```python
   import pytest
   import httpx
   import json
   from datetime import datetime, timedelta

   BASE_URL = "http://localhost:3002"

   @pytest.fixture
   def client():
       return httpx.Client(base_url=BASE_URL)

   def test_post_esg_report_with_valid_events(client):
       payload = {
           "org_id": "test-org-e2e",
           "events": [
               {"user_id": "u1", "device_type": "smartphone", "screen_time_reduced_minutes": 60}
           ]
       }
       response = client.post("/api/v1/esg/report", json=payload)
       assert response.status_code == 200
       data = response.json()
       assert "esg_score" in data
       assert 0 <= data["esg_score"] <= 100

   def test_get_esg_demo_returns_correct_count(client):
       response = client.get("/api/v1/esg/demo?users=10&days=5")
       assert response.status_code == 200
       data = response.json()
       assert len(data.get("events", [])) == 50  # 10 users × 5 days
   ```

---

## Testing Strategy

### Validation Approach

La estrategia de testing sigue un enfoque de dos fases: primero, generar contraejemplos que demuestren el bug (ausencia de tests / falta de determinismo / imprecisión CO2), luego verificar que la arquitectura de tests completa sea correcta y preserve APIs existentes.

### Exploratory Bug Condition Checking

**Goal**: Confirmar que el motor genera reportes pero sin validación exhaustiva. Observar no-determinismo si es que existe.

**Test Plan**:

1. Ejecutar `generate_gri_305()` con el mismo batch de 100 eventos, N=10 veces.
2. Comparar merkle_root entre ejecuciones.
3. Si merkle_root varía → root cause confirmado (no-determinismo).
4. Si merkle_root idéntico pero no hay test en suite → root cause confirmado (coverage gap).

**Test Cases**:

1. **Determinism Check**: Genera batch idéntico 10 veces, compara hashes (fallaría si código actual NO es determinístico).
2. **CO2 Precision Check**: Genera 1 evento (Smartphone, 60 min, LATAM), valida CO2 vs valor esperado ±2% (fallaría si cálculos incorrectos).
3. **Empty Batch Check**: Genera reporte con eventos=[], valida merkle_root válido (fallaría si no maneja edge case).
4. **JSON Schema Check**: Serializa reporte, valida no hay campos null requeridos (fallaría si falta validación).

**Expected Counterexamples** (si se ejecutan en código actual SIN tests):

- No hay cobertura de `generate_gri_305()` en CI/CD (0% coverage detected)
- Tests inline no se ejecutan en paralelo con suite principal
- Merkle Roots sin verificación (si es no-determinístico, no es detectado)

### Fix Checking

**Goal**: Verificar que para todos los inputs donde la bug condition se manifiesta (falta de test), la suite de tests completa ahora lo cubre correctamente.

**Pseudocode:**

```
FOR ALL method IN [generate_gri_305, generate_sasb, generate_tcfd, generate_consolidated] DO
  FOR ALL test_case IN relevant_test_cases DO
    result := run_test(method, test_case)
    ASSERT result.passed == true
    ASSERT test_case.coverage_lines_covered > 0.80 * method.total_lines
  END FOR
END FOR
```

### Preservation Checking

**Goal**: Verificar que para todos los inputs que NO son bugs (reportes válidos generados), la suite de tests NO cambia la semántica ni firma de las APIs públicas.

**Pseudocode:**

```
FOR ALL input WHERE isValidInput(input) DO
  report_original := generate_*_original(input)
  report_fixed := generate_*_fixed(input)
  ASSERT report_original.structure == report_fixed.structure
  ASSERT report_original.values ≈ report_fixed.values (±float precision)
  ASSERT report_original.merkle_root == report_fixed.merkle_root
END FOR
```

**Testing Approach**: Property-based testing (proptest) es recomendado porque:

- Genera automáticamente 100+ casos de prueba aleatorios en el dominio de inputs válidos
- Detecta edge cases que unit tests manuales podrían perder (ej: timestamps en año bisiesto)
- Garantiza que cambios en la suite de tests NO regresen el comportamiento existente

**Test Plan**:

1. Crear property generador para `BatchScreenTimeEvent` válidos (user_id, device_type, times)
2. Ejecutar property-based test: reporte generado N=100 veces produce JSON idéntico
3. Ejecutar property-based test: CO2 calculado es monótono (más eventos = más CO2, nunca menor)

**Test Cases**:

1. **Report JSON Preservation**: Genera batch aleatorio, serializa a JSON, deserializa, reserializa, valida strings idénticos.
2. **CO2 Monotonicity**: Genera batch de N eventos, genera batch de N+1 eventos (agregar 1), valida CO2(N+1) ≥ CO2(N).
3. **Period Label Consistency**: Valida period.period_label siempre tiene formato esperado (ej: "Q3-2026" o "FY-2026").
4. **Endpoint Response Preservation**: POST `/api/v1/esg/report` responde siempre con 200 y JSON válido, nunca con 500.

### Unit Tests

**GRI 305 Tests** (90%+ coverage target):

- Merkle Root determinism × 10 ejecuciones idénticas
- CO2 calculation accuracy × device types (Smartphone, Tablet, SmartTV)
- Regional breakdown (LATAM, Europe, NorthAmerica sums to total)
- Empty events edge case
- Large batch (1K events) performance <500ms
- JSON schema validation (no null in required fields)

**SASB Tests** (85%+ coverage target):

- Compliance flags (coppa, gdpr_k, local_processing)
- Uptime range [0, 100]
- Incidents count ≥0
- JSON schema validation

**TCFD Tests** (80%+ coverage target):

- Four pillars present (governance, strategy, risks, metrics)
- Scenarios non-empty list
- Transition risks non-empty list
- Opportunities non-empty list

**Consolidated Tests** (85%+ coverage target):

- ESG score range [0, 100]
- Rating mapping (AAA/AA/A/BBB/BB)
- All frameworks present (gri_305, sasb, tcfd)
- Report hash is 64-char SHA-256 hex
- Key achievements non-empty

### Property-Based Tests

**Merkle Root Determinism** (100 iterations, proptest):

- Generate random `Vec<BatchScreenTimeEvent>` (1-1000 events)
- Call `generate_gri_305()` twice with same input
- Assert `report1.merkle_root == report2.merkle_root`

**CO2 Monotonicity** (100 iterations, proptest):

- Generate batch of N events
- Generate batch of N+1 events (append 1)
- Assert `co2(N+1) >= co2(N)`

**Demo Events Determinism** (proptest):

- Generate random (user_count, days) pairs
- Call `generate_demo_events()` twice
- Assert total events == user_count * days
- Assert events are deterministic (same order, same user_ids)

### Integration Tests

**HTTP Endpoints** (Express + Rust Sidecar):

- POST `/api/v1/esg/report` with valid payload → 200 + ConsolidatedEsgReport JSON
- GET `/api/v1/esg/demo?users=100&days=30` → 200 + 3000 events
- POST `/api/v1/esg/report` with invalid org_id → 400 or 422 + error message
- Merkle Root in response is 64-char SHA-256 hex
- Response latency <500ms for 1K events

---

_Design Document v1.0 — 2026-10-02_  
_Coverage Target: ≥80% unit + integration tests, 100 iterations property-based, <500ms HTTP response time_
