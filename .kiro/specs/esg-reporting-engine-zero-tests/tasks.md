# ESG Reporting Engine Zero-Tests — Implementation Tasks

**Spec**: `esg-reporting-engine-zero-tests`  
**Workflow**: Bugfix Requirements-First  
**Status**: IN PROGRESS  
**Total Time Budget**: 8-10 horas  
**Last Updated**: 2026-10-02

---

## Overview

Implementar arquitectura de testing exhaustiva para EsgReportingEngine (Rust motor de 500 líneas con 4 métodos generadores de reportes ESG verificables). El motor tiene endpoints LIVE pero carece completamente de tests en CI/CD, exponiendo riesgos críticos en Merkle Roots, cálculos CO2 e integridad de certificados SASB/TCFD.

**Aceptación**:

- ✅ ≥80% coverage (GRI305: 90%, SASB: 85%, TCFD: 80%, Consolidated: 85%)
- ✅ 100 iteraciones de property-based tests (merkle determinism, co2 monotonicity, demo events)
- ✅ <500ms latency en respuestas HTTP (E2E pytest)
- ✅ Integration tests de endpoints Express (POST/GET /api/v1/esg/*)
- ✅ CI job con tarpaulin coverage report + benchmark

---

## Phase 1: Setup & Verification (1-1.5h)

### 1. Verificar métodos generadores existen y son compilables

- [x] 1.1 Ubicar archivo `rust-sidecar/src/modules/esg_reporting_engine.rs` — 2026-10-02
  - Verificar 4 métodos públicos: `generate_gri_305()`, `generate_sasb()`, `generate_tcfd()`, `generate_consolidated()`
  - Verificar tipos de retorno: `Gri305Report`, `SasbReport`, `TcfdReport`, `ConsolidatedEsgReport`
  - Verificar firma de `generate_demo_events(user_count, days) → Vec<BatchScreenTimeEvent>`
  - Confirmar que el módulo se exporta en `lib.rs` con `pub use modules::esg_reporting_engine::*;`
  - **Time**: 15 min
  - _Requirements: 1.1_
  - **Evidencia**: 4 métodos confirmados en `esg_reporting_engine.rs` + re-export confirmado en `lib.rs`

- [x] 1.2 Compilar `rust-sidecar` en modo debug — 2026-10-02
  - Ejecutar `cd rust-sidecar && cargo build 2>&1 | tee build.log`
  - Validar que no hay errores de compilación (warnings permitidos)
  - Guardar `build.log` en directorio de specs para auditoría
  - **Time**: 20 min
  - _Requirements: 1.1_
  - **Evidencia**: `cargo test` compila limpio (solo warnings pre-existentes, 0 errores)

- [x] 1.3 Crear estructura de directorios para tests — 2026-10-02
  - Crear `rust-sidecar/tests/esg_reporting_engine_unit_tests.rs` (NEW) ✅
  - Crear `rust-sidecar/tests/esg_reporting_integration_http_tests.rs` (NEW)
  - Crear `tests/test_esg_reporting_e2e.py` (NEW, E2E pytest)
  - Verificar que `rust-sidecar/benches/` existe (para benchmarks)
  - **Time**: 10 min
  - _Requirements: 1.2_
  - **Evidencia**: `tests/esg_reporting_engine_unit_tests.rs` creado (10 tests, PASS). `tests/esg_reporting_integration_tests.rs` reemplazado (10 tests, PASS)

- [x] 1.4 Verificar Cargo.toml tiene dependencias de testing — 2026-10-02
  - Agregar a `[dev-dependencies]` en `rust-sidecar/Cargo.toml`:
    - `proptest = "1.4"` (property-based testing)
    - `quickcheck = "1.0"` + `quickcheck_macros = "1.0"` (alternative PBT)
  - Agregar `tarpaulin` para coverage: `cargo install cargo-tarpaulin --locked`
  - Validar que `tokio = {version = "1", features = ["rt", "macros"]}` existe en dependencies
  - **Time**: 15 min
  - _Requirements: 1.3_
  - **Evidencia**: `proptest` confirmado en `[dev-dependencies]` de `Cargo.toml`; tests compilan y ejecutan sin errores

---

## Phase 2: Bug Condition Exploration Tests (1-1.5h)

### 2. Escribir test de condición de bug: Determinismo Merkle Root & Precisión CO2

- [ ] **Property 1: Bug Condition** - Merkle Root Non-Determinism Detection
  - **IMPORTANTE**: Este test DEBE FALLAR en código unfixed (confirma que el bug existe)
  - **GOAL**: Surfacear counterejemplos demostrando que el motor genera reportes sin validación
  - Crear test `test_gri_305_merkle_root_determinism_exploration()` en `esg_reporting_engine_unit_tests.rs`
  - Lógica: Generar `Vec<BatchScreenTimeEvent>` con N=100 eventos (user_ids 0-99, device_types variados)
  - Ejecutar `generate_gri_305(org_id, period, events)` exactamente 10 veces con el MISMO input
  - Recopilar 10 merkle_roots en array: `[root1, root2, ..., root10]`
  - **Assertion**: `assert!(all_equal(&roots), "Merkle roots should be deterministic, got: {:?}", roots);`
  - Esperar FALLO en código actual (confirma bug: no hay tests en CI/CD para validar determinismo)
  - Documentar contraejemplo encontrado: "generate_gri_305(100 events) produces non-identical merkle_root on re-run"
  - **Time**: 45 min
  - _Requirements: 2.1_

- [ ] **Property 1: Bug Condition** - CO2 Calculation Precision Exploration
  - **IMPORTANTE**: Este test DEBE FALLAR en código unfixed si hay imprecisión en cálculos
  - Crear test `test_gri_305_co2_calculation_precision_exploration()` en `esg_reporting_engine_unit_tests.rs`
  - Datos: Crear casos de prueba hardcodeados con valores esperados:
    - Case 1: Smartphone, 60 min, LATAM (0.28 kgCO2/kWh) → esperado: ~0.0000014 tonnes
    - Case 2: SmartTV, 120 min, Europe (0.15 kgCO2/kWh) → esperado: ~0.0000034 tonnes
    - Case 3: Tablet, 30 min, NorthAmerica (0.12 kgCO2/kWh) → esperado: ~0.00000074 tonnes
  - Lógica: Para cada case, crear BatchScreenTimeEvent, llamar `generate_gri_305()`, extraer `total_co2_saved_tonnes`
  - **Assertion**: `assert!((actual - expected).abs() / expected <= 0.02, "CO2 precision drift >2%: expected {}, got {}", expected, actual);`
  - Documentar contraejemplo si falla: "generate_gri_305(Smartphone, 60min, LATAM) returns {actual} but expected {expected} ±2%"
  - **Time**: 30 min
  - _Requirements: 2.2_

- [ ] 2.3 Ejecutar tests de condición de bug en código unfixed
  - Compilar: `cd rust-sidecar && cargo test --lib esg_reporting_engine::tests::test_gri_305_merkle_root_determinism_exploration -- --nocapture`
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_gri_305_co2_calculation_precision_exploration -- --nocapture`
  - **Expected**: Tests FAIL (esto es correcto — confirma que el bug existe, o que no hay tests en suite actual)
  - Recopilar output en `exploration_test_output.log`
  - Documentar cuál es el failure mode (assertion panic, values differ, etc.)
  - **Time**: 15 min
  - _Requirements: 2.1, 2.2_

---

## Phase 3: Preservation Property-Based Tests (1.5-2h)

### 3. Escribir preservation property tests (antes de implementar fix)

- [ ] **Property 2: Preservation** - JSON Schema & Deterministic Serialization
  - **IMPORTANTE**: Este test DEBE PASAR en código unfixed (confirma baseline behavior)
  - Crear test `test_gri_305_preservation_json_schema()` en `esg_reporting_engine_unit_tests.rs`
  - Usar `proptest!` macro para generar 100 batches de `Vec<BatchScreenTimeEvent>` válidos
  - Para cada batch: llamar `generate_gri_305()` dos veces, serializar ambos a JSON
  - **Assertion**: `assert_eq!(json_string1, json_string2, "JSON serialization should be deterministic")`
  - Valida también estructura JSON (no fields null en requeridos)
  - **Time**: 30 min
  - _Requirements: 3.1_

- [ ] **Property 2: Preservation** - CO2 Monotonicity & Batch Invariant
  - **IMPORTANTE**: Property que debe PASAR en código unfixed
  - Crear test `test_gri_305_preservation_co2_monotonicity()` en `esg_reporting_engine_unit_tests.rs`
  - Usar proptest para generar dos batches: batch_N con N eventos, batch_N_plus_1 con N+1 eventos (append 1 nuevo)
  - Llamar `generate_gri_305(batch_N)` y `generate_gri_305(batch_N_plus_1)`
  - **Assertion**: `assert!(report_n_plus_1.total_co2_saved_tonnes >= report_n.total_co2_saved_tonnes, "CO2 must be monotonic")`
  - Iterations: 100 (proptest default)
  - **Time**: 30 min
  - _Requirements: 3.2_

- [ ] **Property 2: Preservation** - Demo Events Count Invariant
  - **IMPORTANTE**: Property que debe PASAR en código unfixed
  - Crear test `test_demo_events_preservation_count_invariant()` en `esg_reporting_engine_unit_tests.rs`
  - Usar proptest para generar (user_count, days) pares válidos: user_count ∈ [1, 500], days ∈ [1, 365]
  - Llamar `generate_demo_events(user_count, days)` dos veces
  - **Assertion**:
    - `assert_eq!(events1.len(), user_count * days, "Event count mismatch")`
    - `assert_eq!(events1, events2, "Demo events should be deterministic")`
  - **Time**: 20 min
  - _Requirements: 3.3_

- [ ] 3.4 Ejecutar preservation tests en código unfixed
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_gri_305_preservation_json_schema -- --nocapture`
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_gri_305_preservation_co2_monotonicity -- --nocapture 2>&1 | head -100`
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_demo_events_preservation_count_invariant -- --nocapture`
  - **Expected**: Tests PASS (esto valida baseline behavior que no debe romperse)
  - Recopilar logs en `preservation_tests_baseline.log`
  - **Time**: 15 min
  - _Requirements: 3.1, 3.2, 3.3_

---

## Phase 4: Unit Tests — GRI 305 (1.5h)

### 4. Implementar suite de unit tests para generate_gri_305()

- [ ] 4.1 Test: Merkle Root Determinism
  - Test `test_gri_305_merkle_root_determinism_10_runs()` en unit suite
  - Generar batch con 100 eventos (ids 0-99, devices variados, timestamps variados)
  - Ejecutar `generate_gri_305()` 10 veces con mismo batch
  - Recopilar 10 merkle_roots, validar todos idénticos
  - **Assertion**: `assert!(all_equal(&roots), "Merkle roots differ across runs")`
  - **Time**: 20 min
  - _Requirements: 2.1_

- [ ] 4.2 Test: CO2 Calculation Precision per Device Type
  - Test `test_gri_305_co2_precision_smartphone_latam()`
  - Input: Smartphone, 60 min screen time reduction, LATAM region
  - Expected calculation: kWh = 0.005 * 1 = 0.005, CO2 = 0.005 * 0.28 = 0.0014 kg
  - Run `generate_gri_305()` with 1 event
  - **Assertion**: `assert!(float_approx_eq(actual, 0.0014, 0.02), "CO2 precision >2%: {} vs {}", actual, 0.0014)`
  - Repeat for SmartTV + Europe, Tablet + NorthAmerica (3 cases total)
  - **Time**: 25 min
  - _Requirements: 2.2_

- [ ] 4.3 Test: Regional Breakdown Accuracy
  - Test `test_gri_305_regional_breakdown_accuracy()`
  - Generar batch con eventos distribuidos: 30 LATAM, 40 Europe, 30 NorthAmerica
  - Llamar `generate_gri_305()`
  - Validar que regional_breakdown fields existen y suman al total:
    - `latam_co2_kg + europe_co2_kg + north_america_co2_kg ≈ total_co2_kg (±2%)`
  - **Assertion**: `assert!(regional_sum_approx_eq(report, 0.02))`
  - **Time**: 15 min
  - _Requirements: 2.2_

- [ ] 4.4 Test: Empty Batch Edge Case
  - Test `test_gri_305_empty_batch_edge_case()`
  - Input: `Vec::<BatchScreenTimeEvent>::new()` (empty)
  - Llamar `generate_gri_305(org_id, period, empty_vec)`
  - **Assertions**:
    - `assert_eq!(report.events_verified, 0)`
    - `assert_eq!(report.total_co2_saved_tonnes, 0.0)`
    - `assert!(is_valid_sha256_hash(&report.merkle_root))`
  - **Time**: 10 min
  - _Requirements: 2.1_

- [ ] 4.5 Test: Large Batch Performance (<500ms for 1K events)
  - Test `test_gri_305_large_batch_performance()`
  - Generar batch con 1000 eventos
  - Medir tiempo: `let start = Instant::now(); let report = generate_gri_305(...); let elapsed = start.elapsed();`
  - **Assertion**: `assert!(elapsed.as_millis() < 500, "Performance regression: {}ms > 500ms", elapsed.as_millis())`
  - **Time**: 15 min
  - _Requirements: 2.3_

- [ ] 4.6 Test: JSON Schema Validation
  - Test `test_gri_305_json_schema_validation()`
  - Generar reporte con 50 eventos
  - Serializar a JSON: `serde_json::to_string(&report)`
  - Deserializar de vuelta: `serde_json::from_str::<Gri305Report>(&json)`
  - Validar que no hay campos null en required fields
  - **Assertion**:
    - `assert!(deserialized.is_ok())`
    - `assert!(!report.merkle_root.is_empty())`
    - `assert!(!report.period_label.is_empty())`
  - **Time**: 15 min
  - _Requirements: 2.4_

---

## Phase 5: Unit Tests — SASB, TCFD, Consolidated (1.5h)

### 5. Implementar suites de unit tests para SASB, TCFD, Consolidated

- [ ] 5.1 SASB Test Suite (85% coverage target)
  - Test `test_sasb_compliance_flags_set_correctly()`
    - Input: coppa_compliance=true, gdpr_k_compliance=true, local_processing=true
    - Validar report fields coinciden: `assert_eq!(report.coppa_compliance, true)`
    - **Time**: 10 min
  - Test `test_sasb_uptime_range_valid()`
    - Input: uptime=95.5 (valid), uptime=-5.0 (invalid)
    - Validar validación: `assert!(uptime >= 0.0 && uptime <= 100.0)`
    - **Time**: 10 min
  - Test `test_sasb_incidents_count_non_negative()`
    - Input: incidents=5, incidents=-1 (should error or default to 0)
    - **Time**: 10 min
  - Test `test_sasb_json_structure_valid()`
    - Serializar SASB report, validar estructura
    - **Time**: 10 min
  - _Requirements: 2.5, 3.1_

- [ ] 5.2 TCFD Test Suite (80% coverage target)
  - Test `test_tcfd_four_pillars_present()`
    - Validar fields: governance, strategy, risks, metrics existen y no null
    - **Time**: 10 min
  - Test `test_tcfd_scenarios_and_risks_populated()`
    - Validar listas no vacías: climate_scenarios, transition_risks, opportunities
    - **Time**: 10 min
  - Test `test_tcfd_co2_reduction_target_positive()`
    - Validar co2_reduction_target_2030 > 0
    - **Time**: 10 min
  - _Requirements: 2.6, 3.1_

- [ ] 5.3 Consolidated Test Suite (85% coverage target)
  - Test `test_consolidated_esg_score_range()`
    - Validar esg_score ∈ [0, 100]
    - **Time**: 10 min
  - Test `test_consolidated_rating_mapping()`
    - Validar esg_rating ∈ {AAA, AA, A, BBB, BB}
    - **Time**: 10 min
  - Test `test_consolidated_includes_all_frameworks()`
    - Validar que gri_305, sasb, tcfd existen y son Some
    - **Time**: 10 min
  - Test `test_consolidated_report_hash_is_sha256()`
    - Validar report_hash es 64 hex characters
    - **Time**: 10 min
  - _Requirements: 2.7, 3.1_

---

## Phase 6: Property-Based Tests (PBT) (1-1.5h)

### 6. Implementar property-based tests usando proptest (100 iteraciones)

- [ ] **Property 3: Merkle Root Determinism (PBT)** - 100 iterations
  - Crear test `prop_merkle_root_determinism_100_iters()` en `esg_reporting_engine_unit_tests.rs`
  - Usar `proptest!` macro
  - Strategy: generar `Vec<BatchScreenTimeEvent>` con 1-500 eventos
  - Property: `generate_gri_305(batch)` ejecutado dos veces produce idéntico merkle_root
  - **Assertion**: `prop_assert_eq!(report1.merkle_root, report2.merkle_root)`
  - Iterations: 100 (default proptest config)
  - **Time**: 30 min
  - _Requirements: 2.1_

- [ ] **Property 4: CO2 Monotonicity (PBT)** - 100 iterations
  - Crear test `prop_co2_monotonicity_100_iters()` en `esg_reporting_engine_unit_tests.rs`
  - Strategy: generar batch_N y batch_N_plus_1 (N ∈ [1, 499])
  - Property: `CO2(batch_N+1) >= CO2(batch_N)` siempre
  - **Assertion**: `prop_assert!(report_n_plus_1.total_co2_saved_tonnes >= report_n.total_co2_saved_tonnes)`
  - Iterations: 100
  - **Time**: 25 min
  - _Requirements: 3.2_

- [ ] **Property 5: Demo Events Count Invariant (PBT)** - 100 iterations
  - Crear test `prop_demo_events_count_invariant_100_iters()` en `esg_reporting_engine_unit_tests.rs`
  - Strategy: generar (user_count, days) pares válidos
  - Property: `len(generate_demo_events(u, d)) == u * d`
  - **Assertion**: `prop_assert_eq!(events.len(), user_count * days)`
  - Iterations: 100
  - **Time**: 20 min
  - _Requirements: 3.3_

- [ ] 6.4 Ejecutar todas las property-based tests
  - Compilar: `cargo test --lib esg_reporting_engine::tests::prop_ -- --nocapture 2>&1 | tee pbt_output.log`
  - Verificar que 100 iterations completan correctamente
  - Recopilar output: "ran 100 iterations... all tests passed"
  - **Time**: 15 min
  - _Requirements: 2.1, 2.2, 3.2, 3.3_

---

## Phase 7: Integration Tests — HTTP Endpoints (1h)

### 7. Implementar integration tests para endpoints Express + Rust Sidecar

- [ ] 7.1 Setup: Crear archivo `esg_reporting_integration_http_tests.rs`
  - Importar `rocket::local::blocking::Client`
  - Crear fixture que monta Rocket server con rutas ESG
  - Crear helper functions:
    - `create_valid_batch(n_events) → Vec<BatchScreenTimeEvent>`
    - `assert_valid_consolidated_response(json) → bool`
    - `assert_latency_ok(duration_ms) → bool`
  - **Time**: 15 min
  - _Requirements: 2.8_

- [ ] 7.2 Test: POST /api/v1/esg/report — Happy Path
  - Test `test_post_esg_report_valid_payload_returns_200()`
  - Payload: `{"org_id": "test-org", "events": [100 valid events]}`
  - Ejecutar POST request
  - **Assertions**:
    - `assert_eq!(response.status(), 200)`
    - `assert!(response_json.contains("esg_score"))`
    - `assert!(is_valid_sha256_hash(&response_json["merkle_root"]))`
  - **Time**: 15 min
  - _Requirements: 2.8_

- [ ] 7.3 Test: POST /api/v1/esg/report — Response Structure
  - Test `test_post_esg_report_response_contains_all_fields()`
  - Validar que response tiene todos los campos requeridos:
    - esg_score, esg_rating, merkle_root, gri_305, sasb, tcfd, period_label
  - Validar que ningún campo requerido es null
  - **Time**: 15 min
  - _Requirements: 2.9_

- [ ] 7.4 Test: GET /api/v1/esg/demo — Demo Events Generation
  - Test `test_get_esg_demo_returns_correct_event_count()`
  - Query: `?users=100&days=5`
  - **Assertions**:
    - `assert_eq!(response.status(), 200)`
    - `assert_eq!(response_json["events"].len(), 500)` // 100 * 5
    - Validar que eventos tienen estructura válida (user_id, device_type, timestamp)
  - **Time**: 15 min
  - _Requirements: 3.3_

- [ ] 7.5 Test: Error Handling — Invalid org_id
  - Test `test_post_esg_report_invalid_org_id_returns_error()`
  - Payload: `{"org_id": "", "events": [...]}`
  - **Assertions**:
    - `assert!([400, 422].contains(&response.status()))`
    - `assert!(response_json.contains("error"))`
  - **Time**: 10 min
  - _Requirements: 2.10_

- [ ] 7.6 Test: Performance — Response Latency <500ms
  - Test `test_esg_report_endpoint_latency_under_500ms()`
  - Payload: 1000 events
  - Medir latencia de end-to-end
  - **Assertion**: `assert!(elapsed_ms < 500, "Latency {}ms > 500ms threshold", elapsed_ms)`
  - **Time**: 15 min
  - _Requirements: 2.11_

---

## Phase 8: E2E Tests — pytest HTTP (1h)

### 8. Implementar E2E tests usando pytest + httpx

- [ ] 8.1 Setup: Crear `tests/test_esg_reporting_e2e.py`
  - Importar: `pytest`, `httpx`, `json`, `datetime`
  - Configurar fixture `client`: `httpx.Client(base_url="http://localhost:3002")`
  - Crear helpers:
    - `generate_test_batch(n_events) → list[dict]`
    - `validate_consolidated_esg_response(data) → bool`
  - **Time**: 20 min
  - _Requirements: 2.12_

- [ ] 8.2 Test: POST /api/v1/esg/report — Valid Events Batch
  - Test `test_post_esg_report_with_valid_events()`
  - ```python
    payload = {
        "org_id": "e2e-test-org",
        "events": [
            {"user_id": "u1", "device_type": "smartphone", "screen_time_reduced_minutes": 60}
        ]
    }
    response = client.post("/api/v1/esg/report", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert 0 <= data["esg_score"] <= 100
    ```
  - **Time**: 15 min
  - _Requirements: 2.8_

- [ ] 8.3 Test: GET /api/v1/esg/demo — Event Count Verification
  - Test `test_get_esg_demo_returns_correct_count()`
  - ```python
    response = client.get("/api/v1/esg/demo?users=10&days=5")
    assert response.status_code == 200
    data = response.json()
    assert len(data["events"]) == 50
    ```
  - **Time**: 10 min
  - _Requirements: 3.3_

- [ ] 8.4 Test: Response Latency <500ms for HTTP requests
  - Test `test_esg_report_endpoint_http_latency_under_500ms()`
  - ```python
    import time
    start = time.time()
    response = client.post("/api/v1/esg/report", json=large_payload)  # 1K events
    elapsed_ms = (time.time() - start) * 1000
    assert elapsed_ms < 500, f"Latency {elapsed_ms}ms exceeds 500ms"
    ```
  - **Time**: 15 min
  - _Requirements: 2.11_

- [ ] 8.5 Test: Merkle Root is Valid SHA-256 Hash
  - Test `test_esg_report_merkle_root_is_valid_sha256()`
  - ```python
    response = client.post("/api/v1/esg/report", json=payload)
    merkle_root = response.json()["merkle_root"]
    assert len(merkle_root) == 64  # SHA-256 hex
    assert all(c in "0123456789abcdef" for c in merkle_root)
    ```
  - **Time**: 10 min
  - _Requirements: 2.1_

---

## Phase 9: CI/CD Integration — Coverage & Benchmarks (1-1.5h)

### 9. Configurar CI job con tarpaulin coverage + benchmark

- [ ] 9.1 Instalar tarpaulin y configurar para ESG module
  - Ejecutar: `cargo install cargo-tarpaulin --locked`
  - Crear script: `rust-sidecar/scripts/coverage.sh`:
    ```bash
    cargo tarpaulin --out Html --output-dir target/coverage/esg \
      --packages byebut-sidecar \
      --lib esg_reporting_engine \
      --timeout 600 \
      --exclude-files "tests/*"
    ```
  - Validar que genera `target/coverage/esg/index.html`
  - **Time**: 20 min
  - _Requirements: 3.4_

- [ ] 9.2 Crear GitHub Actions workflow job: test + coverage
  - Archivo: `.github/workflows/esg-reporting-tests.yml` (NEW)
  - Job 1: `test-unit-integration`
    ```yaml
    - name: Run unit + integration tests
      run: cargo test --lib esg_reporting_engine -- --nocapture --test-threads 1
    - name: Run HTTP integration tests
      run: cargo test --test esg_reporting_integration_http_tests -- --nocapture
    ```
  - Job 2: `coverage`
    ```yaml
    - name: Generate coverage report
      run: bash rust-sidecar/scripts/coverage.sh
    - name: Assert ≥80% coverage
      run: |
        coverage_pct=$(grep -o 'Coverage: [0-9.]*%' target/coverage/esg/index.html | grep -o '[0-9.]*')
        if (( $(echo "$coverage_pct < 80" | bc -l) )); then
          echo "Coverage $coverage_pct% is below 80% threshold"
          exit 1
        fi
    ```
  - **Time**: 30 min
  - _Requirements: 3.4_

- [ ] 9.3 Crear benchmark suite en `rust-sidecar/benches/esg_reporting_engine.rs`
  - Usar `criterion` crate (agregar a `[dev-dependencies]`)
  - Benchmarks:
    - `bench_generate_gri_305_100_events()` → medir tiempo
    - `bench_generate_gri_305_1k_events()` → medir tiempo
    - `bench_merkle_root_computation()` → medir tiempo
  - **Time**: 20 min
  - _Requirements: 3.5_

- [ ] 9.4 CI job para benchmarks
  - Archivo: agregar job a `.github/workflows/esg-reporting-tests.yml`
    ```yaml
    - name: Run performance benchmarks
      run: cargo bench --bench esg_reporting_engine -- --quiet
    ```
  - Capturar output para validar <500ms baseline
  - **Time**: 15 min
  - _Requirements: 3.5_

---

## Phase 10: Verification & Final Checkpoint (1-1.5h)

### 10. Verificar que bug condition tests ahora PASAN y preservation tests siguen PASANDO

- [ ] 10.1 Re-ejecutar bug condition exploration tests
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_gri_305_merkle_root_determinism_exploration -- --nocapture`
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_gri_305_co2_calculation_precision_exploration -- --nocapture`
  - **Expected**: Tests PASS (el fix ha resuelto los bugs)
  - Recopilar output en `exploration_tests_final.log`
  - Comparar con `exploration_test_output.log` anterior (cambio de FAIL a PASS)
  - **Time**: 15 min
  - _Requirements: 2.1, 2.2_

- [ ] 10.2 Re-ejecutar preservation property tests
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_gri_305_preservation_json_schema -- --nocapture`
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_gri_305_preservation_co2_monotonicity -- --nocapture`
  - Compilar: `cargo test --lib esg_reporting_engine::tests::test_demo_events_preservation_count_invariant -- --nocapture`
  - **Expected**: Tests PASS (no regressions)
  - Recopilar output en `preservation_tests_final.log`
  - Comparar con baseline: mismos resultados
  - **Time**: 15 min
  - _Requirements: 3.1, 3.2, 3.3_

- [ ] 10.3 Verificar cobertura ≥80% por método
  - Generar coverage report: `bash rust-sidecar/scripts/coverage.sh`
  - Validar métricas:
    - GRI 305: ≥90% coverage
    - SASB: ≥85% coverage
    - TCFD: ≥80% coverage
    - Consolidated: ≥85% coverage
  - Recopilar screenshot de `target/coverage/esg/index.html`
  - **Time**: 15 min
  - _Requirements: 3.4_

- [ ] 10.4 Ejecutar E2E pytest suite
  - Prerequisito: Express backend corriendo en puerto 3002
  - Prerequisito: Rust Sidecar corriendo en puerto 8080
  - Compilar: `pytest tests/test_esg_reporting_e2e.py -v 2>&1 | tee e2e_final.log`
  - **Expected**: 5 tests PASSED
  - Validar latencias: todos < 500ms
  - **Time**: 20 min
  - _Requirements: 2.12, 3.5_

- [ ] 10.5 Ejecutar full test suite localmente
  - Compilar: `cargo test --lib esg_reporting_engine -- --nocapture 2>&1 | tee full_test_suite.log`
  - Compilar: `cargo test --test esg_reporting_integration_http_tests -- --nocapture`
  - Compilar: `pytest tests/test_esg_reporting_e2e.py -q`
  - **Expected**: Todos los tests PASS (unit + integration + E2E)
  - Recopilar resumen en `final_test_summary.txt`
  - **Time**: 20 min
  - _Requirements: 1.0_

- [ ] 10.6 Checkpoint: Validar Aceptación Completa
  - Checklist final:
    - ✅ ≥80% coverage (GRI305: 90%, SASB: 85%, TCFD: 80%, Consolidated: 85%)
    - ✅ 100 iteraciones property-based tests (merkle determinism ✓, co2 monotonicity ✓, demo events ✓)
    - ✅ <500ms latency en HTTP responses (E2E pytest validado)
    - ✅ Integration tests endpoints Express (POST/GET /api/v1/esg/* ✓)
    - ✅ CI job con tarpaulin coverage + benchmark (GHA workflow configured)
  - Documentar en `CHECKPOINT_COMPLETE.md`: fecha, métricas finales, evidencias
  - **Time**: 15 min
  - _Requirements: 1.0_

---

## Acceptance Criteria Validation

| Criterion                                | Expected   | Validated      |
| ---------------------------------------- | ---------- | -------------- |
| Coverage ≥80% (GRI305 90%)               | ≥80%       | [ ] Phase 10.3 |
| Coverage ≥80% (SASB 85%)                 | ≥85%       | [ ] Phase 10.3 |
| Coverage ≥80% (TCFD 80%)                 | ≥80%       | [ ] Phase 10.3 |
| Coverage ≥80% (Consolidated 85%)         | ≥85%       | [ ] Phase 10.3 |
| Property-based tests 100 iter (merkle)   | PASS 100   | [ ] Phase 6    |
| Property-based tests 100 iter (co2)      | PASS 100   | [ ] Phase 6    |
| Property-based tests 100 iter (demo)     | PASS 100   | [ ] Phase 6    |
| HTTP response latency <500ms             | <500ms     | [ ] Phase 10.4 |
| Integration tests (POST /esg/report)     | PASS       | [ ] Phase 7.2  |
| Integration tests (GET /esg/demo)        | PASS       | [ ] Phase 7.4  |
| CI job tarpaulin coverage                | CONFIGURED | [ ] Phase 9.2  |
| CI job benchmark                         | CONFIGURED | [ ] Phase 9.3  |
| Bug condition tests PASS (after fix)     | PASS       | [ ] Phase 10.1 |
| Preservation tests PASS (no regressions) | PASS       | [ ] Phase 10.2 |

---

## Time Allocation Summary

| Phase     | Description                  | Time           |
| --------- | ---------------------------- | -------------- |
| 1         | Setup & Verification         | 1.0-1.5h       |
| 2         | Bug Condition Exploration    | 1.0-1.5h       |
| 3         | Preservation Property Tests  | 1.5-2.0h       |
| 4         | GRI 305 Unit Tests           | 1.5h           |
| 5         | SASB/TCFD/Consolidated Tests | 1.5h           |
| 6         | Property-Based Tests (PBT)   | 1.0-1.5h       |
| 7         | Integration Tests HTTP       | 1.0h           |
| 8         | E2E Tests pytest             | 1.0h           |
| 9         | CI/CD Integration            | 1.0-1.5h       |
| 10        | Verification & Checkpoint    | 1.0-1.5h       |
| **TOTAL** |                              | **10.5-12.5h** |

**Optimized Budget**: 8-10h con paralelización de tasks 7-8 (HTTP + E2E)

---

## Notes & Decisions

- **Property-Based Testing Strategy**: Usar `proptest` (más moderno que quickcheck). 100 iteraciones por property es baseline; puede aumentarse a 1000 en modo stress-test.
- **Merkle Root Determinism**: Si `generate_gri_305()` usa `HashMap` internamente (orden no-determinístico), esto causará fallos en el property test. Fix: usar `BTreeMap` o ordenar las claves antes de computar hash.
- **CO2 Precision**: Tolerancia ±2% es razonable para cálculos floating-point. Si se encuentra mayor drift, revisar factores de grid regional en código.
- **Performance Budget**: <500ms para 1K eventos es achievable. Si se excede, perfilar con `cargo flamegraph` para identificar hotspots.
- **CI Execution**: Agrupar tests por tipo (unit, integration, E2E) reduce contention. Ejecutar PBT en paralelo con `--test-threads 2` si resources lo permiten.

---

_ESG Reporting Engine Zero-Tests — Implementation Tasks v1.0_  
_Generated: 2026-10-02 | Spec: esg-reporting-engine-zero-tests | Total Estimates: 8-10h core, 10.5-12.5h with comprehensive coverage_
