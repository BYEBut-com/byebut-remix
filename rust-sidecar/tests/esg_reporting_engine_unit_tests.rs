//! ESG Reporting Engine Unit Tests
//! Track A — test suite completo
//! Criterio: ≥5 tests pasan en `cargo test --test esg_reporting_engine_unit_tests`

use byebut_sidecar::modules::co2_tracker::{BatchScreenTimeEvent, DeviceType};
use byebut_sidecar::modules::esg_reporting_engine::{EsgReportingEngine, ReportPeriod};
use chrono::{TimeZone, Utc};
use proptest::prelude::*;

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/// Returns true if all elements in the slice are equal to the first element.
fn all_equal<T: PartialEq>(items: &[T]) -> bool {
    items.windows(2).all(|w| w[0] == w[1])
}

/// Build a fixed-timestamp event batch for determinism tests.
/// All timestamps are fixed so repeated calls produce the same Merkle root.
fn make_events_fixed_timestamp(n: usize) -> Vec<BatchScreenTimeEvent> {
    let fixed_ts = Utc.with_ymd_and_hms(2026, 1, 1, 0, 0, 0).unwrap();
    (0..n)
        .map(|i| BatchScreenTimeEvent {
            event_id: format!("evt-{}", i),
            user_id: format!("user-{}", i),
            device_id: format!("device-{}", i),
            device_type: match i % 3 {
                0 => DeviceType::Smartphone,
                1 => DeviceType::Tablet,
                _ => DeviceType::SmartTv,
            },
            screen_time_reduced_minutes: 60.0,
            timestamp: fixed_ts,
        })
        .collect()
}

/// Build events with live timestamps (for non-determinism-sensitive tests).
fn make_events(n: usize) -> Vec<BatchScreenTimeEvent> {
    (0..n)
        .map(|i| BatchScreenTimeEvent {
            event_id: format!("evt-{}", i),
            user_id: format!("user-{}", i),
            device_id: format!("device-{}", i),
            device_type: match i % 3 {
                0 => DeviceType::Smartphone,
                1 => DeviceType::Tablet,
                _ => DeviceType::SmartTv,
            },
            screen_time_reduced_minutes: 60.0,
            timestamp: Utc::now(),
        })
        .collect()
}

/// Relative tolerance check: |actual - expected| / |expected| <= tolerance
fn float_approx_eq(actual: f64, expected: f64, tolerance: f64) -> bool {
    if expected == 0.0 {
        actual.abs() < tolerance
    } else {
        ((actual - expected).abs() / expected.abs()) <= tolerance
    }
}

fn is_valid_sha256(hash: &str) -> bool {
    hash.len() == 64 && hash.chars().all(|c| c.is_ascii_hexdigit())
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 1: Merkle root determinism — 10 runs idénticos con mismos eventos fijos
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_merkle_root_determinism_10_runs() {
    let engine = EsgReportingEngine::new();

    // Use fixed timestamps so the Merkle hash input is identical across runs.
    // The engine hashes (event_id + user_id + timestamp) per leaf.
    let events = make_events_fixed_timestamp(100);

    let first_root = engine
        .generate_gri_305(
            "org-determinism",
            ReportPeriod::current_quarter(),
            events.clone(),
        )
        .merkle_root;

    for run in 1..10 {
        let root = engine
            .generate_gri_305(
                "org-determinism",
                ReportPeriod::current_quarter(),
                events.clone(),
            )
            .merkle_root;
        assert_eq!(
            root, first_root,
            "Merkle root differed on run {}: {} vs {}",
            run, root, first_root
        );
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 2: CO2 precision — Smartphone 60 min, LATAM factor (0.28)
// kWh = 0.005 * 1h = 0.005
// CO2 kg = 0.005 * 0.28 = 0.0014
// CO2 tonnes = 0.0000014
// Tolerance ±5%
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_co2_precision_smartphone_60min_latam() {
    let engine = EsgReportingEngine::new();

    let event = BatchScreenTimeEvent {
        event_id: "co2-prec-evt".to_string(),
        user_id: "co2-prec-user".to_string(),
        device_id: "co2-prec-device".to_string(),
        device_type: DeviceType::Smartphone,
        screen_time_reduced_minutes: 60.0,
        timestamp: Utc::now(),
    };

    let report = engine.generate_gri_305("co2-org", ReportPeriod::current_quarter(), vec![event]);

    // kWh check: 0.005 ± 5%
    assert!(
        float_approx_eq(report.total_kwh_avoided, 0.005, 0.05),
        "kWh expected ~0.005, got {}",
        report.total_kwh_avoided
    );

    // CO2 tonnes check: 0.0000014 ± 5%
    let expected_co2_tonnes = 0.0000014;
    assert!(
        float_approx_eq(report.total_co2_saved_tonnes, expected_co2_tonnes, 0.05),
        "CO2 tonnes expected ~{}, got {}",
        expected_co2_tonnes,
        report.total_co2_saved_tonnes
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 3: JSON schema válido + serialización determinística
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_json_schema_valid_and_deterministic() {
    let engine = EsgReportingEngine::new();
    let events = make_events(50);
    let period = ReportPeriod::current_quarter();

    let report = engine.generate_consolidated("json-org", period, events, false, None);

    // Round-trip serialize/deserialize
    let json = serde_json::to_string(&report).expect("Serialize must not fail");
    let deserialized: byebut_sidecar::modules::esg_reporting_engine::ConsolidatedEsgReport =
        serde_json::from_str(&json).expect("Deserialize must not fail");

    assert_eq!(report.esg_score, deserialized.esg_score);
    assert_eq!(report.report_hash, deserialized.report_hash);
    assert_eq!(report.gri_305.merkle_root, deserialized.gri_305.merkle_root);
    assert!(!deserialized.esg_rating.is_empty());
    assert!(!deserialized.gri_305.merkle_root.is_empty());
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 4: CO2 monotonicity — más eventos ≥ más CO2
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_co2_monotonicity() {
    let engine = EsgReportingEngine::new();
    let period = ReportPeriod::current_quarter();

    let events_10 = make_events(10);
    let events_20 = make_events(20);
    let events_50 = make_events(50);

    let co2_10 = engine
        .generate_gri_305("mono-org", period.clone(), events_10)
        .total_co2_saved_tonnes;
    let co2_20 = engine
        .generate_gri_305("mono-org", period.clone(), events_20)
        .total_co2_saved_tonnes;
    let co2_50 = engine
        .generate_gri_305("mono-org", period.clone(), events_50)
        .total_co2_saved_tonnes;

    assert!(
        co2_20 >= co2_10,
        "CO2 should be monotonic: 20 events ({}) >= 10 events ({})",
        co2_20,
        co2_10
    );
    assert!(
        co2_50 >= co2_20,
        "CO2 should be monotonic: 50 events ({}) >= 20 events ({})",
        co2_50,
        co2_20
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 5: Demo events count invariant — user_count * days = total eventos
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_demo_events_count_invariant() {
    let cases = [(1u32, 1u32), (10, 5), (50, 10), (100, 30), (200, 7)];
    for (users, days) in cases {
        let events = EsgReportingEngine::generate_demo_events(users, days);
        let expected = (users * days) as usize;
        assert_eq!(
            events.len(),
            expected,
            "generate_demo_events({}, {}) produced {} events, expected {}",
            users,
            days,
            events.len(),
            expected
        );
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 6: Auditable hash es SHA-256 válido
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_auditable_hash_is_sha256() {
    let engine = EsgReportingEngine::new();
    let events = make_events(20);
    let report = engine.generate_gri_305("audit-org", ReportPeriod::current_quarter(), events);

    assert!(
        is_valid_sha256(&report.auditable_hash),
        "auditable_hash is not valid SHA-256 hex: '{}'",
        report.auditable_hash
    );
    assert!(
        is_valid_sha256(&report.merkle_root),
        "merkle_root is not valid SHA-256 hex: '{}'",
        report.merkle_root
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 7: SASB tiene 0 brechas y compliance flags en true
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_sasb_zero_breaches_and_compliance() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_sasb(
        "sasb-test-org",
        ReportPeriod::current_quarter(),
        99.9,
        0,
        12.0,
    );

    assert_eq!(report.data_breaches_count, 0, "Expected 0 breaches");
    assert_eq!(report.users_affected_by_breaches, 0);
    assert!((report.breach_notification_rate - 100.0).abs() < 0.01);
    assert!(report.zero_knowledge_encryption);
    assert!(report.coppa_compliance);
    assert!(report.gdpr_k_compliance);
    assert!(report.local_processing);
    assert!((report.system_uptime_percentage - 99.9).abs() < 0.01);
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 8: TCFD tiene ≥3 oportunidades y ≥2 transition risks
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_tcfd_has_opportunities_and_risks() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_tcfd("tcfd-test-org", ReportPeriod::current_quarter(), 100.0);

    assert!(
        report.opportunities.len() >= 3,
        "Expected ≥3 opportunities, got {}",
        report.opportunities.len()
    );
    assert!(
        report.transition_risks.len() >= 2,
        "Expected ≥2 transition risks, got {}",
        report.transition_risks.len()
    );
    assert!(!report.physical_risks.is_empty());
    assert!(!report.climate_scenarios_analyzed.is_empty());
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 9: ESG score está en rango [0, 100]
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_esg_score_range() {
    let engine = EsgReportingEngine::new();
    let period = ReportPeriod::current_quarter();

    // Test multiple batch sizes to exercise score boundaries
    for n in [0usize, 1, 10, 100, 1000] {
        let events = make_events(n);
        let report =
            engine.generate_consolidated("esg-score-org", period.clone(), events, false, None);
        assert!(
            report.esg_score >= 0.0 && report.esg_score <= 100.0,
            "ESG score out of range for {} events: {}",
            n,
            report.esg_score
        );
        assert!(
            !report.esg_rating.is_empty(),
            "ESG rating must not be empty for {} events",
            n
        );
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// TEST 10: Empty batch produce merkle root válido (no panic)
// ─────────────────────────────────────────────────────────────────────────────

#[test]
fn test_empty_batch_no_panic() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_gri_305("empty-org", ReportPeriod::current_quarter(), Vec::new());

    // Must not panic and must return valid values
    assert_eq!(report.events_verified, 0);
    assert_eq!(report.total_co2_saved_tonnes, 0.0);
    assert_eq!(report.total_kwh_avoided, 0.0);
    assert!(
        is_valid_sha256(&report.merkle_root),
        "Empty batch must still produce a valid SHA-256 merkle root"
    );
}

// =============================================================================
// PHASE 2 — BUG CONDITION EXPLORATION TESTS
// =============================================================================

/// Confirm that identical input always produces the same Merkle root (determinism).
#[test]
fn test_gri_305_merkle_root_determinism_exploration() {
    let engine = EsgReportingEngine::new();
    let events = make_events_fixed_timestamp(5);

    let roots: Vec<String> = (0..5)
        .map(|_| {
            engine
                .generate_gri_305("det-org", ReportPeriod::current_quarter(), events.clone())
                .merkle_root
        })
        .collect();

    assert!(
        all_equal(&roots),
        "Merkle roots are not deterministic across 5 runs: {:?}",
        roots
    );
    assert!(
        is_valid_sha256(&roots[0]),
        "Merkle root is not valid SHA-256: '{}'",
        roots[0]
    );
}

/// Confirm CO2 precision for a single Smartphone event in LATAM.
/// kWh = 0.005 kWh/h × 1h = 0.005; CO2_kg = 0.005 × 0.28 = 0.0014; CO2_t = 0.0000014
#[test]
fn test_gri_305_co2_calculation_precision_exploration() {
    let engine = EsgReportingEngine::new();

    let events = vec![BatchScreenTimeEvent {
        event_id: "exp-evt-0".to_string(),
        user_id: "exp-user-0".to_string(),
        device_id: "exp-device-0".to_string(),
        device_type: DeviceType::Smartphone,
        screen_time_reduced_minutes: 60.0,
        timestamp: Utc::now(),
    }];

    let report = engine.generate_gri_305("precision-org", ReportPeriod::current_quarter(), events);

    let expected_kwh = 0.005_f64;
    let expected_co2_tonnes = 0.000_001_4_f64;

    assert!(
        float_approx_eq(report.total_kwh_avoided, expected_kwh, 0.05),
        "kWh expected ~{}, got {}",
        expected_kwh,
        report.total_kwh_avoided
    );
    assert!(
        float_approx_eq(report.total_co2_saved_tonnes, expected_co2_tonnes, 0.05),
        "CO2 tonnes expected ~{}, got {}",
        expected_co2_tonnes,
        report.total_co2_saved_tonnes
    );
    assert!(
        float_approx_eq(report.latam_co2_saved_kg, 0.0014, 0.05),
        "latam_co2_saved_kg expected ~0.0014, got {}",
        report.latam_co2_saved_kg
    );
}

// =============================================================================
// PHASE 3 — PRESERVATION PROPERTY TESTS (proptest)
// =============================================================================

proptest! {
    #[test]
    fn test_gri_305_preservation_json_schema(n in 1usize..=100usize) {
        let engine = EsgReportingEngine::new();
        let events = make_events(n);
        let report = engine.generate_gri_305(
            "prop-json-org",
            ReportPeriod::current_quarter(),
            events,
        );
        let json = serde_json::to_string(&report)
            .expect("GRI 305 report must serialize to JSON");
        let _: byebut_sidecar::modules::esg_reporting_engine::Gri305Report =
            serde_json::from_str(&json)
                .expect("GRI 305 report must deserialize from JSON");
        prop_assert!(
            is_valid_sha256(&report.merkle_root),
            "merkle_root not valid SHA-256 for {} events: '{}'",
            n,
            report.merkle_root
        );
    }
}

proptest! {
    #[test]
    fn test_gri_305_preservation_co2_monotonicity(n in 1usize..=50usize) {
        let engine = EsgReportingEngine::new();
        let period = ReportPeriod::current_quarter();

        let co2_n = engine
            .generate_gri_305("prop-mono-org", period.clone(), make_events(n))
            .total_co2_saved_tonnes;
        let co2_2n = engine
            .generate_gri_305("prop-mono-org", period.clone(), make_events(n * 2))
            .total_co2_saved_tonnes;

        prop_assert!(
            co2_2n >= co2_n,
            "CO2 not monotonic: {} events ({}) vs {} events ({})",
            n * 2, co2_2n, n, co2_n
        );
    }
}

proptest! {
    #[test]
    fn test_demo_events_preservation_count_invariant(
        users in 1u32..=50u32,
        days  in 1u32..=30u32,
    ) {
        let events = EsgReportingEngine::generate_demo_events(users, days);
        let expected = (users * days) as usize;
        prop_assert_eq!(
            events.len(),
            expected,
            "generate_demo_events({}, {}) produced {} events, expected {}",
            users, days, events.len(), expected
        );
    }
}

// =============================================================================
// PHASE 4 — GRI 305 DEEP-DIVE (6 tests)
// =============================================================================

#[test]
fn test_gri_305_merkle_root_determinism_10_runs() {
    let engine = EsgReportingEngine::new();
    let events = make_events_fixed_timestamp(20);

    let roots: Vec<String> = (0..10)
        .map(|_| {
            engine
                .generate_gri_305("det10-org", ReportPeriod::current_quarter(), events.clone())
                .merkle_root
        })
        .collect();

    assert!(
        all_equal(&roots),
        "Merkle root not deterministic over 10 runs: first={}, diverged at={:?}",
        roots[0],
        roots.iter().position(|r| r != &roots[0])
    );
}

#[test]
fn test_gri_305_co2_precision_smartphone_latam() {
    let engine = EsgReportingEngine::new();

    let n = 10usize;
    let events: Vec<BatchScreenTimeEvent> = (0..n)
        .map(|i| BatchScreenTimeEvent {
            event_id: format!("latam-evt-{}", i),
            user_id: format!("latam-user-{}", i),
            device_id: format!("latam-device-{}", i),
            device_type: DeviceType::Smartphone,
            screen_time_reduced_minutes: 60.0,
            timestamp: Utc::now(),
        })
        .collect();

    let report = engine.generate_gri_305(
        "latam-precision-org",
        ReportPeriod::current_quarter(),
        events,
    );

    let expected_kwh = 0.005 * n as f64;
    let expected_co2_t = 0.000_001_4 * n as f64;

    assert!(
        float_approx_eq(report.total_kwh_avoided, expected_kwh, 0.05),
        "kWh: expected ~{}, got {}",
        expected_kwh,
        report.total_kwh_avoided
    );
    assert!(
        float_approx_eq(report.total_co2_saved_tonnes, expected_co2_t, 0.05),
        "CO2 tonnes: expected ~{}, got {}",
        expected_co2_t,
        report.total_co2_saved_tonnes
    );
    assert_eq!(report.events_verified, n);
}

#[test]
fn test_gri_305_regional_breakdown_accuracy() {
    let engine = EsgReportingEngine::new();

    let events = vec![BatchScreenTimeEvent {
        event_id: "reg-evt-0".to_string(),
        user_id: "reg-user-0".to_string(),
        device_id: "reg-device-0".to_string(),
        device_type: DeviceType::Smartphone,
        screen_time_reduced_minutes: 60.0,
        timestamp: Utc::now(),
    }];

    let report = engine.generate_gri_305("regional-org", ReportPeriod::current_quarter(), events);

    let total_kg = report.total_co2_saved_tonnes * 1000.0;
    let regional_sum =
        report.latam_co2_saved_kg + report.europe_co2_saved_kg + report.north_america_co2_saved_kg;

    assert!(
        float_approx_eq(regional_sum, total_kg, 0.001),
        "Regional breakdown ({}) does not sum to total CO2 kg ({})",
        regional_sum,
        total_kg
    );
    assert!(
        report.latam_co2_saved_kg > 0.0,
        "latam_co2_saved_kg must be > 0 for Smartphone event"
    );
}

#[test]
fn test_gri_305_empty_batch_edge_case() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_gri_305("empty-edge-org", ReportPeriod::current_quarter(), vec![]);

    assert_eq!(report.events_verified, 0);
    assert_eq!(report.total_co2_saved_tonnes, 0.0);
    assert_eq!(report.total_kwh_avoided, 0.0);
    assert_eq!(report.equivalent_trees, 0);
    assert_eq!(report.equivalent_car_km, 0);
    assert_eq!(report.carbon_credits_generated, 0.0);
    assert_eq!(report.latam_co2_saved_kg, 0.0);
    assert_eq!(report.europe_co2_saved_kg, 0.0);
    assert_eq!(report.north_america_co2_saved_kg, 0.0);
    assert!(
        is_valid_sha256(&report.merkle_root),
        "Empty batch merkle root is not valid SHA-256: '{}'",
        report.merkle_root
    );
    assert!(
        is_valid_sha256(&report.auditable_hash),
        "Empty batch auditable_hash is not valid SHA-256: '{}'",
        report.auditable_hash
    );
}

#[test]
fn test_gri_305_large_batch_performance() {
    use std::time::Instant;

    let engine = EsgReportingEngine::new();
    let events = make_events(10_000);

    let start = Instant::now();
    let report = engine.generate_gri_305("perf-org", ReportPeriod::current_quarter(), events);
    let elapsed = start.elapsed();

    assert_eq!(report.events_verified, 10_000);
    assert!(report.total_co2_saved_tonnes > 0.0);
    assert!(
        is_valid_sha256(&report.merkle_root),
        "merkle_root not valid SHA-256 for 10k events"
    );
    assert!(
        elapsed.as_secs() < 2,
        "GRI 305 for 10k events took {:?}, expected < 2s",
        elapsed
    );
}

#[test]
fn test_gri_305_json_schema_validation() {
    let engine = EsgReportingEngine::new();
    let events = make_events(25);
    let report = engine.generate_gri_305("schema-org", ReportPeriod::current_quarter(), events);

    let json = serde_json::to_string_pretty(&report).expect("Gri305Report must serialize to JSON");

    assert!(json.contains("\"merkle_root\""), "JSON missing merkle_root");
    assert!(
        json.contains("\"total_co2_saved_tonnes\""),
        "JSON missing total_co2_saved_tonnes"
    );
    assert!(
        json.contains("\"events_verified\""),
        "JSON missing events_verified"
    );
    assert!(json.contains("\"period\""), "JSON missing period");
    assert!(
        json.contains("\"auditable_hash\""),
        "JSON missing auditable_hash"
    );
    assert!(
        json.contains("\"latam_co2_saved_kg\""),
        "JSON missing latam_co2_saved_kg"
    );
    assert!(
        json.contains("\"carbon_credits_generated\""),
        "JSON missing carbon_credits_generated"
    );

    let deserialized: byebut_sidecar::modules::esg_reporting_engine::Gri305Report =
        serde_json::from_str(&json).expect("JSON must round-trip");
    assert_eq!(deserialized.merkle_root, report.merkle_root);
    assert_eq!(deserialized.events_verified, report.events_verified);
}

// =============================================================================
// PHASE 5 — SASB, TCFD, CONSOLIDATED UNIT TESTS
// =============================================================================

// ── SASB (4 tests) ────────────────────────────────────────────────────────────

#[test]
fn test_sasb_uptime_and_incidents_passthrough() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_sasb("sasb-pt-org", ReportPeriod::current_quarter(), 99.5, 3, 8.0);

    assert!((report.system_uptime_percentage - 99.5).abs() < 0.001);
    assert_eq!(report.incidents_count, 3);
    assert!((report.mean_recovery_time_minutes - 8.0).abs() < 0.001);
}

#[test]
fn test_sasb_security_flags_always_true() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_sasb(
        "sasb-flags-org",
        ReportPeriod::current_quarter(),
        95.0,
        10,
        30.0,
    );

    assert!(
        report.zero_knowledge_encryption,
        "zero_knowledge_encryption must be true"
    );
    assert!(report.coppa_compliance, "coppa_compliance must be true");
    assert!(report.gdpr_k_compliance, "gdpr_k_compliance must be true");
    assert!(report.local_processing, "local_processing must be true");
}

#[test]
fn test_sasb_breach_fields_always_zero() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_sasb(
        "sasb-breach-org",
        ReportPeriod::current_quarter(),
        99.9,
        0,
        12.0,
    );

    assert_eq!(report.data_breaches_count, 0);
    assert_eq!(report.users_affected_by_breaches, 0);
    assert!(
        (report.breach_notification_rate - 100.0).abs() < 0.001,
        "breach_notification_rate must be 100.0, got {}",
        report.breach_notification_rate
    );
}

#[test]
fn test_sasb_json_round_trip() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_sasb(
        "sasb-json-org",
        ReportPeriod::current_quarter(),
        99.9,
        0,
        12.0,
    );

    let json = serde_json::to_string(&report).expect("SasbReport must serialize");
    let deserialized: byebut_sidecar::modules::esg_reporting_engine::SasbReport =
        serde_json::from_str(&json).expect("SasbReport must deserialize");

    assert_eq!(deserialized.data_breaches_count, report.data_breaches_count);
    assert_eq!(deserialized.coppa_compliance, report.coppa_compliance);
    assert!(
        (deserialized.system_uptime_percentage - report.system_uptime_percentage).abs() < 0.001
    );
}

// ── TCFD (3 tests) ────────────────────────────────────────────────────────────

#[test]
fn test_tcfd_four_pillars_populated() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_tcfd("tcfd-pillars-org", ReportPeriod::current_quarter(), 10.0);

    // Pilar 1: Gobernanza
    assert!(report.governance_board_oversight);
    assert!(!report.governance_management_role.is_empty());

    // Pilar 2: Estrategia
    assert!(
        !report.climate_scenarios_analyzed.is_empty(),
        "climate_scenarios_analyzed must not be empty"
    );
    assert!(!report.business_impact_assessment.is_empty());

    // Pilar 3: Riesgos
    assert!(!report.physical_risks.is_empty());
    assert!(!report.transition_risks.is_empty());
    assert!(!report.opportunities.is_empty());

    // Pilar 4: Métricas
    assert!(report.scope2_emissions_avoided_tonnes > 0.0);
    assert!(report.renewable_energy_percentage > 0.0);
    assert!(report.co2_reduction_target_2030 > 0.0);
}

#[test]
fn test_tcfd_co2_target_and_progress() {
    let engine = EsgReportingEngine::new();

    let report_full =
        engine.generate_tcfd("tcfd-progress-org", ReportPeriod::current_quarter(), 51.0);
    assert!(
        (report_full.current_progress_percentage - 100.0).abs() < 0.01,
        "At 51t, progress should be ~100%, got {}",
        report_full.current_progress_percentage
    );

    let report_half =
        engine.generate_tcfd("tcfd-progress-org", ReportPeriod::current_quarter(), 25.5);
    assert!(
        float_approx_eq(report_half.current_progress_percentage, 50.0, 0.05),
        "At 25.5t, progress should be ~50%, got {}",
        report_half.current_progress_percentage
    );

    assert!(
        (report_full.co2_reduction_target_2030 - 100.0).abs() < 0.001,
        "co2_reduction_target_2030 should be 100.0, got {}",
        report_full.co2_reduction_target_2030
    );
}

#[test]
fn test_tcfd_json_round_trip() {
    let engine = EsgReportingEngine::new();
    let report = engine.generate_tcfd("tcfd-json-org", ReportPeriod::current_quarter(), 5.0);

    let json = serde_json::to_string(&report).expect("TcfdReport must serialize");
    let deserialized: byebut_sidecar::modules::esg_reporting_engine::TcfdReport =
        serde_json::from_str(&json).expect("TcfdReport must deserialize");

    assert_eq!(
        deserialized.transition_risks.len(),
        report.transition_risks.len()
    );
    assert_eq!(deserialized.opportunities.len(), report.opportunities.len());
    assert!(
        (deserialized.scope2_emissions_avoided_tonnes - report.scope2_emissions_avoided_tonnes)
            .abs()
            < 0.0001
    );
}

// ── Consolidated (4 tests) ───────────────────────────────────────────────────

#[test]
fn test_consolidated_report_hash_is_sha256() {
    let engine = EsgReportingEngine::new();
    let events = make_events(30);
    let report =
        engine.generate_consolidated(
            "cons-hash-org",
            ReportPeriod::current_quarter(),
            events,
            false,
            None,
        );

    assert!(
        is_valid_sha256(&report.report_hash),
        "report_hash is not valid SHA-256: '{}'",
        report.report_hash
    );
    assert!(report.is_auditable, "is_auditable must be true");
}

#[test]
fn test_consolidated_esg_score_bounds() {
    let engine = EsgReportingEngine::new();
    let period = ReportPeriod::current_quarter();

    for n in [0usize, 1, 10, 100, 5000] {
        let events = make_events(n);
        let report = engine.generate_consolidated(
            "cons-bounds-org",
            period.clone(),
            events,
            false,
            None,
        );
        assert!(
            report.esg_score >= 0.0 && report.esg_score <= 100.0,
            "ESG score out of [0, 100] for {} events: {}",
            n,
            report.esg_score
        );
        assert!(
            !report.esg_rating.is_empty(),
            "esg_rating must not be empty for {} events",
            n
        );
        let valid_ratings = ["AAA", "AA", "A", "BBB", "BB"];
        assert!(
            valid_ratings.contains(&report.esg_rating.as_str()),
            "esg_rating '{}' not in {:?}",
            report.esg_rating,
            valid_ratings
        );
    }
}

#[test]
fn test_consolidated_key_achievements_not_empty() {
    let engine = EsgReportingEngine::new();
    let events = make_events(50);
    let report =
        engine.generate_consolidated(
            "cons-ach-org",
            ReportPeriod::current_quarter(),
            events,
            false,
            None,
        );

    assert!(
        !report.key_achievements.is_empty(),
        "key_achievements must not be empty"
    );
    assert!(
        !report.improvement_areas.is_empty(),
        "improvement_areas must not be empty"
    );
    assert_eq!(
        report.tcfd.scope2_emissions_avoided_tonnes, report.gri_305.total_co2_saved_tonnes,
        "TCFD scope2 avoided must equal GRI 305 CO2 saved"
    );
}

#[test]
fn test_consolidated_json_round_trip() {
    let engine = EsgReportingEngine::new();
    let events = make_events(20);
    let report =
        engine.generate_consolidated(
            "cons-json-org",
            ReportPeriod::current_quarter(),
            events,
            false,
            None,
        );

    let json = serde_json::to_string(&report).expect("ConsolidatedEsgReport must serialize");
    let deserialized: byebut_sidecar::modules::esg_reporting_engine::ConsolidatedEsgReport =
        serde_json::from_str(&json).expect("ConsolidatedEsgReport must deserialize");

    assert_eq!(deserialized.esg_rating, report.esg_rating);
    assert_eq!(deserialized.report_hash, report.report_hash);
    assert!(
        (deserialized.esg_score - report.esg_score).abs() < 0.001,
        "esg_score mismatch after round-trip: {} vs {}",
        deserialized.esg_score,
        report.esg_score
    );
}

// =============================================================================
// PHASE 6 — PROPERTY-BASED TESTS (proptest, 100 iterations each)
// =============================================================================

proptest! {
    #![proptest_config(ProptestConfig::with_cases(100))]
    #[test]
    fn prop_merkle_root_determinism_100_iters(n in 1usize..=50usize) {
        let engine = EsgReportingEngine::new();
        let events = make_events_fixed_timestamp(n);

        let root_a = engine
            .generate_gri_305("pbt-det-org", ReportPeriod::current_quarter(), events.clone())
            .merkle_root;
        let root_b = engine
            .generate_gri_305("pbt-det-org", ReportPeriod::current_quarter(), events.clone())
            .merkle_root;

        prop_assert_eq!(
            &root_a, &root_b,
            "Merkle roots differ for {} events: {} vs {}",
            n, root_a, root_b
        );
        prop_assert!(
            is_valid_sha256(&root_a),
            "Root is not valid SHA-256: '{}'",
            root_a
        );
    }
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(100))]
    #[test]
    fn prop_co2_monotonicity_100_iters(n in 1usize..=30usize) {
        let engine = EsgReportingEngine::new();
        let period = ReportPeriod::current_quarter();

        let small = engine
            .generate_gri_305("pbt-mono-org", period.clone(), make_events(n))
            .total_co2_saved_tonnes;
        let large = engine
            .generate_gri_305("pbt-mono-org", period.clone(), make_events(n * 2))
            .total_co2_saved_tonnes;

        prop_assert!(
            large >= small,
            "CO2 not monotonic: n={} small={} n*2={} large={}",
            n, small, n * 2, large
        );
    }
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(100))]
    #[test]
    fn prop_demo_events_count_invariant_100_iters(
        users in 1u32..=100u32,
        days  in 1u32..=30u32,
    ) {
        let events = EsgReportingEngine::generate_demo_events(users, days);
        prop_assert_eq!(
            events.len(),
            (users * days) as usize,
            "Expected {} events for ({} users, {} days), got {}",
            users * days, users, days, events.len()
        );
        prop_assert!(
            events.iter().all(|e| e.screen_time_reduced_minutes > 0.0),
            "All demo events must have screen_time_reduced_minutes > 0"
        );
    }
}
