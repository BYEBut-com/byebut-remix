//! Specialized Swarm Agents

pub mod co2_agent;
pub mod code_improvement_agent;
pub mod curfew_agent;
pub mod learning_agent;
pub mod relay_agent;
pub mod security_agent;
pub mod sentiment_agent;
pub mod web_filter_agent;

pub use co2_agent::Co2Agent;
pub use code_improvement_agent::{CodeImprovementAgent, ImprovementResult, ImprovementTask};
pub use curfew_agent::CurfewAgent;
pub use learning_agent::{
    format_context_description, DayType, DecisionContext, LearningAgent, TimeBucket,
};
pub use relay_agent::RelayAgent;
pub use security_agent::SecurityAgent;
pub use sentiment_agent::SentimentAgent;
pub use web_filter_agent::{WebFilterAgent, WebFilterDecision, WebFilterTimeBucket};
