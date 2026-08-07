use crate::state::Policy;
use anyhow::Result;

/// Trait para enforcement de políticas
pub trait Enforcement {
    /// Aplicar política de control parental
    fn apply_policy(&mut self, policy: &Policy) -> Result<()>;
    
    /// Limpiar todas las reglas de enforcement
    fn cleanup(&mut self) -> Result<()>;
    
    /// Obtener estado actual de enforcement
    fn get_status(&self) -> EnforcementStatus;
}

#[derive(Debug, Clone, PartialEq)]
pub enum EnforcementStatus {
    Idle,
    Active,
    Paused,
    Error(String),
}

/// Implementación vacía por ahora (Sprint 2)
pub struct NoOpEnforcement;

impl Enforcement for NoOpEnforcement {
    fn apply_policy(&mut self, _policy: &Policy) -> Result<()> {
        tracing::warn!("NoOpEnforcement: apply_policy called but not implemented yet");
        Ok(())
    }
    
    fn cleanup(&mut self) -> Result<()> {
        tracing::warn!("NoOpEnforcement: cleanup called but not implemented yet");
        Ok(())
    }
    
    fn get_status(&self) -> EnforcementStatus {
        EnforcementStatus::Idle
    }
}