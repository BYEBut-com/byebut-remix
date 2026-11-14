//! Strategic Risk Orchestrator - Gestión de Riesgos Estratégicos para Proyectos Deep Tech
//!
//! Este módulo gestiona proyectos de alta complejidad con:
//! - Barrera de entrada extrema (4+ años)
//! - Presupuesto limitado ($2.7M)
//! - Dependencia de expertos raros (6 key experts)
//! - Necesidad de monitoreo en tiempo real
//!
//! Integraciones:
//! - Anticipation Engine (detección de amenazas competitivas)
//! - Unified Prediction Engine (proyecciones financieras y timeline)
//! - Meta Orchestrator (coordinación de respuestas)
//!
//! ## Pilares de Riesgo
//!
//! 1. Gestión de Talento (Key-man risk)
//!    - Vesting de acciones
//!    - Delegación de conocimiento
//!    - Monitoreo de riesgo de dependencia
//!
//! 2. Financiamiento y Runway
//!    - Burn rate tracking
//!    - Milestone-based funding
//!    - Proyecciones de runway
//!
//! 3. Validación de Mercado
//!    - MVPs técnicos intermedios
//!    - Tracción temprana
//!    - Competitor intelligence

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use tracing::{error, info, warn};
use uuid::Uuid;

use super::anticipation::{AnticipationEngine, RiskCategory, RiskSeverity, RiskSignal};

// ============================================================================
// CORE TYPES
// ============================================================================

/// Estado del proyecto
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ProjectPhase {
    Year1Foundations,       // Cimientos y reclutamiento
    Year2Prototyping,       // Prototipado y patentes
    Year3Integration,       // Integración sistémica
    Year4Commercialization, // Go-to-market
    Completed,
    Failed,
}

/// Severidad de riesgo estratégico
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub enum StrategicRiskSeverity {
    Critical, // Proyecto en riesgo inmediato de muerte
    High,     // Requiere acción urgente (días/semanas)
    Medium,   // Requiere planificación (meses)
    Low,      // Monitoreo normal
}

/// Categoría de riesgo estratégico
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum StrategicRiskCategory {
    // Talent Risk
    KeyManDependency, // Dependencia de experto crítico
    KnowledgeGap,     // Brecha de conocimiento no documentado
    ExpertRetention,  // Riesgo de salida de experto

    // Financial Risk
    RunwayExhaustion, // Agotamiento de runway
    MilestoneMiss,    // Falla de milestone técnico
    BurnRateIncrease, // Aumento inesperado de burn rate
    FundingGap,       // Brecha de financiamiento

    // Market Risk
    MarketShift,            // Cambio en mercado antes de lanzamiento
    CompetitorThreat,       // Amenaza competitiva nueva
    TechnologyObsolescence, // Obsolescencia tecnológica
    RegulatoryChange,       // Cambio regulatorio

    // Execution Risk
    TechnicalBlocker,   // Bloqueador técnico no anticipado
    PartnershipFailure, // Falla de partnership
    SupplyChain,        // Problema en supply chain
}

impl std::fmt::Display for StrategicRiskCategory {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            StrategicRiskCategory::KeyManDependency => write!(f, "Key Man Dependency"),
            StrategicRiskCategory::KnowledgeGap => write!(f, "Knowledge Gap"),
            StrategicRiskCategory::ExpertRetention => write!(f, "Expert Retention"),
            StrategicRiskCategory::RunwayExhaustion => write!(f, "Runway Exhaustion"),
            StrategicRiskCategory::MilestoneMiss => write!(f, "Milestone Miss"),
            StrategicRiskCategory::BurnRateIncrease => write!(f, "Burn Rate Increase"),
            StrategicRiskCategory::FundingGap => write!(f, "Funding Gap"),
            StrategicRiskCategory::MarketShift => write!(f, "Market Shift"),
            StrategicRiskCategory::CompetitorThreat => write!(f, "Competitor Threat"),
            StrategicRiskCategory::TechnologyObsolescence => write!(f, "Technology Obsolescence"),
            StrategicRiskCategory::RegulatoryChange => write!(f, "Regulatory Change"),
            StrategicRiskCategory::TechnicalBlocker => write!(f, "Technical Blocker"),
            StrategicRiskCategory::PartnershipFailure => write!(f, "Partnership Failure"),
            StrategicRiskCategory::SupplyChain => write!(f, "Supply Chain"),
        }
    }
}

/// Señal de riesgo estratégico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategicRiskSignal {
    pub id: Uuid,
    pub category: StrategicRiskCategory,
    pub severity: StrategicRiskSeverity,
    pub description: String,
    pub impact_assessment: String,
    pub mitigation_strategy: String,
    pub confidence: f64, // 0.0 to 1.0
    pub detected_at: DateTime<Utc>,
    pub source: String, // "anticipation", "prediction", "manual", "monitoring"
    pub related_milestone: Option<String>,
}

// ============================================================================
// EXPERT TRACKING (Key-Man Risk)
// ============================================================================

/// Estado de vesting de un experto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VestingSchedule {
    pub total_equity_pct: f64,
    pub cliff_date: DateTime<Utc>,
    pub vesting_months: u32,
    pub monthly_vest_pct: f64,
    pub vested_so_far_pct: f64,
    pub start_date: DateTime<Utc>,
}

/// Nivel de delegación de conocimiento
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum KnowledgeDelegationLevel {
    None,      // Todo el conocimiento está en el experto
    Partial,   // Alguna documentación, pero cuello de botella
    Delegated, // Conocimiento transferido a senior engineers
    Validated, // Transferencia validada y verificada
}

/// Perfil de experto raro
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RareExpert {
    pub id: Uuid,
    pub name: String,
    pub specialization: String, // "semiconductor", "biotech", "aerospace", etc
    pub role: String,
    pub vesting_schedule: VestingSchedule,
    pub knowledge_delegation: KnowledgeDelegationLevel,
    pub key_dependency_areas: Vec<String>, // Áreas críticas donde depende de este experto
    pub risk_level: StrategicRiskSeverity,
    pub last_risk_assessment: DateTime<Utc>,
    pub performance_metrics: ExpertPerformanceMetrics,
}

/// Métricas de desempeño de experto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpertPerformanceMetrics {
    pub projects_delivered: u32,
    pub patents_filed: u32,
    pub knowledge_docs_created: u32,
    pub mentees_count: u32,
    pub last_activity: DateTime<Utc>,
}

/// Alerta de riesgo de experto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExpertRiskAlert {
    pub expert_id: Uuid,
    pub alert_type: ExpertRiskType,
    pub severity: StrategicRiskSeverity,
    pub description: String,
    pub recommended_action: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ExpertRiskType {
    HighDependency,     // Demasiada dependencia de este experto
    LowDelegation,      // Baja delegación de conocimiento
    VestingRisk,        // Riesgo de pérdida por vesting
    PerformanceDecline, // Decline en desempeño
    ResignationRisk,    // Riesgo de renuncia
}

// ============================================================================
// FINANCIAL TRACKING
// ============================================================================

/// Milestone de financiamiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FundingMilestone {
    pub id: String,
    pub name: String,
    pub phase: ProjectPhase,
    pub target_date: DateTime<Utc>,
    pub funding_amount_usd: f64,
    pub success_criteria: Vec<String>,
    pub status: MilestoneStatus,
    pub actual_completion_date: Option<DateTime<Utc>>,
    pub risk_signals: Vec<Uuid>, // IDs de StrategicRiskSignal
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum MilestoneStatus {
    Pending,
    InProgress,
    Completed,
    AtRisk,
    Missed,
}

/// Estado financiero del proyecto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FinancialState {
    pub total_budget_usd: f64,
    pub remaining_budget_usd: f64,
    pub monthly_burn_rate_usd: f64,
    pub runway_months: f64,
    pub monthly_variances: Vec<MonthlyVariance>,
    pub funding_milestones: Vec<FundingMilestone>,
    pub last_updated: DateTime<Utc>,
}

/// Variación mensual de burn rate
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthlyVariance {
    pub month: DateTime<Utc>,
    pub projected_burn_usd: f64,
    pub actual_burn_usd: f64,
    pub variance_pct: f64,
    pub reasons: Vec<String>,
}

/// Proyección de runway
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunwayProjection {
    pub current_date: DateTime<Utc>,
    pub runway_months: f64,
    pub runway_exhaustion_date: DateTime<Utc>,
    pub confidence: f64,
    pub assumptions: Vec<String>,
    pub risk_factors: Vec<String>,
}

// ============================================================================
// MARKET INTELLIGENCE
// ============================================================================

/// Señal de mercado/competencia
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketSignal {
    pub id: Uuid,
    pub signal_type: MarketSignalType,
    pub severity: StrategicRiskSeverity,
    pub description: String,
    pub source: String, // "web_scraping", "news", "patent_db", "social", "manual"
    pub detected_at: DateTime<Utc>,
    pub impact_assessment: String,
    pub recommended_response: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum MarketSignalType {
    NewCompetitor,           // Nuevo competidor detectado
    CompetitorFunding,       // Competitor levantó capital
    CompetitorLaunch,        // Competitor lanzó producto
    PatentFiling,            // Patent filing relevante
    RegulatoryChange,        // Cambio regulatorio
    TechnologyBreakthrough,  // Breakthrough tecnológico
    MarketDemandShift,       // Cambio en demanda de mercado
    PartnershipAnnouncement, // Partnership competitor
}

/// Subproducto/MVP técnico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechnicalMVP {
    pub id: Uuid,
    pub name: String,
    pub phase: ProjectPhase,
    pub target_completion: DateTime<Utc>,
    pub value_proposition: String,
    pub monetization_potential: f64, // USD potential revenue
    pub market_validation: bool,
    pub customer_beta_count: u32,
    pub status: MVPStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum MVPStatus {
    Planning,
    Development,
    BetaTesting,
    Launched,
    Failed,
}

// ============================================================================
// STRATEGIC RISK ORCHESTRATOR
// ============================================================================

/// Contexto del proyecto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectContext {
    pub project_id: Uuid,
    pub project_name: String,
    pub industry: String, // "biotech", "semiconductor", "aerospace", "deep_tech"
    pub total_budget_usd: f64,
    pub total_duration_months: u32,
    pub start_date: DateTime<Utc>,
    pub current_phase: ProjectPhase,
    pub rare_experts_count: u32,
}

/// Configuración del Strategic Risk Orchestrator
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategicRiskConfig {
    pub key_man_risk_threshold: f64, // 0.0-1.0, umbral de alerta
    pub runway_warning_months: f64,  // Meses antes de exhaustión para alerta
    pub market_scan_interval_hours: u32,
    pub knowledge_delegation_target: KnowledgeDelegationLevel,
    pub enable_real_time_monitoring: bool,
}

/// Strategic Risk Orchestrator
pub struct StrategicRiskOrchestrator {
    project_context: Arc<RwLock<ProjectContext>>,
    experts: Arc<RwLock<HashMap<Uuid, RareExpert>>>,
    financial_state: Arc<RwLock<FinancialState>>,
    market_signals: Arc<RwLock<Vec<MarketSignal>>>,
    risk_signals: Arc<RwLock<Vec<StrategicRiskSignal>>>,
    technical_mvps: Arc<RwLock<Vec<TechnicalMVP>>>,

    anticipation_engine: Arc<AnticipationEngine>,

    config: StrategicRiskConfig,
}

impl StrategicRiskOrchestrator {
    pub fn new(project_context: ProjectContext, config: StrategicRiskConfig) -> Self {
        let total_budget = project_context.total_budget_usd;
        let duration_months = project_context.total_duration_months;
        let initial_burn_rate = total_budget / duration_months as f64;

        let financial_state = FinancialState {
            total_budget_usd: total_budget,
            remaining_budget_usd: total_budget,
            monthly_burn_rate_usd: initial_burn_rate,
            runway_months: duration_months as f64,
            monthly_variances: Vec::new(),
            funding_milestones: Vec::new(),
            last_updated: Utc::now(),
        };

        StrategicRiskOrchestrator {
            project_context: Arc::new(RwLock::new(project_context)),
            experts: Arc::new(RwLock::new(HashMap::new())),
            financial_state: Arc::new(RwLock::new(financial_state)),
            market_signals: Arc::new(RwLock::new(Vec::new())),
            risk_signals: Arc::new(RwLock::new(Vec::new())),
            technical_mvps: Arc::new(RwLock::new(Vec::new())),
            anticipation_engine: Arc::new(AnticipationEngine::new()),
            config,
        }
    }

    /// Registrar un experto raro
    pub fn register_expert(&self, expert: RareExpert) -> Result<(), String> {
        let expert_name = expert.name.clone();
        let mut experts = self.experts.write().map_err(|e| e.to_string())?;
        experts.insert(expert.id, expert);
        info!("Registered rare expert: {}", expert_name);
        Ok(())
    }

    /// Evaluar riesgo de key-man dependency
    pub fn evaluate_key_man_risk(&self) -> Vec<ExpertRiskAlert> {
        let experts = self.experts.read().unwrap_or_else(|e| e.into_inner());
        let mut alerts = Vec::new();

        for (_, expert) in experts.iter() {
            // Riesgo 1: Alta dependencia + baja delegación
            if expert.key_dependency_areas.len() > 3
                && expert.knowledge_delegation == KnowledgeDelegationLevel::None
            {
                alerts.push(ExpertRiskAlert {
                    expert_id: expert.id,
                    alert_type: ExpertRiskType::HighDependency,
                    severity: StrategicRiskSeverity::Critical,
                    description: format!(
                        "Expert {} controls {} critical areas with NO knowledge delegation",
                        expert.name,
                        expert.key_dependency_areas.len()
                    ),
                    recommended_action: "Iniciar programa de delegación inmediato. Asignar 2 senior engineers para shadowing y documentación.".to_string(),
                    created_at: Utc::now(),
                });
            }

            // Riesgo 2: Baja delegación en fase avanzada
            let context = self
                .project_context
                .read()
                .unwrap_or_else(|e| e.into_inner());
            if context.current_phase == ProjectPhase::Year3Integration
                && expert.knowledge_delegation != KnowledgeDelegationLevel::Validated
            {
                alerts.push(ExpertRiskAlert {
                    expert_id: expert.id,
                    alert_type: ExpertRiskType::LowDelegation,
                    severity: StrategicRiskSeverity::High,
                    description: format!(
                        "Expert {} in Year 3 with insufficient knowledge delegation",
                        expert.name
                    ),
                    recommended_action: "Priorizar validación de conocimiento antes de Year 4"
                        .to_string(),
                    created_at: Utc::now(),
                });
            }

            // Riesgo 3: Performance decline
            let days_since_activity =
                (Utc::now() - expert.performance_metrics.last_activity).num_days();
            if days_since_activity > 14 {
                alerts.push(ExpertRiskAlert {
                    expert_id: expert.id,
                    alert_type: ExpertRiskType::PerformanceDecline,
                    severity: StrategicRiskSeverity::Medium,
                    description: format!(
                        "Expert {} has no activity for {} days",
                        expert.name, days_since_activity
                    ),
                    recommended_action: "Reunión 1:1 para evaluar engagement y blockers"
                        .to_string(),
                    created_at: Utc::now(),
                });
            }
        }

        alerts
    }

    /// Proyectar runway con variaciones
    pub fn project_runway(&self) -> RunwayProjection {
        let financial = self
            .financial_state
            .read()
            .unwrap_or_else(|e| e.into_inner());
        let remaining = financial.remaining_budget_usd;
        let current_burn = financial.monthly_burn_rate_usd;

        let runway_months = remaining / current_burn;
        let exhaustion_date = Utc::now() + Duration::days((runway_months * 30.0) as i64);

        // Calcular riesgo basado en variaciones históricas
        let risk_factors = Vec::new();
        let confidence = if financial.monthly_variances.len() > 3 {
            // Si hay variaciones históricas, calcular confianza
            let avg_variance: f64 = financial
                .monthly_variances
                .iter()
                .map(|v| v.variance_pct.abs())
                .sum::<f64>()
                / financial.monthly_variances.len() as f64;
            (1.0 - (avg_variance / 100.0)).max(0.5)
        } else {
            0.8 // Default confidence
        };

        let assumptions = vec![
            format!("Current burn rate: ${:.0}/month", current_burn),
            format!("No major technical blockers"),
            format!("No unexpected regulatory changes"),
        ];

        RunwayProjection {
            current_date: Utc::now(),
            runway_months,
            runway_exhaustion_date: exhaustion_date,
            confidence,
            assumptions,
            risk_factors,
        }
    }

    /// Verificar milestones financieros
    pub fn check_funding_milestones(&self) -> Vec<StrategicRiskSignal> {
        let financial = self
            .financial_state
            .read()
            .unwrap_or_else(|e| e.into_inner());
        let mut risk_signals = Vec::new();

        for milestone in &financial.funding_milestones {
            let days_until = (milestone.target_date - Utc::now()).num_days();

            // Alerta si milestone en riesgo
            if days_until < 30 && milestone.status == MilestoneStatus::Pending {
                risk_signals.push(StrategicRiskSignal {
                    id: Uuid::new_v4(),
                    category: StrategicRiskCategory::MilestoneMiss,
                    severity: StrategicRiskSeverity::High,
                    description: format!(
                        "Funding milestone '{}' due in {} days - no progress",
                        milestone.name, days_until
                    ),
                    impact_assessment: "Could delay next funding round by 3-6 months".to_string(),
                    mitigation_strategy:
                        "Escalate to stakeholders, consider interim consulting revenue".to_string(),
                    confidence: 0.9,
                    detected_at: Utc::now(),
                    source: "milestone_monitoring".to_string(),
                    related_milestone: Some(milestone.id.clone()),
                });
            }

            // Alerta si milestone missed
            if days_until < 0 && milestone.status != MilestoneStatus::Completed {
                risk_signals.push(StrategicRiskSignal {
                    id: Uuid::new_v4(),
                    category: StrategicRiskCategory::MilestoneMiss,
                    severity: StrategicRiskSeverity::Critical,
                    description: format!(
                        "Funding milestone '{}' MISSED by {} days",
                        milestone.name,
                        days_until.abs()
                    ),
                    impact_assessment: "Investor confidence at risk, may affect next round"
                        .to_string(),
                    mitigation_strategy: "Immediate communication with investors, revised timeline"
                        .to_string(),
                    confidence: 1.0,
                    detected_at: Utc::now(),
                    source: "milestone_monitoring".to_string(),
                    related_milestone: Some(milestone.id.clone()),
                });
            }
        }

        risk_signals
    }

    /// Agregar señal de mercado
    pub fn add_market_signal(&self, signal: MarketSignal) {
        // Scope del write lock: analyze_market_signal toma market_signals.read()
        // y un RwLock de std no permite read mientras el mismo thread tiene write.
        {
            let mut signals = self
                .market_signals
                .write()
                .unwrap_or_else(|e| e.into_inner());
            signals.push(signal);
        }

        // Analizar y generar riesgo estratégico si aplica
        self.analyze_market_signal();
    }

    /// Analizar señal de mercado y generar alertas
    fn analyze_market_signal(&self) {
        let signals = self
            .market_signals
            .read()
            .unwrap_or_else(|e| e.into_inner());
        let latest = signals.last();

        if let Some(signal) = latest {
            match signal.signal_type {
                MarketSignalType::NewCompetitor | MarketSignalType::CompetitorLaunch => {
                    let risk = StrategicRiskSignal {
                        id: Uuid::new_v4(),
                        category: StrategicRiskCategory::CompetitorThreat,
                        severity: signal.severity,
                        description: signal.description.clone(),
                        impact_assessment: signal.impact_assessment.clone(),
                        mitigation_strategy: signal.recommended_response.clone(),
                        confidence: 0.85,
                        detected_at: signal.detected_at,
                        source: format!("market_intelligence:{}", signal.source),
                        related_milestone: None,
                    };

                    let mut risks = self.risk_signals.write().unwrap_or_else(|e| e.into_inner());
                    risks.push(risk);
                    warn!("Competitor threat detected: {}", signal.description);
                }
                MarketSignalType::TechnologyBreakthrough => {
                    let risk = StrategicRiskSignal {
                        id: Uuid::new_v4(),
                        category: StrategicRiskCategory::TechnologyObsolescence,
                        severity: signal.severity,
                        description: signal.description.clone(),
                        impact_assessment: signal.impact_assessment.clone(),
                        mitigation_strategy: signal.recommended_response.clone(),
                        confidence: 0.9,
                        detected_at: signal.detected_at,
                        source: format!("market_intelligence:{}", signal.source),
                        related_milestone: None,
                    };

                    let mut risks = self.risk_signals.write().unwrap_or_else(|e| e.into_inner());
                    risks.push(risk);
                    error!("Technology obsolescence risk: {}", signal.description);
                }
                _ => {}
            }
        }
    }

    /// Actualizar burn rate mensual
    pub fn update_monthly_burn(&self, actual_burn_usd: f64, reasons: Vec<String>) {
        let mut financial = self
            .financial_state
            .write()
            .unwrap_or_else(|e| e.into_inner());

        let projected = financial.monthly_burn_rate_usd;
        let variance_pct = ((actual_burn_usd - projected) / projected) * 100.0;

        let variance = MonthlyVariance {
            month: Utc::now(),
            projected_burn_usd: projected,
            actual_burn_usd,
            variance_pct,
            reasons,
        };

        financial.monthly_variances.push(variance);
        financial.monthly_burn_rate_usd = actual_burn_usd;
        financial.remaining_budget_usd -= actual_burn_usd;
        financial.runway_months = financial.remaining_budget_usd / actual_burn_usd;
        financial.last_updated = Utc::now();

        // Alerta si variación significativa
        if variance_pct.abs() > 20.0 {
            let risk = StrategicRiskSignal {
                id: Uuid::new_v4(),
                category: StrategicRiskCategory::BurnRateIncrease,
                severity: if variance_pct > 50.0 {
                    StrategicRiskSeverity::Critical
                } else {
                    StrategicRiskSeverity::High
                },
                description: format!(
                    "Burn rate variance: {:.1}% (${:.0} vs ${:.0})",
                    variance_pct, actual_burn_usd, projected
                ),
                impact_assessment: format!(
                    "Runway reduced to {:.1} months",
                    financial.runway_months
                ),
                mitigation_strategy:
                    "Review expenses, consider cost optimization or interim revenue".to_string(),
                confidence: 0.95,
                detected_at: Utc::now(),
                source: "financial_monitoring".to_string(),
                related_milestone: None,
            };

            let mut risks = self.risk_signals.write().unwrap_or_else(|e| e.into_inner());
            risks.push(risk);
            warn!(
                "Significant burn rate variance detected: {:.1}%",
                variance_pct
            );
        }
    }

    /// Crear MVP técnico
    pub fn create_technical_mvp(&self, mvp: TechnicalMVP) {
        let mut mvps = self
            .technical_mvps
            .write()
            .unwrap_or_else(|e| e.into_inner());
        mvps.push(mvp);
        info!("Created technical MVP for early market validation");
    }

    /// Obtener resumen de riesgos activos
    pub fn get_active_risks(&self) -> Vec<StrategicRiskSignal> {
        let risks = self.risk_signals.read().unwrap_or_else(|e| e.into_inner());
        let cutoff = Utc::now() - Duration::days(30); // Últimos 30 días

        risks
            .iter()
            .filter(|r| r.detected_at > cutoff)
            .cloned()
            .collect()
    }

    /// Obtener dashboard de estado
    pub fn get_dashboard(&self) -> StrategicDashboard {
        // Los guards de lectura se liberan antes de llamar métodos que toman
        // los mismos locks (project_runway lee financial_state, get_active_risks
        // lee risk_signals): read-recursivo en el mismo thread puede deadlockear
        // si hay un writer en espera.
        let (project_name, current_phase) = {
            let context = self
                .project_context
                .read()
                .unwrap_or_else(|e| e.into_inner());
            (context.project_name.clone(), context.current_phase.clone())
        };
        let (remaining_budget_usd, monthly_burn_rate_usd) = {
            let financial = self
                .financial_state
                .read()
                .unwrap_or_else(|e| e.into_inner());
            (
                financial.remaining_budget_usd,
                financial.monthly_burn_rate_usd,
            )
        };
        let (experts_count, experts_with_low_delegation) = {
            let experts = self.experts.read().unwrap_or_else(|e| e.into_inner());
            (
                experts.len() as u32,
                experts
                    .values()
                    .filter(|e| e.knowledge_delegation == KnowledgeDelegationLevel::None)
                    .count() as u32,
            )
        };
        let market_signals_count = self
            .market_signals
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .len() as u32;

        let active_risks = self.get_active_risks();
        let runway = self.project_runway();

        let critical_risks = active_risks
            .iter()
            .filter(|r| r.severity == StrategicRiskSeverity::Critical)
            .count();

        let high_risks = active_risks
            .iter()
            .filter(|r| r.severity == StrategicRiskSeverity::High)
            .count();

        StrategicDashboard {
            project_name,
            current_phase,
            runway_months: runway.runway_months,
            runway_exhaustion_date: runway.runway_exhaustion_date,
            remaining_budget_usd,
            monthly_burn_rate_usd,
            experts_count,
            experts_with_low_delegation,
            active_risks_count: active_risks.len() as u32,
            critical_risks_count: critical_risks as u32,
            high_risks_count: high_risks as u32,
            market_signals_count,
            last_updated: Utc::now(),
        }
    }
}

/// Dashboard de estado estratégico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategicDashboard {
    pub project_name: String,
    pub current_phase: ProjectPhase,
    pub runway_months: f64,
    pub runway_exhaustion_date: DateTime<Utc>,
    pub remaining_budget_usd: f64,
    pub monthly_burn_rate_usd: f64,
    pub experts_count: u32,
    pub experts_with_low_delegation: u32,
    pub active_risks_count: u32,
    pub critical_risks_count: u32,
    pub high_risks_count: u32,
    pub market_signals_count: u32,
    pub last_updated: DateTime<Utc>,
}

impl Default for StrategicRiskOrchestrator {
    fn default() -> Self {
        let context = ProjectContext {
            project_id: Uuid::new_v4(),
            project_name: "Deep Tech Project".to_string(),
            industry: "deep_tech".to_string(),
            total_budget_usd: 2_700_000.0,
            total_duration_months: 48,
            start_date: Utc::now(),
            current_phase: ProjectPhase::Year1Foundations,
            rare_experts_count: 6,
        };

        let config = StrategicRiskConfig {
            key_man_risk_threshold: 0.7,
            runway_warning_months: 6.0,
            market_scan_interval_hours: 24,
            knowledge_delegation_target: KnowledgeDelegationLevel::Delegated,
            enable_real_time_monitoring: true,
        };

        Self::new(context, config)
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_strategic_risk_orchestrator_creation() {
        let orchestrator = StrategicRiskOrchestrator::default();
        let dashboard = orchestrator.get_dashboard();

        assert_eq!(dashboard.project_name, "Deep Tech Project");
        assert_eq!(dashboard.experts_count, 0);
    }

    #[test]
    fn test_expert_registration() {
        let orchestrator = StrategicRiskOrchestrator::default();

        let expert = RareExpert {
            id: Uuid::new_v4(),
            name: "Dr. Expert".to_string(),
            specialization: "semiconductor".to_string(),
            role: "Lead Engineer".to_string(),
            vesting_schedule: VestingSchedule {
                total_equity_pct: 5.0,
                cliff_date: Utc::now() + Duration::days(365),
                vesting_months: 48,
                monthly_vest_pct: 5.0 / 48.0,
                vested_so_far_pct: 0.0,
                start_date: Utc::now(),
            },
            knowledge_delegation: KnowledgeDelegationLevel::None,
            key_dependency_areas: vec![
                "core_algorithms".to_string(),
                "hardware_integration".to_string(),
                "performance_optimization".to_string(),
                "patent_strategy".to_string(),
            ],
            risk_level: StrategicRiskSeverity::Critical,
            last_risk_assessment: Utc::now(),
            performance_metrics: ExpertPerformanceMetrics {
                projects_delivered: 0,
                patents_filed: 0,
                knowledge_docs_created: 0,
                mentees_count: 0,
                last_activity: Utc::now(),
            },
        };

        orchestrator.register_expert(expert).unwrap();
        let alerts = orchestrator.evaluate_key_man_risk();

        assert!(!alerts.is_empty());
        assert_eq!(alerts[0].alert_type, ExpertRiskType::HighDependency);
    }

    #[test]
    fn test_runway_projection() {
        let orchestrator = StrategicRiskOrchestrator::default();
        let runway = orchestrator.project_runway();

        assert!(runway.runway_months > 0.0);
        assert!(runway.confidence > 0.0);
    }

    #[test]
    fn test_market_signal() {
        let orchestrator = StrategicRiskOrchestrator::default();

        let signal = MarketSignal {
            id: Uuid::new_v4(),
            signal_type: MarketSignalType::NewCompetitor,
            severity: StrategicRiskSeverity::High,
            description: "New competitor in semiconductor space".to_string(),
            source: "news".to_string(),
            detected_at: Utc::now(),
            impact_assessment: "Could reduce market share by 20%".to_string(),
            recommended_response: "Accelerate timeline, consider patent filing".to_string(),
        };

        orchestrator.add_market_signal(signal);
        let risks = orchestrator.get_active_risks();

        assert!(!risks.is_empty());
    }
}
