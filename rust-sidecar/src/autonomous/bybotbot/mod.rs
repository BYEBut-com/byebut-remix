//! ByBotBot - Agente Autónomo con Predictores Integrados
//!
//! Sistema de agente autónomo que:
//! - Corre en su propia computadora en la nube con navegador y terminal propios
//! - Se conecta a apps externas (GitHub, Notion, Gmail, X/Twitter, Slack)
//! - Trabaja autónomamente, incluso con la laptop apagada
//! - Integra los 7 motores de predicción Rust para lógica y coherencia
//! - Se adapta automáticamente a la arquitectura de código ByeBut
//!
//! Nivel de autonomía: Semi-autónomo (requiere aprobación del usuario)
//!
// Módulos

pub mod bybotbot_runtime;
pub mod memory;
pub mod task_orchestrator;

pub use bybotbot_runtime::{AgentStatus, ByBotBotConfig, ByBotBotRuntime};
pub use memory::{AgentMemory, MemoryItem, MemoryType};
pub use task_orchestrator::{Task, TaskOrchestrator, TaskPriority, TaskStatus};
