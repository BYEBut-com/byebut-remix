//! Multi-Product Pricing Engine
//!
//! Cerebro central de pricing para 8 productos ByeBut
//! Coordina pricing lógica, billing, y revenue split
//! Basado en datos de mercado 2026 para cada sector

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum PricingError {
    #[error("Product not found: {0}")]
    ProductNotFound(String),

    #[error("Invalid pricing tier: {0}")]
    InvalidTier(String),

    #[error("Currency not supported: {0}")]
    CurrencyNotSupported(String),

    #[error("User not found: {0}")]
    UserNotFound(Uuid),

    #[error("Subscription already active")]
    SubscriptionAlreadyActive,

    #[error("Payment gateway error: {0}")]
    PaymentGatewayError(String),
}

pub type PricingResult<T> = Result<T, PricingError>;

/// Product types in the ByeBut universe
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum ProductType {
    FamilyDigital,
    SchoolEducation,
    EnterpriseCorporate,
    GovernmentPublic,
    HealthcareHospital,
    CasinoEcoDimming,
    RetailCommerce,
    OfficeProductivity,
}

/// Subscription tiers
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum SubscriptionTier {
    Free,
    Basic,
    Premium,
    Enterprise,
    Custom,
}

/// Billing cycles
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum BillingCycle {
    Monthly,
    Annual,
    OneTime,
    PerformanceBased, // For casino energy savings
}

/// Pricing configuration per product
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProductPricing {
    pub product_type: ProductType,
    pub currency: String,
    pub tiers: HashMap<SubscriptionTier, TierConfig>,
    pub supported_cycles: Vec<BillingCycle>,
    pub custom_pricing_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TierConfig {
    pub price_usd: f64,
    pub description: String,
    pub features: Vec<String>,
    pub max_users: Option<u32>,
    pub billing_cycles: Vec<BillingCycle>,
    pub trial_days: Option<u32>,
}

/// User subscription state
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserSubscription {
    pub user_id: Uuid,
    pub product_type: ProductType,
    pub tier: SubscriptionTier,
    pub billing_cycle: BillingCycle,
    pub status: SubscriptionStatus,
    pub started_at: DateTime<Utc>,
    pub expires_at: Option<DateTime<Utc>>,
    pub auto_renew: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum SubscriptionStatus {
    Active,
    Trial,
    PastDue,
    Cancelled,
    Expired,
}

/// Pricing calculation request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricingRequest {
    pub product_type: ProductType,
    pub tier: SubscriptionTier,
    pub billing_cycle: BillingCycle,
    pub user_count: u32,
    pub currency: String,
}

/// Pricing calculation response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricingResponse {
    pub product_type: ProductType,
    pub tier: SubscriptionTier,
    pub billing_cycle: BillingCycle,
    pub price_usd: f64,
    pub price_local: f64,
    pub currency: String,
    pub discount_pct: Option<f64>,
    pub trial_available: bool,
    pub trial_days: Option<u32>,
}

/// Multi-Product Pricing Engine
pub struct MultiProductPricingEngine {
    product_pricing: Arc<RwLock<HashMap<ProductType, ProductPricing>>>,
    user_subscriptions: Arc<RwLock<HashMap<Uuid, Vec<UserSubscription>>>>,
    currency_rates: Arc<RwLock<HashMap<String, f64>>>, // USD to local currency
}

impl Default for MultiProductPricingEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl MultiProductPricingEngine {
    pub fn new() -> Self {
        let mut product_pricing = HashMap::new();

        // Initialize pricing for all 8 products based on 2026 market data
        product_pricing.insert(ProductType::FamilyDigital, Self::family_pricing());
        product_pricing.insert(ProductType::SchoolEducation, Self::school_pricing());
        product_pricing.insert(ProductType::EnterpriseCorporate, Self::enterprise_pricing());
        product_pricing.insert(ProductType::GovernmentPublic, Self::government_pricing());
        product_pricing.insert(ProductType::HealthcareHospital, Self::healthcare_pricing());
        product_pricing.insert(ProductType::CasinoEcoDimming, Self::casino_pricing());
        product_pricing.insert(ProductType::RetailCommerce, Self::retail_pricing());
        product_pricing.insert(ProductType::OfficeProductivity, Self::office_pricing());

        let mut currency_rates = HashMap::new();
        currency_rates.insert("USD".to_string(), 1.0);
        currency_rates.insert("EUR".to_string(), 0.92);
        currency_rates.insert("BRL".to_string(), 5.2);
        currency_rates.insert("ARS".to_string(), 850.0);

        Self {
            product_pricing: Arc::new(RwLock::new(product_pricing)),
            user_subscriptions: Arc::new(RwLock::new(HashMap::new())),
            currency_rates: Arc::new(RwLock::new(currency_rates)),
        }
    }

    /// Calculate pricing for a product/tier/cycle combination
    pub fn calculate_pricing(&self, request: PricingRequest) -> PricingResult<PricingResponse> {
        let product_pricing = self
            .product_pricing
            .read()
            .map_err(|e| PricingError::PaymentGatewayError(format!("Lock error: {}", e)))?;

        let pricing_config = product_pricing
            .get(&request.product_type)
            .ok_or_else(|| PricingError::ProductNotFound(format!("{:?}", request.product_type)))?;

        let tier_config = pricing_config
            .tiers
            .get(&request.tier)
            .ok_or_else(|| PricingError::InvalidTier(format!("{:?}", request.tier)))?;

        let price_usd =
            self.calculate_base_price(tier_config, &request.billing_cycle, request.user_count);

        let price_local = self.convert_currency(price_usd, &request.currency);

        let discount_pct = self.calculate_discount(&request.billing_cycle);

        let trial_available = tier_config.trial_days.is_some();
        let trial_days = tier_config.trial_days;

        Ok(PricingResponse {
            product_type: request.product_type,
            tier: request.tier,
            billing_cycle: request.billing_cycle,
            price_usd,
            price_local,
            currency: request.currency,
            discount_pct,
            trial_available,
            trial_days,
        })
    }

    /// Get all pricing for a product
    pub fn get_product_pricing(&self, product_type: ProductType) -> PricingResult<ProductPricing> {
        let product_pricing = self
            .product_pricing
            .read()
            .map_err(|e| PricingError::PaymentGatewayError(format!("Lock error: {}", e)))?;

        product_pricing
            .get(&product_type)
            .cloned()
            .ok_or_else(|| PricingError::ProductNotFound(format!("{:?}", product_type)))
    }

    /// Create user subscription
    pub fn create_subscription(
        &self,
        user_id: Uuid,
        subscription: UserSubscription,
    ) -> PricingResult<()> {
        let mut user_subscriptions = self
            .user_subscriptions
            .write()
            .map_err(|e| PricingError::PaymentGatewayError(format!("Lock error: {}", e)))?;

        let subscriptions = user_subscriptions.entry(user_id).or_insert_with(Vec::new);

        // Check if already has active subscription for this product
        if subscriptions.iter().any(|s| {
            s.product_type == subscription.product_type && s.status == SubscriptionStatus::Active
        }) {
            return Err(PricingError::SubscriptionAlreadyActive);
        }

        subscriptions.push(subscription);
        Ok(())
    }

    /// Get user subscriptions
    pub fn get_user_subscriptions(&self, user_id: Uuid) -> PricingResult<Vec<UserSubscription>> {
        let user_subscriptions = self
            .user_subscriptions
            .read()
            .map_err(|e| PricingError::PaymentGatewayError(format!("Lock error: {}", e)))?;

        Ok(user_subscriptions
            .get(&user_id)
            .cloned()
            .unwrap_or_default())
    }

    /// Calculate base price with user count multiplier
    fn calculate_base_price(
        &self,
        tier_config: &TierConfig,
        cycle: &BillingCycle,
        user_count: u32,
    ) -> f64 {
        let base_price = match cycle {
            BillingCycle::Monthly => tier_config.price_usd,
            BillingCycle::Annual => tier_config.price_usd * 12.0,
            BillingCycle::OneTime => tier_config.price_usd,
            BillingCycle::PerformanceBased => tier_config.price_usd, // Will be calculated differently
        };

        // For per-seat pricing, multiply by user count
        let max_users = tier_config.max_users.unwrap_or(1);
        let multiplier = if max_users > 1 {
            user_count as f64
        } else {
            1.0
        };

        base_price * multiplier
    }

    /// Convert USD to local currency
    fn convert_currency(&self, price_usd: f64, currency: &str) -> f64 {
        let currency_rates = self
            .currency_rates
            .read()
            .unwrap_or_else(|e| e.into_inner());
        let rate = currency_rates.get(currency).copied().unwrap_or(1.0);
        price_usd * rate
    }

    /// Calculate discount based on billing cycle
    fn calculate_discount(&self, cycle: &BillingCycle) -> Option<f64> {
        match cycle {
            BillingCycle::Annual => Some(0.17), // 17% discount for annual
            BillingCycle::Monthly => None,
            BillingCycle::OneTime => None,
            BillingCycle::PerformanceBased => None,
        }
    }

    // Product-specific pricing configurations based on 2026 market data

    fn family_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Free,
            TierConfig {
                price_usd: 0.0,
                description: "Lo esencial para empezar".to_string(),
                features: vec![
                    "1 dispositivo".to_string(),
                    "7 días de historial".to_string(),
                    "1 regla de horario".to_string(),
                    "Reportes semanales".to_string(),
                ],
                max_users: Some(1),
                billing_cycles: vec![BillingCycle::Monthly],
                trial_days: None,
            },
        );

        tiers.insert(
            SubscriptionTier::Premium,
            TierConfig {
                price_usd: 5.99,
                description: "Control parental completo".to_string(),
                features: vec![
                    "Dispositivos ilimitados".to_string(),
                    "Historial completo".to_string(),
                    "Horarios personalizados".to_string(),
                    "Reportes diarios".to_string(),
                    "Filtrado avanzado".to_string(),
                ],
                max_users: Some(5),
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(7),
            },
        );

        tiers.insert(
            SubscriptionTier::Enterprise,
            TierConfig {
                price_usd: 29.99,
                description: "Para familias extensas".to_string(),
                features: vec![
                    "Todo Premium".to_string(),
                    "Soporte prioritario".to_string(),
                    "Consultoría parental".to_string(),
                ],
                max_users: Some(10),
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(14),
            },
        );

        ProductPricing {
            product_type: ProductType::FamilyDigital,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
            custom_pricing_enabled: false,
        }
    }

    fn school_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Free,
            TierConfig {
                price_usd: 0.0,
                description: "Piloto de 60 días".to_string(),
                features: vec![
                    "Hasta 100 estudiantes".to_string(),
                    "Panel para profesores".to_string(),
                    "Reportes básicos".to_string(),
                ],
                max_users: Some(100),
                billing_cycles: vec![BillingCycle::Annual],
                trial_days: Some(60),
            },
        );

        tiers.insert(
            SubscriptionTier::Basic,
            TierConfig {
                price_usd: 1.50,
                description: "$1.50 por alumno/año".to_string(),
                features: vec![
                    "Panel completo".to_string(),
                    "Reportes avanzados".to_string(),
                    "Puntos Champions".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Annual],
                trial_days: None,
            },
        );

        ProductPricing {
            product_type: ProductType::SchoolEducation,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::Annual],
            custom_pricing_enabled: true,
        }
    }

    fn enterprise_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Basic,
            TierConfig {
                price_usd: 8.00,
                description: "10-50 employees".to_string(),
                features: vec![
                    "Employee wellbeing".to_string(),
                    "Basic ESG reporting".to_string(),
                    "Manager dashboard".to_string(),
                ],
                max_users: Some(50),
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(7),
            },
        );

        tiers.insert(
            SubscriptionTier::Premium,
            TierConfig {
                price_usd: 6.50,
                description: "51-250 employees".to_string(),
                features: vec![
                    "Advanced analytics".to_string(),
                    "Full ESG compliance".to_string(),
                    "API access".to_string(),
                ],
                max_users: Some(250),
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(14),
            },
        );

        tiers.insert(
            SubscriptionTier::Enterprise,
            TierConfig {
                price_usd: 5.00,
                description: "251-1000 employees".to_string(),
                features: vec![
                    "Custom integrations".to_string(),
                    "Dedicated support".to_string(),
                    "Audit-ready reporting".to_string(),
                ],
                max_users: Some(1000),
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(30),
            },
        );

        ProductPricing {
            product_type: ProductType::EnterpriseCorporate,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
            custom_pricing_enabled: true,
        }
    }

    fn government_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Custom,
            TierConfig {
                price_usd: 0.0,
                description: "Custom pricing for government".to_string(),
                features: vec![
                    "Large-scale deployment".to_string(),
                    "Custom compliance".to_string(),
                    "Government SLA".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Annual],
                trial_days: Some(90),
            },
        );

        ProductPricing {
            product_type: ProductType::GovernmentPublic,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::Annual],
            custom_pricing_enabled: true,
        }
    }

    fn healthcare_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Basic,
            TierConfig {
                price_usd: 50.00,
                description: "Healthcare staff wellbeing".to_string(),
                features: vec![
                    "Burnout detection".to_string(),
                    "Human risk management".to_string(),
                    "Security awareness".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(30),
            },
        );

        tiers.insert(
            SubscriptionTier::Premium,
            TierConfig {
                price_usd: 150.00,
                description: "Advanced healthcare analytics".to_string(),
                features: vec![
                    "HIPAA compliance".to_string(),
                    "Advanced security".to_string(),
                    "Regulatory reporting".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(30),
            },
        );

        ProductPricing {
            product_type: ProductType::HealthcareHospital,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
            custom_pricing_enabled: true,
        }
    }

    fn casino_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Custom,
            TierConfig {
                price_usd: 0.0,
                description: "Performance-based pricing".to_string(),
                features: vec![
                    "Eco-Dimming 4K screens".to_string(),
                    "Energy management".to_string(),
                    "70/30 savings split".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::PerformanceBased],
                trial_days: Some(60),
            },
        );

        ProductPricing {
            product_type: ProductType::CasinoEcoDimming,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::PerformanceBased],
            custom_pricing_enabled: true,
        }
    }

    fn retail_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Basic,
            TierConfig {
                price_usd: 8.00,
                description: "Retail employee productivity".to_string(),
                features: vec![
                    "Turnover reduction".to_string(),
                    "Operational efficiency".to_string(),
                    "Basic analytics".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(14),
            },
        );

        tiers.insert(
            SubscriptionTier::Premium,
            TierConfig {
                price_usd: 15.00,
                description: "Advanced retail analytics".to_string(),
                features: vec![
                    "AI scheduling".to_string(),
                    "Inventory optimization".to_string(),
                    "Custom integrations".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(30),
            },
        );

        ProductPricing {
            product_type: ProductType::RetailCommerce,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
            custom_pricing_enabled: true,
        }
    }

    fn office_pricing() -> ProductPricing {
        let mut tiers = HashMap::new();

        tiers.insert(
            SubscriptionTier::Basic,
            TierConfig {
                price_usd: 50.00,
                description: "Office productivity & wellbeing".to_string(),
                features: vec![
                    "Burnout prevention".to_string(),
                    "Digital overload detection".to_string(),
                    "Basic security".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(30),
            },
        );

        tiers.insert(
            SubscriptionTier::Premium,
            TierConfig {
                price_usd: 200.00,
                description: "Enterprise office suite".to_string(),
                features: vec![
                    "Advanced security".to_string(),
                    "ESG compliance".to_string(),
                    "API access".to_string(),
                ],
                max_users: None,
                billing_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
                trial_days: Some(30),
            },
        );

        ProductPricing {
            product_type: ProductType::OfficeProductivity,
            currency: "USD".to_string(),
            tiers,
            supported_cycles: vec![BillingCycle::Monthly, BillingCycle::Annual],
            custom_pricing_enabled: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_family_pricing() {
        let engine = MultiProductPricingEngine::new();

        let request = PricingRequest {
            product_type: ProductType::FamilyDigital,
            tier: SubscriptionTier::Premium,
            billing_cycle: BillingCycle::Monthly,
            user_count: 1,
            currency: "USD".to_string(),
        };

        let response = engine.calculate_pricing(request).unwrap();
        assert_eq!(response.price_usd, 5.99);
        assert_eq!(response.trial_available, true);
        assert_eq!(response.trial_days, Some(7));
    }

    #[test]
    fn test_healthcare_pricing() {
        let engine = MultiProductPricingEngine::new();

        let request = PricingRequest {
            product_type: ProductType::HealthcareHospital,
            tier: SubscriptionTier::Basic,
            billing_cycle: BillingCycle::Monthly,
            user_count: 1,
            currency: "USD".to_string(),
        };

        let response = engine.calculate_pricing(request).unwrap();
        assert_eq!(response.price_usd, 50.0); // $50 per employee
        assert_eq!(response.trial_available, true);
    }

    #[test]
    fn test_casino_performance_pricing() {
        let engine = MultiProductPricingEngine::new();

        let request = PricingRequest {
            product_type: ProductType::CasinoEcoDimming,
            tier: SubscriptionTier::Custom,
            billing_cycle: BillingCycle::PerformanceBased,
            user_count: 1,
            currency: "USD".to_string(),
        };

        let response = engine.calculate_pricing(request).unwrap();
        assert_eq!(response.price_usd, 0.0); // Performance-based, calculated later
        assert_eq!(response.billing_cycle, BillingCycle::PerformanceBased);
    }
}
