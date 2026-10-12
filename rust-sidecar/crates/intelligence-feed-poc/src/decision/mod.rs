//! Motor de decisión
//!
//! Evalúa 8 umbrales y decide: ejecutar_ahora | pedir_aprobacion | omitir
//! Incluye features de audit y reproducibilidad

pub mod audit;
pub mod motor_decision;

pub use audit::{AuditFeatures, ComparacionDecisiones, FuenteConsultada, InputsSnapshot};
pub use motor_decision::{MotorDecision, ResultadoDecision};
