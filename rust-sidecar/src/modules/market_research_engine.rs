//! Market Research Engine - Investigación de Mercado y Competidores
//!
//! Este sistema investiga mercado, competidores, trends y oportunidades.

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

/// Resultado de investigación de mercado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketResearchResult {
    pub research_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub niche: String,
    pub market_size_estimate_usd: f64,
    pub growth_rate_pct: f64,
    pub competitors_analyzed: u32,
    pub key_opportunities: Vec<MarketOpportunity>,
    pub emerging_trends: Vec<MarketTrend>,
}

/// Oportunidad de mercado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketOpportunity {
    pub id: Uuid,
    pub title: String,
    pub description: String,
    pub market_demand: DemandLevel,
    pub competition_level: CompetitionLevel,
    pub estimated_tam_usd: f64, // Total Addressable Market
    pub time_to_market_months: u32,
    pub required_investment_usd: f64,
    pub expected_roi_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DemandLevel {
    VeryHigh,
    High,
    Medium,
    Low,
    VeryLow,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CompetitionLevel {
    VeryHigh,
    High,
    Medium,
    Low,
    BlueOcean,
}

/// Tendencia de mercado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketTrend {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub trend_type: TrendType,
    pub adoption_stage: AdoptionStage,
    pub relevance_score: f64, // 0-100
    pub projected_growth_months: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TrendType {
    Technology,
    Regulatory,
    ConsumerBehavior,
    BusinessModel,
    Pricing,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdoptionStage {
    Emerging, // < 5% market penetration
    EarlyAdopter, // 5-15%
    EarlyMajority, // 15-50%
    LateMajority, // 50-80%
    Mature, // > 80%
}

/// Análisis de competidor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompetitorAnalysis {
    pub id: Uuid,
    pub competitor_name: String,
    pub product_focus: String,
    pub market_share_pct: f64,
    pub strengths: Vec<String>,
    pub weaknesses: Vec<String>,
    pub pricing_strategy: String,
    pub unique_value_proposition: String,
    pub threat_level: ThreatLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ThreatLevel {
    VeryHigh,
    High,
    Medium,
    Low,
    Negligible,
}

/// Market Research Engine
pub struct MarketResearchEngine {
    research_history: Arc<RwLock<Vec<MarketResearchResult>>>,
    competitors: Arc<RwLock<HashMap<Uuid, CompetitorAnalysis>>>,
    opportunities: Arc<RwLock<HashMap<Uuid, MarketOpportunity>>>,
    trends: Arc<RwLock<HashMap<Uuid, MarketTrend>>>,
}

impl MarketResearchEngine {
    pub fn new() -> Self {
        Self {
            research_history: Arc::new(RwLock::new(Vec::new())),
            competitors: Arc::new(RwLock::new(HashMap::new())),
            opportunities: Arc::new(RwLock::new(HashMap::new())),
            trends: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Investigar un nicho específico
    pub fn research_niche(&self, niche: String) -> Result<MarketResearchResult, String> {
        let research_id = Uuid::new_v4();
        let timestamp = Utc::now();
        
        // TODO: Implementar investigación real usando web scraping y APIs
        // Por ahora, simulamos con datos basados en ByeBut
        let (market_size, growth_rate, opportunities, trends) = match niche.as_str() {
            "parental_control" => (
                2.5e9, // $2.5B market
                12.5, // 12.5% CAGR
                vec![
                    MarketOpportunity {
                        id: Uuid::new_v4(),
                        title: "AI-powered content filtering".to_string(),
                        description: "Use ML for real-time content analysis".to_string(),
                        market_demand: DemandLevel::VeryHigh,
                        competition_level: CompetitionLevel::High,
                        estimated_tam_usd: 450_000_000.0,
                        time_to_market_months: 6,
                        required_investment_usd: 500_000.0,
                        expected_roi_pct: 85.0,
                    },
                ],
                vec![
                    MarketTrend {
                        id: Uuid::new_v4(),
                        name: "AI-driven parental controls".to_string(),
                        description: "Shift from rule-based to AI-based filtering".to_string(),
                        trend_type: TrendType::Technology,
                        adoption_stage: AdoptionStage::EarlyMajority,
                        relevance_score: 92.0,
                        projected_growth_months: 24,
                    },
                ],
            ),
            "digital_wellness" => (
                1.8e9, // $1.8B market
                15.2, // 15.2% CAGR
                vec![
                    MarketOpportunity {
                        id: Uuid::new_v4(),
                        title: "Enterprise wellbeing platforms".to_string(),
                        description: "Expand from B2C to B2B market".to_string(),
                        market_demand: DemandLevel::High,
                        competition_level: CompetitionLevel::Medium,
                        estimated_tam_usd: 320_000_000.0,
                        time_to_market_months: 12,
                        required_investment_usd: 750_000.0,
                        expected_roi_pct: 95.0,
                    },
                ],
                vec![
                    MarketTrend {
                        id: Uuid::new_v4(),
                        name: "Burnout prevention as a service".to_string(),
                        description: "Companies investing in employee mental health".to_string(),
                        trend_type: TrendType::BusinessModel,
                        adoption_stage: AdoptionStage::EarlyAdopter,
                        relevance_score: 88.0,
                        projected_growth_months: 36,
                    },
                ],
            ),
            "carbon_esg" => (
                3.2e9, // $3.2B market
                18.7, // 18.7% CAGR
                vec![
                    MarketOpportunity {
                        id: Uuid::new_v4(),
                        title: "Carbon credit marketplace".to_string(),
                        description: "Platform for trading carbon credits".to_string(),
                        market_demand: DemandLevel::VeryHigh,
                        competition_level: CompetitionLevel::VeryHigh,
                        estimated_tam_usd: 580_000_000.0,
                        time_to_market_months: 18,
                        required_investment_usd: 1_200_000.0,
                        expected_roi_pct: 75.0,
                    },
                ],
                vec![
                    MarketTrend {
                        id: Uuid::new_v4(),
                        name: "Mandatory ESG reporting".to_string(),
                        description: "Regulatory requirements driving demand".to_string(),
                        trend_type: TrendType::Regulatory,
                        adoption_stage: AdoptionStage::EarlyMajority,
                        relevance_score: 95.0,
                        projected_growth_months: 12,
                    },
                ],
            ),
            _ => (
                500_000_000.0, // Default $500M
                10.0, // Default 10% CAGR
                vec![],
                vec![],
            ),
        };

        let result = MarketResearchResult {
            research_id,
            timestamp,
            niche,
            market_size_estimate_usd: market_size,
            growth_rate_pct: growth_rate,
            competitors_analyzed: 5, // Simulado
            key_opportunities: opportunities,
            emerging_trends: trends,
        };

        // Guardar en historial
        let mut history = self.research_history.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        history.push(result.clone());

        Ok(result)
    }

    /// Analizar competidor específico
    pub fn analyze_competitor(&self, competitor_name: String) -> Result<CompetitorAnalysis, String> {
        let id = Uuid::new_v4();
        
        // TODO: Implementar análisis real usando web scraping
        // Por ahora, simulamos con datos conocidos
        let analysis = match competitor_name.as_str() {
            "Qustodio" => CompetitorAnalysis {
                id,
                competitor_name: "Qustodio".to_string(),
                product_focus: "Comprehensive parental control".to_string(),
                market_share_pct: 15.2,
                strengths: vec![
                    "Strong cross-platform support".to_string(),
                    "AI-powered content filtering".to_string(),
                    "Family locator features".to_string(),
                ],
                weaknesses: vec![
                    "Expensive pricing".to_string(),
                    "Limited offline capabilities".to_string(),
                ],
                pricing_strategy: "Premium tiered subscription".to_string(),
                unique_value_proposition: "AI-driven safety with real-time alerts".to_string(),
                threat_level: ThreatLevel::High,
            },
            "FamilyTime" => CompetitorAnalysis {
                id,
                competitor_name: "FamilyTime".to_string(),
                product_focus: "Parental control app".to_string(),
                market_share_pct: 8.5,
                strengths: vec![
                    "Affordable pricing".to_string(),
                    "Simple UI".to_string(),
                ],
                weaknesses: vec![
                    "Limited platform support".to_string(),
                    "No AI features".to_string(),
                ],
                pricing_strategy: "Budget-friendly subscription".to_string(),
                unique_value_proposition: "Simple parental control for families".to_string(),
                threat_level: ThreatLevel::Medium,
            },
            _ => CompetitorAnalysis {
                id,
                competitor_name: competitor_name.clone(),
                product_focus: "Unknown".to_string(),
                market_share_pct: 0.0,
                strengths: vec![],
                weaknesses: vec![],
                pricing_strategy: "Unknown".to_string(),
                unique_value_proposition: "Unknown".to_string(),
                threat_level: ThreatLevel::Low,
            },
        };

        let mut competitors = self.competitors.write()
            .map_err(|e| format!("Lock error: {}", e))?;
        competitors.insert(id, analysis.clone());

        Ok(analysis)
    }

    /// Obtener todas las oportunidades
    pub fn get_all_opportunities(&self) -> Result<Vec<MarketOpportunity>, String> {
        let ops = self.opportunities.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(ops.values().cloned().collect())
    }

    /// Obtener todas las tendencias
    pub fn get_all_trends(&self) -> Result<Vec<MarketTrend>, String> {
        let trends = self.trends.read()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(trends.values().cloned().collect())
    }
}

impl Default for MarketResearchEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_research_niche() {
        let engine = MarketResearchEngine::new();
        
        let result = engine.research_niche("parental_control".to_string()).unwrap();
        
        assert_eq!(result.niche, "parental_control");
        assert!(result.market_size_estimate_usd > 0.0);
        assert!(result.growth_rate_pct > 0.0);
        assert!(!result.key_opportunities.is_empty());
        assert!(!result.emerging_trends.is_empty());
    }

    #[test]
    fn test_analyze_competitor() {
        let engine = MarketResearchEngine::new();
        
        let analysis = engine.analyze_competitor("Qustodio".to_string()).unwrap();
        
        assert_eq!(analysis.competitor_name, "Qustodio");
        assert!(!analysis.strengths.is_empty());
        assert!(!analysis.weaknesses.is_empty());
        assert!(analysis.market_share_pct > 0.0);
    }
}