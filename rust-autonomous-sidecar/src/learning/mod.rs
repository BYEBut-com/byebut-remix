//! Autonomous Learning & Feedback Loop

pub mod feedback;
pub mod metrics;
pub mod autonomous_learning_engine;

pub use feedback::FeedbackLoop;
pub use metrics::{AgentPerformance, ExecutionMetrics, LearningMetrics, MetricsCollector};
pub use autonomous_learning_engine::{
    AgentPerfPrediction, AutonomousLearningEngine, AutonomousLearningEvent,
    AutonomousLearningDomain, PredictionBridge,
};

use std::sync::{Arc, OnceLock};

/// Instancia global del learning engine — la setea main() al boot y la
/// consumen el feedback post-ejecución (subagents/mod.rs) y los handlers
/// /learning/metrics + /suggest. Antes solo la alimentaba SwarmTrainer
/// (desactivado por sanitización 2026-12-25) → metrics vacías pese a
/// miles de ejecuciones reales.
static GLOBAL_ENGINE: OnceLock<Arc<AutonomousLearningEngine>> = OnceLock::new();

pub fn set_global_engine(engine: Arc<AutonomousLearningEngine>) {
    GLOBAL_ENGINE.set(engine).ok();
}

pub fn global_engine() -> Option<Arc<AutonomousLearningEngine>> {
    GLOBAL_ENGINE.get().cloned()
}
