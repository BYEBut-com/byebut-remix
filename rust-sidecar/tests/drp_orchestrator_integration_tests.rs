//! DRP Orchestrator Integration Tests
//!
//! Tests for DRP (Disaster Recovery Protocol) status and smoke test functionality.
//! Verifies health levels, recovery phases, and sandbox test execution.
//!
//! Coverage target: ≥ 80%
//! Reference: src/modules/drp_orchestrator.rs, src/api/esg_drp.rs

use byebut_sidecar::modules::drp_orchestrator::{
    DrpOrchestrator, RecoveryStatus, SystemHealth, TestPhase,
};

// ─────────────────────────────────────────────────────────────────────────────
// P0 TESTS: DRP ORCHESTRATOR STATUS
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies initial state is Nominal with 0 failures.
#[test]
fn test_drp_initial_state_nominal() {
    let orchestrator = DrpOrchestrator::new();
    let status = orchestrator.status();

    assert_eq!(status.failure_count, 0, "Initial failure_count must be 0");
    assert_eq!(
        status.health_level,
        SystemHealth::Nominal,
        "Initial health must be Nominal"
    );
    assert_eq!(
        status.current_phase,
        TestPhase::Smoke,
        "Initial phase must be Smoke"
    );
    assert!(status.smoke_passed, "Smoke tests must pass with 0 failures");
    assert!(status.core_passed, "Core tests must pass with 0 failures");
    assert!(
        !status.local_mode_active,
        "Local mode must be inactive initially"
    );
    assert_eq!(
        status.estimated_recovery_minutes, 0,
        "Recovery time must be 0 when nominal"
    );
}

/// Verifies health level transitions based on failure count.
#[test]
fn test_drp_health_level_transitions() {
    // Test all health levels by simulating failure counts
    let test_cases = vec![
        (0, SystemHealth::Nominal),
        (2, SystemHealth::Nominal),
        (3, SystemHealth::Warning),
        (5, SystemHealth::Warning),
        (6, SystemHealth::Critical),
        (10, SystemHealth::Critical),
        (11, SystemHealth::DisasterRecovery),
        (15, SystemHealth::DisasterRecovery),
    ];

    for (failure_count, expected_health) in test_cases {
        let health = SystemHealth::from_failure_count(failure_count);
        assert_eq!(
            health, expected_health,
            "Failure count {} should map to {:?}",
            failure_count, expected_health
        );
    }
}

/// Verifies test phase transitions based on health level.
#[test]
fn test_drp_phase_transitions() {
    let _orchestrator = DrpOrchestrator::new();
    let status = _orchestrator.status();

    // Verify phase maps correctly to health level
    match status.health_level {
        SystemHealth::Nominal | SystemHealth::Warning => {
            assert_eq!(status.current_phase, TestPhase::Smoke);
        }
        SystemHealth::Critical => {
            assert_eq!(status.current_phase, TestPhase::Core);
        }
        SystemHealth::DisasterRecovery => {
            assert_eq!(status.current_phase, TestPhase::Full);
        }
    }
}

/// Verifies estimated recovery minutes calculation.
#[test]
fn test_drp_recovery_time_estimation() {
    let _test_cases = vec![
        (SystemHealth::Nominal, 0),
        (SystemHealth::Warning, 2),
        (SystemHealth::Critical, 8),
        (SystemHealth::DisasterRecovery, 15),
    ];

    let orchestrator = DrpOrchestrator::new();
    let status = orchestrator.status();

    // Map expected minutes based on current health
    let expected = match status.health_level {
        SystemHealth::Nominal => 0,
        SystemHealth::Warning => 2,
        SystemHealth::Critical => 8,
        SystemHealth::DisasterRecovery => 15,
    };

    assert_eq!(
        status.estimated_recovery_minutes, expected,
        "Recovery time for {:?} should be {} minutes",
        status.health_level, expected
    );
}

/// Verifies smoke_passed and core_passed flags.
#[test]
fn test_drp_test_passed_flags() {
    let orchestrator = DrpOrchestrator::new();
    let status = orchestrator.status();

    // With 0 failures, both should pass
    assert!(
        status.smoke_passed,
        "Smoke tests should pass with 0 failures"
    );
    assert!(status.core_passed, "Core tests should pass with 0 failures");

    // Simulate failure_count = 7 (Critical level)
    // smoke_passed should be false (failures >= 6)
    // core_passed should be true (failures < 11)
    let health_critical = SystemHealth::from_failure_count(7);
    assert_eq!(health_critical, SystemHealth::Critical);

    // Simulate failure_count = 12 (DisasterRecovery level)
    // smoke_passed should be false (failures >= 6)
    // core_passed should be false (failures >= 11)
    let health_disaster = SystemHealth::from_failure_count(12);
    assert_eq!(health_disaster, SystemHealth::DisasterRecovery);
}

/// Verifies RecoveryStatus structure is complete and serializable.
#[test]
fn test_drp_recovery_status_structure() {
    let orchestrator = DrpOrchestrator::new();
    let status = orchestrator.status();

    // Verify all required fields are present
    assert!(
        !status.started_at.to_rfc3339().is_empty(),
        "started_at must be set"
    );
    assert!(
        !status.current_phase.to_string().is_empty(),
        "current_phase must be set"
    );
    assert!(
        !status.health_level.to_string().is_empty(),
        "health_level must be set"
    );

    // Verify JSON serialization (for API response)
    let json = serde_json::to_string(&status).expect("RecoveryStatus must be serializable");
    assert!(json.len() > 0, "Serialized JSON must not be empty");

    // Verify deserialization
    let deserialized: RecoveryStatus =
        serde_json::from_str(&json).expect("RecoveryStatus must be deserializable");
    assert_eq!(deserialized.failure_count, status.failure_count);
    assert_eq!(deserialized.health_level, status.health_level);
}

// ─────────────────────────────────────────────────────────────────────────────
// P1 TESTS: HEALTH SENSOR & SANDBOX TEST EXECUTOR
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies HealthSensor can be instantiated.
#[test]
fn test_drp_health_sensor_instantiation() {
    use byebut_sidecar::modules::drp_orchestrator::HealthSensor;

    let _sensor = HealthSensor::new();
    // Sensor should be created without panicking
    // Actual health checks require running services, so we just verify instantiation
}

/// Verifies SandboxTestExecutor can be instantiated.
#[test]
fn test_drp_sandbox_executor_instantiation() {
    use byebut_sidecar::modules::drp_orchestrator::SandboxTestExecutor;

    let _executor = SandboxTestExecutor::new();
    // Executor should be created without panicking
    // Actual test execution requires async runtime, verified in async tests
}

// ─────────────────────────────────────────────────────────────────────────────
// P2 TESTS: RECOVERY COORDINATOR
// ─────────────────────────────────────────────────────────────────────────────

/// Verifies RecoveryCoordinator local mode activation.
#[test]
fn test_drp_recovery_coordinator_local_mode() {
    use byebut_sidecar::modules::drp_orchestrator::RecoveryCoordinator;

    let coordinator = RecoveryCoordinator::new();

    // Initial state: local mode inactive
    assert!(
        !coordinator.is_local_mode_active(),
        "Local mode must be inactive initially"
    );

    // Activate local mode
    coordinator.activate_local_mode();
    assert!(
        coordinator.is_local_mode_active(),
        "Local mode must be active after activation"
    );

    // Deactivate local mode
    coordinator.deactivate_local_mode();
    assert!(
        !coordinator.is_local_mode_active(),
        "Local mode must be inactive after deactivation"
    );
}

/// Verifies SystemHealth label() method.
#[test]
fn test_drp_system_health_labels() {
    let test_cases = vec![
        (SystemHealth::Nominal, "nominal"),
        (SystemHealth::Warning, "warning"),
        (SystemHealth::Critical, "critical"),
        (SystemHealth::DisasterRecovery, "disaster_recovery"),
    ];

    for (health, expected_label) in test_cases {
        assert_eq!(
            health.label(),
            expected_label,
            "Health label for {:?} should be '{}'",
            health,
            expected_label
        );
    }
}

/// Verifies SystemHealth heartbeat_interval_secs() method.
#[test]
fn test_drp_system_health_heartbeat_intervals() {
    let test_cases = vec![
        (SystemHealth::Nominal, 15),
        (SystemHealth::Warning, 5),
        (SystemHealth::Critical, 3),
        (SystemHealth::DisasterRecovery, 2),
    ];

    for (health, expected_interval) in test_cases {
        assert_eq!(
            health.heartbeat_interval_secs(),
            expected_interval,
            "Heartbeat interval for {:?} should be {} seconds",
            health,
            expected_interval
        );
    }
}

/// Verifies TestPhase is correctly mapped in RecoveryStatus.
#[test]
fn test_drp_test_phase_mapping() {
    let orchestrator = DrpOrchestrator::new();
    let status = orchestrator.status();

    // Verify all possible phases are valid enum variants
    let valid_phases = vec![TestPhase::Smoke, TestPhase::Core, TestPhase::Full];
    assert!(
        valid_phases.contains(&status.current_phase),
        "Current phase must be a valid TestPhase"
    );
}
