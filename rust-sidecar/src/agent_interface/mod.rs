//! Agent Interface - Direct interaction with the autonomous agent
//! 
//! This module implements:
//! - CLI interface for direct agent interaction
//! - WebSocket extension for agent commands
//! - Chat/messaging interface
//! - REST API for programmatic access

pub mod cli;
pub mod agent_commands;
pub mod chat_interface;
pub mod rest_api;
pub mod code_inspector;
pub mod security_sentry;
pub mod agent_plan;

pub use cli::AgentCLI;
pub use agent_commands::AgentCommandProcessor;
pub use chat_interface::ChatInterface;
pub use rest_api::AgentRestAPI;
pub use code_inspector::{CodeInspector, InspectionRequest, InspectionFile, InspectionReport};
pub use security_sentry::{SecuritySentry, SentryStatus, KillSwitchRequest, SecurityViolation};
pub use agent_plan::{AgentAction, AgentPlan, ApprovalRequirement, PlanStatus, RiskLevel};
