//! Swarm Types & Message Protocol
//!
//! Strongly typed inter-agent messages, priorities, correlation IDs, decisions,
//! autonomy levels, multi-tenant structures, and explainability models.

use chrono::Timelike;
use serde::{Deserialize, Serialize};
use std::fmt;

// ─────────────────────────────────────────────────────────────────────────────
// Agent Roles
// ─────────────────────────────────────────────────────────────────────────────

/// Unique role identifier for agents in the swarm
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AgentRole {
    Orchestrator,
    Curfew,
    Sentiment,
    Habit,
    CO2,
    Policy,
    Security,
    Learning,
    Relay,
    WebFilter,
}

impl fmt::Display for AgentRole {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AgentRole::Orchestrator => write!(f, "Orchestrator"),
            AgentRole::Curfew => write!(f, "CurfewAgent"),
            AgentRole::Sentiment => write!(f, "SentimentAgent"),
            AgentRole::Habit => write!(f, "HabitAgent"),
            AgentRole::CO2 => write!(f, "CO2Agent"),
            AgentRole::Policy => write!(f, "PolicyAgent"),
            AgentRole::Security => write!(f, "SecurityAgent"),
            AgentRole::Learning => write!(f, "LearningAgent"),
            AgentRole::Relay => write!(f, "RelayAgent"),
            AgentRole::WebFilter => write!(f, "WebFilterAgent"),
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Autonomy Level
// ─────────────────────────────────────────────────────────────────────────────

/// Controls how autonomously the swarm is allowed to act.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum AutonomyLevel {
    /// Swarm only observes and records. No actions proposed or executed.
    #[default]
    Off,
    /// Swarm computes decisions and records what it *would* have done, but
    /// never executes. Useful for auditing and building trust.
    Shadow,
    /// Swarm proposes actions. Each decision waits for user/admin approval
    /// before execution. Pending decisions expire after `ASSISTED_TTL_MINUTES`.
    Assisted,
    /// Swarm acts autonomously according to configured policies. Full local
    /// sovereignty mode.
    Full,
}

impl fmt::Display for AutonomyLevel {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AutonomyLevel::Off => write!(f, "off"),
            AutonomyLevel::Shadow => write!(f, "shadow"),
            AutonomyLevel::Assisted => write!(f, "assisted"),
            AutonomyLevel::Full => write!(f, "full"),
        }
    }
}

impl AutonomyLevel {
    pub fn requires_encryption_key(&self) -> bool {
        matches!(self, AutonomyLevel::Assisted | AutonomyLevel::Full)
    }

    pub fn allows_decisions(&self) -> bool {
        !matches!(self, AutonomyLevel::Off)
    }

    pub fn auto_executes(&self) -> bool {
        matches!(self, AutonomyLevel::Full)
    }
}

impl std::str::FromStr for AutonomyLevel {
    type Err = ();

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.to_ascii_lowercase().as_str() {
            "off" => Ok(AutonomyLevel::Off),
            "shadow" => Ok(AutonomyLevel::Shadow),
            "assisted" => Ok(AutonomyLevel::Assisted),
            "full" => Ok(AutonomyLevel::Full),
            _ => Err(()),
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Time-based Autonomy Configuration
// ─────────────────────────────────────────────────────────────────────────────

/// Represents a time window with a specific autonomy level.
/// Times are in 24-hour format (HH:MM) in the tenant's timezone.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimeWindow {
    /// Start time in HH:MM format (24-hour)
    pub start: String,
    /// End time in HH:MM format (24-hour)
    pub end: String,
    /// Autonomy level during this time window
    pub level: AutonomyLevel,
}

impl TimeWindow {
    /// Parse time string (HH:MM) to minutes since midnight
    fn parse_time_to_minutes(time_str: &str) -> Option<u32> {
        let parts: Vec<&str> = time_str.split(':').collect();
        if parts.len() != 2 {
            return None;
        }
        let hours: u32 = parts[0].parse().ok()?;
        let minutes: u32 = parts[1].parse().ok()?;
        if hours >= 24 || minutes >= 60 {
            return None;
        }
        Some(hours * 60 + minutes)
    }

    /// Check if current time (in minutes since midnight) falls within this window
    pub fn contains_time(&self, current_minutes: u32) -> bool {
        let start = Self::parse_time_to_minutes(&self.start).unwrap_or(0);
        let end = Self::parse_time_to_minutes(&self.end).unwrap_or(0);

        if start <= end {
            // Simple case: window doesn't cross midnight
            current_minutes >= start && current_minutes < end
        } else {
            // Window crosses midnight (e.g., 22:00 - 06:00)
            current_minutes >= start || current_minutes < end
        }
    }
}

/// Agent-specific autonomy configuration.
/// Can be either a fixed level or have its own time windows.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum AgentAutonomyConfig {
    /// Simple fixed level for this agent
    Fixed { level: AutonomyLevel },
    /// Time-based configuration for this agent
    TimeBased {
        default_level: AutonomyLevel,
        time_windows: Vec<TimeWindow>,
    },
}

impl AgentAutonomyConfig {
    /// Get the effective autonomy level for this agent at a given time
    pub fn get_level_at(&self, current_minutes: u32) -> AutonomyLevel {
        match self {
            AgentAutonomyConfig::Fixed { level } => *level,
            AgentAutonomyConfig::TimeBased {
                default_level,
                time_windows,
            } => {
                for window in time_windows {
                    if window.contains_time(current_minutes) {
                        return window.level;
                    }
                }
                *default_level
            }
        }
    }

    /// Get the default level (fallback when no time window matches)
    pub fn get_default_level(&self) -> AutonomyLevel {
        match self {
            AgentAutonomyConfig::Fixed { level } => *level,
            AgentAutonomyConfig::TimeBased { default_level, .. } => *default_level,
        }
    }
}

/// Complete swarm autonomy configuration with agent overrides and time windows.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SwarmAutonomyConfig {
    /// Global default autonomy level (fallback for all agents)
    pub global_level: AutonomyLevel,
    /// Global time windows (applied when no agent-specific override exists)
    #[serde(default)]
    pub time_windows: Vec<TimeWindow>,
    /// Agent-specific overrides (key: agent role as string)
    #[serde(default)]
    pub agent_overrides: std::collections::HashMap<String, AgentAutonomyConfig>,
}

impl SwarmAutonomyConfig {
    /// Create a new config with just a global level
    pub fn new(global_level: AutonomyLevel) -> Self {
        Self {
            global_level,
            time_windows: Vec::new(),
            agent_overrides: std::collections::HashMap::new(),
        }
    }

    /// Get the effective autonomy level for a specific agent at the current time.
    /// Resolution priority:
    /// 1. Agent-specific override (if exists)
    /// 2. Global time windows (if any match)
    /// 3. Global default level
    pub fn get_effective_level(
        &self,
        agent_role: &AgentRole,
        current_minutes: u32,
    ) -> AutonomyLevel {
        // First check for agent-specific override
        if let Some(agent_config) = self.agent_overrides.get(&agent_role.to_string()) {
            return agent_config.get_level_at(current_minutes);
        }

        // Then check global time windows
        for window in &self.time_windows {
            if window.contains_time(current_minutes) {
                return window.level;
            }
        }

        // Fall back to global default
        self.global_level
    }

    /// Simplified version that uses current time in UTC
    pub fn get_effective_level_now(&self, agent_role: &AgentRole) -> AutonomyLevel {
        let now = chrono::Utc::now();
        let current_minutes = now.hour() * 60 + now.minute();
        self.get_effective_level(agent_role, current_minutes)
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Decision Explanation
// ─────────────────────────────────────────────────────────────────────────────

/// High-quality human-readable explanation for an agent decision.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionExplanation {
    pub summary: String,
    pub reasoning_steps: Vec<String>,
    pub threshold_used: f64,
    pub threshold_source: String,
    pub threshold_last_adjusted: Option<String>,
    pub autonomy_mode: AutonomyLevel,
    pub requires_approval: bool,
}

// ─────────────────────────────────────────────────────────────────────────────
// Learned Thresholds
// ─────────────────────────────────────────────────────────────────────────────

/// Persisted map of agent thresholds adjusted by the LearningAgent.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LearnedThresholds {
    pub thresholds: std::collections::HashMap<String, f64>,
    pub total_observations: u64,
    pub last_adjusted_at: Option<String>,
    pub weekly_summary: Option<String>,
}

impl LearnedThresholds {
    pub fn get(&self, role: &AgentRole) -> Option<f64> {
        self.thresholds.get(&role.to_string()).copied()
    }

    pub fn set(&mut self, role: AgentRole, value: f64) {
        self.thresholds.insert(role.to_string(), value);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// User Feedback (Iteration 3 Addition)
// ─────────────────────────────────────────────────────────────────────────────

/// Feedback type submitted by users or captured by implicit signals
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum FeedbackType {
    /// Explicit 1 to 5 star rating submitted via API/UI
    ExplicitRating(u8),
    /// Implicit behavioral signal (e.g. "dismissed_nudge", "repeated_action_fast", "accepted_break")
    ImplicitBehavior(String),
}

/// Structured user feedback payload for the LearningAgent
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserFeedback {
    pub decision_id: String,
    pub tenant_id: String,
    pub agent_role: AgentRole,
    pub feedback: FeedbackType,
    pub comment: Option<String>,
    pub timestamp_ms: u64,
    /// Device ID for contextual learning
    pub device_id: Option<String>,
    /// Decision type for contextual learning
    pub decision_type: Option<String>,
}

// ─────────────────────────────────────────────────────────────────────────────
// Message Priority
// ─────────────────────────────────────────────────────────────────────────────

/// Message priority level
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum MessagePriority {
    Low = 0,
    Normal = 1,
    High = 2,
    Critical = 3,
}

// ─────────────────────────────────────────────────────────────────────────────
// Correlation ID
// ─────────────────────────────────────────────────────────────────────────────

/// Correlation ID for end-to-end tracing across agents
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CorrelationId(pub String);

impl CorrelationId {
    pub fn new() -> Self {
        Self(uuid::Uuid::new_v4().to_string())
    }
}

impl Default for CorrelationId {
    fn default() -> Self {
        Self::new()
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Swarm Message Payloads
// ─────────────────────────────────────────────────────────────────────────────

/// Typed payloads for events passed between agents
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SwarmMessagePayload {
    /// Curfew rule trigger or violation attempt
    CurfewCheck {
        user_id: String,
        device_id: String,
        timestamp: String,
        requested_action: String,
    },
    /// Sentiment / Emotional pulse alert
    SentimentAlert {
        user_id: String,
        device_id: String,
        burnout_index: f64,
        stress_level: String,
        trigger_context: String,
    },
    /// Offline habit completion event
    HabitCompleted {
        user_id: String,
        habit_id: String,
        xp_gained: u32,
    },
    /// Carbon footprint threshold exceeded
    CarbonAlert {
        device_id: String,
        co2_kg: f64,
        recommendation: String,
        decision_context: Option<crate::modules::co2_tracker::Co2PolicyDecision>, // Loop 5
    },
    /// Policy / Compliance validation check
    PolicyCheck {
        org_id: String,
        policy_name: String,
        context: String,
    },
    /// Security anomaly or authentication anomaly
    SecurityAnomaly {
        source_ip: String,
        event_type: String,
        severity: String,
    },
    /// E2E encrypted relay request (legacy/simple)
    RelaySync {
        session_id: String,
        payload_bytes_len: usize,
    },
    /// Blind Relay E2E Envelope received (Iteration 3 Addition)
    /// Contains only metadata; payload is 100% encrypted E2E. Zero Knowledge guarantee.
    RelayEnvelopeReceived {
        tenant_id: String,
        session_id: String,
        from_device_id: String,
        to_device_id: String,
        message_type: String,
        payload_bytes_len: usize,
    },
    /// Explicit or implicit user feedback for LearningAgent (Iteration 3 Addition)
    UserFeedbackReceived(UserFeedback),
    /// Insight generated by an agent
    InsightGenerated {
        agent: AgentRole,
        insight_summary: String,
        confidence: f64,
    },
    /// Heartbeat signal
    Heartbeat { sender: AgentRole, timestamp: u64 },
    /// Web access attempt or URL check for filtering
    WebAccessCheck {
        tenant_id: String,
        device_id: String,
        url: String,
        domain: String,
        category_hint: Option<String>,
        timestamp: u64,
    },
    /// Code improvement request for autonomous code enhancement
    CodeImprovementRequest {
        task: String, // Serialized ImprovementTask
        file_path: String,
    },
}

// ─────────────────────────────────────────────────────────────────────────────
// Swarm Message (Multi-tenant enriched)
// ─────────────────────────────────────────────────────────────────────────────

/// Default tenant ID for single-tenant / local dev deployments
pub const DEFAULT_TENANT_ID: &str = "default_family";

/// Wrapper struct for all messages transmitted over the Swarm MessageBus
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SwarmMessage {
    pub correlation_id: CorrelationId,
    pub tenant_id: String, // Multi-tenant isolation boundary
    pub sender: AgentRole,
    pub recipient: Option<AgentRole>, // None = broadcast to all
    pub priority: MessagePriority,
    pub timestamp_ms: u64,
    pub payload: SwarmMessagePayload,
}

impl SwarmMessage {
    pub fn new(sender: AgentRole, payload: SwarmMessagePayload) -> Self {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        Self {
            correlation_id: CorrelationId::new(),
            tenant_id: DEFAULT_TENANT_ID.to_string(),
            sender,
            recipient: None,
            priority: MessagePriority::Normal,
            timestamp_ms: now,
            payload,
        }
    }

    pub fn with_tenant(mut self, tenant_id: impl Into<String>) -> Self {
        self.tenant_id = tenant_id.into();
        self
    }

    pub fn with_priority(mut self, priority: MessagePriority) -> Self {
        self.priority = priority;
        self
    }

    pub fn to_recipient(mut self, recipient: AgentRole) -> Self {
        self.recipient = Some(recipient);
        self
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Agent Decision (Multi-tenant enriched)
// ─────────────────────────────────────────────────────────────────────────────

/// Proposal / Decision returned by an agent after processing a message.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentDecision {
    pub decision_id: String,
    pub tenant_id: String, // Multi-tenant isolation boundary
    pub agent_role: AgentRole,
    pub correlation_id: CorrelationId,
    pub action_proposed: String,
    pub rationale: String,
    pub confidence: f64, // 0.0 – 1.0

    pub explanation: Option<DecisionExplanation>,
    pub autonomy_level: AutonomyLevel,
    pub was_executed: bool,
    pub pending_approval: bool,
    pub expires_at_ms: Option<u64>,

    pub requires_user_approval: bool,
    pub approved: bool,
    pub created_at_ms: u64,
}

impl AgentDecision {
    pub const ASSISTED_TTL_MS: u64 = 60 * 60 * 1000; // 60 minutes

    pub fn is_expired(&self) -> bool {
        if let Some(expires) = self.expires_at_ms {
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as u64;
            now > expires
        } else {
            false
        }
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Approval Strategy
// ─────────────────────────────────────────────────────────────────────────────

/// Strategy for handling decisions that require approval (AutonomyLevel::Assisted)
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum ApprovalStrategy {
    /// Decisions are auto-executed without approval (dev mode / AutonomyLevel::Full)
    Auto,
    /// Decisions are queued with pending_approval=true; require explicit POST /decisions/{id}/approve
    #[default]
    Manual,
    /// Manual approval for destructive actions, Auto for read-only/low-risk
    Hybrid,
}

// ─────────────────────────────────────────────────────────────────────────────
// Agent Status Info
// ─────────────────────────────────────────────────────────────────────────────

/// Agent status info reported to Orchestrator
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentStatusInfo {
    pub role: AgentRole,
    pub is_active: bool,
    pub processed_count: u64,
    pub decision_count: u64,
    pub avg_latency_ms: f64,
    pub confidence_avg: f64,
    pub last_active_timestamp_ms: u64,
    /// Circuit breaker state (if available)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub circuit_state: Option<String>,
    /// Consecutive failures in circuit breaker (if available)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub circuit_failures: Option<u32>,
}
