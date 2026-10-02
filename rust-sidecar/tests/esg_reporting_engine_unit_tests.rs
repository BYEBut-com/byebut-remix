//! ESG Reporting Engine Unit Tests
//! Track A — test suite completo
//! Criterio: ≥5 tests pasan en `cargo test --test esg_reporting_engine_unit_tests`

use byebut_sidecar::modules::esg_reporting_engine::{
    EsgReportingEngine, ReportPeriod,
};
use byebut_sidecar::modules::co2_tracker::{BatchScreenTimeEvent, DeviceType};
use chrono::{TimeZone, Utc};

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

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
        .generate_gri_305("org-determinism", ReportPeriod::current_quarter(), events.clone())
        .merkle_root;

    for run in 1..10 {
        let root = engine
            .generate_gri_305("org-determinism", ReportPeriod::current_quarter(), events.clone())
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

    let report = engine.generate_consolidated("json-org", period, events);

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
        let report = engine.generate_consolidated("esg-score-org", period.clone(), events);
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
    let report = engine.generate_gri_305(
        "empty-org",
        ReportPeriod::current_quarter(),
        Vec::new(),
    );

    // Must not panic and must return valid values
    assert_eq!(report.events_verified, 0);
    assert_eq!(report.total_co2_saved_tonnes, 0.0);
    assert_eq!(report.total_kwh_avoided, 0.0);
    assert!(
        is_valid_sha256(&report.merkle_root),
        "Empty batch must still produce a valid SHA-256 merkle root"
    );
}
