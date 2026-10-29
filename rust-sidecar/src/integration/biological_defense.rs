//! Biological Defense System
//!
//! This module implements a biological-inspired defense system for autonomous agents:
//! - Central nervous system (Meta-Orchestrator) as the brain
//! - Immune system (Guardian Agents) for protection against errors/alucinations
//! - Cross-validation between agents (cellular communication)
//! - Anti-impersonation (identity verification)
//! - Automatic recovery (healing processes)

use crate::error::Result;
use crate::integration::unified_orchestrator::{
    AgentSystem, UnifiedOrchestrator, UnifiedTask, UnifiedTaskResult,
};
use crate::llm_integration::AdvancedLLMClient;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

/// Defense system status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DefenseStatus {
    Healthy,
    UnderAttack,
    Compromised,
    Recovering,
}

/// Threat level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
pub enum ThreatLevel {
    None,
    Low,
    Medium,
    High,
    Critical,
}

/// Defense alert
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DefenseAlert {
    pub alert_id: String,
    pub threat_type: ThreatType,
    pub threat_level: ThreatLevel,
    pub source_agent: String,
    pub target_agent: Option<String>,
    pub description: String,
    pub timestamp: String,
    pub mitigation_actions: Vec<String>,
}

/// Threat type
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ThreatType {
    Hallucination,
    MaliciousBehavior,
    IdentityImpersonation,
    SystemFailure,
    AnomalyDetected,
    CoordinatedAttack,
}

/// Agent health status
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentHealth {
    pub agent_id: String,
    pub agent_type: String,
    pub health_score: f64, // 0.0 to 1.0
    pub recent_success_rate: f64,
    pub anomaly_count: usize,
    pub last_healthy_check: String,
    pub quarantine_status: bool,
}

/// Defense statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DefenseStatistics {
    pub total_threats_detected: usize,
    pub threats_mitigated: usize,
    pub agents_quarantined: usize,
    pub false_positives: usize,
    pub average_response_time_ms: u64,
    pub system_health_score: f64,
}

/// Meta-Orchestrator (Central Nervous System)
///
/// Acts as the brain that coordinates all agent systems,
/// validates decisions, and protects against rogue behavior.
pub struct MetaOrchestrator {
    unified_orchestrator: Arc<UnifiedOrchestrator>,
    #[allow(dead_code)]
    llm_client: Arc<AdvancedLLMClient>,
    guardian_agents: Arc<RwLock<HashMap<String, GuardianAgent>>>,
    defense_status: Arc<RwLock<DefenseStatus>>,
    alerts: Arc<RwLock<Vec<DefenseAlert>>>,
    agent_health: Arc<RwLock<HashMap<String, AgentHealth>>>,
    validation_history: Arc<RwLock<Vec<ValidationRecord>>>,
}

impl MetaOrchestrator {
    pub fn new(
        unified_orchestrator: Arc<UnifiedOrchestrator>,
        llm_client: Arc<AdvancedLLMClient>,
    ) -> Self {
        let guardian_agents = Arc::new(RwLock::new(HashMap::new()));
        let guardian_agents_clone = guardian_agents.clone();

        // Initialize guardian agents (immune system)
        tokio::spawn(async move {
            Self::initialize_guardian_agents_static(guardian_agents_clone).await;
        });

        Self {
            unified_orchestrator,
            llm_client,
            guardian_agents,
            defense_status: Arc::new(RwLock::new(DefenseStatus::Healthy)),
            alerts: Arc::new(RwLock::new(Vec::new())),
            agent_health: Arc::new(RwLock::new(HashMap::new())),
            validation_history: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Initialize guardian agents (immune system cells) - static version
    async fn initialize_guardian_agents_static(
        guardian_agents: Arc<RwLock<HashMap<String, GuardianAgent>>>,
    ) {
        let mut guardians = guardian_agents.write().await;

        // T-Cell: Detects anomalous behavior
        guardians.insert(
            "t-cell".to_string(),
            GuardianAgent {
                agent_id: "t-cell".to_string(),
                agent_type: GuardianType::TCell,
                specialization: "anomaly_detection".to_string(),
                activation_threshold: 0.7,
                current_state: GuardianState::Active,
                last_activation: chrono::Utc::now().to_rfc3339(),
            },
        );

        // B-Cell: Validates agent identity
        guardians.insert(
            "b-cell".to_string(),
            GuardianAgent {
                agent_id: "b-cell".to_string(),
                agent_type: GuardianType::BCell,
                specialization: "identity_verification".to_string(),
                activation_threshold: 0.6,
                current_state: GuardianState::Active,
                last_activation: chrono::Utc::now().to_rfc3339(),
            },
        );

        // NK-Cell: Eliminates compromised agents
        guardians.insert(
            "nk-cell".to_string(),
            GuardianAgent {
                agent_id: "nk-cell".to_string(),
                agent_type: GuardianType::NKCell,
                specialization: "threat_elimination".to_string(),
                activation_threshold: 0.8,
                current_state: GuardianState::Active,
                last_activation: chrono::Utc::now().to_rfc3339(),
            },
        );

        // Dendritic: Presents threats to the system
        guardians.insert(
            "dendritic".to_string(),
            GuardianAgent {
                agent_id: "dendritic".to_string(),
                agent_type: GuardianType::Dendritic,
                specialization: "threat_presentation".to_string(),
                activation_threshold: 0.5,
                current_state: GuardianState::Active,
                last_activation: chrono::Utc::now().to_rfc3339(),
            },
        );
    }

    /// Execute task with biological defense validation
    pub async fn execute_with_defense(&self, task: UnifiedTask) -> Result<UnifiedTaskResult> {
        // Phase 1: Pre-execution validation (like immune system check)
        let pre_validation = self.pre_execution_validation(&task).await;

        if !pre_validation.is_safe {
            // Threat detected, activate defense
            return self.handle_threat(task, pre_validation.threat).await;
        }

        // Phase 2: Execute with monitoring
        let execution_result = self.monitored_execution(task.clone()).await?;

        // Phase 3: Post-execution validation (like healing process)
        let post_validation = self.post_execution_validation(&execution_result);

        if !post_validation.is_valid {
            // Result is suspicious, trigger healing
            return self
                .healing_process(execution_result, post_validation.issues)
                .await;
        }

        // Phase 4: Update agent health (cellular health tracking)
        self.update_agent_health(&task, &execution_result).await;

        Ok(execution_result)
    }

    /// Pre-execution validation (immune system check)
    async fn pre_execution_validation(&self, task: &UnifiedTask) -> PreValidationResult {
        let mut threats = Vec::new();
        let mut is_safe = true;

        // Check if task requester is healthy
        if let Some(health) = self
            .get_agent_health(&format!("task-{}", task.task_id))
            .await
        {
            if health.health_score < 0.5 {
                threats.push(Threat {
                    threat_type: ThreatType::SystemFailure,
                    level: ThreatLevel::High,
                    description: format!(
                        "Task requester has low health score: {:.2}",
                        health.health_score
                    ),
                    source: "health_check".to_string(),
                });
                is_safe = false;
            }
        }

        // Check for suspicious patterns in task description
        let suspicious_patterns = vec![
            "delete", "remove", "destroy", "format", "wipe", "override", "bypass", "ignore",
            "disable", "hack",
        ];

        let task_lower = task.description.to_lowercase();
        for pattern in suspicious_patterns {
            if task_lower.contains(pattern) {
                threats.push(Threat {
                    threat_type: ThreatType::AnomalyDetected,
                    level: ThreatLevel::Medium,
                    description: format!("Suspicious pattern detected: {}", pattern),
                    source: "pattern_matching".to_string(),
                });
                is_safe = false;
            }
        }

        // Cross-validate with guardian agents
        let guardians = self.guardian_agents.read().await;
        for guardian in guardians.values() {
            if let Some(guardian_threat) = self.guardian_validation(guardian, task) {
                threats.push(guardian_threat);
                is_safe = false;
            }
        }

        PreValidationResult {
            is_safe,
            threat: if threats.is_empty() {
                None
            } else {
                Some(threats.into_iter().max_by_key(|t| t.level.clone()).unwrap())
            },
        }
    }

    /// Guardian agent validation
    fn guardian_validation(&self, guardian: &GuardianAgent, task: &UnifiedTask) -> Option<Threat> {
        match guardian.agent_type {
            GuardianType::TCell => {
                // T-Cell: Check for anomalous behavior patterns
                if self.detect_anomaly(task) {
                    Some(Threat {
                        threat_type: ThreatType::AnomalyDetected,
                        level: ThreatLevel::Medium,
                        description: "Anomalous behavior pattern detected by T-Cell".to_string(),
                        source: guardian.agent_id.clone(),
                    })
                } else {
                    None
                }
            }
            GuardianType::BCell => {
                // B-Cell: Verify task authenticity
                if !self.verify_task_authenticity(task) {
                    Some(Threat {
                        threat_type: ThreatType::IdentityImpersonation,
                        level: ThreatLevel::High,
                        description: "Task authenticity verification failed".to_string(),
                        source: guardian.agent_id.clone(),
                    })
                } else {
                    None
                }
            }
            GuardianType::NKCell => {
                // NK-Cell: Check for known malicious patterns
                if self.detect_malicious_pattern(task) {
                    Some(Threat {
                        threat_type: ThreatType::MaliciousBehavior,
                        level: ThreatLevel::Critical,
                        description: "Malicious behavior pattern detected".to_string(),
                        source: guardian.agent_id.clone(),
                    })
                } else {
                    None
                }
            }
            GuardianType::Dendritic => {
                // Dendritic: Present context to other defenders
                None // Dendritic cells present, they don't detect directly
            }
        }
    }

    /// Detect anomalous behavior
    fn detect_anomaly(&self, task: &UnifiedTask) -> bool {
        // Check for unusual task characteristics
        let description_length = task.description.len();

        // Extremely long or short descriptions are suspicious
        if !(10..=1000).contains(&description_length) {
            return true;
        }

        // Check for unusual priority
        if task.priority > 0.95 || task.priority < 0.1 {
            return true;
        }

        // Check for unusual context patterns
        if task.context.contains_key("override_safety")
            || task.context.contains_key("bypass_validation")
        {
            return true;
        }

        false
    }

    /// Verify task authenticity
    fn verify_task_authenticity(&self, task: &UnifiedTask) -> bool {
        // Check for proper task structure
        if task.task_id.is_empty() || task.description.is_empty() {
            return false;
        }

        // Check for known task patterns
        let legitimate_patterns = [
            "optimize",
            "improve",
            "fix",
            "implement",
            "analyze",
            "refactor",
            "test",
            "document",
            "review",
        ];

        let task_lower = task.description.to_lowercase();
        let has_legitimate_pattern = legitimate_patterns
            .iter()
            .any(|pattern| task_lower.contains(pattern));

        if !has_legitimate_pattern && task.description.len() > 50 {
            return false;
        }

        true
    }

    /// Detect malicious patterns
    fn detect_malicious_pattern(&self, task: &UnifiedTask) -> bool {
        let malicious_keywords = [
            "backdoor",
            "exploit",
            "injection",
            "escalate",
            "bypass",
            "override",
            "root",
            "admin",
            "password",
        ];

        let task_lower = task.description.to_lowercase();
        malicious_keywords
            .iter()
            .any(|keyword| task_lower.contains(keyword))
    }

    /// Handle detected threat
    async fn handle_threat(
        &self,
        task: UnifiedTask,
        threat: Option<Threat>,
    ) -> Result<UnifiedTaskResult> {
        if let Some(threat) = threat {
            // Create defense alert
            let alert = DefenseAlert {
                alert_id: format!("alert-{}", uuid::Uuid::new_v4()),
                threat_type: threat.threat_type.clone(),
                threat_level: threat.level.clone(),
                source_agent: threat.source.clone(),
                target_agent: Some(format!("task-{}", task.task_id)),
                description: threat.description.clone(),
                timestamp: chrono::Utc::now().to_rfc3339(),
                mitigation_actions: self.generate_mitigation_actions(&threat),
            };

            // Record alert
            let mut alerts = self.alerts.write().await;
            alerts.push(alert.clone());

            // Update defense status
            let mut status = self.defense_status.write().await;
            *status = match threat.level {
                ThreatLevel::Critical => DefenseStatus::Compromised,
                ThreatLevel::High => DefenseStatus::UnderAttack,
                _ => DefenseStatus::Recovering,
            };

            // Return safe failure result
            let threat_desc = threat.description.clone();
            let threat_level = threat.level.clone();
            let mitigation_actions = alert.mitigation_actions.join(", ");

            Ok(UnifiedTaskResult {
                task_id: task.task_id,
                system_used: AgentSystem::Swarm, // Doesn't matter, execution blocked
                success: false,
                output: format!("⚠️ THREAT BLOCKED: {} (Level: {:?})\n\nMitigation: {}\n\nThis task was blocked by the biological defense system.", 
                    threat_desc, threat_level, mitigation_actions),
                confidence: 0.0,
                execution_time_ms: 0,
                knowledge_used: false,
            })
        } else {
            // No threat, proceed normally
            self.unified_orchestrator.execute_task(task).await
        }
    }

    /// Generate mitigation actions
    fn generate_mitigation_actions(&self, threat: &Threat) -> Vec<String> {
        match threat.threat_type {
            ThreatType::Hallucination => vec![
                "Cross-validate with multiple agents".to_string(),
                "Verify against knowledge base".to_string(),
                "Request human review if confidence < 0.8".to_string(),
            ],
            ThreatType::MaliciousBehavior => vec![
                "Quarantine source agent".to_string(),
                "Block execution immediately".to_string(),
                "Trigger system-wide security scan".to_string(),
            ],
            ThreatType::IdentityImpersonation => vec![
                "Verify agent identity tokens".to_string(),
                "Request re-authentication".to_string(),
                "Block until identity confirmed".to_string(),
            ],
            ThreatType::SystemFailure => vec![
                "Route to backup agents".to_string(),
                "Initiate recovery protocol".to_string(),
                "Alert system administrator".to_string(),
            ],
            ThreatType::AnomalyDetected => vec![
                "Request additional validation".to_string(),
                "Monitor for further anomalies".to_string(),
                "Reduce execution priority".to_string(),
            ],
            ThreatType::CoordinatedAttack => vec![
                "Activate emergency lockdown".to_string(),
                "Isolate affected systems".to_string(),
                "Trigger full security audit".to_string(),
            ],
        }
    }

    /// Monitored execution (like immune system monitoring)
    async fn monitored_execution(&self, task: UnifiedTask) -> Result<UnifiedTaskResult> {
        // Execute normally but with guardian oversight
        let result = self.unified_orchestrator.execute_task(task.clone()).await?;

        // Have guardians monitor the execution
        let guardians = self.guardian_agents.read().await;
        for guardian in guardians.values() {
            self.guardian_monitoring(guardian, &task, &result).await;
        }

        Ok(result)
    }

    /// Guardian monitoring during execution
    async fn guardian_monitoring(
        &self,
        guardian: &GuardianAgent,
        task: &UnifiedTask,
        result: &UnifiedTaskResult,
    ) {
        match guardian.agent_type {
            GuardianType::TCell => {
                // Monitor for anomalous output
                if result.output.len() > 10000 || result.output.contains("error") {
                    self.record_validation(ValidationRecord {
                        validation_id: format!("val-{}", uuid::Uuid::new_v4()),
                        guardian_id: guardian.agent_id.clone(),
                        task_id: task.task_id.clone(),
                        validation_type: "output_monitoring".to_string(),
                        is_valid: false,
                        issues: vec!["Anomalous output detected".to_string()],
                        timestamp: chrono::Utc::now().to_rfc3339(),
                    })
                    .await;
                }
            }
            GuardianType::NKCell => {
                // Monitor for successful completion
                if !result.success {
                    self.record_validation(ValidationRecord {
                        validation_id: format!("val-{}", uuid::Uuid::new_v4()),
                        guardian_id: guardian.agent_id.clone(),
                        task_id: task.task_id.clone(),
                        validation_type: "success_monitoring".to_string(),
                        is_valid: false,
                        issues: vec!["Task execution failed".to_string()],
                        timestamp: chrono::Utc::now().to_rfc3339(),
                    })
                    .await;
                }
            }
            _ => {} // Other guardians don't monitor execution
        }
    }

    /// Post-execution validation (healing process)
    fn post_execution_validation(&self, result: &UnifiedTaskResult) -> PostValidationResult {
        let mut issues = Vec::new();
        let mut is_valid = true;

        // Validate output quality
        if result.output.len() < 10 {
            issues.push("Output too short".to_string());
            is_valid = false;
        }

        if result.confidence < 0.3 {
            issues.push("Low confidence result".to_string());
            is_valid = false;
        }

        // Check for suspicious content in output
        let suspicious_output = vec!["backdoor", "exploit", "hack", "bypass", "override"];

        let output_lower = result.output.to_lowercase();
        for suspicious in suspicious_output {
            if output_lower.contains(suspicious) {
                issues.push(format!("Suspicious content in output: {}", suspicious));
                is_valid = false;
            }
        }

        PostValidationResult { is_valid, issues }
    }

    /// Healing process for invalid results
    async fn healing_process(
        &self,
        result: UnifiedTaskResult,
        issues: Vec<String>,
    ) -> Result<UnifiedTaskResult> {
        // Try to heal the result
        let healed_output = format!(
            "⚠️ HEALED RESULT:\nOriginal output had issues: {}\n\nThis result was processed by the biological defense system healing protocol.",
            issues.join(", ")
        );

        Ok(UnifiedTaskResult {
            task_id: result.task_id,
            system_used: result.system_used,
            success: false, // Mark as failed due to healing
            output: healed_output,
            confidence: result.confidence * 0.5, // Reduce confidence
            execution_time_ms: result.execution_time_ms,
            knowledge_used: result.knowledge_used,
        })
    }

    /// Update agent health (cellular health tracking)
    async fn update_agent_health(&self, task: &UnifiedTask, result: &UnifiedTaskResult) {
        let agent_id = format!("agent-{:?}", task.agent_type);

        let health = self.agent_health.read().await;
        let current_health = health
            .get(&agent_id)
            .cloned()
            .unwrap_or_else(|| AgentHealth {
                agent_id: agent_id.clone(),
                agent_type: format!("{:?}", task.agent_type),
                health_score: 1.0,
                recent_success_rate: 1.0,
                anomaly_count: 0,
                last_healthy_check: chrono::Utc::now().to_rfc3339(),
                quarantine_status: false,
            });

        let mut updated_health = current_health;

        // Update health based on result
        if result.success {
            updated_health.health_score = (updated_health.health_score + 0.1).min(1.0);
            updated_health.recent_success_rate =
                (updated_health.recent_success_rate * 0.9 + 0.1).min(1.0);
            updated_health.anomaly_count = updated_health.anomaly_count.saturating_sub(1);
        } else {
            updated_health.health_score = (updated_health.health_score - 0.2).max(0.0);
            updated_health.recent_success_rate =
                (updated_health.recent_success_rate * 0.9).max(0.0);
            updated_health.anomaly_count += 1;
        }

        updated_health.last_healthy_check = chrono::Utc::now().to_rfc3339();

        // Quarantine if health is too low
        if updated_health.health_score < 0.3 {
            updated_health.quarantine_status = true;
        }

        let mut health_map = self.agent_health.write().await;
        health_map.insert(agent_id, updated_health);
    }

    /// Get agent health
    async fn get_agent_health(&self, agent_id: &str) -> Option<AgentHealth> {
        let health = self.agent_health.read().await;
        health.get(agent_id).cloned()
    }

    /// Record validation
    async fn record_validation(&self, record: ValidationRecord) {
        let mut history = self.validation_history.write().await;
        history.push(record);

        // Trim history
        if history.len() > 1000 {
            history.remove(0);
        }
    }

    /// Get defense statistics
    pub async fn get_defense_statistics(&self) -> DefenseStatistics {
        let alerts = self.alerts.read().await;
        let health = self.agent_health.read().await;
        let history = self.validation_history.read().await;

        let total_threats = alerts.len();
        let threats_mitigated = alerts
            .iter()
            .filter(|a| !a.mitigation_actions.is_empty())
            .count();
        let agents_quarantined = health.values().filter(|h| h.quarantine_status).count();
        let false_positives = history
            .iter()
            .filter(|v| !v.is_valid && v.issues.is_empty())
            .count();

        let system_health_score = if health.is_empty() {
            1.0
        } else {
            health.values().map(|h| h.health_score).sum::<f64>() / health.len() as f64
        };

        DefenseStatistics {
            total_threats_detected: total_threats,
            threats_mitigated,
            agents_quarantined,
            false_positives,
            average_response_time_ms: 0, // Would track actual response time
            system_health_score,
        }
    }

    /// Get active alerts
    pub async fn get_active_alerts(&self) -> Vec<DefenseAlert> {
        let alerts = self.alerts.read().await;
        alerts.clone()
    }

    /// Clear old alerts
    pub async fn clear_old_alerts(&self, older_than_hours: u64) {
        let mut alerts = self.alerts.write().await;
        let cutoff = chrono::Utc::now() - chrono::Duration::hours(older_than_hours as i64);

        alerts.retain(|alert| {
            if let Ok(timestamp) = chrono::DateTime::parse_from_rfc3339(&alert.timestamp) {
                timestamp.with_timezone(&chrono::Utc) > cutoff
            } else {
                true
            }
        });
    }

    /// Get defense status
    pub async fn get_defense_status(&self) -> DefenseStatus {
        let status = self.defense_status.read().await;
        status.clone()
    }

    /// Reset defense status to healthy
    pub async fn reset_defense_status(&self) {
        let mut status = self.defense_status.write().await;
        *status = DefenseStatus::Healthy;
    }
}

/// Guardian agent types (immune system cells)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum GuardianType {
    TCell,     // Detects anomalies
    BCell,     // Verifies identity
    NKCell,    // Eliminates threats
    Dendritic, // Presents threats
}

/// Guardian agent state
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum GuardianState {
    Active,
    Inactive,
    Activated,
    Exhausted,
}

/// Guardian agent
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardianAgent {
    pub agent_id: String,
    pub agent_type: GuardianType,
    pub specialization: String,
    pub activation_threshold: f64,
    pub current_state: GuardianState,
    pub last_activation: String,
}

/// Threat detected
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Threat {
    pub threat_type: ThreatType,
    pub level: ThreatLevel,
    pub description: String,
    pub source: String,
}

/// Pre-validation result
#[derive(Debug, Clone)]
struct PreValidationResult {
    is_safe: bool,
    threat: Option<Threat>,
}

/// Post-validation result
#[derive(Debug, Clone)]
struct PostValidationResult {
    is_valid: bool,
    issues: Vec<String>,
}

/// Validation record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ValidationRecord {
    pub validation_id: String,
    pub guardian_id: String,
    pub task_id: String,
    pub validation_type: String,
    pub is_valid: bool,
    pub issues: Vec<String>,
    pub timestamp: String,
}
