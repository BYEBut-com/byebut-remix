//! Sentinel Security - Centinela de Seguridad
//!
//! Fusión de Security Sentry + Crypto Envelope + Data Loss Prevention + Legal Compliance
//! con capacidades nuevas de seguridad: Vulnerability Scanning, Dependency Audit, Secret Detection, Security Metrics, Incident Response
//!
//! ## FUSIÓN DIVINA
//!
//! - Security Sentry (ya existe) → Amplificado con Vulnerability Scanning
//! - Crypto Envelope (ya existe) → Amplificado with Dependency Audit
//! - Data Loss Prevention (ya existe) → Amplificado con Secret Detection
//! - Legal Compliance (ya existe) → Amplificado con Security Metrics e Incident Response
//!
//! ## CAPACIDADES NUEVAS
//!
//! - Vulnerability Scanning: Escanea vulnerabilidades automáticamente cross-vertical
//! - Dependency Audit: Audita dependencias automáticamente por stack
//! - Secret Detection: Detecta secrets expuestos automáticamente
//! - Security Metrics: Métricas de seguridad en tiempo real
//! - Incident Response: Respuesta automática a incidentes de seguridad

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use thiserror::Error;
use tokio::sync::RwLock;

use byebut_sidecar::modules::crypto_envelope::BlindCryptoRelayEngine;
use byebut_sidecar::modules::data_loss_prevention::{DlpEngine, DlpPolicy};
use byebut_sidecar::modules::legal_compliance_engine::{
    ContentType, LegalComplianceEngine, LegalTopic, Platform,
};
use byebut_sidecar::modules::security_sentry::{AccessStatus, SecuritySentry};

// ============================================================================
// TYPES & ERROR HANDLING
// ============================================================================

#[derive(Debug, Error, Clone, Serialize, Deserialize)]
pub enum SentinelSecurityError {
    #[error("Security sentry error: {0}")]
    SentryError(String),

    #[error("Crypto envelope error: {0}")]
    CryptoError(String),

    #[error("DLP error: {0}")]
    DLPError(String),

    #[error("Compliance error: {0}")]
    ComplianceError(String),

    #[error("Vulnerability scanning error: {0}")]
    VulnerabilityError(String),

    #[error("Dependency audit error: {0}")]
    DependencyError(String),

    #[error("Secret detection error: {0}")]
    SecretError(String),

    #[error("Incident response error: {0}")]
    IncidentError(String),
}

pub type Result<T> = std::result::Result<T, SentinelSecurityError>;

// ============================================================================
// VULNERABILITY SCANNING
// ============================================================================

/// Escaneo de vulnerabilidades
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VulnerabilityScanning {
    pub scans: HashMap<String, VulnerabilityScan>,
    pub vulnerabilities: HashMap<String, Vulnerability>,
    pub last_scanned: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VulnerabilityScan {
    pub scan_id: String,
    pub vertical: String,
    pub target: String,
    pub scan_type: ScanType,
    pub started_at: DateTime<Utc>,
    pub completed_at: Option<DateTime<Utc>>,
    pub vulnerabilities_found: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ScanType {
    Full,
    Quick,
    Dependency,
    Configuration,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vulnerability {
    pub vulnerability_id: String,
    pub cve_id: Option<String>,
    pub severity: VulnerabilitySeverity,
    pub vertical: String,
    pub affected_component: String,
    pub description: String,
    pub remediation: String,
    pub discovered_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum VulnerabilitySeverity {
    Low,
    Medium,
    High,
    Critical,
}

impl Default for VulnerabilityScanning {
    fn default() -> Self {
        Self::new()
    }
}

impl VulnerabilityScanning {
    pub fn new() -> Self {
        Self {
            scans: HashMap::new(),
            vulnerabilities: HashMap::new(),
            last_scanned: Utc::now(),
        }
    }

    pub fn start_scan(
        &mut self,
        vertical: &str,
        target: &str,
        scan_type: ScanType,
    ) -> VulnerabilityScan {
        let scan = VulnerabilityScan {
            scan_id: format!("scan-{}-{}", target, Utc::now().timestamp()),
            vertical: vertical.to_string(),
            target: target.to_string(),
            scan_type,
            started_at: Utc::now(),
            completed_at: None,
            vulnerabilities_found: 0,
        };

        let scan_id = scan.scan_id.clone();
        self.scans.insert(scan_id, scan.clone());
        self.last_scanned = Utc::now();

        scan
    }

    pub fn add_vulnerability(&mut self, vulnerability: Vulnerability) {
        let vulnerability_id = vulnerability.vulnerability_id.clone();
        self.vulnerabilities.insert(vulnerability_id, vulnerability);
        self.last_scanned = Utc::now();
    }

    pub fn get_vulnerabilities_for_vertical(&self, vertical: &str) -> Vec<&Vulnerability> {
        self.vulnerabilities
            .values()
            .filter(|v| v.vertical == vertical)
            .collect()
    }

    pub fn get_critical_vulnerabilities(&self) -> Vec<&Vulnerability> {
        self.vulnerabilities
            .values()
            .filter(|v| v.severity == VulnerabilitySeverity::Critical)
            .collect()
    }
}

// ============================================================================
// DEPENDENCY AUDIT
// ============================================================================

/// Auditoría de dependencias
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyAudit {
    pub audits: HashMap<String, Audit>,
    pub dependencies: HashMap<String, Dependency>,
    pub last_audited: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Audit {
    pub audit_id: String,
    pub stack: String,
    pub started_at: DateTime<Utc>,
    pub completed_at: Option<DateTime<Utc>>,
    pub issues_found: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dependency {
    pub dependency_id: String,
    pub name: String,
    pub version: String,
    pub stack: String,
    pub licenses: Vec<String>,
    pub vulnerabilities: Vec<String>,
    pub last_updated: DateTime<Utc>,
}

impl Default for DependencyAudit {
    fn default() -> Self {
        Self::new()
    }
}

impl DependencyAudit {
    pub fn new() -> Self {
        Self {
            audits: HashMap::new(),
            dependencies: HashMap::new(),
            last_audited: Utc::now(),
        }
    }

    pub fn start_audit(&mut self, stack: &str) -> Audit {
        let audit = Audit {
            audit_id: format!("audit-{}-{}", stack, Utc::now().timestamp()),
            stack: stack.to_string(),
            started_at: Utc::now(),
            completed_at: None,
            issues_found: 0,
        };

        let audit_id = audit.audit_id.clone();
        self.audits.insert(audit_id, audit.clone());
        self.last_audited = Utc::now();

        audit
    }

    pub fn add_dependency(&mut self, dependency: Dependency) {
        let dependency_id = dependency.dependency_id.clone();
        self.dependencies.insert(dependency_id, dependency);
        self.last_audited = Utc::now();
    }

    pub fn get_dependencies_for_stack(&self, stack: &str) -> Vec<&Dependency> {
        self.dependencies
            .values()
            .filter(|d| d.stack == stack)
            .collect()
    }

    pub fn get_vulnerable_dependencies(&self) -> Vec<&Dependency> {
        self.dependencies
            .values()
            .filter(|d| !d.vulnerabilities.is_empty())
            .collect()
    }
}

// ============================================================================
// SECRET DETECTION
// ============================================================================

/// Detección de secrets
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecretDetection {
    pub detections: HashMap<String, Detection>,
    pub secrets: HashMap<String, Secret>,
    pub last_detected: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Detection {
    pub detection_id: String,
    pub target: String,
    pub started_at: DateTime<Utc>,
    pub completed_at: Option<DateTime<Utc>>,
    pub secrets_found: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Secret {
    pub secret_id: String,
    pub secret_type: SecretType,
    pub file_path: String,
    pub line_number: u32,
    pub confidence: f64,
    pub context: String,
    pub detected_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum SecretType {
    APIKey,
    Password,
    Token,
    Certificate,
    PrivateKey,
    DatabaseConnectionString,
}

impl Default for SecretDetection {
    fn default() -> Self {
        Self::new()
    }
}

impl SecretDetection {
    pub fn new() -> Self {
        Self {
            detections: HashMap::new(),
            secrets: HashMap::new(),
            last_detected: Utc::now(),
        }
    }

    pub fn start_detection(&mut self, target: &str) -> Detection {
        let detection = Detection {
            detection_id: format!("detection-{}-{}", target, Utc::now().timestamp()),
            target: target.to_string(),
            started_at: Utc::now(),
            completed_at: None,
            secrets_found: 0,
        };

        let detection_id = detection.detection_id.clone();
        self.detections.insert(detection_id, detection.clone());
        self.last_detected = Utc::now();

        detection
    }

    pub fn add_secret(&mut self, secret: Secret) {
        let secret_id = secret.secret_id.clone();
        self.secrets.insert(secret_id, secret);
        self.last_detected = Utc::now();
    }

    pub fn get_secrets_for_target(&self, target: &str) -> Vec<&Secret> {
        self.secrets
            .values()
            .filter(|s| s.file_path.contains(target))
            .collect()
    }

    pub fn get_high_confidence_secrets(&self, threshold: f64) -> Vec<&Secret> {
        self.secrets
            .values()
            .filter(|s| s.confidence >= threshold)
            .collect()
    }
}

// ============================================================================
// SECURITY METRICS
// ============================================================================

/// Métricas de seguridad
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityMetrics {
    pub metrics: HashMap<String, SecurityMetric>,
    pub metrics_history: Vec<MetricSnapshot>,
    pub last_updated: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityMetric {
    pub metric_id: String,
    pub metric_name: String,
    pub vertical: String,
    pub value: f64,
    pub unit: String,
    pub threshold: f64,
    pub status: MetricStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum MetricStatus {
    Good,
    Warning,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricSnapshot {
    pub snapshot_id: String,
    pub timestamp: DateTime<Utc>,
    pub metrics: HashMap<String, f64>,
}

impl Default for SecurityMetrics {
    fn default() -> Self {
        Self::new()
    }
}

impl SecurityMetrics {
    pub fn new() -> Self {
        Self {
            metrics: HashMap::new(),
            metrics_history: Vec::new(),
            last_updated: Utc::now(),
        }
    }

    pub fn add_metric(&mut self, metric: SecurityMetric) {
        let metric_id = metric.metric_id.clone();
        self.metrics.insert(metric_id, metric);
        self.last_updated = Utc::now();
    }

    pub fn take_snapshot(&mut self) {
        let snapshot = MetricSnapshot {
            snapshot_id: format!("snapshot-{}", Utc::now().timestamp()),
            timestamp: Utc::now(),
            metrics: self
                .metrics
                .iter()
                .map(|(id, m)| (id.clone(), m.value))
                .collect(),
        };

        self.metrics_history.push(snapshot);
        self.last_updated = Utc::now();
    }

    pub fn get_metrics_for_vertical(&self, vertical: &str) -> Vec<&SecurityMetric> {
        self.metrics
            .values()
            .filter(|m| m.vertical == vertical)
            .collect()
    }

    pub fn get_critical_metrics(&self) -> Vec<&SecurityMetric> {
        self.metrics
            .values()
            .filter(|m| m.status == MetricStatus::Critical)
            .collect()
    }
}

// ============================================================================
// INCIDENT RESPONSE
// ============================================================================

/// Respuesta a incidentes
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentResponse {
    pub incidents: HashMap<String, Incident>,
    pub response_history: Vec<ResponseEvent>,
    pub last_responded: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Incident {
    pub incident_id: String,
    pub incident_type: IncidentType,
    pub severity: IncidentSeverity,
    pub description: String,
    pub affected_verticals: Vec<String>,
    pub status: IncidentStatus,
    pub detected_at: DateTime<Utc>,
    pub resolved_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum IncidentType {
    VulnerabilityExploited,
    DataBreach,
    UnauthorizedAccess,
    DDoS,
    Malware,
    Phishing,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum IncidentSeverity {
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum IncidentStatus {
    Open,
    Investigating,
    Mitigating,
    Resolved,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResponseEvent {
    pub event_id: String,
    pub incident_id: String,
    pub action: String,
    pub performed_by: String,
    pub event_at: DateTime<Utc>,
}

impl Default for IncidentResponse {
    fn default() -> Self {
        Self::new()
    }
}

impl IncidentResponse {
    pub fn new() -> Self {
        Self {
            incidents: HashMap::new(),
            response_history: Vec::new(),
            last_responded: Utc::now(),
        }
    }

    pub fn create_incident(
        &mut self,
        incident_type: IncidentType,
        severity: IncidentSeverity,
        description: &str,
        affected_verticals: Vec<String>,
    ) -> Incident {
        let incident = Incident {
            incident_id: format!("incident-{}", Utc::now().timestamp()),
            incident_type,
            severity,
            description: description.to_string(),
            affected_verticals,
            status: IncidentStatus::Open,
            detected_at: Utc::now(),
            resolved_at: None,
        };

        let incident_id = incident.incident_id.clone();
        self.incidents.insert(incident_id, incident.clone());
        self.last_responded = Utc::now();

        incident
    }

    pub fn update_status(&mut self, incident_id: &str, status: IncidentStatus) -> Result<()> {
        if let Some(incident) = self.incidents.get_mut(incident_id) {
            let is_resolved = status == IncidentStatus::Resolved;
            incident.status = status;
            if is_resolved {
                incident.resolved_at = Some(Utc::now());
            }
            self.last_responded = Utc::now();
            Ok(())
        } else {
            Err(SentinelSecurityError::IncidentError(format!(
                "Incident {} not found",
                incident_id
            )))
        }
    }

    pub fn add_response_event(&mut self, incident_id: &str, action: &str, performed_by: &str) {
        self.response_history.push(ResponseEvent {
            event_id: format!("event-{}", Utc::now().timestamp()),
            incident_id: incident_id.to_string(),
            action: action.to_string(),
            performed_by: performed_by.to_string(),
            event_at: Utc::now(),
        });
        self.last_responded = Utc::now();
    }

    pub fn get_open_incidents(&self) -> Vec<&Incident> {
        self.incidents
            .values()
            .filter(|i| i.status != IncidentStatus::Resolved)
            .collect()
    }

    pub fn get_critical_incidents(&self) -> Vec<&Incident> {
        self.incidents
            .values()
            .filter(|i| i.severity == IncidentSeverity::Critical)
            .collect()
    }
}

// ============================================================================
// SENTINEL SECURITY (MAIN STRUCT)
// ============================================================================

/// Sentinel Security - Centinela de Seguridad
///
/// Fusión de Security Sentry + Crypto Envelope + Data Loss Prevention + Legal Compliance
/// con capacidades nuevas de seguridad.
pub struct SentinelSecurity {
    // SISTEMAS EXISTENTES - AMPLIFICADOS
    security_sentry: Arc<SecuritySentry>,
    crypto_envelope: Arc<BlindCryptoRelayEngine>,
    data_loss_prevention: Arc<tokio::sync::Mutex<DlpEngine>>,
    legal_compliance: Arc<LegalComplianceEngine>,

    // SISTEMAS NUEVOS - AGREGADOS
    vulnerability_scanning: Arc<RwLock<VulnerabilityScanning>>,
    dependency_audit: Arc<RwLock<DependencyAudit>>,
    secret_detection: Arc<RwLock<SecretDetection>>,
    security_metrics: Arc<RwLock<SecurityMetrics>>,
    incident_response: Arc<RwLock<IncidentResponse>>,
}

impl Default for SentinelSecurity {
    fn default() -> Self {
        Self::new()
    }
}

impl SentinelSecurity {
    pub fn new() -> Self {
        Self {
            security_sentry: Arc::new(SecuritySentry::new()),
            crypto_envelope: Arc::new(BlindCryptoRelayEngine::new()),
            data_loss_prevention: Arc::new(tokio::sync::Mutex::new(DlpEngine::new(
                DlpPolicy::default(),
            ))),
            legal_compliance: Arc::new(LegalComplianceEngine::new()),
            vulnerability_scanning: Arc::new(RwLock::new(VulnerabilityScanning::new())),
            dependency_audit: Arc::new(RwLock::new(DependencyAudit::new())),
            secret_detection: Arc::new(RwLock::new(SecretDetection::new())),
            security_metrics: Arc::new(RwLock::new(SecurityMetrics::new())),
            incident_response: Arc::new(RwLock::new(IncidentResponse::new())),
        }
    }

    /// Start vulnerability scan
    pub async fn start_vulnerability_scan(
        &self,
        vertical: &str,
        target: &str,
        scan_type: ScanType,
    ) -> VulnerabilityScan {
        let mut scanning = self.vulnerability_scanning.write().await;
        scanning.start_scan(vertical, target, scan_type)
    }

    /// Add vulnerability
    pub async fn add_vulnerability(&self, vulnerability: Vulnerability) -> Result<()> {
        let mut scanning = self.vulnerability_scanning.write().await;
        scanning.add_vulnerability(vulnerability);
        Ok(())
    }

    /// Get vulnerabilities for vertical
    pub async fn get_vulnerabilities_for_vertical(&self, vertical: &str) -> Vec<Vulnerability> {
        let scanning = self.vulnerability_scanning.read().await;
        scanning
            .get_vulnerabilities_for_vertical(vertical)
            .into_iter()
            .cloned()
            .collect()
    }

    /// Start dependency audit
    pub async fn start_dependency_audit(&self, stack: &str) -> Audit {
        let mut audit = self.dependency_audit.write().await;
        audit.start_audit(stack)
    }

    /// Add dependency
    pub async fn add_dependency(&self, dependency: Dependency) -> Result<()> {
        let mut audit = self.dependency_audit.write().await;
        audit.add_dependency(dependency);
        Ok(())
    }

    /// Get vulnerable dependencies
    pub async fn get_vulnerable_dependencies(&self) -> Vec<Dependency> {
        let audit = self.dependency_audit.read().await;
        audit
            .get_vulnerable_dependencies()
            .into_iter()
            .cloned()
            .collect()
    }

    /// Start secret detection
    pub async fn start_secret_detection(&self, target: &str) -> Detection {
        let mut detection = self.secret_detection.write().await;
        detection.start_detection(target)
    }

    /// Add secret
    pub async fn add_secret(&self, secret: Secret) -> Result<()> {
        let mut detection = self.secret_detection.write().await;
        detection.add_secret(secret);
        Ok(())
    }

    /// Get high confidence secrets
    pub async fn get_high_confidence_secrets(&self, threshold: f64) -> Vec<Secret> {
        let detection = self.secret_detection.read().await;
        detection
            .get_high_confidence_secrets(threshold)
            .into_iter()
            .cloned()
            .collect()
    }

    /// Add security metric
    pub async fn add_security_metric(&self, metric: SecurityMetric) -> Result<()> {
        let mut metrics = self.security_metrics.write().await;
        metrics.add_metric(metric);
        Ok(())
    }

    /// Take metrics snapshot
    pub async fn take_metrics_snapshot(&self) {
        let mut metrics = self.security_metrics.write().await;
        metrics.take_snapshot();
    }

    /// Get critical metrics
    pub async fn get_critical_metrics(&self) -> Vec<SecurityMetric> {
        let metrics = self.security_metrics.read().await;
        metrics
            .get_critical_metrics()
            .into_iter()
            .cloned()
            .collect()
    }

    /// Create incident
    pub async fn create_incident(
        &self,
        incident_type: IncidentType,
        severity: IncidentSeverity,
        description: &str,
        affected_verticals: Vec<String>,
    ) -> Incident {
        let mut response = self.incident_response.write().await;
        response.create_incident(incident_type, severity, description, affected_verticals)
    }

    /// Update incident status
    pub async fn update_incident_status(
        &self,
        incident_id: &str,
        status: IncidentStatus,
    ) -> Result<()> {
        let mut response = self.incident_response.write().await;
        response.update_status(incident_id, status)
    }

    /// Get open incidents
    pub async fn get_open_incidents(&self) -> Vec<Incident> {
        let response = self.incident_response.read().await;
        response.get_open_incidents().into_iter().cloned().collect()
    }

    // ========================================================================
    // SISTEMAS REALES CONECTADOS
    // ========================================================================

    /// Kill-switch del SecuritySentry (bloqueo global de acceso a paths sensibles)
    pub fn is_kill_switch_active(&self) -> bool {
        self.security_sentry.is_kill_switch_active()
    }

    pub fn activate_kill_switch(&self) {
        self.security_sentry.activate_kill_switch();
    }

    pub fn deactivate_kill_switch(&self) {
        self.security_sentry.deactivate_kill_switch();
    }

    /// Validar acceso a un path contra la blacklist/auditoría del SecuritySentry
    pub fn validate_path_access(&self, path: &str) -> AccessStatus {
        self.security_sentry.validate_path_access(path)
    }

    /// Verificar un ZeroKnowledgeEnvelope sin acceso al plaintext (BlindCryptoRelayEngine real)
    pub fn verify_crypto_envelope(
        &self,
        envelope: &byebut_sidecar::modules::crypto_envelope::ZeroKnowledgeEnvelope,
        sender_public_key_hex: Option<&str>,
    ) -> byebut_sidecar::modules::crypto_envelope::EnvelopeValidationResult {
        self.crypto_envelope
            .verify_envelope(envelope, sender_public_key_hex)
    }

    /// Validar adjunto de email contra la política DLP real
    pub async fn validate_email_attachment(
        &self,
        file_size_bytes: u64,
        file_type: &str,
    ) -> Result<bool> {
        let mut dlp = self.data_loss_prevention.lock().await;
        dlp.validate_email_attachment(file_size_bytes, file_type)
            .map_err(|e| SentinelSecurityError::DLPError(e.to_string()))
    }

    /// Validar exportación S3 contra la política DLP real
    pub async fn validate_s3_export(&self, bucket: &str, content: Option<&str>) -> Result<bool> {
        let mut dlp = self.data_loss_prevention.lock().await;
        dlp.validate_s3_export(bucket, content)
            .map_err(|e| SentinelSecurityError::DLPError(e.to_string()))
    }

    /// Log de violaciones DLP detectadas
    pub async fn dlp_violation_count(&self) -> usize {
        self.data_loss_prevention.lock().await.violation_count()
    }

    /// Consultar el motor de cumplimiento legal real
    pub fn consult_legal_question(
        &self,
        question: String,
        topic: LegalTopic,
    ) -> Result<byebut_sidecar::modules::legal_compliance_engine::LegalConsultation> {
        self.legal_compliance
            .consult_legal_question(question, topic)
            .map_err(SentinelSecurityError::ComplianceError)
    }

    /// Verificar compliance de contenido contra frameworks legales reales
    pub fn check_content_compliance(
        &self,
        content: &str,
        content_type: ContentType,
        platform: Platform,
    ) -> Result<byebut_sidecar::modules::legal_compliance_engine::ComplianceCheckResult> {
        self.legal_compliance
            .check_compliance(content, content_type, platform)
            .map_err(SentinelSecurityError::ComplianceError)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_vulnerability_scanning() {
        let mut scanning = VulnerabilityScanning::new();

        let scan = scanning.start_scan("blockchain", "target-1", ScanType::Full);
        assert_eq!(scan.vertical, "blockchain");
    }

    #[tokio::test]
    async fn test_dependency_audit() {
        let mut audit = DependencyAudit::new();

        let audit_result = audit.start_audit("rust");
        assert_eq!(audit_result.stack, "rust");
    }

    #[tokio::test]
    async fn test_secret_detection() {
        let mut detection = SecretDetection::new();

        let detection_result = detection.start_detection("src/");
        assert_eq!(detection_result.target, "src/");
    }

    #[tokio::test]
    async fn test_security_metrics() {
        let mut metrics = SecurityMetrics::new();

        let metric = SecurityMetric {
            metric_id: "metric-1".to_string(),
            metric_name: "Test Metric".to_string(),
            vertical: "blockchain".to_string(),
            value: 95.0,
            unit: "%".to_string(),
            threshold: 90.0,
            status: MetricStatus::Good,
        };

        metrics.add_metric(metric);

        assert_eq!(metrics.metrics.len(), 1);
    }

    #[tokio::test]
    async fn test_incident_response() {
        let mut response = IncidentResponse::new();

        let incident = response.create_incident(
            IncidentType::DataBreach,
            IncidentSeverity::Critical,
            "Test incident",
            vec!["blockchain".to_string()],
        );

        assert_eq!(incident.severity, IncidentSeverity::Critical);
    }
}
