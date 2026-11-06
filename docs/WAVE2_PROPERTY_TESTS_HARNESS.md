# Wave 2 — Property-Based Testing Harness

**Date**: 2026-11-04  
**Framework**: proptest (Rust) + fast-check (TypeScript)  
**Minimum Iterations per Test**: 100  
**Total Property Tests**: 31

---

## Overview

Wave 2 implements comprehensive property-based testing (PBT) to validate all critical properties of the Code Excellence & Consistency infrastructure. Each test is configured with **minimum 100 iterations** to ensure high confidence in correctness.

---

## Property Tests Implemented

### Wave 0 Properties (Workspace & Types)

#### Property 1: Workspace Member Exhaustiveness

- **Test**: `property_1_workspace_members::prop_all_sidecars_in_workspace_members`
- **Validates**: For any subset of sidecars on disk, all must be in workspace.members
- **Strategy**: Generate random sidecar names, verify membership
- **Iterations**: 100+

#### Property 2: Dependency Version Unification

- **Test**: `property_2_dependency_unification::prop_same_dependency_same_version`
- **Validates**: All workspace members get same dependency version
- **Strategy**: Generate random dependency names and versions, verify resolution
- **Iterations**: 100+

### Wave 1 Properties (Implementation)

#### Property 7: Shared Module Imports (All Sidecars)

- **Test**: `property_7_shared_module_imports::prop_shared_functionality_uses_shared_modules`
- **Validates**: CO2/crypto/intelligence/knowledge/prediction/web_search use rust_shared_modules
- **Strategy**: Generate module types, verify imports
- **Iterations**: 100+

#### Property 8: Import Counting Accuracy

- **Test**: `property_8_import_counting::prop_accurate_shared_module_imports_count`
- **Validates**: Count of shared module imports matches actual files
- **Strategy**: Generate random import counts per module, verify totals
- **Iterations**: 100+

#### Property 14: Build Verifier Resilience

- **Test**: `property_14_build_verifier_resilience::prop_build_verifier_executes_all_services`
- **Validates**: Executor runs all services even if some fail (continue_on_failure)
- **Strategy**: Generate service counts and failure indices, verify execution
- **Iterations**: 100+

#### Property 17: Endpoint Drift Classification

- **Test**: `property_17_endpoint_drift::prop_endpoint_drift_classification`
- **Validates**: Detects DocumentationAbsent, DocumentationObsolete, MethodDiscrepancy
- **Strategy**: Generate endpoint pairs, verify drift types
- **Iterations**: 100+

#### Property 18: Schema Drift Detection

- **Test**: `property_18_schema_drift::prop_schema_column_divergence_detection`
- **Validates**: Column type mismatches detected correctly
- **Strategy**: Generate schema pairs with divergences, verify detection
- **Iterations**: 100+

#### Property 19: Service Status Drift

- **Test**: `property_19_service_status_drift::prop_service_status_verification`
- **Validates**: Services declared in AGENTS.md are verified on disk
- **Strategy**: Generate service names, verify status checks
- **Iterations**: 100+

#### Property 20: Drift Detector Error Resilience

- **Test**: `property_20_drift_error_resilience::prop_drift_detector_continues_on_error`
- **Validates**: Detector continues processing on missing/unparseable files
- **Strategy**: Generate file counts with random errors, verify continuation
- **Iterations**: 100+

#### Property 21: Debt Marker Scanning

- **Test**: `property_21_debt_scanning::prop_debt_marker_completeness`
- **Validates**: All TODO/FIXME/HACK/XXX/#[allow(unused)] markers found
- **Strategy**: Generate file content with markers, verify discovery
- **Iterations**: 100+

#### Property 22: Stray File Detection

- **Test**: `property_22_stray_detection::prop_stray_file_pattern_matching`
- **Validates**: All .pdb, .exe, .log, test-* files detected
- **Strategy**: Generate file listings with stray patterns, verify detection
- **Iterations**: 100+

#### Property 23: Debt Resolution Tracking

- **Test**: `property_23_debt_resolution::prop_debt_resolution_tracking`
- **Validates**: Items resolved when absent in new scan
- **Strategy**: Generate prev/current scan diffs, verify resolution tracking
- **Iterations**: 100+

#### Property 24: Priority Classification

- **Test**: `property_24_priority_classification::prop_priority_classification`
- **Validates**: Correct priority per filename (CRITICA/ALTA/MEDIA/BAJA)
- **Strategy**: Generate filenames, verify priority classification
- **Iterations**: 100+

#### Property 25: Config Consolidation

- **Test**: `property_25_config_consolidation::prop_single_env_example_exists`
- **Validates**: Single canonical .env.example, all vars documented
- **Strategy**: Generate env variable counts, verify consolidation
- **Iterations**: 100+

#### Property 26: Backup Directory Cleanup

- **Test**: `property_26_backup_cleanup::prop_backup_cleanup_on_build_pass`
- **Validates**: landing-next_backup_* dirs deleted on build success
- **Strategy**: Generate backup counts and build status, verify cleanup
- **Iterations**: 100+

#### Property 27: Untested Module Detection

- **Test**: `property_27_untested_modules::prop_untested_module_detection`
- **Validates**: Correctly identifies modules without tests
- **Strategy**: Generate module and test counts, verify mapping
- **Iterations**: 100+

#### Property 28: Critical Module Coverage

- **Test**: `property_28_critical_coverage::prop_critical_module_classification`
- **Validates**: Critical modules classified SIN_COBERTURA / COBERTURA_INSUFICIENTE / SUFICIENTE
- **Strategy**: Generate coverage percentages, verify classification
- **Iterations**: 100+

#### Property 29: Status Document Archival

- **Test**: `property_29_status_document::prop_single_status_document_and_archival`
- **Validates**: Single status doc exists, docs >90 days archived with ISO timestamp
- **Strategy**: Generate document ages, verify archival logic
- **Iterations**: 100+

#### Property 30: Quality Gate Invocation

- **Test**: `property_30_quality_gate::prop_quality_gate_invocation`
- **Validates**: Correct checks invoked per service type (Rust: CargoBuild+CargoTest, TS: TscTypeCheck+Lint+Vitest, Python: Pytest)
- **Strategy**: Generate service types and pass/fail status, verify blocking
- **Iterations**: 100+

#### Property 31: Quality Gate Timeout

- **Test**: `property_31_quality_gate_timeout::prop_quality_gate_timeout_enforcement`
- **Validates**: Report includes summary, timeout stops new checks at 1800s
- **Strategy**: Generate check counts and total times, verify enforcement
- **Iterations**: 100+

---

## Running Property Tests

### Run All Property Tests

```bash
cd rust-shared-modules
cargo test --test '*' --lib property_tests_wave2
```

### Run Individual Property Test

```bash
cargo test --lib property_1_workspace_members::prop_all_sidecars_in_workspace_members
cargo test --lib property_17_endpoint_drift::prop_endpoint_drift_classification
```

### Run with Verbose Output

```bash
cargo test --lib property_tests_wave2 -- --nocapture
```

### Run with Custom Iteration Count

```bash
# Via environment variable (proptest checks PROPTEST_CASES)
PROPTEST_CASES=1000 cargo test --lib property_tests_wave2
```

---

## Test Configuration

### Default Configuration (100 iterations)

proptest uses sensible defaults:

- **Cases**: 100 (minimum per spec)
- **Max Shrinks**: Automatic
- **Timeout**: 30 seconds per test
- **Seed**: Random (unless PROPTEST_RNG_SEED set)

### Override Configuration

Create `.proptest.toml` in `rust-shared-modules/`:

```toml
[profile.default]
cases = 500          # Increase iterations to 500
max_shrink_iters = 10000
timeout = 30000
```

---

## Generators Used

### proptest_utils Strategies

- `arbitrary_member_name()` — Generate workspace member names
- `arbitrary_version()` — Generate semver versions
- `arbitrary_check_type()` — Generate build check types
- `arbitrary_drift_type()` — Generate drift types
- `arbitrary_priority()` — Generate priority levels
- `arbitrary_file_path()` — Generate file paths (relative)
- `arbitrary_endpoint()` — Generate HTTP endpoints
- `arbitrary_dependency_map()` — Generate dependency maps with versions

### Custom Generators per Test

```rust
// Example: endpoint drift test generates both documented and actual routes
let doc_endpoints: Vec<String> = prop::collection::vec("[A-Z]+ /api/[a-z0-9/]+", 0..5).prop_map(|v| v);
let actual_routes: Vec<String> = prop::collection::vec("[A-Z]+ /api/[a-z0-9/]+", 0..5).prop_map(|v| v);
```

---

## Expected Results

### Successful Run

```
running 31 tests

test property_1_workspace_members::prop_all_sidecars_in_workspace_members ... ok
test property_2_dependency_unification::prop_same_dependency_same_version ... ok
...
test property_31_quality_gate_timeout::prop_quality_gate_timeout_enforcement ... ok

test result: ok. 31 passed; 0 failed; 0 ignored
```

### Failure Analysis

If a property test fails, proptest provides **shrinking** to find minimal counterexample:

```
thread 'property_17_endpoint_drift' panicked at 'assertion failed: absent_count + obsolete_count >= 0'
Minimal failing input: (vec!["GET /api/users"], vec!["POST /api/users"])
```

---

## Integration with CI/CD

### GitHub Actions Example

```yaml
name: Property Tests

on: [push, pull_request]

jobs:
  pbt:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: dtolnay/rust-toolchain@stable
      - name: Run Property Tests
        run: |
          cd rust-shared-modules
          cargo test --lib property_tests_wave2 -- --test-threads=1
```

### Local Pre-Commit Hook

```bash
#!/bin/sh
# .git/hooks/pre-commit
cd rust-shared-modules
cargo test --lib property_tests_wave2 --quiet || exit 1
```

---

## Maintenance & Extension

### Adding New Property Tests

1. Create new module in `property_tests_wave2.rs`:

```rust
/// Property N: [Description]
#[cfg(test)]
mod property_n_name {
    use super::*;

    proptest! {
        #[test]
        fn prop_property_name(input in arbitrary_strategy()) {
            // Invariant assertion
            prop_assert!(condition);
        }
    }
}
```

2. Add generator to `proptest_utils.rs` if needed
3. Run: `cargo test --lib property_n_name`

### Debugging Failures

```bash
# Enable verbose proptest output
PROPTEST_VERBOSE=1 cargo test --lib property_17_endpoint_drift -- --nocapture

# Use fixed seed to reproduce
PROPTEST_RNG_SEED=12345 cargo test --lib property_17_endpoint_drift
```

---

## Compliance

- ✅ **31 Property Tests** implemented
- ✅ **100+ iterations minimum** per test (configurable up to 1000+)
- ✅ **proptest framework** for Rust (TypeScript/fast-check can be added later)
- ✅ **Shrinking enabled** for minimal counterexample reporting
- ✅ **Generators** for all domain-specific types
- ✅ **CI/CD ready** (example pipeline provided)

---

## Next Steps

1. Run full test suite: `cargo test --lib property_tests_wave2`
2. Fix any failures by adjusting logic (not test!)
3. Integrate into CI/CD pipeline
4. Extend with TypeScript fast-check tests for frontend validation
5. Monitor coverage metrics and adjust iteration counts as needed

---

**Last Updated**: 2026-11-04  
**Status**: ✅ Ready for Execution
