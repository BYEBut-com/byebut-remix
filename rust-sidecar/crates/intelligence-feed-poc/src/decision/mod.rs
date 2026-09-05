//! Motor de decisión
//! 
//! Evalúa 8 umbrales y decide: ejecutar_ahora | pedir_aprobacion | omitir
//! Incluye features de audit y reproducibilidad

pub mod motor_decision;
pub mod audit;

pub use motor_decision::{MotorDecision, ResultadoDecision};
pub use audit::{AuditFeatures, FuenteConsultada, InputsSnapshot, ComparacionDecisiones};
