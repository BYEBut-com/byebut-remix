//! Compliance Module - GUARDIAN Integration
//!
//! Este módulo proporciona verificación de compliance en tiempo real usando GUARDIAN
//! para SOC2, GDPR, ESG y otros marcos regulatorios.

use rust_shared_modules::guardian::{ComplianceChecker, ComplianceReport, ComplianceFramework};
use std::sync::{Arc, Mutex};
use tracing::{info, warn};

/// Estado de compliance global
pub struct ComplianceState {
    checker: ComplianceChecker,
    has_encryption: bool,
    has_audit_logging: bool,
    has_gdpr_controls: bool,
    has_esg_reporting: bool,
}

impl ComplianceState {
    pub fn new() -> Self {
        Self {
            checker: ComplianceChecker::new(),
            has_encryption: true,     // ByeBut usa crypto envelope
            has_audit_logging: true,  // Logging activo
            has_gdpr_controls: true,  // Manejo de datos de usuarios
            has_esg_reporting: true, // ESG engine activo
        }
    }

    /// Evaluar compliance actual
    pub fn assess_compliance(&self) -> ComplianceReport {
        self.checker.assess_compliance(
            self.has_encryption,
            self.has_audit_logging,
            self.has_gdpr_controls,
            self.has_esg_reporting,
        )
    }

    /// Verificar si el sistema está certificado para producción
    pub fn is_production_certified(&self) -> bool {
        let report = self.assess_compliance();
        report.is_production_certified
    }

    /// Obtener puntaje de compliance general
    pub fn get_compliance_score(&self) -> f64 {
        let report = self.assess_compliance();
        report.overall_compliance_pct
    }

    /// Actualizar controles de compliance
    pub fn update_controls(
        &mut self,
        has_encryption: bool,
        has_audit_logging: bool,
        has_gdpr_controls: bool,
        has_esg_reporting: bool,
    ) {
        self.has_encryption = has_encryption;
        self.has_audit_logging = has_audit_logging;
        self.has_gdpr_controls = has_gdpr_controls;
        self.has_esg_reporting = has_esg_reporting;

        info!(
            encryption = has_encryption,
            audit = has_audit_logging,
            gdpr = has_gdpr_controls,
            esg = has_esg_reporting,
            "Compliance controls updated"
        );
    }

    /// Verificar compliance específico por framework
    pub fn check_framework(&self, framework: ComplianceFramework) -> bool {
        let report = self.assess_compliance();
        report
            .checks
            .iter()
            .any(|item| item.framework == framework && item.passed)
    }
}

impl Default for ComplianceState {
    fn default() -> Self {
        Self::new()
    }
}

/// Wrapper thread-safe para compliance
pub type SharedCompliance = Arc<Mutex<ComplianceState>>;

/// Inicializar compliance compartido
pub fn init_compliance() -> SharedCompliance {
    Arc::new(Mutex::new(ComplianceState::new()))
}

/// Tarea de fondo para verificar compliance periódicamente
pub async fn start_compliance_monitor(compliance: SharedCompliance, interval_secs: u64) {
    let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(interval_secs));

    loop {
        interval.tick().await;

        if let Ok(state) = compliance.lock() {
            let score = state.get_compliance_score();
            let certified = state.is_production_certified();

            if score < 100.0 {
                warn!(
                    compliance_score = score,
                    "GUARDIAN: Compliance score below 100% - review required"
                );
            }

            if !certified {
                warn!(
                    compliance_score = score,
                    "GUARDIAN: System not production certified - compliance gaps detected"
                );
            }

            info!(
                compliance_score = score,
                production_certified = certified,
                "GUARDIAN: Compliance check completed"
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compliance_state_initializes_with_defaults() {
        let state = ComplianceState::new();
        assert!(state.has_encryption);
        assert!(state.has_audit_logging);
        assert!(state.has_gdpr_controls);
        assert!(state.has_esg_reporting);
    }

    #[test]
    fn compliance_score_calculated() {
        let state = ComplianceState::new();
        let score = state.get_compliance_score();
        assert!(score > 0.0);
        assert!(score <= 100.0);
    }

    #[test]
    fn production_certification_checks_all_controls() {
        let state = ComplianceState::new();
        let certified = state.is_production_certified();
        assert!(certified); // Por defecto todos los controles están activos
    }

    #[test]
    fn missing_control_reduces_compliance() {
        let mut state = ComplianceState::new();
        state.update_controls(false, true, true, true);
        let score = state.get_compliance_score();
        assert!(score < 100.0);
    }

    #[test]
    fn framework_check_works() {
        let state = ComplianceState::new();
        let soc2_compliant = state.check_framework(ComplianceFramework::Soc2);
        assert!(soc2_compliant);
    }
}
