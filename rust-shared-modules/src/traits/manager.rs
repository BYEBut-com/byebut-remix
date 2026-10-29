//! Trait Manager - Contrato compartido para gestión de lifecycle
//!
//! Define la interfaz que todos los managers deben implementar
//! para startup, shutdown, health check, etc.

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub enum ManagerStatus {
    Stopped,
    Starting,
    Running,
    Stopping,
    Error(String),
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct HealthStatus {
    pub healthy: bool,
    pub message: String,
    pub uptime_ms: u64,
}

#[derive(Debug, thiserror::Error)]
pub enum ManagerError {
    #[error("Start failed: {0}")]
    StartFailed(String),
    #[error("Stop failed: {0}")]
    StopFailed(String),
    #[error("Health check failed: {0}")]
    HealthCheckFailed(String),
}

#[async_trait::async_trait]
pub trait Manager {
    async fn start(&mut self) -> Result<(), ManagerError>;
    async fn stop(&mut self) -> Result<(), ManagerError>;
    async fn get_status(&self) -> ManagerStatus;
    async fn health_check(&self) -> HealthStatus;
}
