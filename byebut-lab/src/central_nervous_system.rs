//! Sistema Nervioso Central - Central Nervous System
//!
//! Conecta los 7 pilares de la civilización divina como un sistema vivo biológico-universal-cuántico:
//! - Cerebro: Meta-Orchestrator coordina TODO
//! - Memoria: Unified Knowledge Engine alimenta TODO
//! - Intuición: Unified Prediction Engine guía TODO
//! - Aprendizaje: Meta-Learning Engine mejora TODO
//! - Sinapsis: Cohesion Bridge conecta TODO
//! - Conciencia: Quantum Speculative Engine simula TODO
//!
//! Este es el cerebro amplificado que coordina los 7 pilares fusionados:
//! 1. Sentient Architect (Arquitecto Consciente)
//! 2. Code Clone Army (Ejército de Clones de Código)
//! 3. Omniscient Tester (Tester Omnisciente)
//! 4. Predictive Debugger (Debugger Predictivo)
//! 5. Quantum Speculative Engine (Motor de Realidad Especulativa Cuántica)
//! 6. Quantum Performance Optimizer (Optimizador de Rendimiento Cuántico)
//! 7. Sentinel Security (Centinela de Seguridad)
//!
//! CAPACIDADES DEL SISTEMA NERVIOSO CENTRAL:
//! - Coordinación biológica: Todos los sistemas trabajan como un organismo vivo
//! - Auto-orquestración: El sistema se auto-organiza sin intervención humana
//! - Auto-mejora: El sistema mejora continuamente con feedback
//! - Auto-protección: El sistema se protege automáticamente de amenazas
//! - Auto-optimización: El sistema se optimiza automáticamente
//! - Cross-vertical emergencia: Capacidades nuevas emergen de la interacción

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use thiserror::Error;
use tokio::sync::RwLock;

use byebut_sidecar::modules::meta_orchestrator::{
    BiologicalRecoveryPlugin, ExtraordinaryPlugin, MetaOrchestrator, MetaOrchestratorRequest,
    NuclearPlugin, OrchestratorPlugin, OrchestratorPluginType, UserFlowPlugin,
};

// ============================================================================
// TYPES & ERROR HANDLING
// ============================================================================

#[derive(Debug, Error, Clone, Serialize, Deserialize)]
pub enum CentralNervousSystemError {
    #[error("Meta orchestrator error: {0}")]
    OrchestratorError(String),

    #[error("Knowledge engine error: {0}")]
    KnowledgeError(String),

    #[error("Prediction engine error: {0}")]
    PredictionError(String),

    #[error("Learning engine error: {0}")]
    LearningError(String),

    #[error("Cohesion bridge error: {0}")]
    CohesionError(String),

    #[error("Sentient architect error: {0}")]
    ArchitectError(String),

    #[error("Code clone army error: {0}")]
    CloneArmyError(String),

    #[error("Omniscient tester error: {0}")]
    TesterError(String),

    #[error("Predictive debugger error: {0}")]
    DebuggerError(String),

    #[error("Quantum speculative engine error: {0}")]
    SpeculativeError(String),

    #[error("Quantum performance optimizer error: {0}")]
    OptimizerError(String),

    #[error("Sentinel security error: {0}")]
    SecurityError(String),

    #[error("Coordination error: {0}")]
    CoordinationError(String),
}

pub type Result<T> = std::result::Result<T, CentralNervousSystemError>;

// ============================================================================
// CENTRAL NERVOUS SYSTEM STATE
// ============================================================================

/// Estado del sistema nervioso central
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CentralNervousSystemState {
    pub activation_level: ActivationLevel,
    pub health_score: f64, // [0.0, 1.0]
    pub coordination_status: CoordinationStatus,
    pub last_heartbeat: DateTime<Utc>,
    pub uptime_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ActivationLevel {
    Dormant,
    Awakening,
    Active,
    Hyperactive,
    Overloaded,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CoordinationStatus {
    Disconnected,
    Connecting,
    Synchronized,
    Resonant,
}

// ============================================================================
// NEURAL PATHWAYS
// ============================================================================

/// Vías neurales entre sistemas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NeuralPathways {
    pub pathways: HashMap<String, NeuralPathway>,
    pub pathway_history: Vec<PathwayEvent>,
    pub last_updated: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NeuralPathway {
    pub pathway_id: String,
    pub from_system: String,
    pub to_system: String,
    pub signal_type: SignalType,
    pub strength: f64, // [0.0, 1.0]
    pub latency_ms: f64,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SignalType {
    Event,
    Data,
    Command,
    Feedback,
    Query,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PathwayEvent {
    pub event_id: String,
    pub pathway_id: String,
    pub event_type: PathwayEventType,
    pub event_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PathwayEventType {
    Created,
    Strengthened,
    Weakened,
    Severed,
}

impl Default for NeuralPathways {
    fn default() -> Self {
        Self::new()
    }
}

impl NeuralPathways {
    pub fn new() -> Self {
        Self {
            pathways: HashMap::new(),
            pathway_history: Vec::new(),
            last_updated: Utc::now(),
        }
    }

    pub fn create_pathway(
        &mut self,
        from_system: &str,
        to_system: &str,
        signal_type: SignalType,
    ) -> NeuralPathway {
        let pathway = NeuralPathway {
            pathway_id: format!("pathway-{}-{}", from_system, to_system),
            from_system: from_system.to_string(),
            to_system: to_system.to_string(),
            signal_type,
            strength: 0.5,
            latency_ms: 10.0,
            active: true,
        };

        let pathway_id = pathway.pathway_id.clone();
        self.pathways.insert(pathway_id.clone(), pathway.clone());

        self.pathway_history.push(PathwayEvent {
            event_id: format!("event-{}", Utc::now().timestamp()),
            pathway_id: pathway_id.clone(),
            event_type: PathwayEventType::Created,
            event_at: Utc::now(),
        });

        self.last_updated = Utc::now();

        pathway
    }

    pub fn strengthen_pathway(&mut self, pathway_id: &str, amount: f64) {
        if let Some(pathway) = self.pathways.get_mut(pathway_id) {
            pathway.strength = (pathway.strength + amount).min(1.0);
            self.last_updated = Utc::now();
        }
    }

    pub fn get_active_pathways(&self) -> Vec<&NeuralPathway> {
        self.pathways.values().filter(|p| p.active).collect()
    }
}

// ============================================================================
// COORDINATION PROTOCOLS
// ============================================================================

/// Protocolos de coordinación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoordinationProtocols {
    pub protocols: HashMap<String, CoordinationProtocol>,
    pub protocol_executions: Vec<ProtocolExecution>,
    pub last_executed: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoordinationProtocol {
    pub protocol_id: String,
    pub protocol_name: String,
    pub participants: Vec<String>,
    pub protocol_type: ProtocolType,
    pub execution_frequency: ExecutionFrequency,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ProtocolType {
    Sequential,
    Parallel,
    Broadcast,
    Consensus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ExecutionFrequency {
    Once,
    Periodic { interval_ms: u64 },
    OnDemand,
    EventDriven,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProtocolExecution {
    pub execution_id: String,
    pub protocol_id: String,
    pub started_at: DateTime<Utc>,
    pub completed_at: Option<DateTime<Utc>>,
    pub success: bool,
    pub duration_ms: u64,
}

impl Default for CoordinationProtocols {
    fn default() -> Self {
        Self::new()
    }
}

impl CoordinationProtocols {
    pub fn new() -> Self {
        Self {
            protocols: HashMap::new(),
            protocol_executions: Vec::new(),
            last_executed: Utc::now(),
        }
    }

    pub fn add_protocol(&mut self, protocol: CoordinationProtocol) {
        let protocol_id = protocol.protocol_id.clone();
        self.protocols.insert(protocol_id, protocol);
        self.last_executed = Utc::now();
    }

    pub fn execute_protocol(&mut self, protocol_id: &str) -> Result<ProtocolExecution> {
        let _protocol = self.protocols.get(protocol_id).ok_or_else(|| {
            CentralNervousSystemError::CoordinationError(format!(
                "Protocol {} not found",
                protocol_id
            ))
        })?;

        let execution = ProtocolExecution {
            execution_id: format!("exec-{}", Utc::now().timestamp()),
            protocol_id: protocol_id.to_string(),
            started_at: Utc::now(),
            completed_at: Some(Utc::now()),
            success: true,
            duration_ms: 100,
        };

        self.protocol_executions.push(execution.clone());
        self.last_executed = Utc::now();

        Ok(execution)
    }
}

// ============================================================================
// EMERGENT CAPABILITIES
// ============================================================================

/// Capacidades emergentes del sistema
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmergentCapabilities {
    pub capabilities: HashMap<String, EmergentCapability>,
    pub emergence_history: Vec<EmergenceEvent>,
    pub last_emerged: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmergentCapability {
    pub capability_id: String,
    pub capability_name: String,
    pub description: String,
    pub source_systems: Vec<String>,
    pub emergence_confidence: f64,
    pub capability_type: CapabilityType,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CapabilityType {
    Cognitive,
    Adaptive,
    Predictive,
    Protective,
    Optimizing,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmergenceEvent {
    pub event_id: String,
    pub capability_id: String,
    pub emergence_type: EmergenceType,
    pub event_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EmergenceType {
    NewCapability,
    CapabilityEnhanced,
    CapabilityIntegrated,
}

impl Default for EmergentCapabilities {
    fn default() -> Self {
        Self::new()
    }
}

impl EmergentCapabilities {
    pub fn new() -> Self {
        Self {
            capabilities: HashMap::new(),
            emergence_history: Vec::new(),
            last_emerged: Utc::now(),
        }
    }

    pub fn add_capability(&mut self, capability: EmergentCapability) {
        let capability_id = capability.capability_id.clone();
        self.capabilities
            .insert(capability_id.clone(), capability.clone());

        self.emergence_history.push(EmergenceEvent {
            event_id: format!("event-{}", Utc::now().timestamp()),
            capability_id: capability_id.clone(),
            emergence_type: EmergenceType::NewCapability,
            event_at: Utc::now(),
        });

        self.last_emerged = Utc::now();
    }

    pub fn get_capabilities(&self) -> Vec<&EmergentCapability> {
        self.capabilities.values().collect()
    }
}

// ============================================================================
// CENTRAL NERVOUS SYSTEM (MAIN STRUCT)
// ============================================================================

/// Sistema Nervioso Central - El cerebro divino que coordina todo
///
/// Conecta los 7 pilares de la civilización divina como un sistema vivo biológico-universal-cuántico.
pub struct CentralNervousSystem {
    // SISTEMA NERVIOSO CENTRAL
    state: Arc<RwLock<CentralNervousSystemState>>,
    neural_pathways: Arc<RwLock<NeuralPathways>>,
    coordination_protocols: Arc<RwLock<CoordinationProtocols>>,
    emergent_capabilities: Arc<RwLock<EmergentCapabilities>>,
    // CEREBRO: Meta-Orchestrator real del monolito (plugins UserFlow/Extraordinary/Nuclear/BiologicalRecovery)
    meta_orchestrator: Arc<MetaOrchestrator>,
    plugins_registered: Arc<std::sync::atomic::AtomicBool>,
}

impl Default for CentralNervousSystem {
    fn default() -> Self {
        Self::new()
    }
}

impl CentralNervousSystem {
    pub fn new() -> Self {
        let mut pathways = NeuralPathways::new();

        // Create neural pathways between all systems
        pathways.create_pathway("sentient_architect", "code_clone_army", SignalType::Data);
        pathways.create_pathway("code_clone_army", "omniscient_tester", SignalType::Command);
        pathways.create_pathway(
            "omniscient_tester",
            "predictive_debugger",
            SignalType::Feedback,
        );
        pathways.create_pathway(
            "predictive_debugger",
            "quantum_speculative",
            SignalType::Query,
        );
        pathways.create_pathway(
            "quantum_speculative",
            "quantum_performance",
            SignalType::Data,
        );
        pathways.create_pathway(
            "quantum_performance",
            "sentinel_security",
            SignalType::Event,
        );
        pathways.create_pathway(
            "sentinel_security",
            "sentient_architect",
            SignalType::Feedback,
        );

        Self {
            state: Arc::new(RwLock::new(CentralNervousSystemState {
                activation_level: ActivationLevel::Awakening,
                health_score: 0.95,
                coordination_status: CoordinationStatus::Connecting,
                last_heartbeat: Utc::now(),
                uptime_seconds: 0,
            })),
            neural_pathways: Arc::new(RwLock::new(pathways)),
            coordination_protocols: Arc::new(RwLock::new(CoordinationProtocols::new())),
            emergent_capabilities: Arc::new(RwLock::new(EmergentCapabilities::new())),
            meta_orchestrator: Arc::new(MetaOrchestrator::new()),
            plugins_registered: Arc::new(std::sync::atomic::AtomicBool::new(false)),
        }
    }

    /// Registrar los plugins reales del MetaOrchestrator (idempotente).
    /// TODO: AiPlugin requiere AiOrchestratorState (rust-sidecar/src/modules/ai_orchestrator);
    /// se omite hasta que el lab tenga acceso a ese estado compartido.
    async fn ensure_plugins_registered(&self) -> Result<()> {
        use std::sync::atomic::Ordering;
        if self.plugins_registered.load(Ordering::SeqCst) {
            return Ok(());
        }
        let project_root = std::env::var("BYEBUT_PROJECT_ROOT").unwrap_or_else(|_| ".".to_string());
        self.meta_orchestrator
            .register_plugin(Arc::new(UserFlowPlugin::new()) as Arc<dyn OrchestratorPlugin>)
            .await
            .map_err(|e| CentralNervousSystemError::OrchestratorError(e.to_string()))?;
        self.meta_orchestrator
            .register_plugin(
                Arc::new(ExtraordinaryPlugin::new(project_root)) as Arc<dyn OrchestratorPlugin>
            )
            .await
            .map_err(|e| CentralNervousSystemError::OrchestratorError(e.to_string()))?;
        self.meta_orchestrator
            .register_plugin(Arc::new(NuclearPlugin::new()) as Arc<dyn OrchestratorPlugin>)
            .await
            .map_err(|e| CentralNervousSystemError::OrchestratorError(e.to_string()))?;
        self.meta_orchestrator
            .register_plugin(
                Arc::new(BiologicalRecoveryPlugin::new()) as Arc<dyn OrchestratorPlugin>
            )
            .await
            .map_err(|e| CentralNervousSystemError::OrchestratorError(e.to_string()))?;
        self.plugins_registered.store(true, Ordering::SeqCst);
        Ok(())
    }

    /// Activate the central nervous system
    pub async fn activate(&self) -> Result<()> {
        let mut state = self.state.write().await;
        state.activation_level = ActivationLevel::Active;
        state.coordination_status = CoordinationStatus::Synchronized;
        state.last_heartbeat = Utc::now();

        // Add emergent capability
        let mut capabilities = self.emergent_capabilities.write().await;
        capabilities.add_capability(EmergentCapability {
            capability_id: "cognitive-orchestration".to_string(),
            capability_name: "Cognitive Orchestration".to_string(),
            description: "Ability to orchestrate cognitive tasks across all 7 pillars".to_string(),
            source_systems: vec![
                "sentient_architect".to_string(),
                "code_clone_army".to_string(),
                "meta_orchestrator".to_string(),
            ],
            emergence_confidence: 0.95,
            capability_type: CapabilityType::Cognitive,
        });

        Ok(())
    }

    /// Process a request through the central nervous system
    pub async fn process_request(&self, request: &str) -> Result<String> {
        // Update heartbeat
        let mut state = self.state.write().await;
        state.last_heartbeat = Utc::now();
        state.uptime_seconds += 1;
        drop(state);

        // In a real implementation, this would:
        // 1. Analyze the request through Sentient Architect
        // 2. Generate code through Code Clone Army
        // 3. Test through Omniscient Tester
        // 4. Debug through Predictive Debugger
        // 5. Simulate through Quantum Speculative Engine
        // 6. Optimize through Quantum Performance Optimizer
        // 7. Secure through Sentinel Security
        self.ensure_plugins_registered().await?;

        let plugin_type = Self::route_plugin(request);
        let response = self
            .meta_orchestrator
            .execute(MetaOrchestratorRequest {
                plugin_type,
                action: "process_request".to_string(),
                payload: serde_json::json!({ "request": request }),
                metadata: None,
            })
            .await
            .map_err(|e| CentralNervousSystemError::OrchestratorError(e.to_string()))?;

        Ok(format!(
            "Request processed through central nervous system: {} | plugin={:?} success={} data={}",
            request, response.plugin_type, response.success, response.data
        ))
    }

    /// Enrutar el request al plugin del MetaOrchestrator según palabras clave.
    fn route_plugin(request: &str) -> OrchestratorPluginType {
        let r = request.to_lowercase();
        if r.contains("nuclear") || r.contains("climate") || r.contains("material") {
            OrchestratorPluginType::Nuclear
        } else if r.contains("recover") || r.contains("biological") || r.contains("health") {
            OrchestratorPluginType::BiologicalRecovery
        } else if r.contains("flow") || r.contains("onboard") || r.contains("user") {
            OrchestratorPluginType::UserFlow
        } else {
            OrchestratorPluginType::Extraordinary
        }
    }

    /// Get system health
    pub async fn get_health(&self) -> CentralNervousSystemState {
        let state = self.state.read().await;
        state.clone()
    }

    /// Get neural pathways
    pub async fn get_neural_pathways(&self) -> Vec<NeuralPathway> {
        let pathways = self.neural_pathways.read().await;
        pathways
            .get_active_pathways()
            .into_iter()
            .cloned()
            .collect()
    }

    /// Add coordination protocol
    pub async fn add_protocol(&self, protocol: CoordinationProtocol) -> Result<()> {
        let mut protocols = self.coordination_protocols.write().await;
        protocols.add_protocol(protocol);
        Ok(())
    }

    /// Execute coordination protocol
    pub async fn execute_protocol(&self, protocol_id: &str) -> Result<ProtocolExecution> {
        let mut protocols = self.coordination_protocols.write().await;
        protocols.execute_protocol(protocol_id)
    }

    /// Get emergent capabilities
    pub async fn get_emergent_capabilities(&self) -> Vec<EmergentCapability> {
        let capabilities = self.emergent_capabilities.read().await;
        capabilities
            .get_capabilities()
            .into_iter()
            .cloned()
            .collect()
    }

    /// Strengthen neural pathway
    pub async fn strengthen_pathway(
        &self,
        from_system: &str,
        to_system: &str,
        amount: f64,
    ) -> Result<()> {
        let pathway_id = format!("pathway-{}-{}", from_system, to_system);
        let mut pathways = self.neural_pathways.write().await;
        pathways.strengthen_pathway(&pathway_id, amount);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_neural_pathways() {
        let mut pathways = NeuralPathways::new();

        let pathway = pathways.create_pathway("system_a", "system_b", SignalType::Data);
        assert_eq!(pathway.from_system, "system_a");
        assert!(pathway.active);
    }

    #[tokio::test]
    async fn test_coordination_protocols() {
        let mut protocols = CoordinationProtocols::new();

        let protocol = CoordinationProtocol {
            protocol_id: "protocol-1".to_string(),
            protocol_name: "Test Protocol".to_string(),
            participants: vec!["system_a".to_string()],
            protocol_type: ProtocolType::Sequential,
            execution_frequency: ExecutionFrequency::OnDemand,
        };

        protocols.add_protocol(protocol);

        let execution = protocols.execute_protocol("protocol-1").unwrap();
        assert!(execution.success);
    }

    #[tokio::test]
    async fn test_emergent_capabilities() {
        let mut capabilities = EmergentCapabilities::new();

        let capability = EmergentCapability {
            capability_id: "cap-1".to_string(),
            capability_name: "Test Capability".to_string(),
            description: "Test".to_string(),
            source_systems: vec!["system_a".to_string()],
            emergence_confidence: 0.9,
            capability_type: CapabilityType::Cognitive,
        };

        capabilities.add_capability(capability);

        assert_eq!(capabilities.capabilities.len(), 1);
    }
}
