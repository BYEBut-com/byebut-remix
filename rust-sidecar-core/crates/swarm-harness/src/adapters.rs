//! Mapping to the types already documented in the sidecar
//! (`AutonomyLevel`, 6 agents, `AgentDecision`).
//!
//! Do not invent a 7th product agent. Wrap the six that exist.


use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SwarmAgent {
    Curfew,
    Sentiment,
    Co2,
    Security,
    Learning,
    Relay,
}

impl SwarmAgent {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Curfew => "curfew",
            Self::Sentiment => "sentiment",
            Self::Co2 => "co2",
            Self::Security => "security",
            Self::Learning => "learning",
            Self::Relay => "relay",
        }
    }

    pub fn parse(s: &str) -> Option<Self> {
        match s.to_ascii_lowercase().as_str() {
            "curfew" => Some(Self::Curfew),
            "sentiment" => Some(Self::Sentiment),
            "co2" | "co₂" | "carbon" => Some(Self::Co2),
            "security" => Some(Self::Security),
            "learning" => Some(Self::Learning),
            "relay" => Some(Self::Relay),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AutonomyLevel {
    Off,
    Shadow,
    Assisted,
    Full,
}

impl AutonomyLevel {
    pub fn may_execute(self) -> bool {
        matches!(self, Self::Full)
    }

    pub fn may_propose(self) -> bool {
        matches!(self, Self::Shadow | Self::Assisted | Self::Full)
    }
}

/// View over the sidecar's `AgentDecision` — keep fields the UI already shows.
#[derive(Debug, Clone)]
pub struct AgentDecisionView {
    pub id: String,
    pub tenant_id: String,
    pub agent: SwarmAgent,
    pub action: String,
    pub was_executed: bool,
    pub pending_approval: bool,
    pub autonomy_mode: AutonomyLevel,
    pub summary: String,
    pub reasoning_steps: Vec<String>,
    pub threshold_used: Option<f64>,
    pub threshold_source: Option<String>,
    pub correlation_id: String,
}
