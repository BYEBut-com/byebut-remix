//! Meta-Orchestrator Dispatcher — Gestor Central (Task 5.6)
//! 
//! Orquestador central que gestiona los 5 plugins y distribuye solicitudes.

use super::core::{
    MetaOrchestratorError, MetaOrchestratorRequest, MetaOrchestratorResponse,
    MetaOrchestratorResult, OrchestratorPlugin, OrchestratorPluginType, PluginInfo,
};
use super::plugins::{
    UserFlowPlugin, AiPlugin, BiologicalRecoveryPlugin, BlockchainPlugin, DRPPlugin,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::RwLock;

// ────────────────────────────────────────────────────────────────────────────────
// META-ORCHESTRATOR DISPATCHER (Central Hub)
// ────────────────────────────────────────────────────────────────────────────────

/// Meta-Orchestrator — Gestor central de 5 plugins
/// 
/// Responsabilidades:
/// 1. Registrar y gestionar plugins
/// 2. Enrutar solicitudes al plugin correcto
/// 3. Medir tiempo de ejecución
/// 4. Manejar errores y failovers
/// 5. Proporcionar estado del sistema
#[derive(Clone)]
pub struct MetaOrchestrator {
    plugins: Arc<RwLock<HashMap<OrchestratorPluginType, Box<dyn OrchestratorPlugin>>>>,
    plugin_info: Arc<RwLock<HashMap<OrchestratorPluginType, PluginInfo>>>,
    /// Contadores reales actualizados en cada execute() (antes eran
    /// hardcodeados: successful/failed/avg siempre 0).
    stats: Arc<parking_lot::Mutex<StatsInner>>,
}

#[derive(Default)]
struct StatsInner {
    total: u64,
    successful: u64,
    failed: u64,
    total_ms: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrchestratorStats {
    pub total_requests: u64,
    pub successful_requests: u64,
    pub failed_requests: u64,
    pub average_execution_time_ms: f64,
    pub plugins_initialized: usize,
    pub plugins_total: usize,
}

impl MetaOrchestrator {
    /// Crear nuevo Meta-Orchestrator (vacío, sin plugins aún)
    pub fn new() -> Self {
        Self {
            plugins: Arc::new(RwLock::new(HashMap::new())),
            plugin_info: Arc::new(RwLock::new(HashMap::new())),
            stats: Arc::new(parking_lot::Mutex::new(StatsInner::default())),
        }
    }

    /// Crear Meta-Orchestrator preconfigurado con los 5 plugins
    pub async fn with_all_plugins() -> MetaOrchestratorResult<Self> {
        let orchestrator = Self::new();
        
        // Registrar los 5 plugins
        orchestrator.register_user_flow_plugin().await?;
        orchestrator.register_ai_plugin().await?;
        orchestrator.register_biological_recovery_plugin().await?;
        orchestrator.register_blockchain_plugin().await?;
        orchestrator.register_drp_plugin().await?;

        // Inicializar todos
        orchestrator.initialize_all_plugins().await?;

        Ok(orchestrator)
    }

    /// Registrar UserFlowPlugin
    pub async fn register_user_flow_plugin(&self) -> MetaOrchestratorResult<()> {
        let mut plugins = self.plugins.write().await;
        let mut info = self.plugin_info.write().await;

        let plugin = UserFlowPlugin::new();
        let plugin_type = OrchestratorPluginType::UserFlow;

        info.insert(
            plugin_type,
            PluginInfo {
                name: plugin.plugin_name().to_string(),
                plugin_type,
                description: plugin.description().to_string(),
                initialized: false,
                health_status: false,
                registered_at: Utc::now(),
            },
        );

        plugins.insert(plugin_type, Box::new(plugin));
        Ok(())
    }

    /// Registrar AiPlugin
    pub async fn register_ai_plugin(&self) -> MetaOrchestratorResult<()> {
        let mut plugins = self.plugins.write().await;
        let mut info = self.plugin_info.write().await;

        let plugin = AiPlugin::new();
        let plugin_type = OrchestratorPluginType::Ai;

        info.insert(
            plugin_type,
            PluginInfo {
                name: plugin.plugin_name().to_string(),
                plugin_type,
                description: plugin.description().to_string(),
                initialized: false,
                health_status: false,
                registered_at: Utc::now(),
            },
        );

        plugins.insert(plugin_type, Box::new(plugin));
        Ok(())
    }

    /// Registrar BiologicalRecoveryPlugin
    pub async fn register_biological_recovery_plugin(&self) -> MetaOrchestratorResult<()> {
        let mut plugins = self.plugins.write().await;
        let mut info = self.plugin_info.write().await;

        let plugin = BiologicalRecoveryPlugin::new();
        let plugin_type = OrchestratorPluginType::BiologicalRecovery;

        info.insert(
            plugin_type,
            PluginInfo {
                name: plugin.plugin_name().to_string(),
                plugin_type,
                description: plugin.description().to_string(),
                initialized: false,
                health_status: false,
                registered_at: Utc::now(),
            },
        );

        plugins.insert(plugin_type, Box::new(plugin));
        Ok(())
    }

    /// Registrar BlockchainPlugin
    pub async fn register_blockchain_plugin(&self) -> MetaOrchestratorResult<()> {
        let mut plugins = self.plugins.write().await;
        let mut info = self.plugin_info.write().await;

        let plugin = BlockchainPlugin::new();
        let plugin_type = OrchestratorPluginType::Blockchain;

        info.insert(
            plugin_type,
            PluginInfo {
                name: plugin.plugin_name().to_string(),
                plugin_type,
                description: plugin.description().to_string(),
                initialized: false,
                health_status: false,
                registered_at: Utc::now(),
            },
        );

        plugins.insert(plugin_type, Box::new(plugin));
        Ok(())
    }

    /// Registrar DRPPlugin
    pub async fn register_drp_plugin(&self) -> MetaOrchestratorResult<()> {
        let mut plugins = self.plugins.write().await;
        let mut info = self.plugin_info.write().await;

        let plugin = DRPPlugin::new();
        let plugin_type = OrchestratorPluginType::Drp;

        info.insert(
            plugin_type,
            PluginInfo {
                name: plugin.plugin_name().to_string(),
                plugin_type,
                description: plugin.description().to_string(),
                initialized: false,
                health_status: false,
                registered_at: Utc::now(),
            },
        );

        plugins.insert(plugin_type, Box::new(plugin));
        Ok(())
    }

    /// Inicializar todos los plugins registrados
    pub async fn initialize_all_plugins(&self) -> MetaOrchestratorResult<()> {
        let mut plugins = self.plugins.write().await;
        let mut info = self.plugin_info.write().await;

        for (plugin_type, plugin) in plugins.iter_mut() {
            plugin.initialize().await?;
            
            if let Some(plugin_info) = info.get_mut(plugin_type) {
                plugin_info.initialized = true;
                plugin_info.health_status = plugin.health_check().await.unwrap_or(false);
            }
        }

        Ok(())
    }

    /// Ejecutar solicitud en el plugin apropiado
    pub async fn execute(
        &self,
        request: MetaOrchestratorRequest,
    ) -> MetaOrchestratorResponse {
        let start = Instant::now();

        // Obtener plugin
        let plugins = self.plugins.read().await;
        let plugin = match plugins.get(&request.plugin_type) {
            Some(p) => p,
            None => {
                let duration_ms = start.elapsed().as_secs_f64() * 1000.0;
                {
                    let mut s = self.stats.lock();
                    s.total += 1;
                    s.failed += 1;
                    s.total_ms += duration_ms;
                }
                return MetaOrchestratorResponse::failure(
                    request.plugin_type,
                    format!("Plugin not found: {:?}", request.plugin_type),
                    duration_ms,
                );
            }
        };

        // Ejecutar acción
        let result = plugin.execute(&request.action, request.payload.clone()).await;

        let duration_ms = start.elapsed().as_secs_f64() * 1000.0;

        {
            let mut s = self.stats.lock();
            s.total += 1;
            s.total_ms += duration_ms;
            match &result {
                Ok(_) => s.successful += 1,
                Err(_) => s.failed += 1,
            }
        }

        match result {
            Ok(data) => MetaOrchestratorResponse::success(request.plugin_type, data, duration_ms),
            Err(e) => MetaOrchestratorResponse::failure(request.plugin_type, e.to_string(), duration_ms),
        }
    }

    /// Obtener estado de un plugin
    pub async fn get_plugin_state(
        &self,
        plugin_type: OrchestratorPluginType,
    ) -> MetaOrchestratorResult<serde_json::Value> {
        let plugins = self.plugins.read().await;
        let plugin = plugins
            .get(&plugin_type)
            .ok_or_else(|| MetaOrchestratorError::PluginNotFound(
                format!("{:?}", plugin_type)
            ))?;

        plugin.get_state().await
    }

    /// Verificar salud de todos los plugins
    pub async fn health_check_all(&self) -> MetaOrchestratorResult<HashMap<OrchestratorPluginType, bool>> {
        let plugins = self.plugins.read().await;
        let mut health_status = HashMap::new();

        for (plugin_type, plugin) in plugins.iter() {
            let is_healthy = plugin.health_check().await.unwrap_or(false);
            health_status.insert(*plugin_type, is_healthy);
        }

        Ok(health_status)
    }

    /// Obtener estadísticas del orchestrator — contadores reales.
    pub async fn get_stats(&self) -> OrchestratorStats {
        let plugins = self.plugins.read().await;
        let s = self.stats.lock();

        OrchestratorStats {
            total_requests: s.total,
            successful_requests: s.successful,
            failed_requests: s.failed,
            average_execution_time_ms: if s.total > 0 {
                s.total_ms / s.total as f64
            } else {
                0.0
            },
            plugins_initialized: plugins.len(),
            plugins_total: 5, // We always have 5 plugins max
        }
    }

    /// Listar todos los plugins registrados
    pub async fn list_plugins(&self) -> MetaOrchestratorResult<Vec<PluginInfo>> {
        let info = self.plugin_info.read().await;
        Ok(info.values().cloned().collect())
    }
}

impl Default for MetaOrchestrator {
    fn default() -> Self {
        Self::new()
    }
}

// ────────────────────────────────────────────────────────────────────────────────
// TESTS
// ────────────────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_meta_orchestrator_creation() {
        let orchestrator = MetaOrchestrator::new();
        let plugins = orchestrator.plugins.read().await;
        assert_eq!(plugins.len(), 0);
    }

    #[tokio::test]
    async fn test_register_plugins() {
        let orchestrator = MetaOrchestrator::new();
        orchestrator.register_user_flow_plugin().await.unwrap();
        orchestrator.register_ai_plugin().await.unwrap();
        
        let plugins = orchestrator.plugins.read().await;
        assert_eq!(plugins.len(), 2);
    }

    #[tokio::test]
    async fn test_with_all_plugins() {
        let orchestrator = MetaOrchestrator::with_all_plugins().await.unwrap();
        let plugins = orchestrator.plugins.read().await;
        assert_eq!(plugins.len(), 5);
    }

    #[tokio::test]
    async fn test_execute_user_flow_action() {
        let orchestrator = MetaOrchestrator::with_all_plugins().await.unwrap();
        
        let request = MetaOrchestratorRequest::new(
            OrchestratorPluginType::UserFlow,
            "transition_state",
            serde_json::json!({
                "user_id": "550e8400-e29b-41d4-a716-446655440000",
                "new_state": "signup_initiated",
                "reason": "user_clicked_signup"
            }),
        );

        let response = orchestrator.execute(request).await;
        assert!(response.success);
        assert_eq!(response.plugin_type, OrchestratorPluginType::UserFlow);
    }

    #[tokio::test]
    async fn test_health_check() {
        let orchestrator = MetaOrchestrator::with_all_plugins().await.unwrap();
        let health = orchestrator.health_check_all().await.unwrap();
        
        assert_eq!(health.len(), 5);
        for status in health.values() {
            assert!(*status); // All should be healthy
        }
    }

    #[tokio::test]
    async fn test_list_plugins() {
        let orchestrator = MetaOrchestrator::with_all_plugins().await.unwrap();
        let plugins_list = orchestrator.list_plugins().await.unwrap();
        
        assert_eq!(plugins_list.len(), 5);
        let plugin_types: Vec<_> = plugins_list.iter().map(|p| p.plugin_type).collect();
        
        assert!(plugin_types.contains(&OrchestratorPluginType::UserFlow));
        assert!(plugin_types.contains(&OrchestratorPluginType::Ai));
        assert!(plugin_types.contains(&OrchestratorPluginType::BiologicalRecovery));
        assert!(plugin_types.contains(&OrchestratorPluginType::Blockchain));
        assert!(plugin_types.contains(&OrchestratorPluginType::Drp));
    }

    #[tokio::test]
    async fn test_get_stats() {
        let orchestrator = MetaOrchestrator::with_all_plugins().await.unwrap();
        
        let stats = orchestrator.get_stats().await;
        assert_eq!(stats.plugins_total, 5);
        assert_eq!(stats.plugins_initialized, 5);
    }
}
