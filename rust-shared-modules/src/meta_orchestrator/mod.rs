//! Meta-Orchestrator — Sistema Unificado de Orquestación con 5 Plugins
//!
//! Arquitectura modular de orquestadores consolidados en una única fuente de verdad.
//! Cada plugin implementa el trait OrchestratorPlugin para máxima extensibilidad.
//!
//! ## Plugins (5 Superpoderes de Orquestación)
//!
//! 1. **User Flow Plugin** (5.2) — Gestión de estados de usuario y onboarding
//! 2. **AI Plugin** (5.3) — Inteligencia artificial unificada
//! 3. **Biological Recovery Plugin** (5.4) — Auto-recuperación biológica
//! 4. **Blockchain Plugin** (5.5) — Coordinación L1 de ByeBut Chain
//! 5. **DRP Plugin** (5.6) — Disaster Recovery & Predictability
//!
//! ## Arquitectura
//!
//! ```text
//! MetaOrchestrator (Central dispatcher)
//!     ↓
//!     ├─ UserFlowPlugin (states, transitions)
//!     ├─ AiPlugin (intelligence, learning)
//!     ├─ BiologicalRecoveryPlugin (self-healing)
//!     ├─ BlockchainPlugin (L1 coordination)
//!     └─ DRPPlugin (disaster recovery)
//! ```

pub mod core;
pub mod plugins;
pub mod dispatcher;
pub mod recovery;

// Public re-exports
pub use core::{
    MetaOrchestratorError, MetaOrchestratorResult, MetaOrchestratorRequest,
    MetaOrchestratorResponse, OrchestratorPlugin, OrchestratorPluginType,
};

pub use dispatcher::MetaOrchestrator;

pub use plugins::{
    UserFlowPlugin, AiPlugin, BiologicalRecoveryPlugin, BlockchainPlugin, DRPPlugin,
};

pub use recovery::{
    collect_system_metrics, default_recovery_policy, metrics_from_payload, ActionResult,
    ConditionRule, ExecutionResult, PolicyEvaluator, PolicySimulation, RecoveryAction,
    RecoveryOrchestrator,
    RecoveryPolicy, SystemMetrics, TriggerCondition,
};
