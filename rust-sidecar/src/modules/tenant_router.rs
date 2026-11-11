//! Tenant Router
//!
//! Coordina routing de subdominios a productos específicos
//! Detecta subdominio y rutea al producto correcto
//! Basado en Next.js multi-tenant architecture 2026

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use thiserror::Error;

use super::multi_product_pricing_engine::ProductType;

#[derive(Error, Debug)]
pub enum TenantRouterError {
    #[error("Invalid subdomain: {0}")]
    InvalidSubdomain(String),

    #[error("Product not configured for subdomain: {0}")]
    ProductNotConfigured(String),

    #[error("Domain not found: {0}")]
    DomainNotFound(String),
}

pub type TenantRouterResult<T> = Result<T, TenantRouterError>;

/// Subdomain to product mapping
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubdomainMapping {
    pub subdomain: String,
    pub product_type: ProductType,
    pub tenant_id: String,
    pub custom_domain: Option<String>,
}

/// Tenant information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TenantInfo {
    pub tenant_id: String,
    pub product_type: ProductType,
    pub organization_id: String,
    pub branding: TenantBranding,
    pub configuration: TenantConfiguration,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TenantBranding {
    pub company_name: String,
    pub logo_url: Option<String>,
    pub primary_color: String,
    pub secondary_color: String,
    pub custom_css: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TenantConfiguration {
    pub features_enabled: Vec<String>,
    pub max_users: u32,
    pub storage_mode: String,
    pub api_rate_limit: u32,
    pub custom_integrations: Vec<String>,
}

/// Tenant Router - coordinates subdomain routing
pub struct TenantRouter {
    subdomain_mappings: Arc<RwLock<HashMap<String, SubdomainMapping>>>,
    custom_domains: Arc<RwLock<HashMap<String, String>>>, // custom domain -> subdomain
    tenant_configs: Arc<RwLock<HashMap<String, TenantInfo>>>,
}

impl Default for TenantRouter {
    fn default() -> Self {
        Self::new()
    }
}

impl TenantRouter {
    pub fn new() -> Self {
        let mut subdomain_mappings = HashMap::new();

        // Initialize subdomain mappings for all 8 products
        subdomain_mappings.insert(
            "familydigital".to_string(),
            SubdomainMapping {
                subdomain: "familydigital".to_string(),
                product_type: ProductType::FamilyDigital,
                tenant_id: "family_default".to_string(),
                custom_domain: None,
            },
        );

        subdomain_mappings.insert(
            "school".to_string(),
            SubdomainMapping {
                subdomain: "school".to_string(),
                product_type: ProductType::SchoolEducation,
                tenant_id: "school_default".to_string(),
                custom_domain: None,
            },
        );

        subdomain_mappings.insert(
            "enterprise".to_string(),
            SubdomainMapping {
                subdomain: "enterprise".to_string(),
                product_type: ProductType::EnterpriseCorporate,
                tenant_id: "enterprise_default".to_string(),
                custom_domain: None,
            },
        );

        subdomain_mappings.insert(
            "government".to_string(),
            SubdomainMapping {
                subdomain: "government".to_string(),
                product_type: ProductType::GovernmentPublic,
                tenant_id: "government_default".to_string(),
                custom_domain: None,
            },
        );

        subdomain_mappings.insert(
            "healthcare".to_string(),
            SubdomainMapping {
                subdomain: "healthcare".to_string(),
                product_type: ProductType::HealthcareHospital,
                tenant_id: "healthcare_default".to_string(),
                custom_domain: None,
            },
        );

        subdomain_mappings.insert(
            "casino".to_string(),
            SubdomainMapping {
                subdomain: "casino".to_string(),
                product_type: ProductType::CasinoEcoDimming,
                tenant_id: "casino_default".to_string(),
                custom_domain: None,
            },
        );

        subdomain_mappings.insert(
            "retail".to_string(),
            SubdomainMapping {
                subdomain: "retail".to_string(),
                product_type: ProductType::RetailCommerce,
                tenant_id: "retail_default".to_string(),
                custom_domain: None,
            },
        );

        subdomain_mappings.insert(
            "office".to_string(),
            SubdomainMapping {
                subdomain: "office".to_string(),
                product_type: ProductType::OfficeProductivity,
                tenant_id: "office_default".to_string(),
                custom_domain: None,
            },
        );

        let mut tenant_configs = HashMap::new();

        // Initialize default tenant configs
        tenant_configs.insert("family_default".to_string(), Self::default_family_config());
        tenant_configs.insert("school_default".to_string(), Self::default_school_config());
        tenant_configs.insert(
            "enterprise_default".to_string(),
            Self::default_enterprise_config(),
        );
        tenant_configs.insert(
            "government_default".to_string(),
            Self::default_government_config(),
        );
        tenant_configs.insert(
            "healthcare_default".to_string(),
            Self::default_healthcare_config(),
        );
        tenant_configs.insert("casino_default".to_string(), Self::default_casino_config());
        tenant_configs.insert("retail_default".to_string(), Self::default_retail_config());
        tenant_configs.insert("office_default".to_string(), Self::default_office_config());

        Self {
            subdomain_mappings: Arc::new(RwLock::new(subdomain_mappings)),
            custom_domains: Arc::new(RwLock::new(HashMap::new())),
            tenant_configs: Arc::new(RwLock::new(tenant_configs)),
        }
    }

    /// Resolve tenant from hostname
    pub fn resolve_tenant(&self, hostname: &str) -> TenantRouterResult<TenantInfo> {
        // Extract subdomain from hostname
        let subdomain = self.extract_subdomain(hostname)?;

        let mappings = self
            .subdomain_mappings
            .read()
            .map_err(|e| TenantRouterError::ProductNotConfigured(format!("Lock error: {}", e)))?;

        let mapping = mappings
            .get(&subdomain)
            .ok_or_else(|| TenantRouterError::ProductNotConfigured(subdomain.clone()))?;

        let tenant_configs = self
            .tenant_configs
            .read()
            .map_err(|e| TenantRouterError::ProductNotConfigured(format!("Lock error: {}", e)))?;

        let tenant_info = tenant_configs
            .get(&mapping.tenant_id)
            .ok_or_else(|| TenantRouterError::ProductNotConfigured(mapping.tenant_id.clone()))?;

        Ok(tenant_info.clone())
    }

    /// Register custom domain for tenant
    pub fn register_custom_domain(
        &self,
        custom_domain: String,
        subdomain: String,
    ) -> TenantRouterResult<()> {
        let mut custom_domains = self
            .custom_domains
            .write()
            .map_err(|e| TenantRouterError::ProductNotConfigured(format!("Lock error: {}", e)))?;

        custom_domains.insert(custom_domain, subdomain);
        Ok(())
    }

    /// Get product type from hostname
    pub fn get_product_type(&self, hostname: &str) -> TenantRouterResult<ProductType> {
        let subdomain = self.extract_subdomain(hostname)?;

        let mappings = self
            .subdomain_mappings
            .read()
            .map_err(|e| TenantRouterError::ProductNotConfigured(format!("Lock error: {}", e)))?;

        let mapping = mappings
            .get(&subdomain)
            .ok_or_else(|| TenantRouterError::ProductNotConfigured(subdomain.clone()))?;

        Ok(mapping.product_type.clone())
    }

    /// Extract subdomain from hostname
    fn extract_subdomain(&self, hostname: &str) -> TenantRouterResult<String> {
        // Handle localhost for development
        if hostname == "localhost" || hostname.starts_with("127.0.0.1") {
            return Ok("familydigital".to_string()); // Default to family for local dev
        }

        // Parse hostname to extract subdomain
        let parts: Vec<&str> = hostname.split('.').collect();

        if parts.len() < 2 {
            return Err(TenantRouterError::InvalidSubdomain(hostname.to_string()));
        }

        // Subdomain is the first part
        let subdomain = parts[0].to_lowercase();

        // Validate subdomain
        if subdomain.is_empty() || subdomain == "www" {
            return Err(TenantRouterError::InvalidSubdomain(hostname.to_string()));
        }

        Ok(subdomain)
    }

    /// Update tenant configuration
    pub fn update_tenant_config(
        &self,
        tenant_id: String,
        config: TenantInfo,
    ) -> TenantRouterResult<()> {
        let mut tenant_configs = self
            .tenant_configs
            .write()
            .map_err(|e| TenantRouterError::ProductNotConfigured(format!("Lock error: {}", e)))?;

        tenant_configs.insert(tenant_id, config);
        Ok(())
    }

    // Default tenant configurations for each product

    fn default_family_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "family_default".to_string(),
            product_type: ProductType::FamilyDigital,
            organization_id: "org_family_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Family".to_string(),
                logo_url: None,
                primary_color: "#10B981".to_string(),
                secondary_color: "#059669".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "parental_controls".to_string(),
                    "screen_time_management".to_string(),
                    "content_filtering".to_string(),
                    "activity_reports".to_string(),
                ],
                max_users: 5,
                storage_mode: "hybrid".to_string(),
                api_rate_limit: 100,
                custom_integrations: vec![],
            },
        }
    }

    fn default_school_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "school_default".to_string(),
            product_type: ProductType::SchoolEducation,
            organization_id: "org_school_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Education".to_string(),
                logo_url: None,
                primary_color: "#3B82F6".to_string(),
                secondary_color: "#1D4ED8".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "classroom_management".to_string(),
                    "student_monitoring".to_string(),
                    "champions_program".to_string(),
                    "teacher_dashboard".to_string(),
                ],
                max_users: 1000,
                storage_mode: "cloud".to_string(),
                api_rate_limit: 500,
                custom_integrations: vec![
                    "google_classroom".to_string(),
                    "microsoft_teams".to_string(),
                ],
            },
        }
    }

    fn default_enterprise_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "enterprise_default".to_string(),
            product_type: ProductType::EnterpriseCorporate,
            organization_id: "org_enterprise_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Enterprise".to_string(),
                logo_url: None,
                primary_color: "#8B5CF6".to_string(),
                secondary_color: "#6D28D9".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "employee_wellbeing".to_string(),
                    "esg_reporting".to_string(),
                    "productivity_analytics".to_string(),
                    "security_management".to_string(),
                ],
                max_users: 10000,
                storage_mode: "cloud".to_string(),
                api_rate_limit: 1000,
                custom_integrations: vec![
                    "slack".to_string(),
                    "teams".to_string(),
                    "okta".to_string(),
                ],
            },
        }
    }

    fn default_government_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "government_default".to_string(),
            product_type: ProductType::GovernmentPublic,
            organization_id: "org_government_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Government".to_string(),
                logo_url: None,
                primary_color: "#DC2626".to_string(),
                secondary_color: "#B91C1C".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "large_scale_deployment".to_string(),
                    "compliance_reporting".to_string(),
                    "audit_trail".to_string(),
                    "security_clearance".to_string(),
                ],
                max_users: 100000,
                storage_mode: "cloud".to_string(),
                api_rate_limit: 5000,
                custom_integrations: vec![
                    "sso_government".to_string(),
                    "audit_systems".to_string(),
                ],
            },
        }
    }

    fn default_healthcare_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "healthcare_default".to_string(),
            product_type: ProductType::HealthcareHospital,
            organization_id: "org_healthcare_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Healthcare".to_string(),
                logo_url: None,
                primary_color: "#EC4899".to_string(),
                secondary_color: "#DB2777".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "burnout_detection".to_string(),
                    "human_risk_management".to_string(),
                    "security_awareness".to_string(),
                    "patient_data_protection".to_string(),
                ],
                max_users: 50000,
                storage_mode: "cloud".to_string(),
                api_rate_limit: 2000,
                custom_integrations: vec![
                    "epic".to_string(),
                    "cerner".to_string(),
                    "hipaa_compliance".to_string(),
                ],
            },
        }
    }

    fn default_casino_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "casino_default".to_string(),
            product_type: ProductType::CasinoEcoDimming,
            organization_id: "org_casino_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Casino Energy".to_string(),
                logo_url: None,
                primary_color: "#F59E0B".to_string(),
                secondary_color: "#D97706".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "eco_dimming_4k".to_string(),
                    "energy_management".to_string(),
                    "performance_monitoring".to_string(),
                    "savings_calculation".to_string(),
                ],
                max_users: 1000,
                storage_mode: "hybrid".to_string(),
                api_rate_limit: 500,
                custom_integrations: vec![
                    "building_management".to_string(),
                    "energy_meters".to_string(),
                ],
            },
        }
    }

    fn default_retail_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "retail_default".to_string(),
            product_type: ProductType::RetailCommerce,
            organization_id: "org_retail_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Retail".to_string(),
                logo_url: None,
                primary_color: "#10B981".to_string(),
                secondary_color: "#059669".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "turnover_reduction".to_string(),
                    "operational_efficiency".to_string(),
                    "employee_scheduling".to_string(),
                    "inventory_optimization".to_string(),
                ],
                max_users: 50000,
                storage_mode: "cloud".to_string(),
                api_rate_limit: 2000,
                custom_integrations: vec![
                    "pos_systems".to_string(),
                    "inventory_management".to_string(),
                ],
            },
        }
    }

    fn default_office_config() -> TenantInfo {
        TenantInfo {
            tenant_id: "office_default".to_string(),
            product_type: ProductType::OfficeProductivity,
            organization_id: "org_office_default".to_string(),
            branding: TenantBranding {
                company_name: "ByeBut Office".to_string(),
                logo_url: None,
                primary_color: "#6366F1".to_string(),
                secondary_color: "#4F46E5".to_string(),
                custom_css: None,
            },
            configuration: TenantConfiguration {
                features_enabled: vec![
                    "burnout_prevention".to_string(),
                    "digital_overload_detection".to_string(),
                    "security_integration".to_string(),
                    "esg_compliance".to_string(),
                ],
                max_users: 20000,
                storage_mode: "cloud".to_string(),
                api_rate_limit: 1500,
                custom_integrations: vec![
                    "microsoft_teams".to_string(),
                    "slack".to_string(),
                    "okta".to_string(),
                ],
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_subdomain_extraction() {
        let router = TenantRouter::new();

        assert_eq!(
            router
                .extract_subdomain("familydigital.byebut.com")
                .unwrap(),
            "familydigital"
        );
        assert_eq!(
            router.extract_subdomain("school.byebut.com").unwrap(),
            "school"
        );
        assert_eq!(
            router.extract_subdomain("enterprise.byebut.com").unwrap(),
            "enterprise"
        );
        assert!(router.extract_subdomain("www.byebut.com").is_err());
    }

    #[test]
    fn test_product_type_resolution() {
        let router = TenantRouter::new();

        assert_eq!(
            router.get_product_type("familydigital.byebut.com").unwrap(),
            ProductType::FamilyDigital
        );
        assert_eq!(
            router.get_product_type("healthcare.byebut.com").unwrap(),
            ProductType::HealthcareHospital
        );
        assert_eq!(
            router.get_product_type("casino.byebut.com").unwrap(),
            ProductType::CasinoEcoDimming
        );
    }

    #[test]
    fn test_localhost_fallback() {
        let router = TenantRouter::new();

        // Localhost should default to family
        assert_eq!(
            router.get_product_type("localhost").unwrap(),
            ProductType::FamilyDigital
        );
        assert_eq!(
            router.get_product_type("127.0.0.1").unwrap(),
            ProductType::FamilyDigital
        );
    }
}
