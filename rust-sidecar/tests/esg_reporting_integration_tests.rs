//! ESG Reporting Engine Integration Tests
//!
//! Tests for GRI 305, SASB, TCFD, and consolidated ESG reporting
//! with mock BatchScreenTimeEvent data and verification of merkle roots.
//!
//! Coverage target: ≥ 85%
//! Reference: src/modules/esg_reporting_engine.rs

use byebut_sidecar::modules::co2_tracker::{BatchScreenTimeEvent, DeviceType};
use byebut_sidecar::modules::esg_reporting_engine::{EsgReportingEngine, ReportPeriod};
use chrono::{Duration, Utc};

// ─────────────────────────────────────────────────────────────────────────────
// TEST FIXTURES
// ─────────────────────────────────────────────────────────────────────────────

fn create_mock_events(count: usize, days_back: i64) -> Vec<BatchScreenTimeEvent> {
    let base_time = Utc::now() - Duration::days(days_back);
    (0..count)
        .map(|i| BatchScreenTimeEvent {
            event_id: format!("evt-{}", i),
            user_id: format!("user-{}", i % 100),
            device_id: format!("device-{}", i % 50),
            device_type: match i % 3 {
                0 => DeviceType::Smartphone,
                1 => DeviceType::Tablet,
                _ => DeviceType::SmartTv,
            },
            screen_time_reduced_minutes: (i % 120) as f64 + 15.0, // 15-135 minutes
            timestamp: base_time + Duration::minutes(i as i64 * 5),
        })
        .collect()
}

// ─────────────────────────────────────────────────────────────────────────────
// P0 TESTS: GRI 305 FRAMEWORK
// ─────────────────────────────────────────────────────────────────────────────

/// Basic GRI 305 generation with 500 events.
/// Verifies events_verified==500, total_co2_saved_tonnes>0, merkle_root.len()==64.
#[test]
fn test_gri_305_report_generation() {
    let engine = EsgReportingEngine::new();
    let events = create_mock_events(500, 90);
    let period = ReportPeriod::current_quarter();

    let report = engine.generate_gri_305("test-org-001", period, events);

    assert_eq!(report.events_verified, 500);
    assert!(report.total_co2_saved_tonnes > 0.0);
    assert!(report.total_kwh_avoided > 0.0);
    assert_eq!(
        report.merkle_root.len(),
        64,
        "Merkle root must be 64-char SHA-256 hex"
    );
}

/// Verifies merkle_root is 64 hex chars (valid SHA-256).
#[test]
fn test_gri_305_merkle_root_is_sha256() {
    let engine = EsgReportingEngine::new();
    let events = create_mock_events(100, 30);
    let report = engine.generate_gri_305("test-org-merkle", ReportPeriod::current_year(), events);

    assert_eq!(
        report.merkle_root.len(),
        64,
        "Merkle root must be 64-char SHA-256 hex"
    );
    assert!(
        report.merkle_root.chars().all(|c| c.is_ascii_hexdigit()),
        "Merkle root must contain only hex digits"
    );
}

/// Single Smartphone event at 60 min — verifies total_kwh_avoided is in [0.004, 0.006].
#[test]
fn test_gri_305_co2_calculation_single_event() {
    let engine = EsgReportingEngine::new();

    // 1 Smartphone, 60 min: kWh = 0.005 * 1h = 0.005 kWh
    // CO2 = 0.005 × 0.28 (LATAM) = 0.0014 kg = 0.0000014 tonnes
    let event = BatchScreenTimeEvent {
        event_id: "precision-evt-001".to_string(),
        user_id: "precision-user".to_string(),
        device_id: "precision-device".to_string(),
        device_type: DeviceType::Smartphone,
        screen_time_reduced_minutes: 60.0,
        timestamp: Utc::now(),
    };

    let report = engine.generate_gri_305(
        "precision-org",
        ReportPeriod::current_quarter(),
        vec![event],
    );

    assert_eq!(report.events_verified, 1);
    assert!(
        report.total_kwh_avoided > 0.004 && report.total_kwh_avoided < 0.006,
        "Smartphone 60min kWh expected ~0.005, got {}",
        report.total_kwh_avoided
    );
    assert!(
        report.total_co2_saved_tonnes > 0.000_001,
        "CO2 savings must be positive"
    );
}

/// Empty events — verifies events_verified==0, total_co2_saved_tonnes==0.0, merkle_root.len()==64.
#[test]
fn test_gri_305_empty_events() {
    let engine = EsgReportingEngine::new();
    let empty_events: Vec<BatchScreenTimeEvent> = Vec::new();

    let report =
        engine.generate_gri_305("empty-org", ReportPeriod::current_quarter(), empty_events);

    assert_eq!(report.events_verified, 0);
    assert_eq!(report.total_co2_saved_tonnes, 0.0);
    assert_eq!(report.total_kwh_avoided, 0.0);
    assert_eq!(
        report.merkle_root.len(),
        64,
        "Empty batch must still produce a 64-char merkle root"
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// P0 TESTS: SASB FRAMEWORK
// ─────────────────────────────────────────────────────────────────────────────

/// SASB with 99.9% uptime — verifies system_uptime_percentage and compliance fields.
#[test]
fn test_sasb_report_generation() {
    let engine = EsgReportingEngine::new();
    let period = ReportPeriod::current_year();

    let report = engine.generate_sasb("sasb-org-001", period, 99.9, 0, 12.0);

    assert!((report.system_uptime_percentage - 99.9).abs() < 0.01);
    assert_eq!(report.incidents_count, 0);
    assert!((report.mean_recovery_time_minutes - 12.0).abs() < 0.01);

    // Compliance flags
    assert!(report.zero_knowledge_encryption);
    assert!(report.coppa_compliance);
    assert!(report.gdpr_k_compliance);
    assert!(report.local_processing);

    // Zero breaches
    assert_eq!(report.data_breaches_count, 0);
    assert_eq!(report.users_affected_by_breaches, 0);
    assert!((report.breach_notification_rate - 100.0).abs() < 0.01);
}

// ─────────────────────────────────────────────────────────────────────────────
// P0 TESTS: TCFD FRAMEWORK
// ─────────────────────────────────────────────────────────────────────────────

/// TCFD with 50.0 tonnes — verifies opportunities.len() >= 3.
#[test]
fn test_tcfd_report_generation() {
    let engine = EsgReportingEngine::new();
    let period = ReportPeriod::current_year();

    let report = engine.generate_tcfd("tcfd-org-001", period, 50.0);

    assert!(
        report.opportunities.len() >= 3,
        "Should identify ≥3 climate opportunities, got {}",
        report.opportunities.len()
    );
    assert!(
        !report.transition_risks.is_empty(),
        "Should have transition risks"
    );
    assert!(report.scope2_emissions_avoided_tonnes > 0.0);
    assert!(report.renewable_energy_percentage > 0.0);
}

// ─────────────────────────────────────────────────────────────────────────────
// P0 TESTS: CONSOLIDATED ESG SCORE
// ─────────────────────────────────────────────────────────────────────────────

/// Consolidated report — score in [0, 100], is_auditable==true, report_hash.len()==64.
#[test]
fn test_consolidated_esg_score_range() {
    let engine = EsgReportingEngine::new();
    let events = create_mock_events(1000, 90);
    let period = ReportPeriod::current_year();

    let report = engine.generate_consolidated("consolidated-org", period, events, false, None);

    assert!(
        report.esg_score >= 0.0 && report.esg_score <= 100.0,
        "ESG score out of range: {}",
        report.esg_score
    );
    assert!(!report.esg_rating.is_empty());
    assert!(report.is_auditable, "Consolidated report must be auditable");
    assert_eq!(
        report.report_hash.len(),
        64,
        "Report hash must be 64-char SHA-256 hex"
    );
    assert!(!report.key_achievements.is_empty());
}

// ─────────────────────────────────────────────────────────────────────────────
// P1 TESTS: DEMO EVENTS & SCALE
// ─────────────────────────────────────────────────────────────────────────────

/// generate_demo_events(50, 10).len() == 500
#[test]
fn test_demo_events_generation_scale() {
    let small_batch = EsgReportingEngine::generate_demo_events(50, 10);
    assert_eq!(small_batch.len(), 500, "50 users × 10 days = 500 events");

    let large_batch = EsgReportingEngine::generate_demo_events(500, 90);
    assert_eq!(
        large_batch.len(),
        45000,
        "500 users × 90 days = 45000 events"
    );

    let medium_batch = EsgReportingEngine::generate_demo_events(1000, 30);
    assert_eq!(
        medium_batch.len(),
        30000,
        "1000 users × 30 days = 30000 events"
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// P1 TESTS: SERIALIZATION
// ─────────────────────────────────────────────────────────────────────────────

/// Serialize ConsolidatedEsgReport to JSON and deserialize — verifies esg_score and merkle_root match.
#[test]
fn test_esg_serialization_roundtrip() {
    let engine = EsgReportingEngine::new();
    let events = create_mock_events(100, 30);
    let period = ReportPeriod::current_quarter();

    let report = engine.generate_consolidated("json-org", period, events, false, None);
    let json = serde_json::to_string(&report).expect("Should serialize to JSON");
    let deserialized: byebut_sidecar::modules::esg_reporting_engine::ConsolidatedEsgReport =
        serde_json::from_str(&json).expect("Should deserialize from JSON");

    assert_eq!(report.esg_score, deserialized.esg_score);
    assert_eq!(report.esg_rating, deserialized.esg_rating);
    assert_eq!(report.gri_305.merkle_root, deserialized.gri_305.merkle_root);
}

// ─────────────────────────────────────────────────────────────────────────────
// P1 TESTS: PERFORMANCE
// ─────────────────────────────────────────────────────────────────────────────

/// 5000 events must process in <500ms.
#[test]
fn test_large_batch_performance() {
    let engine = EsgReportingEngine::new();
    let events = create_mock_events(5000, 180);

    let start = std::time::Instant::now();
    let report = engine.generate_gri_305("perf-org", ReportPeriod::current_year(), events);
    let duration = start.elapsed();

    assert_eq!(report.events_verified, 5000);
    assert!(
        duration.as_millis() < 500,
        "Large batch took {}ms, expected <500ms",
        duration.as_millis()
    );
}
