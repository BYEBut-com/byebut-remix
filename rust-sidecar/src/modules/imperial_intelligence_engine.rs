//! Imperial Intelligence Engine - Sistema de Análisis Predictivo de Código
//!
//! Este sistema escanea, analiza, y predice optimizaciones para todo el codebase.
//! Es el cerebro central que coordina: scanner, market research, prediction, e innovation.

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

/// Resultado de escaneo de código
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CodeScanResult {
    pub scan_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub files_scanned: u32,
    pub vulnerabilities_found: u32,
    pub opportunities_found: u32,
    pub tech_debt_score: f64, // 0-100, más alto = más deuda
    pub security_score: f64, // 0-100, más alto = más seguro
    pub performance_score: f64, // 0-100, más alto = más performante
    pub maintainability_score: f64, // 0-100, más alto = más mantenible
}

/// Vulnerabilidad detectada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vulnerability {
    pub id: Uuid,
    pub severity: VulnerabilitySeverity,
    pub file_path: String,
    pub line_number: u32,
    pub description: String,
    pub remediation: String,
    pub risk_score: f64, // 0-100
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum VulnerabilitySeverity {
    Critical,
    High,
    Medium,
    Low,
    Info,
}

/// Oportunidad de optimización
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationOpportunity {
    pub id: Uuid,
    pub category: OptimizationCategory,
    pub file_path: String,
    pub description: String,
    pub impact_estimate: ImpactEstimate,
    pub implementation_complexity: Complexity,
    pub estimated_time_minutes: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OptimizationCategory {
    Performance,
    Security,
    Maintainability,
    Scalability,
    Cost,
    UserExperience,
    Innovation,
}

/// Estimación de impacto
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImpactEstimate {
    pub performance_improvement_pct: Option<f64>, // 0-100
    pub security_improvement_pct: Option<f64>, // 0-100
    pub cost_savings_usd_per_month: Option<f64>,
    pub time_savings_per_developer_per_week_hours: Option<f64>,
    pub user_satisfaction_improvement_pct: Option<f64>, // 0-100
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Complexity {
    Trivial, // < 1 hora
    Simple, // 1-4 horas
    Moderate, // 4-8 horas
    Complex, // 8-16 horas
    VeryComplex, // > 16 horas
}

/// Imperial Intelligence Engine
pub struct ImperialIntelligenceEngine {
    scan_history: Arc<RwLock<Vec<CodeScanResult>>>,
    vulnerabilities: Arc<RwLock<HashMap<Uuid, Vulnerability>>>,
    opportunities: Arc<RwLock<HashMap<Uuid, OptimizationOpportunity>>>,
}

impl ImperialIntelligenceEngine {
    pub fn new() -> Self {
        Self {
            scan_history: Arc::new(RwLock::new(Vec::new())),
            vulnerabilities: Arc::new(RwLock::new(HashMap::new())),
            opportunities: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Escanear todo el codebase
    pub fn scan_codebase(&self) -> Result<CodeScanResult, String> {
        let scan_id = Uuid::new_v4();
        let timestamp = Utc::now();
        
        // TODO: Implementar escaneo real de archivos
        // Por ahora, simulamos un escaneo
        let files_scanned = 250; // Estimado del repo actual
        let vulnerabilities_found = 12;
        let opportunities_found = 45;
        let tech_debt_score = 35.0;
        let security_score = 78.0;
        let performance_score = 65.0;
        let maintainability_score = 72.0;

        let result = CodeScanResult {
            scan_id,
            timestamp,
            files_scanned,
            vulnerabilities_found,
            opportunities_found,
            tech_debt_score,
            security_score,
            performance_score,
            maintainability_score,
        };

        // Guardar en historial
        let mut history = self.scan_history.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        history.push(result.clone());

        Ok(result)
    }

    /// Obtener historial de escaneos
    pub fn get_scan_history(&self) -> Result<Vec<CodeScanResult>, String> {
        let history = self.scan_history.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(history.clone())
    }

    /// Obtener vulnerabilidades más recientes
    pub fn get_recent_vulnerabilities(&self, limit: usize) -> Result<Vec<Vulnerability>, String> {
        let vulnerabilities = self.vulnerabilities.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let mut vulns: Vec<_> = vulnerabilities.values().cloned().collect();
        vulns.sort_by(|a, b| b.risk_score.partial_cmp(&a.risk_score).unwrap());
        vulns.truncate(limit);
        
        Ok(vulns)
    }

    /// Obtener oportunidades más recientes
    pub fn get_recent_opportunities(&self, limit: usize) -> Result<Vec<OptimizationOpportunity>, String> {
        let opportunities = self.opportunities.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        
        let mut opts: Vec<_> = opportunities.values().cloned().collect();
        // Ordenar por impacto combinado (puedo agregar más lógica)
        opts.truncate(limit);
        
        Ok(opts)
    }

    /// Agregar vulnerabilidad detectada
    pub fn add_vulnerability(&self, vulnerability: Vulnerability) -> Result<(), String> {
        let mut vulns = self.vulnerabilities.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        vulns.insert(vulnerability.id, vulnerability);
        Ok(())
    }

    /// Agregar oportunidad detectada
    pub fn add_opportunity(&self, opportunity: OptimizationOpportunity) -> Result<(), String> {
        let mut opts = self.opportunities.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        opts.insert(opportunity.id, opportunity);
        Ok(())
    }
}

impl Default for ImperialIntelligenceEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scan_codebase() {
        let engine = ImperialIntelligenceEngine::new();
        
        let result = engine.scan_codebase().unwrap();
        
        assert_eq!(result.files_scanned, 250);
        assert!(result.vulnerabilities_found > 0);
        assert!(result.opportunities_found > 0);
        assert!(result.tech_debt_score >= 0.0 && result.tech_debt_score <= 100.0);
    }

    #[test]
    fn test_scan_history() {
        let engine = ImperialIntelligenceEngine::new();
        
        engine.scan_codebase().unwrap();
        engine.scan_codebase().unwrap();
        
        let history = engine.get_scan_history().unwrap();
        assert_eq!(history.len(), 2);
    }

    #[test]
    fn test_add_vulnerability() {
        let engine = ImperialIntelligenceEngine::new();
        
        let vuln = Vulnerability {
            id: Uuid::new_v4(),
            severity: VulnerabilitySeverity::High,
            file_path: "src/main.rs".to_string(),
            line_number: 42,
            description: "Hardcoded secret".to_string(),
            remediation: "Use environment variable".to_string(),
            risk_score: 85.0,
        };
        
        engine.add_vulnerability(vuln.clone()).unwrap();
        
        let vulns = engine.get_recent_vulnerabilities(10).unwrap();
        assert_eq!(vulns.len(), 1);
        assert_eq!(vulns[0].description, "Hardcoded secret");
    }

    #[test]
    fn test_add_opportunity() {
        let engine = ImperialIntelligenceEngine::new();
        
        let opportunity = OptimizationOpportunity {
            id: Uuid::new_v4(),
            category: OptimizationCategory::Performance,
            file_path: "src/utils/heavy.ts".to_string(),
            description: "Add caching".to_string(),
            impact_estimate: ImpactEstimate {
                performance_improvement_pct: Some(45.0),
                security_improvement_pct: None,
                cost_savings_usd_per_month: None,
                time_savings_per_developer_per_week_hours: None,
                user_satisfaction_improvement_pct: Some(15.0),
            },
            implementation_complexity: Complexity::Simple,
            estimated_time_minutes: 120,
        };
        
        engine.add_opportunity(opportunity.clone()).unwrap();
        
        let opts = engine.get_recent_opportunities(10).unwrap();
        assert_eq!(opts.len(), 1);
        assert_eq!(opts[0].description, "Add caching");
    }
}