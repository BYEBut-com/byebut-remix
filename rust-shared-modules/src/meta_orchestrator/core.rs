//! Core trait y tipos del Meta-Orchestrator (Task 5.1)
//!
//! Define la interfaz base que todos los plugins deben implementar.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;

// ────────────────────────────────────────────────────────────────────────────────
// ERROR HANDLING
// ────────────────────────────────────────────────────────────────────────────────

#[derive(Error, Debug)]
pub enum MetaOrchestratorError {
    #[error("Plugin not found: {0}")]
    PluginNotFound(String),

    #[error("Plugin execution failed: {plugin} - {reason}")]
    PluginExecutionFailed { plugin: String, reason: String },

    #[error("Invalid request for plugin: {0}")]
    InvalidRequest(String),

    #[error("Plugin registration failed: {0}")]
    RegistrationFailed(String),

    #[error("Plugin not initialized: {0}")]
    PluginNotInitialized(String),

    #[error("Transition not allowed: {0} -> {1}")]
    InvalidTransition(String, String),

    #[error("{0}")]
    Message(String),
}

impl From<&str> for MetaOrchestratorError {
    fn from(s: &str) -> Self {
        MetaOrchestratorError::Message(s.to_string())
    }
}

pub type MetaOrchestratorResult<T> = Result<T, MetaOrchestratorError>;

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN TYPES
// ────────────────────────────────────────────────────────────────────────────────

/// Tipo de plugin de orquestador (5 plugins)
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OrchestratorPluginType {
    /// 5.2: User Flow Orchestrator — Onboarding y estados de usuario
    UserFlow,

    /// 5.3: AI Orchestrator — Motor de inteligencia unificado
    Ai,

    /// 5.4: Biological Recovery Orchestrator — Auto-recuperación biológica
    BiologicalRecovery,

    /// 5.5: Blockchain L1 Orchestrator — Coordinación de ByeBut Chain
    Blockchain,

    /// 5.6: DRP Orchestrator — Disaster Recovery & Predictability
    Drp,
}

impl OrchestratorPluginType {
    pub fn as_str(&self) -> &str {
        match self {
            Self::UserFlow => "user_flow",
            Self::Ai => "ai",
            Self::BiologicalRecovery => "biological_recovery",
            Self::Blockchain => "blockchain",
            Self::Drp => "drp",
        }
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// REQUEST/RESPONSE TYPES
// ────────────────────────────────────────────────────────────────────────────────

/// Solicitud genérica al Meta-Orchestrator
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetaOrchestratorRequest {
    /// Tipo de plugin a invocar
    pub plugin_type: OrchestratorPluginType,

    /// Acción específica del plugin
    pub action: String,

    /// Datos de la solicitud
    pub payload: serde_json::Value,

    /// Metadatos adicionales (user_id, tenant_id, etc.)
    pub metadata: Option<HashMap<String, String>>,

    /// Timestamp de solicitud
    pub timestamp: DateTime<Utc>,
}

impl MetaOrchestratorRequest {
    pub fn new(
        plugin_type: OrchestratorPluginType,
        action: impl Into<String>,
        payload: serde_json::Value,
    ) -> Self {
        Self {
            plugin_type,
            action: action.into(),
            payload,
            metadata: None,
            timestamp: Utc::now(),
        }
    }
}

/// Respuesta genérica del Meta-Orchestrator
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetaOrchestratorResponse {
    /// Tipo de plugin que ejecutó
    pub plugin_type: OrchestratorPluginType,

    /// Éxito o fracaso
    pub success: bool,

    /// Datos de respuesta
    pub data: serde_json::Value,

    /// Mensaje de error (si aplica)
    pub error: Option<String>,

    /// Tiempo de ejecución en milisegundos
    pub execution_time_ms: f64,

    /// Timestamp de respuesta
    pub timestamp: DateTime<Utc>,
}

impl MetaOrchestratorResponse {
    pub fn success(
        plugin_type: OrchestratorPluginType,
        data: serde_json::Value,
        execution_time_ms: f64,
    ) -> Self {
        Self {
            plugin_type,
            success: true,
            data,
            error: None,
            execution_time_ms,
            timestamp: Utc::now(),
        }
    }

    pub fn failure(
        plugin_type: OrchestratorPluginType,
        error: impl Into<String>,
        execution_time_ms: f64,
    ) -> Self {
        let error_str = error.into();
        Self {
            plugin_type,
            success: false,
            data: serde_json::json!({}),
            error: Some(error_str),
            execution_time_ms,
            timestamp: Utc::now(),
        }
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN TRAIT (Task 5.1)
// ────────────────────────────────────────────────────────────────────────────────

/// Trait base para todos los plugins de orquestador
///
/// Cada plugin implementa estas 5 operaciones:
/// 1. Nombre y tipo del plugin
/// 2. Inicialización
/// 3. Ejecución de acciones
/// 4. Estado interno
/// 5. Health check
#[async_trait::async_trait]
pub trait OrchestratorPlugin: Send + Sync {
    /// Nombre del plugin (único)
    fn plugin_name(&self) -> &str;

    /// Tipo de plugin (categoría)
    fn plugin_type(&self) -> OrchestratorPluginType;

    /// Inicializar el plugin (setup, validations, etc.)
    async fn initialize(&mut self) -> MetaOrchestratorResult<()>;

    /// Ejecutar una acción en el plugin
    ///
    /// # Arguments
    /// * `action` - Acción específica (ej: "transition_state", "analyze_risk")
    /// * `payload` - Datos de entrada
    ///
    /// # Returns
    /// JSON con resultado de la acción
    async fn execute(
        &self,
        action: &str,
        payload: serde_json::Value,
    ) -> MetaOrchestratorResult<serde_json::Value>;

    /// Obtener estado interno del plugin (para debugging)
    async fn get_state(&self) -> MetaOrchestratorResult<serde_json::Value>;

    /// Verificar salud del plugin
    ///
    /// # Returns
    /// true si el plugin está operativo, false si hay problemas
    async fn health_check(&self) -> MetaOrchestratorResult<bool>;

    /// Descripción opcional del plugin
    fn description(&self) -> &str {
        "No description provided"
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// PLUGIN REGISTRY
// ────────────────────────────────────────────────────────────────────────────────

/// Información de un plugin registrado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginInfo {
    pub name: String,
    pub plugin_type: OrchestratorPluginType,
    pub description: String,
    pub initialized: bool,
    pub health_status: bool,
    pub registered_at: DateTime<Utc>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_orchestrator_plugin_type_as_str() {
        assert_eq!(OrchestratorPluginType::UserFlow.as_str(), "user_flow");
        assert_eq!(OrchestratorPluginType::Ai.as_str(), "ai");
        assert_eq!(
            OrchestratorPluginType::BiologicalRecovery.as_str(),
            "biological_recovery"
        );
        assert_eq!(OrchestratorPluginType::Blockchain.as_str(), "blockchain");
        assert_eq!(OrchestratorPluginType::Drp.as_str(), "drp");
    }

    #[test]
    fn test_meta_orchestrator_request_creation() {
        let req = MetaOrchestratorRequest::new(
            OrchestratorPluginType::UserFlow,
            "transition_state",
            serde_json::json!({"user_id": "123", "new_state": "onboarding_started"}),
        );

        assert_eq!(req.plugin_type, OrchestratorPluginType::UserFlow);
        assert_eq!(req.action, "transition_state");
        assert!(req.metadata.is_none());
    }

    #[test]
    fn test_meta_orchestrator_response_success() {
        let resp = MetaOrchestratorResponse::success(
            OrchestratorPluginType::Ai,
            serde_json::json!({"result": "ok"}),
            1.5,
        );

        assert!(resp.success);
        assert_eq!(resp.plugin_type, OrchestratorPluginType::Ai);
        assert!(resp.error.is_none());
    }

    #[test]
    fn test_meta_orchestrator_response_failure() {
        let resp = MetaOrchestratorResponse::failure(
            OrchestratorPluginType::BiologicalRecovery,
            "Connection timeout",
            2.0,
        );

        assert!(!resp.success);
        assert_eq!(resp.error, Some("Connection timeout".to_string()));
    }
}
