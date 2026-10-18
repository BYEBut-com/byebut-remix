//! Agent Interface - Direct interaction with the autonomous agent
//!
//! This module implements:
//! - CLI interface for direct agent interaction
//! - WebSocket extension for agent commands
//! - Chat/messaging interface
//! - REST API for programmatic access

pub mod agent_commands;
pub mod agent_http_client;
pub mod agent_websocket;
pub mod agent_plan;
pub mod chat_interface;
pub mod cli;
pub mod code_inspector;
pub mod rest_api;
pub mod security_sentry;

pub use agent_commands::AgentCommandProcessor;
pub use agent_http_client::{AgentHttpClient, AgentHttpClientConfig, SharedAgentHttpClient};
pub use agent_websocket::{AgentWebSocket, AgentWebSocketConfig, SharedAgentWebSocket};
pub use agent_plan::{AgentAction, AgentPlan, ApprovalRequirement, PlanStatus, RiskLevel};
pub use chat_interface::ChatInterface;
pub use cli::AgentCLI;
pub use code_inspector::{CodeInspector, InspectionFile, InspectionReport, InspectionRequest};
pub use rest_api::AgentRestAPI;
pub use security_sentry::{KillSwitchRequest, SecuritySentry, SecurityViolation, SentryStatus};
