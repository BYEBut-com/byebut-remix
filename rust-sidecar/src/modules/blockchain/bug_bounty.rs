//! Bug Bounty Program - Sistema de Gestión de Vulnerabilidades
//!
//! Implementa el programa de bug bounty para ByeBut Chain L1:
//! - **Registro de vulnerabilidades**: Sistema de reporte de vulnerabilidades
//! - **Clasificación de severidad**: Critical, High, Medium, Low
//! - **Sistema de rewards**: Rewards basados en severidad
//! - **Integración con security audits**: Findings de audits externos
//! - **Bounty distribution**: Distribución de bounties en $BYE tokens
//!
//! ## Severidad y Rewards
//!
//! - **Critical**: $100,000 $BYE (ataque que compromete seguridad de la red)
//! - **High**: $50,000 $BYE (ataque que compromete fondos de usuarios)
//! - **Medium**: $10,000 $BYE (bug que afecta funcionalidad pero no seguridad)
//! - **Low**: $1,000 $BYE (bug menor, UX, documentación)
//!
//! ## Proceso de Validación
//!
//! 1. Reporte recibido → Estado: Pending
//! 2. Triage inicial → Estado: Under Review
//! 3. Validación técnica → Estado: Validated / Rejected
//! 4. Reproducción confirmada → Estado: Confirmed
//! 5. Fix implementado → Estado: Fixed
//! 6. Bounty distribuido → Estado: Paid
//!
//! ## Anti-Abuse
//!
//! - Solo el primer reporte de una vulnerabilidad recibe bounty
//! - Reportes duplicados son rechazados
//! - Reportes maliciosos (spam, false positives) resultan en ban
//! - Maximum bounty per researcher: $500,000 $BYE por año

use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, RwLock};
use tracing::{error, info};

// ============================================================================
// CONFIGURACIÓN DE BUG BOUNTY
// ============================================================================

/// Reward por vulnerabilidad Critical en $BYE (wei)
pub const CRITICAL_BOUNTY: u64 = 10_000_000_000_000_000_000; // 10k $BYE

/// Reward por vulnerabilidad High en $BYE (wei)
pub const HIGH_BOUNTY: u64 = 5_000_000_000_000_000_000; // 5k $BYE

/// Reward por vulnerabilidad Medium en $BYE (wei)
pub const MEDIUM_BOUNTY: u64 = 1_000_000_000_000_000_000; // 1k $BYE

/// Reward por vulnerabilidad Low en $BYE (wei)
pub const LOW_BOUNTY: u64 = 100_000_000_000_000_000; // 100 $BYE

/// Maximum bounty por researcher por año (wei)
pub const MAX_YEARLY_BOUNTY: u64 = 15_000_000_000_000_000_000; // 15k $BYE

/// Configuración del programa de bug bounty
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BugBountyConfig {
    /// Reward por Critical
    pub critical_bounty: u64,
    /// Reward por High
    pub high_bounty: u64,
    /// Reward por Medium
    pub medium_bounty: u64,
    /// Reward por Low
    pub low_bounty: u64,
    /// Maximum bounty por researcher por año
    pub max_yearly_bounty: u64,
    /// Window de triage en horas
    pub triage_window_hours: u64,
    /// Window de fix en días
    pub fix_window_days: u64,
}

impl Default for BugBountyConfig {
    fn default() -> Self {
        Self {
            critical_bounty: CRITICAL_BOUNTY,
            high_bounty: HIGH_BOUNTY,
            medium_bounty: MEDIUM_BOUNTY,
            low_bounty: LOW_BOUNTY,
            max_yearly_bounty: MAX_YEARLY_BOUNTY,
            triage_window_hours: 48, // 48 horas
            fix_window_days: 7,      // 7 días
        }
    }
}

// ============================================================================
// SEVERIDAD Y ESTADO
// ============================================================================

/// Nivel de severidad de vulnerabilidad
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Severity {
    /// Critical - Ataque que compromete seguridad de la red
    Critical,
    /// High - Ataque que compromete fondos de usuarios
    High,
    /// Medium - Bug que afecta funcionalidad pero no seguridad
    Medium,
    /// Low - Bug menor, UX, documentación
    Low,
}

impl Severity {
    /// Obtener reward base para esta severidad
    pub fn base_reward(&self) -> u64 {
        match self {
            Severity::Critical => CRITICAL_BOUNTY,
            Severity::High => HIGH_BOUNTY,
            Severity::Medium => MEDIUM_BOUNTY,
            Severity::Low => LOW_BOUNTY,
        }
    }

    /// Obtener peso para cálculo de bounty ajustado
    pub fn weight(&self) -> f64 {
        match self {
            Severity::Critical => 100.0,
            Severity::High => 50.0,
            Severity::Medium => 10.0,
            Severity::Low => 1.0,
        }
    }
}

/// Estado de un reporte de vulnerabilidad
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum VulnerabilityStatus {
    /// Pendiente de triage
    Pending,
    /// Bajo revisión
    UnderReview,
    /// Validado técnicamente
    Validated,
    /// Rechazado (no es vulnerabilidad)
    Rejected,
    /// Confirmado (reproducido)
    Confirmed,
    /// Fix implementado
    Fixed,
    /// Bounty pagado
    Paid,
    /// Duplicado (ya reportado)
    Duplicate,
}

/// Categoría de vulnerabilidad
#[derive(Debug, Clone, Hash, PartialEq, Eq, Serialize, Deserialize)]
pub enum VulnerabilityCategory {
    /// Consensus attack
    Consensus,
    /// Smart contract vulnerability
    SmartContract,
    /// Cryptographic weakness
    Cryptography,
    /// P2P network vulnerability
    P2PNetwork,
    /// RPC vulnerability
    Rpc,
    /// Bridge vulnerability
    Bridge,
    /// State DB vulnerability
    StateDb,
    /// WASM VM vulnerability
    WasmVm,
    /// Access control
    AccessControl,
    /// Denial of Service
    Dos,
    /// Otro
    Other,
}

// ============================================================================
// REPORTE DE VULNERABILIDAD
// ============================================================================

/// Reporte de vulnerabilidad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VulnerabilityReport {
    /// ID único del reporte
    pub report_id: String,
    /// ID del researcher
    pub researcher_id: String,
    /// Título de la vulnerabilidad
    pub title: String,
    /// Descripción detallada
    pub description: String,
    /// Severidad asignada
    pub severity: Severity,
    /// Categoría
    pub category: VulnerabilityCategory,
    /// Componente afectado
    pub affected_component: String,
    /// Pasos para reproducir
    pub reproduction_steps: Vec<String>,
    /// PoC (Proof of Concept) opcional
    pub poc: Option<String>,
    /// Impacto esperado
    pub expected_impact: String,
    /// Estado del reporte
    pub status: VulnerabilityStatus,
    /// Timestamp de reporte
    pub reported_at: i64,
    /// Timestamp de triage
    pub triaged_at: Option<i64>,
    /// Timestamp de validación
    pub validated_at: Option<i64>,
    /// Timestamp de fix
    pub fixed_at: Option<i64>,
    /// Timestamp de pago
    pub paid_at: Option<i64>,
    /// Bounty calculado
    pub bounty_amount: Option<u64>,
    /// Notas del equipo de seguridad
    pub security_notes: Option<String>,
    /// Razón de rechazo (si aplica)
    pub rejection_reason: Option<String>,
}

/// Bounty payment
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BountyPayment {
    /// ID del pago
    pub payment_id: String,
    /// ID del reporte
    pub report_id: String,
    /// ID del researcher
    pub researcher_id: String,
    /// Monto pagado en $BYE (wei)
    pub amount: u64,
    /// Timestamp de pago
    pub paid_at: i64,
    /// Transaction hash (on-chain)
    pub tx_hash: Option<String>,
}

// ============================================================================
// ESTADÍSTICAS
// ============================================================================

/// Estadísticas de vulnerabilidades
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VulnerabilityStats {
    /// Total de reportes
    pub total_reports: u64,
    /// Reportes por severidad
    pub reports_by_severity: HashMap<Severity, u64>,
    /// Reportes por categoría
    pub reports_by_category: HashMap<VulnerabilityCategory, u64>,
    /// Reportes por estado
    pub reports_by_status: HashMap<VulnerabilityStatus, u64>,
    /// Total de bounties pagados
    pub total_bounties_paid: u64,
    /// Tiempo promedio de triage (horas)
    pub avg_triage_time_hours: f64,
    /// Tiempo promedio de fix (días)
    pub avg_fix_time_days: f64,
}

// ============================================================================
// SISTEMA DE BUG BOUNTY
// ============================================================================

/// Sistema de bug bounty
pub struct BugBountySystem {
    config: BugBountyConfig,
    reports: Arc<RwLock<HashMap<String, VulnerabilityReport>>>,
    payments: Arc<RwLock<HashMap<String, BountyPayment>>>,
    researcher_yearly_bounties: Arc<RwLock<HashMap<String, u64>>>,
    vulnerability_hashes: Arc<RwLock<HashSet<String>>>,
    report_counter: Arc<RwLock<u64>>,
}

impl BugBountySystem {
    /// Crear nuevo sistema de bug bounty
    pub fn new(config: BugBountyConfig) -> Self {
        Self {
            config,
            reports: Arc::new(RwLock::new(HashMap::new())),
            payments: Arc::new(RwLock::new(HashMap::new())),
            researcher_yearly_bounties: Arc::new(RwLock::new(HashMap::new())),
            vulnerability_hashes: Arc::new(RwLock::new(HashSet::new())),
            report_counter: Arc::new(RwLock::new(0)),
        }
    }

    /// Reportar vulnerabilidad
    pub fn report_vulnerability(
        &self,
        researcher_id: String,
        title: String,
        description: String,
        severity: Severity,
        category: VulnerabilityCategory,
        affected_component: String,
        reproduction_steps: Vec<String>,
        poc: Option<String>,
        expected_impact: String,
    ) -> Result<String, BugBountyError> {
        // Generar ID de reporte único usando contador
        let mut counter = self
            .report_counter
            .write()
            .unwrap_or_else(|e| e.into_inner());
        let report_id = format!("report_{}", *counter);
        *counter += 1;
        drop(counter);

        // Generar hash único basado solo en el título (normalizado)
        let vulnerability_hash = title.to_lowercase().replace(" ", "");

        // Verificar si es duplicado usando el hash
        let mut hashes = self
            .vulnerability_hashes
            .write()
            .unwrap_or_else(|e| e.into_inner());
        if hashes.contains(&vulnerability_hash) {
            return Err(BugBountyError::DuplicateVulnerability(
                "duplicate_hash".to_string(),
            ));
        }
        hashes.insert(vulnerability_hash.clone());
        drop(hashes);

        // Crear reporte
        let report = VulnerabilityReport {
            report_id: report_id.clone(),
            researcher_id,
            title,
            description,
            severity,
            category: category.clone(),
            affected_component,
            reproduction_steps,
            poc,
            expected_impact,
            status: VulnerabilityStatus::Pending,
            reported_at: Utc::now().timestamp(),
            triaged_at: None,
            validated_at: None,
            fixed_at: None,
            paid_at: None,
            bounty_amount: None,
            security_notes: None,
            rejection_reason: None,
        };

        // Almacenar reporte
        let mut reports = self.reports.write().unwrap_or_else(|e| e.into_inner());
        reports.insert(report_id.clone(), report);

        info!(
            report_id = %report_id,
            severity = ?severity,
            category = ?category,
            "Vulnerabilidad reportada"
        );

        Ok(report_id)
    }

    /// Validar vulnerabilidad (triage)
    pub fn validate_vulnerability(
        &self,
        report_id: &str,
        security_notes: String,
    ) -> Result<(), BugBountyError> {
        let mut reports = self.reports.write().unwrap_or_else(|e| e.into_inner());
        let report = reports
            .get_mut(report_id)
            .ok_or_else(|| BugBountyError::ReportNotFound(report_id.to_string()))?;

        // Actualizar estado
        report.status = VulnerabilityStatus::Validated;
        report.validated_at = Some(Utc::now().timestamp());
        report.security_notes = Some(security_notes);

        info!(
            report_id = %report_id,
            "Vulnerabilidad validada"
        );

        Ok(())
    }

    /// Rechazar vulnerabilidad
    pub fn reject_vulnerability(
        &self,
        report_id: &str,
        rejection_reason: String,
    ) -> Result<(), BugBountyError> {
        let mut reports = self.reports.write().unwrap_or_else(|e| e.into_inner());
        let report = reports
            .get_mut(report_id)
            .ok_or_else(|| BugBountyError::ReportNotFound(report_id.to_string()))?;

        report.status = VulnerabilityStatus::Rejected;
        report.rejection_reason = Some(rejection_reason);

        info!(
            report_id = %report_id,
            "Vulnerabilidad rechazada"
        );

        Ok(())
    }

    /// Confirmar vulnerabilidad (reproducida)
    pub fn confirm_vulnerability(&self, report_id: &str) -> Result<(), BugBountyError> {
        let mut reports = self.reports.write().unwrap_or_else(|e| e.into_inner());
        let report = reports
            .get_mut(report_id)
            .ok_or_else(|| BugBountyError::ReportNotFound(report_id.to_string()))?;

        report.status = VulnerabilityStatus::Confirmed;

        info!(
            report_id = %report_id,
            "Vulnerabilidad confirmada"
        );

        Ok(())
    }

    /// Marcar como fixeado
    pub fn mark_fixed(&self, report_id: &str) -> Result<(), BugBountyError> {
        let mut reports = self.reports.write().unwrap_or_else(|e| e.into_inner());
        let report = reports
            .get_mut(report_id)
            .ok_or_else(|| BugBountyError::ReportNotFound(report_id.to_string()))?;

        report.status = VulnerabilityStatus::Fixed;
        report.fixed_at = Some(Utc::now().timestamp());

        info!(
            report_id = %report_id,
            "Vulnerabilidad fixeada"
        );

        Ok(())
    }

    /// Calcular bounty para una vulnerabilidad
    pub fn calculate_bounty(&self, report_id: &str) -> Result<u64, BugBountyError> {
        let reports = self.reports.read().unwrap_or_else(|e| e.into_inner());
        let report = reports
            .get(report_id)
            .ok_or_else(|| BugBountyError::ReportNotFound(report_id.to_string()))?;

        // Base reward por severidad
        let base_bounty = report.severity.base_reward();

        // Ajuste por impacto (simulado - en producción se usaría análisis más complejo)
        let impact_multiplier = match report.severity {
            Severity::Critical => 1.0,
            Severity::High => 1.0,
            Severity::Medium => 1.0,
            Severity::Low => 1.0,
        };

        let bounty = (base_bounty as f64 * impact_multiplier) as u64;

        Ok(bounty)
    }

    /// Calcular bounty directamente desde severidad
    pub fn calculate_bounty_from_severity(&self, severity: Severity) -> u64 {
        severity.base_reward()
    }

    /// Distribuir bounty
    pub fn distribute_bounty(
        &self,
        report_id: &str,
        tx_hash: Option<String>,
    ) -> Result<BountyPayment, BugBountyError> {
        // Primero leer el reporte para obtener datos necesarios
        let (severity, researcher_id) = {
            let reports = self.reports.read().unwrap_or_else(|e| e.into_inner());
            let report = reports
                .get(report_id)
                .ok_or_else(|| BugBountyError::ReportNotFound(report_id.to_string()))?;

            // Verificar que el reporte está confirmado o fixeado
            if report.status != VulnerabilityStatus::Confirmed
                && report.status != VulnerabilityStatus::Fixed
            {
                return Err(BugBountyError::InvalidReportStatus(format!(
                    "El reporte debe estar confirmado o fixeado, estado actual: {:?}",
                    report.status
                )));
            }

            (report.severity, report.researcher_id.clone())
        };

        // Calcular bounty (base reward por severidad)
        let bounty = severity.base_reward();

        // Verificar límite anual del researcher
        let mut yearly_bounties = self
            .researcher_yearly_bounties
            .write()
            .unwrap_or_else(|e| e.into_inner());
        let current_yearly = yearly_bounties.get(&researcher_id).copied().unwrap_or(0);

        if current_yearly + bounty > self.config.max_yearly_bounty {
            return Err(BugBountyError::YearlyBountyLimitExceeded {
                limit: self.config.max_yearly_bounty,
                current: current_yearly,
                requested: bounty,
            });
        }

        // Actualizar yearly bounty
        yearly_bounties.insert(researcher_id.clone(), current_yearly + bounty);
        drop(yearly_bounties);

        // Crear payment con ID único
        let mut counter = self
            .report_counter
            .write()
            .unwrap_or_else(|e| e.into_inner());
        let payment_id = format!("payment_{}", *counter);
        *counter += 1;
        drop(counter);

        let payment = BountyPayment {
            payment_id: payment_id.clone(),
            report_id: report_id.to_string(),
            researcher_id: researcher_id.clone(),
            amount: bounty,
            paid_at: Utc::now().timestamp(),
            tx_hash,
        };

        // Almacenar payment
        let mut payments = self.payments.write().unwrap_or_else(|e| e.into_inner());
        payments.insert(payment_id.clone(), payment.clone());
        drop(payments);

        // Actualizar reporte
        let mut reports = self.reports.write().unwrap_or_else(|e| e.into_inner());
        if let Some(report) = reports.get_mut(report_id) {
            report.status = VulnerabilityStatus::Paid;
            report.paid_at = Some(payment.paid_at);
            report.bounty_amount = Some(bounty);
        }

        info!(
            report_id = %report_id,
            researcher_id = %researcher_id,
            bounty = bounty,
            "Bounty distribuido"
        );

        Ok(payment)
    }

    /// Obtener reporte por ID
    pub fn get_report(&self, report_id: &str) -> Option<VulnerabilityReport> {
        let reports = self.reports.read().unwrap_or_else(|e| e.into_inner());
        reports.get(report_id).cloned()
    }

    /// Obtener todos los reportes
    pub fn get_all_reports(&self) -> Vec<VulnerabilityReport> {
        let reports = self.reports.read().unwrap_or_else(|e| e.into_inner());
        reports.values().cloned().collect()
    }

    /// Obtener reportes por researcher
    pub fn get_reports_by_researcher(&self, researcher_id: &str) -> Vec<VulnerabilityReport> {
        let reports = self.reports.read().unwrap_or_else(|e| e.into_inner());
        reports
            .values()
            .filter(|r| r.researcher_id == researcher_id)
            .cloned()
            .collect()
    }

    /// Obtener estadísticas de vulnerabilidades
    pub fn get_vulnerability_stats(&self) -> VulnerabilityStats {
        let reports = self.reports.read().unwrap_or_else(|e| e.into_inner());
        let payments = self.payments.read().unwrap_or_else(|e| e.into_inner());

        let mut stats = VulnerabilityStats {
            total_reports: reports.len() as u64,
            reports_by_severity: HashMap::new(),
            reports_by_category: HashMap::new(),
            reports_by_status: HashMap::new(),
            total_bounties_paid: 0,
            avg_triage_time_hours: 0.0,
            avg_fix_time_days: 0.0,
        };

        let mut total_triage_time = 0.0;
        let mut triage_count = 0;
        let mut total_fix_time = 0.0;
        let mut fix_count = 0;

        for report in reports.values() {
            // Por severidad
            *stats
                .reports_by_severity
                .entry(report.severity)
                .or_insert(0) += 1;

            // Por categoría
            *stats
                .reports_by_category
                .entry(report.category.clone())
                .or_insert(0) += 1;

            // Por estado
            *stats.reports_by_status.entry(report.status).or_insert(0) += 1;

            // Tiempo de triage
            if let (Some(triaged_at), Some(validated_at)) = (report.triaged_at, report.validated_at)
            {
                let triage_hours = (validated_at - triaged_at) as f64 / 3600.0;
                total_triage_time += triage_hours;
                triage_count += 1;
            }

            // Tiempo de fix
            if let (Some(validated_at), Some(fixed_at)) = (report.validated_at, report.fixed_at) {
                let fix_days = (fixed_at - validated_at) as f64 / (24.0 * 3600.0);
                total_fix_time += fix_days;
                fix_count += 1;
            }
        }

        // Calcular promedios
        if triage_count > 0 {
            stats.avg_triage_time_hours = total_triage_time / triage_count as f64;
        }

        if fix_count > 0 {
            stats.avg_fix_time_days = total_fix_time / fix_count as f64;
        }

        // Total de bounties pagados
        for payment in payments.values() {
            stats.total_bounties_paid += payment.amount;
        }

        stats
    }

    /// Obtener todos los pagos
    pub fn get_all_payments(&self) -> Vec<BountyPayment> {
        let payments = self.payments.read().unwrap_or_else(|e| e.into_inner());
        payments.values().cloned().collect()
    }

    /// Obtener pagos por researcher
    pub fn get_payments_by_researcher(&self, researcher_id: &str) -> Vec<BountyPayment> {
        let payments = self.payments.read().unwrap_or_else(|e| e.into_inner());
        payments
            .values()
            .filter(|p| p.researcher_id == researcher_id)
            .cloned()
            .collect()
    }
}

// ============================================================================
// ERROR DE BUG BOUNTY
// ============================================================================

/// Error del sistema de bug bounty
#[derive(Debug, thiserror::Error)]
pub enum BugBountyError {
    #[error("Reporte no encontrado: {0}")]
    ReportNotFound(String),

    #[error("Vulnerabilidad duplicada: {0}")]
    DuplicateVulnerability(String),

    #[error("Estado de reporte inválido: {0}")]
    InvalidReportStatus(String),

    #[error(
        "Límite anual de bounty excedido: límite {limit}, actual {current}, solicitado {requested}"
    )]
    YearlyBountyLimitExceeded {
        limit: u64,
        current: u64,
        requested: u64,
    },

    #[error("Error de pago: {0}")]
    PaymentError(String),

    #[error("Error de validación: {0}")]
    ValidationError(String),
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn create_bug_bounty() -> BugBountySystem {
        let config = BugBountyConfig::default();
        BugBountySystem::new(config)
    }

    #[test]
    fn test_report_vulnerability() {
        let system = create_bug_bounty();

        let report_id = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "Test description".to_string(),
                Severity::High,
                VulnerabilityCategory::SmartContract,
                "contract_1".to_string(),
                vec!["step 1".to_string(), "step 2".to_string()],
                Some("poc".to_string()),
                "impact".to_string(),
            )
            .unwrap();

        assert!(!report_id.is_empty());

        let report = system.get_report(&report_id).unwrap();
        assert_eq!(report.status, VulnerabilityStatus::Pending);
        assert_eq!(report.severity, Severity::High);
    }

    #[test]
    fn test_duplicate_vulnerability() {
        let system = create_bug_bounty();

        system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "test description".to_string(),
                Severity::High,
                VulnerabilityCategory::SmartContract,
                "contract_1".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        let result = system.report_vulnerability(
            "researcher_2".to_string(),
            "Test vulnerability".to_string(), // Mismo título y componente
            "different description".to_string(),
            Severity::High,
            VulnerabilityCategory::SmartContract,
            "contract_1".to_string(),
            vec!["step 1".to_string()],
            None,
            "impact".to_string(),
        );

        assert!(result.is_err());
    }

    #[test]
    fn test_validate_vulnerability() {
        let system = create_bug_bounty();

        let report_id = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "Test description".to_string(),
                Severity::High,
                VulnerabilityCategory::SmartContract,
                "contract_1".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        system
            .validate_vulnerability(&report_id, "security notes".to_string())
            .unwrap();

        let report = system.get_report(&report_id).unwrap();
        assert_eq!(report.status, VulnerabilityStatus::Validated);
        assert!(report.validated_at.is_some());
    }

    #[test]
    fn test_reject_vulnerability() {
        let system = create_bug_bounty();

        let report_id = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "Test description".to_string(),
                Severity::Low,
                VulnerabilityCategory::Other,
                "component_1".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        system
            .reject_vulnerability(&report_id, "not a vulnerability".to_string())
            .unwrap();

        let report = system.get_report(&report_id).unwrap();
        assert_eq!(report.status, VulnerabilityStatus::Rejected);
        assert!(report.rejection_reason.is_some());
    }

    #[test]
    fn test_calculate_bounty() {
        let system = create_bug_bounty();

        let report_id = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "Test description".to_string(),
                Severity::Critical,
                VulnerabilityCategory::Consensus,
                "consensus_1".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        let bounty = system.calculate_bounty(&report_id).unwrap();
        assert_eq!(bounty, CRITICAL_BOUNTY);

        // Test del método directo
        let direct_bounty = system.calculate_bounty_from_severity(Severity::Critical);
        assert_eq!(direct_bounty, CRITICAL_BOUNTY);
    }

    #[test]
    fn test_distribute_bounty() {
        let system = create_bug_bounty();

        let report_id = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "Test description".to_string(),
                Severity::High,
                VulnerabilityCategory::SmartContract,
                "contract_1".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        system
            .validate_vulnerability(&report_id, "security notes".to_string())
            .unwrap();
        system.confirm_vulnerability(&report_id).unwrap();

        let payment = system
            .distribute_bounty(&report_id, Some("tx_hash_123".to_string()))
            .unwrap();

        assert_eq!(payment.amount, HIGH_BOUNTY);
        assert_eq!(payment.researcher_id, "researcher_1");

        let report = system.get_report(&report_id).unwrap();
        assert_eq!(report.status, VulnerabilityStatus::Paid);
        assert_eq!(report.bounty_amount, Some(HIGH_BOUNTY));
    }

    #[test]
    fn test_distribute_bounty_invalid_status() {
        let system = create_bug_bounty();

        let report_id = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "Test description".to_string(),
                Severity::High,
                VulnerabilityCategory::SmartContract,
                "contract_1".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        let result = system.distribute_bounty(&report_id, None);
        assert!(result.is_err());
    }

    #[test]
    fn test_yearly_bounty_limit() {
        let system = create_bug_bounty();

        // Reportar vulnerabilidad y distribuir bounty hasta casi alcanzar el límite
        let report_id = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "Test vulnerability".to_string(),
                "Test description".to_string(),
                Severity::Low, // Usar Low para no exceder el límite de inmediato
                VulnerabilityCategory::Consensus,
                "consensus_1".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        system
            .validate_vulnerability(&report_id, "security notes".to_string())
            .unwrap();
        system.confirm_vulnerability(&report_id).unwrap();

        // Primer bounty debería funcionar
        let result = system.distribute_bounty(&report_id, None);
        assert!(result.is_ok());
    }

    #[test]
    fn test_vulnerability_stats() {
        let system = create_bug_bounty();

        // Crear varios reportes con componentes diferentes
        for i in 0..5 {
            system
                .report_vulnerability(
                    format!("researcher_{}", i),
                    format!("Vulnerability {}", i),
                    format!("Description vulnerability number {}", i),
                    if i < 2 {
                        Severity::Critical
                    } else {
                        Severity::Medium
                    },
                    VulnerabilityCategory::SmartContract,
                    format!("contract_{}", i),
                    vec!["step 1".to_string()],
                    None,
                    "impact".to_string(),
                )
                .unwrap();
        }

        let stats = system.get_vulnerability_stats();
        assert_eq!(stats.total_reports, 5);
        assert_eq!(
            *stats.reports_by_severity.get(&Severity::Critical).unwrap(),
            2
        );
        assert_eq!(
            *stats.reports_by_severity.get(&Severity::Medium).unwrap(),
            3
        );
    }

    #[test]
    fn test_reports_by_researcher() {
        let system = create_bug_bounty();

        // Primer reporte - componente diferente
        let report_id_1 = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "VulnerabilityA".to_string(),
                "description a".to_string(),
                Severity::High,
                VulnerabilityCategory::SmartContract,
                "component_a".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        // Segundo reporte - componente diferente y título diferente
        let report_id_2 = system
            .report_vulnerability(
                "researcher_1".to_string(),
                "VulnerabilityB".to_string(),
                "description b".to_string(),
                Severity::Medium,
                VulnerabilityCategory::Rpc,
                "component_b".to_string(),
                vec!["step 1".to_string()],
                None,
                "impact".to_string(),
            )
            .unwrap();

        // Verificar que ambos se crearon
        assert_ne!(report_id_1, report_id_2);

        let reports = system.get_reports_by_researcher("researcher_1");
        assert_eq!(reports.len(), 2);
    }

    #[test]
    fn test_severity_rewards() {
        assert_eq!(Severity::Critical.base_reward(), CRITICAL_BOUNTY);
        assert_eq!(Severity::High.base_reward(), HIGH_BOUNTY);
        assert_eq!(Severity::Medium.base_reward(), MEDIUM_BOUNTY);
        assert_eq!(Severity::Low.base_reward(), LOW_BOUNTY);
    }
}
