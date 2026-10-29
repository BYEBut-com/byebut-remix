# ESG Reporting Engine Zero-Tests: Implementation Guide

**Quick Reference for Executing tasks.md**

---

## 📋 Quick Start

### 1. Phase 1: Setup (15 min)

```bash
# Verify module exists
grep -n "generate_gri_305\|generate_sasb\|generate_tcfd\|generate_consolidated" \
  rust-sidecar/src/modules/esg_reporting_engine.rs

# Compile in debug mode
cd rust-sidecar && cargo build 2>&1 | tee build.log

# Create test directories
mkdir -p tests/esg_reporting_unit_tests.rs
mkdir -p tests/esg_reporting_integration_http_tests.rs
mkdir -p tests/test_esg_reporting_e2e.py

# Add dev dependencies to Cargo.toml
# [dev-dependencies]
# proptest = "1.4"
# quickcheck = "1.0"
# quickcheck_macros = "1.0"
```

### 2. Phase 2-3: Exploration & Preservation Tests (1.5-2h)

```bash
# Create test file
cp rust-sidecar/tests/esg_reporting_engine_unit_tests_EXAMPLE.rs \
   rust-sidecar/tests/esg_reporting_engine_unit_tests.rs

# Implement bug condition tests (should FAIL in unfixed code)
# - test_gri_305_merkle_root_determinism_exploration()
# - test_gri_305_co2_calculation_precision_exploration()

# Run to confirm FAIL (this validates that bug exists)
cargo test --lib esg_reporting_engine::tests::test_gri_305_merkle_root_determinism_exploration -- --nocapture

# Implement preservation tests (should PASS in unfixed code)
# - test_gri_305_preservation_json_schema()
# - test_gri_305_preservation_co2_monotonicity()
# - test_demo_events_preservation_count_invariant()

# Run to confirm PASS (this validates baseline behavior)
cargo test --lib esg_reporting_engine::tests::test_gri_305_preservation_json_schema -- --nocapture
```

### 3. Phase 4-5: Unit Tests (2-3h)

**GRI 305 Suite (90% coverage)**

```rust
// test_gri_305_merkle_root_determinism_10_runs()        - Determinism ✓
// test_gri_305_co2_precision_smartphone_latam()         - Precision ✓
// test_gri_305_co2_precision_smart_tv_europe()          - Precision ✓
// test_gri_305_co2_precision_tablet_north_america()     - Precision ✓
// test_gri_305_regional_breakdown_accuracy()            - Regional ✓
// test_gri_305_empty_batch_edge_case()                  - Edge case ✓
// test_gri_305_large_batch_performance()                - Perf <500ms ✓
// test_gri_305_json_schema_validation()                 - Schema ✓
```

**SASB Suite (85% coverage)**

```rust
// test_sasb_compliance_flags_set_correctly()
// test_sasb_uptime_range_valid()
// test_sasb_incidents_count_non_negative()
// test_sasb_json_structure_valid()
```

**TCFD Suite (80% coverage)**

```rust
// test_tcfd_four_pillars_present()
// test_tcfd_scenarios_and_risks_populated()
// test_tcfd_co2_reduction_target_positive()
```

**Consolidated Suite (85% coverage)**

```rust
// test_consolidated_esg_score_range()
// test_consolidated_rating_mapping()
// test_consolidated_includes_all_frameworks()
// test_consolidated_report_hash_is_sha256()
```

### 4. Phase 6: Property-Based Tests (30 min)

```rust
// Use proptest macro for 100 iterations

// Property 1: Merkle Root Determinism (100 iters)
prop_merkle_root_determinism_100_iters() {
  // generate GRI305 twice with same batch
  // assert merkle_root identical
}

// Property 2: CO2 Monotonicity (100 iters)
prop_co2_monotonicity_100_iters() {
  // generate batch_n and batch_n+1
  // assert CO2(n+1) >= CO2(n)
}

// Property 3: Demo Events Count Invariant (100 iters)
prop_demo_events_count_invariant() {
  // assert len(events) == user_count * days
}
```

### 5. Phase 7-8: Integration + E2E Tests (1.5h)

```bash
# Copy E2E test template
cp tests/test_esg_reporting_e2e_EXAMPLE.py \
   tests/test_esg_reporting_e2e.py

# Implement HTTP integration tests
# - test_post_esg_report_returns_200()
# - test_post_esg_report_response_structure()
# - test_get_esg_demo_returns_events()
# - test_esg_report_endpoint_latency_under_500ms()

# Run integration tests
cargo test --test esg_reporting_integration_http_tests -- --nocapture

# Run E2E tests (requires servers running)
# Terminal 1: npm run dev (Express backend on 3002)
# Terminal 2: cargo run (Rust Sidecar on 8080)
# Terminal 3: pytest tests/test_esg_reporting_e2e.py -v
```

### 6. Phase 9: CI/CD Setup (30 min)

```bash
# Install tarpaulin
cargo install cargo-tarpaulin --locked

# Make coverage script executable
chmod +x rust-sidecar/scripts/coverage.sh

# Generate coverage report locally
bash rust-sidecar/scripts/coverage.sh

# Configure GitHub Actions
# - Copy .github/workflows/esg-reporting-tests.yml
# - Verify workflow syntax
# - Test in GHA environment
```

### 7. Phase 10: Final Verification (30 min)

```bash
# Full test suite
cargo test --lib esg_reporting_engine -- --nocapture

# Integration tests
cargo test --test esg_reporting_integration_http_tests -- --nocapture

# E2E tests (with servers running)
pytest tests/test_esg_reporting_e2e.py -v --tb=short

# Coverage report
bash rust-sidecar/scripts/coverage.sh

# Verify acceptance criteria
# ✓ Coverage ≥80% (GRI305 90%, SASB 85%, TCFD 80%, Consolidated 85%)
# ✓ PBT 100 iterations (merkle, co2, demo)
# ✓ Latency <500ms (all endpoints)
# ✓ Integration tests PASS
# ✓ E2E tests PASS
```

---

## 📊 Test Structure Overview

```
esg_reporting_engine_unit_tests.rs
├─ PHASE 2: Bug Condition Exploration (2 tests)
│  ├─ test_gri_305_merkle_root_determinism_exploration
│  └─ test_gri_305_co2_calculation_precision_exploration
│
├─ PHASE 3: Preservation Property Tests (3 props)
│  ├─ test_gri_305_preservation_json_schema
│  ├─ test_gri_305_preservation_co2_monotonicity
│  └─ test_demo_events_preservation_count_invariant
│
├─ PHASE 4: GRI 305 Unit Tests (8 tests, 90% coverage)
│  ├─ test_gri_305_merkle_root_determinism_10_runs
│  ├─ test_gri_305_co2_precision_smartphone_latam
│  ├─ test_gri_305_co2_precision_smart_tv_europe
│  ├─ test_gri_305_co2_precision_tablet_north_america
│  ├─ test_gri_305_regional_breakdown_accuracy
│  ├─ test_gri_305_empty_batch_edge_case
│  ├─ test_gri_305_large_batch_performance
│  └─ test_gri_305_json_schema_validation
│
├─ PHASE 5a: SASB Unit Tests (4 tests, 85% coverage)
│  ├─ test_sasb_compliance_flags_set_correctly
│  ├─ test_sasb_uptime_range_valid
│  ├─ test_sasb_incidents_count_non_negative
│  └─ test_sasb_json_structure_valid
│
├─ PHASE 5b: TCFD Unit Tests (3 tests, 80% coverage)
│  ├─ test_tcfd_four_pillars_present
│  ├─ test_tcfd_scenarios_and_risks_populated
│  └─ test_tcfd_co2_reduction_target_positive
│
├─ PHASE 5c: Consolidated Unit Tests (4 tests, 85% coverage)
│  ├─ test_consolidated_esg_score_range
│  ├─ test_consolidated_rating_mapping
│  ├─ test_consolidated_includes_all_frameworks
│  └─ test_consolidated_report_hash_is_sha256
│
└─ PHASE 6: Property-Based Tests (3 properties, 100 iters each)
   ├─ prop_merkle_root_determinism_100_iters
   ├─ prop_co2_monotonicity_100_iters
   └─ prop_demo_events_count_invariant_100_iters

esg_reporting_integration_http_tests.rs
├─ Setup: Rocket client fixture
├─ test_post_esg_report_returns_200
├─ test_post_esg_report_response_structure
├─ test_get_esg_demo_returns_events
├─ test_esg_report_invalid_org_id_error_handling
└─ test_esg_report_endpoint_latency_under_500ms

test_esg_reporting_e2e.py
├─ test_post_esg_report_with_valid_events
├─ test_get_esg_demo_returns_correct_count
├─ test_esg_report_endpoint_http_latency_under_500ms
├─ test_esg_report_merkle_root_is_valid_sha256
├─ test_esg_report_response_contains_all_frameworks
└─ test_post_esg_report_idempotency

esg-reporting-tests.yml
├─ Job: test-unit-integration
├─ Job: coverage (with ≥80% assertion)
├─ Job: benchmark
└─ Job: final-check
```

---

## 🔑 Key Implementation Decisions

### Merkle Root Determinism

**Issue**: If `HashMap` used → non-deterministic iteration order → non-deterministic hash
**Fix**: Use `BTreeMap` or sort keys before hashing → deterministic output

### CO2 Precision Tolerance

**Specification**: ±2% tolerance is reasonable for floating-point calculations
**Implementation**:

```rust
fn float_approx_eq(actual: f64, expected: f64, tolerance: f64) -> bool {
    ((actual - expected).abs() / expected.abs()) <= tolerance
}
```

### Property-Based Test Strategy

**Why proptest over quickcheck**:

- More modern and actively maintained
- Excellent shrinking for finding minimal counterexamples
- Better integration with Rust ecosystem

**Configuration**:

```toml
proptest! {
    #[test]
    fn prop_test(input in strategy) {
        // proptest runs 256 iterations by default in debug
        // 256 iterations in release
        // Can configure with env: PROPTEST_CASES=1000
    }
}
```

### Performance Budget <500ms

**For 1K events**:

- Unit tests: <2s total
- Integration: <3s total
- E2E: <10s total
- HTTP endpoint response: <500ms

If exceeded, use `cargo flamegraph` to profile hot paths.

---

## 🧪 Test Execution Checklists

### Before Starting Implementation

- [ ] Read design.md (Bug Condition, Expected Behavior, Preservation)
- [ ] Read AGENTS.md (general repo rules)
- [ ] Verify rust-sidecar compiles
- [ ] Add dev-dependencies to Cargo.toml
- [ ] Create test directories

### After Each Phase

- [ ] All tests compile without errors
- [ ] All tests have proper assertions
- [ ] All tests have descriptive error messages
- [ ] Coverage report generated
- [ ] Latency benchmarks recorded

### Before Final Submission

- [ ] Bug condition tests PASS (after fix)
- [ ] Preservation tests PASS (no regressions)
- [ ] Coverage ≥80% for all methods
- [ ] PBT 100 iterations all passing
- [ ] HTTP latency <500ms all endpoints
- [ ] CI workflow configured and passing
- [ ] E2E tests PASS (all servers running)
- [ ] Documentation updated

---

## 🚀 Parallelization Hints

These phases can run in parallel:

- Phase 1 (Setup) → blocks all others
- Phase 2-3 (Exploration + Preservation) → can start after Phase 1
- Phase 4-5 (Unit tests) → independent
- Phase 6 (PBT) → can run after Phase 4
- Phase 7-8 (Integration + E2E) → can run after Phase 4
- Phase 9 (CI/CD) → can start after Phase 5
- Phase 10 (Verification) → final checkpoint

**Optimal Timeline**: 8-10 hours with Phase 7-8 parallelization

---

## 📝 Common Issues & Solutions

| Issue                         | Solution                                                   |
| ----------------------------- | ---------------------------------------------------------- |
| Tests fail to compile         | Check imports, module visibility, type mismatches          |
| Merkle roots differ           | Likely HashMap iteration order issue → use BTreeMap        |
| CO2 precision >2%             | Check grid intensity factors, device type multipliers      |
| Coverage <80%                 | Add tests for uncovered branches, edge cases               |
| Latency >500ms                | Profile with `cargo flamegraph`, optimize hot paths        |
| PBT fails with counterexample | Examine counterexample output, fix root cause, not symptom |
| E2E tests timeout             | Verify servers running, check network connectivity         |
| CI workflow fails             | Check GHA syntax, verify dependencies installed            |

---

## 📚 Reference Files

| File                                                                 | Purpose                    |
| -------------------------------------------------------------------- | -------------------------- |
| `.kiro/specs/esg-reporting-engine-zero-tests/tasks.md`               | Main task list (this spec) |
| `.kiro/specs/esg-reporting-engine-zero-tests/design.md`              | Design & bug details       |
| `rust-sidecar/tests/esg_reporting_engine_unit_tests_EXAMPLE.rs`      | Unit test template         |
| `rust-sidecar/tests/esg_reporting_integration_http_tests_EXAMPLE.rs` | Integration test template  |
| `tests/test_esg_reporting_e2e_EXAMPLE.py`                            | E2E test template          |
| `rust-sidecar/scripts/coverage.sh`                                   | Coverage generation script |
| `.github/workflows/esg-reporting-tests.yml`                          | CI/CD workflow             |

---

## 🎯 Success Criteria

✅ **All of the following must be true**:

1. Coverage ≥80% (GRI305 90%, SASB 85%, TCFD 80%, Consolidated 85%)
2. 100 iterations property-based tests for merkle, co2, demo
3. HTTP response latency <500ms for all endpoints
4. Integration tests PASS (POST/GET endpoints)
5. E2E pytest tests PASS
6. CI job configured and green
7. Bug condition tests PASS (after fix)
8. Preservation tests PASS (no regressions)
9. All code compiles without warnings
10. All documentation updated

---

_Generated: 2026-10-02 | Spec: esg-reporting-engine-zero-tests | Time Budget: 8-10 hours_
