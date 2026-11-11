//! Context Detection Module
//!
//! Detects and manages context types for ByeBut platform:
//! - Family context (web registration)
//! - Enterprise context (B2B contact)
//! - Government context (B2B contact)
//! - Device counting for pricing
//! - Dashboard configuration based on context

use anyhow::Result;
use serde::{Deserialize, Serialize};

/// Context types for ByeBut platform
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ContextType {
    Family,               // Familias - web registration
    EnterpriseSoftware,   // Empresas de software - B2B
    EnterpriseRemote,     // Trabajo remoto - B2B
    EnterpriseOffice,     // Oficinas corporativas - B2B
    EnterpriseCallCenter, // Call centers - B2B
    EnterpriseFinancial,  // Aseguradoras/financieras - B2B
    School,               // Escuelas - B2B
    Government,           // Gobierno - B2B
}

/// User context information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserContext {
    pub user_id: String,
    pub context_type: ContextType,
    pub organization_name: Option<String>,
    pub organization_size: Option<OrganizationSize>,
    pub device_count: u32,
    pub registration_method: RegistrationMethod,
}

/// Organization size for pricing
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum OrganizationSize {
    Small,      // 1-50 employees
    Medium,     // 51-500 employees
    Large,      // 501-5000 employees
    Enterprise, // 5000+ employees
}

/// Registration method
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RegistrationMethod {
    WebFamily,  // Web registration - families
    B2BContact, // B2B contact - enterprises/government
    Trial,      // Trial period
}

/// Dashboard configuration based on context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardConfig {
    pub context_type: ContextType,
    pub available_features: Vec<String>,
    pub pricing_model: PricingModel,
    pub kpi_categories: Vec<String>,
    pub theme: String,
}

/// Pricing model based on context
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricingModel {
    pub model_type: PricingType,
    pub base_price: f64,
    pub device_price: f64,
    pub billing_cycle: BillingCycle,
    pub max_devices_included: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PricingType {
    FamilySubscription, // Monthly subscription
    EnterpriseLicense,  // Annual license + setup fee
    GovernmentContract, // Custom contract
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BillingCycle {
    Monthly,
    Annual,
    Custom,
}

/// Context Detection Engine
pub struct ContextDetectionEngine {
    context_rules: Vec<ContextRule>,
}

struct ContextRule {
    context_type: ContextType,
    keywords: Vec<String>,
    required_fields: Vec<String>,
}

impl ContextDetectionEngine {
    pub fn new() -> Self {
        Self {
            context_rules: vec![
                ContextRule {
                    context_type: ContextType::Family,
                    keywords: vec![
                        "familia".to_string(),
                        "padres".to_string(),
                        "niños".to_string(),
                        "children".to_string(),
                        "parents".to_string(),
                    ],
                    required_fields: vec!["family_size".to_string()],
                },
                ContextRule {
                    context_type: ContextType::EnterpriseSoftware,
                    keywords: vec![
                        "software".to_string(),
                        "tech".to_string(),
                        "development".to_string(),
                        "programming".to_string(),
                        "desarrollo".to_string(),
                    ],
                    required_fields: vec![
                        "organization_name".to_string(),
                        "device_count".to_string(),
                    ],
                },
                ContextRule {
                    context_type: ContextType::EnterpriseRemote,
                    keywords: vec![
                        "remote".to_string(),
                        "home office".to_string(),
                        "teletrabajo".to_string(),
                        "remoto".to_string(),
                    ],
                    required_fields: vec![
                        "organization_name".to_string(),
                        "device_count".to_string(),
                    ],
                },
                ContextRule {
                    context_type: ContextType::EnterpriseOffice,
                    keywords: vec![
                        "oficina".to_string(),
                        "office".to_string(),
                        "corporate".to_string(),
                        "corporativo".to_string(),
                    ],
                    required_fields: vec![
                        "organization_name".to_string(),
                        "device_count".to_string(),
                    ],
                },
                ContextRule {
                    context_type: ContextType::EnterpriseCallCenter,
                    keywords: vec![
                        "call center".to_string(),
                        "callcentre".to_string(),
                        "atención".to_string(),
                        "soporte".to_string(),
                    ],
                    required_fields: vec![
                        "organization_name".to_string(),
                        "device_count".to_string(),
                    ],
                },
                ContextRule {
                    context_type: ContextType::EnterpriseFinancial,
                    keywords: vec![
                        "banco".to_string(),
                        "aseguradora".to_string(),
                        "financiera".to_string(),
                        "insurance".to_string(),
                        "bank".to_string(),
                    ],
                    required_fields: vec![
                        "organization_name".to_string(),
                        "device_count".to_string(),
                    ],
                },
                ContextRule {
                    context_type: ContextType::School,
                    keywords: vec![
                        "escuela".to_string(),
                        "educación".to_string(),
                        "colegio".to_string(),
                        "school".to_string(),
                        "education".to_string(),
                    ],
                    required_fields: vec!["school_name".to_string(), "student_count".to_string()],
                },
                ContextRule {
                    context_type: ContextType::Government,
                    keywords: vec![
                        "gobierno".to_string(),
                        "municipalidad".to_string(),
                        "servicio público".to_string(),
                        "government".to_string(),
                    ],
                    required_fields: vec![
                        "government_entity".to_string(),
                        "device_count".to_string(),
                    ],
                },
            ],
        }
    }

    /// Detect context from registration information
    pub fn detect_context(&self, registration_info: &RegistrationInfo) -> Result<ContextType> {
        let description_lower = registration_info.description.to_lowercase();

        for rule in &self.context_rules {
            // Check if keywords match
            let keyword_match = rule
                .keywords
                .iter()
                .any(|keyword| description_lower.contains(keyword));

            if keyword_match {
                // Check if required fields are present
                let has_required_fields = rule
                    .required_fields
                    .iter()
                    .all(|field| registration_info.metadata.get(field).is_some());

                if has_required_fields {
                    return Ok(rule.context_type);
                }
            }
        }

        // Default to Family if no specific context detected
        Ok(ContextType::Family)
    }

    /// Get dashboard configuration for context
    pub fn get_dashboard_config(&self, context_type: ContextType) -> DashboardConfig {
        match context_type {
            ContextType::Family => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "screen_time_tracking".to_string(),
                        "family_activity_monitoring".to_string(),
                        "device_limits".to_string(),
                        "gamification".to_string(),
                        "family_reports".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::FamilySubscription,
                        base_price: 9.99, // $9.99/month base
                        device_price: 0.0,
                        billing_cycle: BillingCycle::Monthly,
                        max_devices_included: 5,
                    },
                    kpi_categories: vec![
                        "screen_time".to_string(),
                        "family_time".to_string(),
                        "sleep_quality".to_string(),
                        "device_usage".to_string(),
                    ],
                    theme: "family_light".to_string(),
                }
            }
            ContextType::EnterpriseSoftware => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "productivity_monitoring".to_string(),
                        "code_quality_tracking".to_string(),
                        "device_management".to_string(),
                        "team_analytics".to_string(),
                        "enterprise_reports".to_string(),
                        "azure_integration".to_string(),
                        "github_integration".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::EnterpriseLicense,
                        base_price: 5000.0, // $5k setup fee
                        device_price: 25.0, // $25 per device/month
                        billing_cycle: BillingCycle::Annual,
                        max_devices_included: 0,
                    },
                    kpi_categories: vec![
                        "code_productivity".to_string(),
                        "bug_rate".to_string(),
                        "deployment_frequency".to_string(),
                        "team_velocity".to_string(),
                        "burnout_risk".to_string(),
                    ],
                    theme: "enterprise_dark".to_string(),
                }
            }
            ContextType::EnterpriseRemote => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "remote_work_monitoring".to_string(),
                        "laptop_management".to_string(),
                        "vpn_tracking".to_string(),
                        "productivity_analytics".to_string(),
                        "work_life_balance".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::EnterpriseLicense,
                        base_price: 3000.0, // $3k setup fee
                        device_price: 20.0, // $20 per device/month
                        billing_cycle: BillingCycle::Annual,
                        max_devices_included: 0,
                    },
                    kpi_categories: vec![
                        "remote_productivity".to_string(),
                        "work_hours".to_string(),
                        "response_time".to_string(),
                        "meetings_efficiency".to_string(),
                    ],
                    theme: "enterprise_blue".to_string(),
                }
            }
            ContextType::EnterpriseOffice => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "office_productivity".to_string(),
                        "device_management".to_string(),
                        "meeting_analytics".to_string(),
                        "team_collaboration".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::EnterpriseLicense,
                        base_price: 4000.0, // $4k setup fee
                        device_price: 22.0, // $22 per device/month
                        billing_cycle: BillingCycle::Annual,
                        max_devices_included: 0,
                    },
                    kpi_categories: vec![
                        "office_productivity".to_string(),
                        "meeting_efficiency".to_string(),
                        "collaboration_quality".to_string(),
                    ],
                    theme: "enterprise_gray".to_string(),
                }
            }
            ContextType::EnterpriseCallCenter => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "call_quality_monitoring".to_string(),
                        "agent_productivity".to_string(),
                        "distraction_tracking".to_string(),
                        "customer_satisfaction".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::EnterpriseLicense,
                        base_price: 2500.0, // $2.5k setup fee
                        device_price: 18.0, // $18 per device/month
                        billing_cycle: BillingCycle::Annual,
                        max_devices_included: 0,
                    },
                    kpi_categories: vec![
                        "call_quality".to_string(),
                        "response_time".to_string(),
                        "customer_satisfaction".to_string(),
                        "agent_productivity".to_string(),
                    ],
                    theme: "call_center_green".to_string(),
                }
            }
            ContextType::EnterpriseFinancial => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "data_security_monitoring".to_string(),
                        "compliance_tracking".to_string(),
                        "productivity_analytics".to_string(),
                        "risk_management".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::EnterpriseLicense,
                        base_price: 6000.0, // $6k setup fee
                        device_price: 30.0, // $30 per device/month
                        billing_cycle: BillingCycle::Annual,
                        max_devices_included: 0,
                    },
                    kpi_categories: vec![
                        "compliance_score".to_string(),
                        "security_incidents".to_string(),
                        "processing_efficiency".to_string(),
                        "data_quality".to_string(),
                    ],
                    theme: "financial_blue".to_string(),
                }
            }
            ContextType::School => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "classroom_monitoring".to_string(),
                        "student_focus_tracking".to_string(),
                        "teacher_productivity".to_string(),
                        "educational_analytics".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::EnterpriseLicense,
                        base_price: 1500.0, // $1.5k setup fee
                        device_price: 15.0, // $15 per device/month
                        billing_cycle: BillingCycle::Annual,
                        max_devices_included: 0,
                    },
                    kpi_categories: vec![
                        "student_engagement".to_string(),
                        "classroom_productivity".to_string(),
                        "digital_wellness".to_string(),
                    ],
                    theme: "education_orange".to_string(),
                }
            }
            ContextType::Government => {
                DashboardConfig {
                    context_type,
                    available_features: vec![
                        "service_quality_monitoring".to_string(),
                        "productivity_tracking".to_string(),
                        "compliance_reporting".to_string(),
                        "citizen_satisfaction".to_string(),
                    ],
                    pricing_model: PricingModel {
                        model_type: PricingType::GovernmentContract,
                        base_price: 10000.0, // $10k setup fee
                        device_price: 35.0,  // $35 per device/month
                        billing_cycle: BillingCycle::Custom,
                        max_devices_included: 0,
                    },
                    kpi_categories: vec![
                        "service_quality".to_string(),
                        "response_time".to_string(),
                        "citizen_satisfaction".to_string(),
                        "productivity".to_string(),
                    ],
                    theme: "government_blue".to_string(),
                }
            }
        }
    }

    /// Calculate pricing based on context and device count (SIMPLE PRODUCT PRICING)
    pub fn calculate_pricing(&self, context_type: ContextType, device_count: u32) -> PricingQuote {
        let config = self.get_dashboard_config(context_type);
        let pricing = config.pricing_model;

        let setup_fee = pricing.base_price;
        let monthly_device_cost = pricing.device_price * device_count as f64;
        let monthly_total_cost = monthly_device_cost; // No base monthly cost for enterprises
        let annual_total_cost = monthly_total_cost * 12.0;

        PricingQuote {
            context_type,
            device_count,
            setup_fee,
            monthly_device_cost,
            monthly_total_cost,
            annual_total_cost,
            billing_cycle: pricing.billing_cycle,
        }
    }
}

/// Registration information for context detection
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegistrationInfo {
    pub description: String,
    pub metadata: serde_json::Value,
}

/// Pricing quote for enterprises
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PricingQuote {
    pub context_type: ContextType,
    pub device_count: u32,
    pub setup_fee: f64,
    pub monthly_device_cost: f64,
    pub monthly_total_cost: f64,
    pub annual_total_cost: f64,
    pub billing_cycle: BillingCycle,
}

impl Default for ContextDetectionEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_family_context() {
        let engine = ContextDetectionEngine::new();
        let info = RegistrationInfo {
            description: "Familia con 2 hijos que quiere controlar tiempo de pantallas".to_string(),
            metadata: serde_json::json!({"family_size": 4}),
        };

        let context = engine.detect_context(&info).unwrap();
        assert_eq!(context, ContextType::Family);
    }

    #[test]
    fn test_detect_software_company_context() {
        let engine = ContextDetectionEngine::new();
        let info = RegistrationInfo {
            description: "Empresa de software con 50 desarrolladores".to_string(),
            metadata: serde_json::json!({"organization_name": "TechCorp", "device_count": 50}),
        };

        let context = engine.detect_context(&info).unwrap();
        assert_eq!(context, ContextType::EnterpriseSoftware);
    }

    #[test]
    fn test_pricing_calculation() {
        let engine = ContextDetectionEngine::new();
        let quote = engine.calculate_pricing(ContextType::EnterpriseSoftware, 100);

        assert_eq!(quote.device_count, 100);
        assert_eq!(quote.setup_fee, 5000.0);
        assert_eq!(quote.monthly_device_cost, 2500.0); // 100 * $25
        assert_eq!(quote.monthly_total_cost, 2500.0);
        assert_eq!(quote.annual_total_cost, 30000.0); // $2500 * 12
    }
}
