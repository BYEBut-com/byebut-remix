//! Sidecar Mesh — Conexión entre todos los sidecars Rust ByeBut
//!
//! Este módulo implementa una malla de servicio que conecta:
//! - rust-sidecar (port 8080) - Core SRC API
//! - rust-autonomous-sidecar (port 8084) - Autonomous agents
//! - rust-game-dev-sidecar (port 8090) - Game Dev SDK
//! - rust-media-sidecar (port 8083) - Media generation
//! - rust-prediction-sidecar (port 8087) - Predictions
//!
//! Funcionalidades:
//! - Service Discovery automático
//! - Health checks centralizados
//! - Learning sync cross-sidecar
//! - Failover automático
//! - Load balancing inteligente

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

/// Identificador de sidecar
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub enum SidecarType {
    RustSidecar,
    AutonomousSidecar,
    GameDevSidecar,
    MediaSidecar,
    PredictionSidecar,
}

impl SidecarType {
    pub fn default_port(&self) -> u16 {
        match self {
            SidecarType::RustSidecar => 8080,
            SidecarType::AutonomousSidecar => 8084,
            SidecarType::GameDevSidecar => 8090,
            SidecarType::MediaSidecar => 8083,
            SidecarType::PredictionSidecar => 8087,
        }
    }

    pub fn name(&self) -> &str {
        match self {
            SidecarType::RustSidecar => "rust-sidecar",
            SidecarType::AutonomousSidecar => "rust-autonomous-sidecar",
            SidecarType::GameDevSidecar => "rust-game-dev-sidecar",
            SidecarType::MediaSidecar => "rust-media-sidecar",
            SidecarType::PredictionSidecar => "rust-prediction-sidecar",
        }
    }
}

/// Estado de un sidecar en la malla
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SidecarNode {
    pub sidecar_type: SidecarType,
    pub host: String,
    pub port: u16,
    pub is_healthy: bool,
    pub last_health_check: DateTime<Utc>,
    pub response_time_ms: u64,
    pub error_count: u64,
    pub capabilities: Vec<String>,
}

/// Evento de health check
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthCheckEvent {
    pub sidecar_type: SidecarType,
    pub success: bool,
    pub response_time_ms: u64,
    pub checked_at: DateTime<Utc>,
}

/// Request cross-sidecar
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossSidecarRequest {
    pub source: SidecarType,
    pub target: SidecarType,
    pub endpoint: String,
    pub payload: serde_json::Value,
    pub request_id: String,
}

/// Response cross-sidecar
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossSidecarResponse {
    pub request_id: String,
    pub success: bool,
    pub data: Option<serde_json::Value>,
    pub error: Option<String>,
    pub response_time_ms: u64,
    pub source_node: SidecarType,
}

// ============================================================================
// SIDECAR MESH
// ============================================================================

/// Malla de sidecars que conecta todos los servicios Rust
pub struct SidecarMesh {
    nodes: Arc<RwLock<HashMap<SidecarType, SidecarNode>>>,
    health_check_interval: Duration,
    learning_sync_interval: Duration,
    /// Timestamp del último learning sync completado (observabilidad)
    pub last_learning_sync_at: Arc<RwLock<Option<DateTime<Utc>>>>,
}

impl SidecarMesh {
    pub fn new() -> Self {
        SidecarMesh {
            nodes: Arc::new(RwLock::new(HashMap::new())),
            health_check_interval: Duration::from_secs(30),
            learning_sync_interval: Duration::from_secs(300), // 5 minutos
            last_learning_sync_at: Arc::new(RwLock::new(None)),
        }
    }

    /// Registrar un sidecar en la malla
    pub async fn register_node(&self, sidecar_type: SidecarType, host: String, port: Option<u16>) {
        let port = port.unwrap_or_else(|| sidecar_type.default_port());
        let sidecar_clone = sidecar_type.clone();
        let sidecar_name = sidecar_clone.name();
        let node = SidecarNode {
            sidecar_type: sidecar_type.clone(),
            host,
            port,
            is_healthy: false,
            last_health_check: Utc::now(),
            response_time_ms: 0,
            error_count: 0,
            capabilities: Vec::new(),
        };

        let mut nodes = self.nodes.write().await;
        nodes.insert(sidecar_type, node);

        info!(sidecar = sidecar_name, port, "Sidecar registered in mesh");
    }

    /// Iniciar health checks automáticos
    pub async fn start_health_checks(&self) {
        let mesh = self.clone();
        tokio::spawn(async move {
            loop {
                mesh.perform_health_checks().await;
                if crate::background::sleep_or_shutdown(mesh.health_check_interval).await {
                    break;
                }
            }
        });
    }

    /// Realizar health checks a todos los nodos
    async fn perform_health_checks(&self) {
        // Snapshot de targets para no mantener el read lock durante los requests
        let targets: Vec<(SidecarType, String, u16)> = {
            let nodes = self.nodes.read().await;
            nodes
                .iter()
                .map(|(sidecar_type, node)| (sidecar_type.clone(), node.host.clone(), node.port))
                .collect()
        };

        for (sidecar_type, host, port) in targets {
            let url = format!("http://{}:{}/health", host, port);

            let start = std::time::Instant::now();
            let response = reqwest::get(&url).await;
            let response_time = start.elapsed().as_millis() as u64;

            let is_healthy = response.is_ok();

            if !is_healthy {
                warn!(sidecar = sidecar_type.name(), "Health check failed");
            }

            debug!(
                sidecar = sidecar_type.name(),
                healthy = is_healthy,
                time_ms = response_time,
                "Health check completed"
            );

            // Persistir resultado en el nodo para que /api/v1/mesh/status lo exponga
            if let Some(node) = self.nodes.write().await.get_mut(&sidecar_type) {
                node.is_healthy = is_healthy;
                node.last_health_check = Utc::now();
                node.response_time_ms = response_time;
                if is_healthy {
                    node.error_count = 0;
                } else {
                    node.error_count += 1;
                }
            }
        }
    }

    /// Enviar request a un sidecar específico
    pub async fn send_request(
        &self,
        target: SidecarType,
        endpoint: &str,
        payload: serde_json::Value,
    ) -> Result<CrossSidecarResponse, Box<dyn std::error::Error>> {
        let nodes = self.nodes.read().await;
        let node = nodes
            .get(&target)
            .ok_or_else(|| format!("Sidecar {:?} not registered", target))?;

        if !node.is_healthy {
            return Err(format!("Sidecar {:?} is unhealthy", target).into());
        }

        let url = format!("http://{}:{}{}", node.host, node.port, endpoint);
        let request_id = uuid::Uuid::new_v4().to_string();

        let start = std::time::Instant::now();
        let response = reqwest::Client::new()
            .post(&url)
            .json(&payload)
            .send()
            .await;
        let response_time = start.elapsed().as_millis() as u64;

        match response {
            Ok(resp) if resp.status().is_success() => {
                let data: serde_json::Value = resp.json().await?;
                Ok(CrossSidecarResponse {
                    request_id,
                    success: true,
                    data: Some(data),
                    error: None,
                    response_time_ms: response_time,
                    source_node: target,
                })
            }
            Ok(resp) => {
                let error_text = resp.text().await.unwrap_or_default();
                Ok(CrossSidecarResponse {
                    request_id,
                    success: false,
                    data: None,
                    error: Some(error_text),
                    response_time_ms: response_time,
                    source_node: target,
                })
            }
            Err(e) => Ok(CrossSidecarResponse {
                request_id,
                success: false,
                data: None,
                error: Some(e.to_string()),
                response_time_ms: response_time,
                source_node: target,
            }),
        }
    }

    /// Sincronizar learning entre sidecars
    pub async fn sync_learning(&self) -> Result<(), Box<dyn std::error::Error>> {
        // Sincronizar desde game-dev y media hacia rust-sidecar.
        // NOTA: AutonomousSidecar se excluyó — :8084 no expone ningún
        // endpoint de learning sync (`/api/v1/autonomous/learning/sync`
        // nunca existió → 404 permanente) y su AutonomousLearningEngine
        // no está instanciado: el learning real de :8084 ya fluye por
        // PredictionBridge::record_execution → :8087
        // (/api/v1/predictions/agent-performance/record). Agregar la
        // pierna de nuevo requiere primero cablear ese engine.
        let sidecars_to_sync = vec![SidecarType::GameDevSidecar, SidecarType::MediaSidecar];

        for sidecar in sidecars_to_sync {
            let sidecar_clone = sidecar.clone();
            let sidecar_name = sidecar_clone.name();
            let endpoint = match sidecar {
                SidecarType::GameDevSidecar => "/api/v1/game-dev/learning/sync",
                SidecarType::MediaSidecar => "/api/v1/media/learning/sync",
                _ => continue,
            };

            match self
                .send_request(sidecar, endpoint, serde_json::json!({}))
                .await
            {
                Ok(response) if response.success => {
                    info!(sidecar = sidecar_name, "Learning synced successfully");
                }
                Ok(response) => {
                    warn!(
                        sidecar = sidecar_name,
                        error = response.error,
                        "Learning sync failed"
                    );
                }
                Err(e) => {
                    warn!(
                        sidecar = sidecar_name,
                        error = %e,
                        "Learning sync request failed"
                    );
                }
            }
        }

        *self.last_learning_sync_at.write().await = Some(Utc::now());
        Ok(())
    }

    /// Obtener estado de la malla
    pub async fn get_mesh_status(&self) -> HashMap<SidecarType, SidecarNode> {
        let nodes = self.nodes.read().await;
        nodes.clone()
    }

    /// Obtener nodos saludables
    pub async fn get_healthy_nodes(&self) -> Vec<SidecarNode> {
        let nodes = self.nodes.read().await;
        nodes
            .values()
            .filter(|node| node.is_healthy)
            .cloned()
            .collect()
    }
}

impl Clone for SidecarMesh {
    fn clone(&self) -> Self {
        SidecarMesh {
            nodes: self.nodes.clone(),
            health_check_interval: self.health_check_interval,
            learning_sync_interval: self.learning_sync_interval,
            last_learning_sync_at: self.last_learning_sync_at.clone(),
        }
    }
}

impl Default for SidecarMesh {
    fn default() -> Self {
        Self::new()
    }
}

// ============================================================================
// INTEGRATION WITH COHESION BRIDGE
// ============================================================================

/// Integración de SidecarMesh con CohesionBridge
pub struct MeshCohesionBridge {
    mesh: Arc<SidecarMesh>,
}

impl MeshCohesionBridge {
    pub fn new(mesh: Arc<SidecarMesh>) -> Self {
        MeshCohesionBridge { mesh }
    }

    /// Inicializar todos los sidecars en la malla
    pub async fn initialize_all_sidecars(&self) {
        let sidecars = vec![
            (
                SidecarType::RustSidecar,
                "127.0.0.1".to_string(),
                Some(8080),
            ),
            (
                SidecarType::AutonomousSidecar,
                "127.0.0.1".to_string(),
                Some(8084),
            ),
            (
                SidecarType::GameDevSidecar,
                "127.0.0.1".to_string(),
                Some(8090),
            ),
            (
                SidecarType::MediaSidecar,
                "127.0.0.1".to_string(),
                Some(8083),
            ),
            (
                SidecarType::PredictionSidecar,
                "127.0.0.1".to_string(),
                Some(8087),
            ),
        ];

        for (sidecar_type, host, port) in sidecars {
            self.mesh.register_node(sidecar_type, host, port).await;
        }

        info!("All sidecars initialized in mesh");

        // Iniciar health checks
        self.mesh.start_health_checks().await;
    }

    /// Iniciar sync automático de learning
    pub async fn start_learning_sync(&self) {
        let mesh = self.mesh.clone();
        tokio::spawn(async move {
            loop {
                if let Err(e) = mesh.sync_learning().await {
                    warn!(error = %e, "Learning sync failed");
                }
                if crate::background::sleep_or_shutdown(mesh.learning_sync_interval).await {
                    break;
                }
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_register_node() {
        let mesh = SidecarMesh::new();
        mesh.register_node(
            SidecarType::GameDevSidecar,
            "127.0.0.1".to_string(),
            Some(8090),
        )
        .await;

        let status = mesh.get_mesh_status().await;
        assert!(status.contains_key(&SidecarType::GameDevSidecar));
    }

    #[tokio::test]
    async fn test_sidecar_type_defaults() {
        assert_eq!(SidecarType::RustSidecar.default_port(), 8080);
        assert_eq!(SidecarType::AutonomousSidecar.default_port(), 8084);
        assert_eq!(SidecarType::GameDevSidecar.default_port(), 8090);
        assert_eq!(SidecarType::MediaSidecar.default_port(), 8083);
        assert_eq!(SidecarType::PredictionSidecar.default_port(), 8087);
    }
}
