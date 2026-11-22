//! Business Context - Contexto completo de negocio para los 8 segmentos ByeBut

use serde::{Deserialize, Serialize};

/// Segmento de negocio ByeBut
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BusinessSegment {
    Families,
    Schools,
    Government,
    Healthcare,
    Casino,
    Retail,
    Office,
    Enterprise,
}

/// Tier de mercado
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MarketTier {
    SMB,
    MidMarket,
    Enterprise,
}

/// Marco regulatorio aplicable
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RegulatoryFramework {
    COPPA,
    GDPRK,
    HIPAA,
    PciDss,
    SOC2,
    ISO27001,
    ESG,
}

/// Métricas de base de usuarios
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserBaseMetrics {
    pub total_users: u64,
    pub active_users_30d: u64,
    pub churn_rate_pct: f64,
    pub ltv_usd: f64,
    pub cac_usd: f64,
}

/// Modelo de revenue
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum RevenueModel {
    Subscription,
    Freemium,
    UsageBased,
    EnterpriseLicense,
    GovernmentContract,
}

/// Contexto completo de negocio
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BusinessContext {
    pub segment: BusinessSegment,
    pub market_tier: MarketTier,
    pub regulatory_requirements: Vec<RegulatoryFramework>,
    pub user_base_metrics: UserBaseMetrics,
    pub revenue_model: RevenueModel,
    pub current_mrr_usd: f64,
    pub growth_target_pct: f64,
}

impl Default for BusinessContext {
    fn default() -> Self {
        Self {
            segment: BusinessSegment::Families,
            market_tier: MarketTier::SMB,
            regulatory_requirements: vec![RegulatoryFramework::COPPA],
            user_base_metrics: UserBaseMetrics {
                total_users: 1000,
                active_users_30d: 500,
                churn_rate_pct: 5.0,
                ltv_usd: 120.0,
                cac_usd: 30.0,
            },
            revenue_model: RevenueModel::Subscription,
            current_mrr_usd: 10000.0,
            growth_target_pct: 10.0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_business_context_default() {
        let ctx = BusinessContext::default();
        assert!(matches!(ctx.segment, BusinessSegment::Families));
        assert_eq!(ctx.user_base_metrics.total_users, 1000);
    }

    #[test]
    fn test_business_segment_serialization() {
        let segment = BusinessSegment::Families;
        let serialized = serde_json::to_string(&segment)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(serialized.contains("families"));
    }
}
