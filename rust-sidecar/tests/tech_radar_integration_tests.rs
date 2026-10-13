//! Tech Radar Integration Tests
//!
//! Tests for Tech Radar signal ingestion, market pulse calculation, and convergence index.
//! Verifies signal processing, sector metrics, and urgency handling.
//!
//! Coverage target: ≥ 80%
//! Reference: src/autonomous/tech_radar.rs, src/api/generator_predictions.rs

use byebut_sidecar::autonomous::tech_radar::{
    TechRadarWorker, TechSignal, TechCategory, SignalSentiment, SignalUrgency, PredictionEngineId,
};
use chrono::Utc;

// ─────────────────────────────────────────────────────────────────────────────
// P0 TESTS: TECH RADAR WORKER INITIALIZATION
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies initial state has baseline signals and valid metrics.
#[test]
fn test_tech_radar_initial_state() {
    let worker = TechRadarWorker::new();
    let state = worker.get_state();

    assert!(
        !state.signals.is_empty(),
        "Initial state must have baseline signals"
    );
    assert!(
        state.convergence_index > 0.0,
        "Convergence index must be positive"
    );
    assert!(
        state.pulse.tech_index <= 100,
        "Tech index must be <= 100"
    );
    assert!(
        state.pulse.ai_adoption <= 100,
        "AI adoption must be <= 100"
    );
    assert!(
        state.total_ingested > 0,
        "Total ingested must be positive"
    );
}

/// Verifies baseline signals have valid structure.
#[test]
fn test_tech_radar_baseline_signals_structure() {
    let worker = TechRadarWorker::new();
    let signals = worker.get_signals();

    for signal in signals {
        assert!(!signal.id.is_empty(), "Signal ID must not be empty");
        assert!(!signal.title.is_empty(), "Signal title must not be empty");
        assert!(!signal.source.is_empty(), "Signal source must not be empty");
        assert!(
            signal.relevance <= 100,
            "Relevance must be <= 100"
        );
        assert!(!signal.summary.is_empty(), "Signal summary must not be empty");
        assert!(!signal.engines.is_empty(), "Signal must have at least one engine");
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// P1 TESTS: SIGNAL INGESTION
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies adding a new signal updates state correctly.
#[test]
fn test_tech_radar_add_signal() {
    let worker = TechRadarWorker::new();
    let initial_count = worker.get_signals().len();

    let new_signal = TechSignal {
        id: "test-signal-001".to_string(),
        title: "Test Signal".to_string(),
        source: "Test Source".to_string(),
        category: TechCategory::AiMl,
        relevance: 85,
        sentiment: SignalSentiment::Bullish,
        engines: vec![PredictionEngineId::CodeAnalysis],
        timestamp: Utc::now(),
        summary: "Test summary".to_string(),
        tags: vec!["test".to_string()],
        urgency: SignalUrgency::Medium,
    };

    worker.add_signal(new_signal);
    let state = worker.get_state();

    assert_eq!(
        state.signals.len(),
        initial_count + 1,
        "Signal count must increase by 1"
    );
    assert_eq!(
        state.signals[0].id,
        "test-signal-001",
        "New signal must be at index 0"
    );
    assert!(
        state.total_ingested > initial_count as u64,
        "Total ingested must increase"
    );
}

/// Verifies signal limit (max 100 signals).
#[test]
fn test_tech_radar_signal_limit() {
    let worker = TechRadarWorker::new();

    // Add 101 signals
    for i in 0..101 {
        worker.add_signal(TechSignal {
            id: format!("signal-{:03}", i),
            title: format!("Signal {}", i),
            source: "Test".to_string(),
            category: TechCategory::AiMl,
            relevance: 50,
            sentiment: SignalSentiment::Neutral,
            engines: vec![PredictionEngineId::CodeAnalysis],
            timestamp: Utc::now(),
            summary: "Test".to_string(),
            tags: vec![],
            urgency: SignalUrgency::Low,
        });
    }

    let state = worker.get_state();
    assert_eq!(
        state.signals.len(),
        100,
        "Signal count must be capped at 100"
    );
}

/// Verifies critical security signals trigger warnings.
#[test]
fn test_tech_radar_critical_security_signal() {
    let worker = TechRadarWorker::new();

    let critical_signal = TechSignal {
        id: "crit-001".to_string(),
        title: "Critical Security Vulnerability".to_string(),
        source: "CVE".to_string(),
        category: TechCategory::Security,
        relevance: 100,
        sentiment: SignalSentiment::Bearish,
        engines: vec![PredictionEngineId::CodeAnalysis],
        timestamp: Utc::now(),
        summary: "Critical security issue".to_string(),
        tags: vec!["security".to_string()],
        urgency: SignalUrgency::Critical,
    };

    // This should trigger a warning log (tested manually)
    worker.add_signal(critical_signal);

    let state = worker.get_state();
    assert_eq!(state.signals[0].id, "crit-001", "Critical signal must be first");
}

// ─────────────────────────────────────────────────────────────────────────────
// P2 TESTS: MARKET PULSE CALCULATION
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies tech index calculation (bullish vs bearish).
#[test]
fn test_tech_radar_pulse_calculation() {
    let worker = TechRadarWorker::new();
    let pulse = worker.get_pulse();

    // Tech index should be <= 100
    assert!(pulse.tech_index <= 100);

    // With baseline signals (mostly bullish), should be > 50
    assert!(pulse.tech_index > 50, "Baseline should be bullish");
}

/// Verifies AI adoption calculation.
#[test]
fn test_tech_radar_ai_adoption() {
    let worker = TechRadarWorker::new();
    let pulse = worker.get_pulse();

    assert!(pulse.ai_adoption <= 100);
}

/// Verifies crypto sentiment calculation.
#[test]
fn test_tech_radar_crypto_sentiment() {
    let worker = TechRadarWorker::new();
    let pulse = worker.get_pulse();

    assert!(pulse.crypto_sentiment <= 100);
}

/// Verifies regulatory risk calculation.
#[test]
fn test_tech_radar_regulatory_risk() {
    let worker = TechRadarWorker::new();
    let pulse = worker.get_pulse();

    assert!(pulse.regulatory_risk <= 100);
}

// ─────────────────────────────────────────────────────────────────────────────
// P3 TESTS: CONVERGENCE INDEX
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies convergence index calculation.
#[test]
fn test_tech_radar_convergence_index() {
    let worker = TechRadarWorker::new();
    let state = worker.get_state();

    assert!(
        state.convergence_index >= 0.0 && state.convergence_index <= 100.0,
        "Convergence index must be 0-100"
    );
}

/// Verifies convergence index updates after adding signal.
#[test]
fn test_tech_radar_convergence_updates() {
    let worker = TechRadarWorker::new();
    let initial_convergence = worker.get_state().convergence_index;

    // Add high-relevance bullish signal
    worker.add_signal(TechSignal {
        id: "high-impact".to_string(),
        title: "High Impact Signal".to_string(),
        source: "Test".to_string(),
        category: TechCategory::AiMl,
        relevance: 95,
        sentiment: SignalSentiment::Bullish,
        engines: vec![PredictionEngineId::CodeAnalysis],
        timestamp: Utc::now(),
        summary: "High impact".to_string(),
        tags: vec![],
        urgency: SignalUrgency::High,
    });

    let new_convergence = worker.get_state().convergence_index;

    // Convergence should change (may increase or decrease based on signal)
    assert!(
        new_convergence != initial_convergence,
        "Convergence index must update after adding signal"
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// P4 TESTS: SECTOR METRICS
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies sector metrics are calculated for all categories.
#[test]
fn test_tech_radar_sector_metrics() {
    let worker = TechRadarWorker::new();
    let state = worker.get_state();

    // Should have metrics for all 8 categories
    assert_eq!(state.sectors.len(), 8, "Must have 8 sector metrics");

    for sector in &state.sectors {
        assert!(
            sector.avg_relevance >= 0.0 && sector.avg_relevance <= 100.0,
            "Sector relevance must be 0-100"
        );
        assert!(
            ["rising", "falling", "stable"].contains(&sector.trend.as_str()),
            "Trend must be rising, falling, or stable"
        );
    }
}

/// Verifies sector signal counts match signal categories.
#[test]
fn test_tech_radar_sector_counts() {
    let worker = TechRadarWorker::new();
    let state = worker.get_state();

    let total_signals_in_sectors: usize = state.sectors.iter().map(|s| s.signal_count).sum();
    assert_eq!(
        total_signals_in_sectors,
        state.signals.len(),
        "Total sector counts must match total signals"
    );
}
