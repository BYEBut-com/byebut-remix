//! Biological Immune System - Auto-Repair & Adaptive Defense
//!
//! Implements biological immune system concepts for cybersecurity:
//! - Multi-layer defense (skin, innate, adaptive immunity)
//! - Memory cells for threat recognition
//! - Auto-repair mechanisms for vulnerability healing
//! - Homeostatic balance between defense and performance

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, warn};

/// Immune system state
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImmuneSystemState {
    pub system_health: f32,         // 0.0 to 1.0 - overall system health
    pub active_threats: u32,        // Number of currently detected threats
    pub memory_cells_count: u32,    // Number of threat patterns remembered
    pub last_scan: DateTime<Utc>,   // Last vulnerability scan
    pub last_repair: DateTime<Utc>, // Last auto-repair action
    pub immune_response_level: f32, // Current immune response intensity
}

/// Security threat detected by immune system
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityThreat {
    pub threat_id: String,
    pub threat_type: ThreatType,
    pub severity: ThreatSeverity,
    pub source: String,
    pub detected_at: DateTime<Utc>,
    pub confidence: f32, // 0.0 to 1.0
    pub requires_immediate_action: bool,
}

/// Types of security threats
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ThreatType {
    UnauthorizedAccess,
    DataExfiltration,
    MaliciousPattern,
    AnomalyDetection,
    CryptographicWeakness,
    ResourceExhaustion,
    BehavioralAnomaly,
}

/// Severity levels
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum ThreatSeverity {
    Low = 1,
    Medium = 2,
    High = 3,
    Critical = 4,
}

/// Memory cell for threat pattern recognition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThreatMemory {
    pub pattern_id: String,
    pub threat_type: ThreatType,
    pub pattern_signature: String, // Hash or signature of the threat pattern
    pub last_seen: DateTime<Utc>,
    pub encounter_count: u32, // How many times this threat was seen
    pub success_rate: f32,    // Success rate of detection
    pub auto_mitigation_available: bool,
}

/// Vulnerability detected by immune system
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vulnerability {
    pub vuln_id: String,
    pub vuln_type: VulnerabilityType,
    pub severity: ThreatSeverity,
    pub affected_component: String,
    pub discovered_at: DateTime<Utc>,
    pub auto_repairable: bool,
    pub repair_priority: f32, // 0.0 to 1.0
}

/// Types of vulnerabilities
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum VulnerabilityType {
    ConfigurationError,
    OutdatedComponent,
    SecurityMisconfiguration,
    PerformanceIssue,
    DataInconsistency,
    ComplianceViolation,
}

/// Immune system with biological defense layers
pub struct BiologicalImmuneSystem {
    state: Arc<RwLock<ImmuneSystemState>>,
    memory_cells: Arc<RwLock<HashMap<String, ThreatMemory>>>,
    active_threats: Arc<RwLock<Vec<SecurityThreat>>>,
    vulnerabilities: Arc<RwLock<Vec<Vulnerability>>>,

    // Defense layers
    #[allow(dead_code)]
    skin_barrier: Arc<RwLock<BarrierLayer>>,
    #[allow(dead_code)]
    innate_immunity: Arc<RwLock<InnateResponse>>,
    adaptive_immunity: Arc<RwLock<AdaptiveResponse>>,

    // Auto-repair mechanism
    auto_repair: Arc<RwLock<AutoRepairMechanism>>,
}

/// First line of defense - like skin
#[derive(Debug, Clone)]
#[allow(dead_code)]
struct BarrierLayer {
    permeability: f32,        // How permeable to incoming signals
    trust_level: f32,         // Current trust in environment
    adaptive_filtering: bool, // Whether to adapt filtering based on patterns
}

/// Innate immune response - pre-programmed defenses
#[derive(Debug, Clone)]
#[allow(dead_code)]
struct InnateResponse {
    base_defense_level: f32,
    immediate_responses: Vec<ImmediateResponse>,
}

/// Adaptive immune response - learns from threats
#[allow(dead_code)]
#[derive(Debug, Clone)]
struct AdaptiveResponse {
    learning_rate: f32,
    adaptive_thresholds: HashMap<ThreatType, f32>,
    memory_retention_days: u32,
}

/// Auto-repair mechanism
#[allow(dead_code)]
#[derive(Debug, Clone)]
struct AutoRepairMechanism {
    repair_success_rate: f32,
    repair_confidence_threshold: f32,
    repair_cooldown_ms: u64,
    last_repair_time: Arc<RwLock<DateTime<Utc>>>,
}

#[allow(dead_code)]
/// Immediate defensive response
#[derive(Debug, Clone)]
struct ImmediateResponse {
    trigger_pattern: String,
    response_action: DefenseAction,
    effectiveness: f32,
}

/// Defensive actions
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DefenseAction {
    BlockSignal,
    RateLimit,
    Quarantine,
    DeepScan,
    LogOnly,
    EscalateToHuman,
}

impl BiologicalImmuneSystem {
    /// Initialize biological immune system
    pub fn new() -> Self {
        let state = ImmuneSystemState {
            system_health: 1.0,
            active_threats: 0,
            memory_cells_count: 0,
            last_scan: Utc::now(),
            last_repair: Utc::now(),
            immune_response_level: 0.5,
        };

        Self {
            state: Arc::new(RwLock::new(state)),
            memory_cells: Arc::new(RwLock::new(HashMap::new())),
            active_threats: Arc::new(RwLock::new(Vec::new())),
            vulnerabilities: Arc::new(RwLock::new(Vec::new())),
            skin_barrier: Arc::new(RwLock::new(BarrierLayer {
                permeability: 0.7,
                trust_level: 0.5,
                adaptive_filtering: true,
            })),
            innate_immunity: Arc::new(RwLock::new(InnateResponse {
                base_defense_level: 0.6,
                immediate_responses: Vec::new(),
            })),
            adaptive_immunity: Arc::new(RwLock::new(AdaptiveResponse {
                learning_rate: 0.1,
                adaptive_thresholds: HashMap::new(),
                memory_retention_days: 30,
            })),
            auto_repair: Arc::new(RwLock::new(AutoRepairMechanism {
                repair_success_rate: 0.85,
                repair_confidence_threshold: 0.7,
                repair_cooldown_ms: 60000, // 1 minute cooldown
                // Initialize last_repair_time to a point in the past to avoid immediate cooldown on first repair
                last_repair_time: Arc::new(RwLock::new(Utc::now() - chrono::Duration::minutes(2))),
            })),
        }
    }

    /// Scan for vulnerabilities in the system
    pub async fn scan_vulnerabilities(&self) -> Result<Vec<Vulnerability>, String> {
        info!("[ImmuneSystem] Starting vulnerability scan...");

        let mut detected = Vec::new();
        let scan_time = Utc::now();

        // Simulate vulnerability detection (in real system, this would scan actual components)
        // 1. Check configuration integrity
        detected.push(Vulnerability {
            vuln_id: format!("config-{}", scan_time.timestamp()),
            vuln_type: VulnerabilityType::ConfigurationError,
            severity: ThreatSeverity::Low,
            affected_component: "auth_config".to_string(),
            discovered_at: scan_time,
            auto_repairable: true,
            repair_priority: 0.3,
        });

        // 2. Check for outdated dependencies
        detected.push(Vulnerability {
            vuln_id: format!("dep-{}", scan_time.timestamp()),
            vuln_type: VulnerabilityType::OutdatedComponent,
            severity: ThreatSeverity::Medium,
            affected_component: "crypto_library".to_string(),
            discovered_at: scan_time,
            auto_repairable: true,
            repair_priority: 0.7,
        });

        // Update state
        {
            let mut state = self.state.write().await;
            state.last_scan = scan_time;
            state.active_threats = detected.len() as u32;
        }

        // Store vulnerabilities
        {
            let mut vulns = self.vulnerabilities.write().await;
            *vulns = detected.clone();
        }

        info!(
            "[ImmuneSystem] Scan complete: {} vulnerabilities detected",
            detected.len()
        );
        Ok(detected)
    }

    /// Attempt to repair detected vulnerabilities
    pub async fn heal_detected_issues(&self) -> Result<RepairResult, String> {
        info!("[ImmuneSystem] Starting auto-repair process...");

        let vulns = self.vulnerabilities.read().await;
        let repair_time = Utc::now();

        // Check cooldown
        {
            let auto_repair = self.auto_repair.read().await;
            let last_repair = auto_repair.last_repair_time.read().await;
            let cooldown_ms = auto_repair.repair_cooldown_ms;

            if repair_time
                .signed_duration_since(*last_repair)
                .num_milliseconds()
                < cooldown_ms as i64
            {
                return Err("Auto-repair is in cooldown period".to_string());
            }
        }

        let mut repaired = 0;
        let mut failed = 0;
        let mut repair_results = Vec::new();

        for vuln in vulns.iter() {
            if vuln.auto_repairable {
                match self.attempt_repair(vuln).await {
                    Ok(result) => {
                        repaired += 1;
                        repair_results.push(result);
                        info!("[ImmuneSystem] Repaired vulnerability: {}", vuln.vuln_id);
                    }
                    Err(e) => {
                        failed += 1;
                        warn!("[ImmuneSystem] Failed to repair {}: {}", vuln.vuln_id, e);
                    }
                }
            }
        }

        // Update state
        {
            let mut state = self.state.write().await;
            state.last_repair = repair_time;
            state.system_health = if vulns.is_empty() {
                1.0
            } else {
                1.0 - (failed as f32 / vulns.len() as f32) * 0.3
            };
        }

        // Update cooldown
        {
            let auto_repair = self.auto_repair.write().await;
            let mut last_repair = auto_repair.last_repair_time.write().await;
            *last_repair = repair_time;
        }

        info!(
            "[ImmuneSystem] Auto-repair complete: {} repaired, {} failed",
            repaired, failed
        );
        Ok(RepairResult {
            total_vulnerabilities: vulns.len(),
            repaired,
            failed,
            repair_results,
            completed_at: repair_time,
        })
    }

    /// Attempt to repair a specific vulnerability
    async fn attempt_repair(&self, vuln: &Vulnerability) -> Result<RepairAction, String> {
        // Simulate repair action (in real system, this would execute actual repairs)
        match vuln.vuln_type {
            VulnerabilityType::ConfigurationError => {
                // Reset configuration to secure defaults
                Ok(RepairAction::ConfigurationReset)
            }
            VulnerabilityType::OutdatedComponent => {
                // Trigger component update
                Ok(RepairAction::ComponentUpdate)
            }
            VulnerabilityType::SecurityMisconfiguration => {
                // Apply security hardening
                Ok(RepairAction::SecurityHardening)
            }
            _ => Ok(RepairAction::ManualInterventionRequired),
        }
    }

    /// Learn from a threat pattern (adaptive immunity)
    pub async fn learn_threat_pattern(&self, threat: &SecurityThreat) -> Result<(), String> {
        let pattern_id = format!("{}-{}", threat.threat_type as i32, threat.source);

        let memory = ThreatMemory {
            pattern_id: pattern_id.clone(),
            threat_type: threat.threat_type,
            pattern_signature: format!("{:x}", md5::compute(threat.source.as_bytes())),
            last_seen: Utc::now(),
            encounter_count: 1,
            success_rate: threat.confidence,
            auto_mitigation_available: threat.severity >= ThreatSeverity::High,
        };

        // Store in memory cells
        {
            let mut memory_cells = self.memory_cells.write().await;
            if let Some(existing) = memory_cells.get_mut(&pattern_id) {
                existing.encounter_count += 1;
                existing.last_seen = Utc::now();
                existing.success_rate = (existing.success_rate + threat.confidence) / 2.0;
            } else {
                memory_cells.insert(pattern_id.clone(), memory);

                // Update count
                let mut state = self.state.write().await;
                state.memory_cells_count = memory_cells.len() as u32;
            }
        }

        // Update adaptive thresholds
        {
            let mut adaptive = self.adaptive_immunity.write().await;
            let current_threshold = adaptive
                .adaptive_thresholds
                .get(&threat.threat_type)
                .copied()
                .unwrap_or(0.5);

            // Lower threshold for threats we've seen often (become more sensitive)
            let new_threshold = current_threshold * (1.0 - adaptive.learning_rate * 0.1);
            adaptive
                .adaptive_thresholds
                .insert(threat.threat_type, new_threshold);
        }

        info!(
            "[ImmuneSystem] Learned threat pattern: {} (confidence: {:.2})",
            pattern_id, threat.confidence
        );
        Ok(())
    }

    /// Get current immune system state
    pub async fn get_state(&self) -> ImmuneSystemState {
        self.state.read().await.clone()
    }

    /// Get active threats
    pub async fn get_active_threats(&self) -> Vec<SecurityThreat> {
        self.active_threats.read().await.clone()
    }

    /// Get memory cells (learned threat patterns)
    pub async fn get_memory_cells(&self) -> Vec<ThreatMemory> {
        self.memory_cells.read().await.values().cloned().collect()
    }
}

/// Result of auto-repair operation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RepairResult {
    pub total_vulnerabilities: usize,
    pub repaired: usize,
    pub failed: usize,
    pub repair_results: Vec<RepairAction>,
    pub completed_at: DateTime<Utc>,
}

/// Specific repair action taken
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RepairAction {
    ConfigurationReset,
    ComponentUpdate,
    SecurityHardening,
    DataCleanup,
    ServiceRestart,
    ManualInterventionRequired,
}

impl Default for BiologicalImmuneSystem {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_immune_system_initialization() {
        let immune = BiologicalImmuneSystem::new();
        let state = immune.get_state().await;

        assert_eq!(state.system_health, 1.0);
        assert_eq!(state.active_threats, 0);
    }

    #[tokio::test]
    async fn test_vulnerability_scan() {
        let immune = BiologicalImmuneSystem::new();
        let vulns = immune
            .scan_vulnerabilities()
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert!(!vulns.is_empty());
        assert!(vulns.iter().any(|v| v.auto_repairable));
    }

    #[tokio::test]
    async fn test_auto_repair() {
        let immune = BiologicalImmuneSystem::new();

        // First scan
        immune
            .scan_vulnerabilities()
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        // Repair
        let result = immune
            .heal_detected_issues()
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert!(result.repaired > 0);
        assert_eq!(result.completed_at, immune.get_state().await.last_repair);
    }

    #[tokio::test]
    async fn test_threat_learning() {
        let immune = BiologicalImmuneSystem::new();

        let threat = SecurityThreat {
            threat_id: "test-threat-1".to_string(),
            threat_type: ThreatType::UnauthorizedAccess,
            severity: ThreatSeverity::High,
            source: "malicious-ip-192.168.1.100".to_string(),
            detected_at: Utc::now(),
            confidence: 0.9,
            requires_immediate_action: true,
        };

        immune
            .learn_threat_pattern(&threat)
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        let memory = immune.get_memory_cells().await;
        assert!(!memory.is_empty());
        assert!(memory[0].encounter_count == 1);
    }
}
#[allow(dead_code)]
// Simple MD5 for pattern signature (in production, use proper crypto)
fn compute_md5(bytes: &[u8]) -> [u8; 16] {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::Hasher;

    let mut hasher = DefaultHasher::new();
    hasher.write(bytes);
    let hash = hasher.finish();

    let mut result = [0u8; 16];
    for (i, byte) in result.iter_mut().enumerate() {
        *byte = ((hash >> (i * 8)) & 0xFF) as u8;
    }
    result
}
