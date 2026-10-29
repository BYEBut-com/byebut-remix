//! Predefined Multi-Engine Pipelines
//!
//! Este módulo define los contratos y ejecuciones de pipelines preconfigurados
//! que combinan múltiples motores de innovación (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN).

pub mod auto_repair_loop;
pub mod cicd_loop;
pub mod quality_loop;

pub use auto_repair_loop::AutoRepairLoopPipeline;
pub use cicd_loop::CICDLoopPipeline;
pub use quality_loop::CodeQualityLoopPipeline;

use crate::subagents::Task;

/// Trait común para pipelines
pub trait Pipeline: Send + Sync {
    fn name(&self) -> String;
    fn create_tasks(&self, target_path: &str) -> Vec<Task>;
}
