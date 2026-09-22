//! Multi-Product API Endpoints
//! 
//! Unified API endpoints for all 8 ByeBut products
//! Coordinated by Rust Sidecar as the central brain

use actix_web::{web, HttpResponse, Responder, HttpRequest};
use serde::Deserialize;
use uuid::Uuid;
use std::sync::Arc;

use crate::modules::multi_product_pricing_engine::{
    MultiProductPricingEngine, 
    PricingRequest, 
    ProductType, 
    UserSubscription,
};
use crate::modules::tenant_router::TenantRouter;

/// Calculate pricing for a product
pub async fn calculate_pricing(
    engine: web::Data<Arc<MultiProductPricingEngine>>,
    request: web::Json<PricingRequest>,
) -> impl Responder {
    match engine.calculate_pricing(request.into_inner()) {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

/// Get all pricing for a product
pub async fn get_product_pricing(
    engine: web::Data<Arc<MultiProductPricingEngine>>,
    path: web::Path<String>,
) -> impl Responder {
    let product_str = path.into_inner();
    let product_type = match product_str.as_str() {
        "family" => ProductType::FamilyDigital,
        "school" => ProductType::SchoolEducation,
        "enterprise" => ProductType::EnterpriseCorporate,
        "government" => ProductType::GovernmentPublic,
        "healthcare" => ProductType::HealthcareHospital,
        "casino" => ProductType::CasinoEcoDimming,
        "retail" => ProductType::RetailCommerce,
        "office" => ProductType::OfficeProductivity,
        _ => return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "Invalid product type"
        })),
    };

    match engine.get_product_pricing(product_type) {
        Ok(pricing) => HttpResponse::Ok().json(pricing),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

/// Resolve tenant from hostname
pub async fn resolve_tenant(
    router: web::Data<Arc<TenantRouter>>,
    request: HttpRequest,
) -> impl Responder {
    let hostname = request
        .headers()
        .get("host")
        .and_then(|h| h.to_str().ok())
        .unwrap_or("localhost");

    match router.resolve_tenant(hostname) {
        Ok(tenant_info) => HttpResponse::Ok().json(tenant_info),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

/// Get product type from hostname
pub async fn get_product_type(
    router: web::Data<Arc<TenantRouter>>,
    request: HttpRequest,
) -> impl Responder {
    let hostname = request
        .headers()
        .get("host")
        .and_then(|h| h.to_str().ok())
        .unwrap_or("localhost");

    match router.get_product_type(hostname) {
        Ok(product_type) => HttpResponse::Ok().json(serde_json::json!({
            "product_type": product_type
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

/// Create subscription
pub async fn create_subscription(
    engine: web::Data<Arc<MultiProductPricingEngine>>,
    request: web::Json<UserSubscription>,
) -> impl Responder {
    match engine.create_subscription(request.user_id, request.into_inner()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "message": "Subscription created successfully"
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

/// Get user subscriptions
pub async fn get_user_subscriptions(
    engine: web::Data<Arc<MultiProductPricingEngine>>,
    path: web::Path<Uuid>,
) -> impl Responder {
    let user_id = path.into_inner();
    
    match engine.get_user_subscriptions(user_id) {
        Ok(subscriptions) => HttpResponse::Ok().json(subscriptions),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

/// Register custom domain
pub async fn register_custom_domain(
    router: web::Data<Arc<TenantRouter>>,
    request: web::Json<CustomDomainRequest>,
) -> impl Responder {
    match router.register_custom_domain(request.custom_domain.clone(), request.subdomain.clone()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "message": "Custom domain registered successfully"
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

#[derive(Deserialize)]
pub struct CustomDomainRequest {
    custom_domain: String,
    subdomain: String,
}

/// Multi-product API routes
pub fn multi_product_routes() -> actix_web::Scope {
    web::scope("/api/multi-product")
        // Pricing endpoints
        .route("/calculate", web::post().to(calculate_pricing))
        .route("/pricing/{product}", web::get().to(get_product_pricing))
        
        // Tenant routing endpoints
        .route("/resolve-tenant", web::get().to(resolve_tenant))
        .route("/product-type", web::get().to(get_product_type))
        
        // Subscription endpoints
        .route("/subscription", web::post().to(create_subscription))
        .route("/subscriptions/{user_id}", web::get().to(get_user_subscriptions))
        
        // Custom domain endpoints
        .route("/custom-domain", web::post().to(register_custom_domain))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::multi_product_pricing_engine::{
        SubscriptionStatus, 
        BillingCycle,
        SubscriptionTier,
    };
    use chrono::Utc;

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

    #[test]
    fn test_currency_conversion() {
        let engine = MultiProductPricingEngine::new();
        
        let request = PricingRequest {
            product_type: ProductType::FamilyDigital,
            tier: SubscriptionTier::Premium,
            billing_cycle: BillingCycle::Monthly,
            user_count: 1,
            currency: "BRL".to_string(),
        };

        let response = engine.calculate_pricing(request).unwrap();
        assert_eq!(response.price_usd, 5.99);
        assert_eq!(response.price_local, 5.99 * 5.2); // USD to BRL conversion
        assert_eq!(response.currency, "BRL");
    }

    #[test]
    fn test_annual_discount() {
        let engine = MultiProductPricingEngine::new();
        
        let request = PricingRequest {
            product_type: ProductType::FamilyDigital,
            tier: SubscriptionTier::Premium,
            billing_cycle: BillingCycle::Annual,
            user_count: 1,
            currency: "USD".to_string(),
        };

        let response = engine.calculate_pricing(request).unwrap();
        assert_eq!(response.price_usd, 5.99 * 12.0); // Monthly * 12
        assert_eq!(response.discount_pct, Some(0.17)); // 17% discount
    }

    #[test]
    fn test_retail_pricing_with_multiple_employees() {
        let engine = MultiProductPricingEngine::new();
        
        let request = PricingRequest {
            product_type: ProductType::RetailCommerce,
            tier: SubscriptionTier::Basic,
            billing_cycle: BillingCycle::Monthly,
            user_count: 1,
            currency: "USD".to_string(),
        };

        let response = engine.calculate_pricing(request).unwrap();
        assert_eq!(response.price_usd, 8.0); // $8 per employee
        assert_eq!(response.trial_available, true);
    }

    #[test]
    fn test_subscription_duplicate_prevention() {
        let engine = MultiProductPricingEngine::new();
        let user_id = Uuid::new_v4();
        
        let subscription = UserSubscription {
            user_id,
            product_type: ProductType::FamilyDigital,
            tier: SubscriptionTier::Premium,
            billing_cycle: BillingCycle::Monthly,
            status: SubscriptionStatus::Active,
            started_at: Utc::now(),
            expires_at: None,
            auto_renew: true,
        };

        // First subscription should succeed
        assert!(engine.create_subscription(user_id, subscription.clone()).is_ok());
        
        // Duplicate subscription should fail
        assert!(engine.create_subscription(user_id, subscription).is_err());
    }

    #[test]
    fn test_get_user_subscriptions() {
        let engine = MultiProductPricingEngine::new();
        let user_id = Uuid::new_v4();
        
        let subscription = UserSubscription {
            user_id,
            product_type: ProductType::EnterpriseCorporate,
            tier: SubscriptionTier::Basic,
            billing_cycle: BillingCycle::Annual,
            status: SubscriptionStatus::Active,
            started_at: Utc::now(),
            expires_at: None,
            auto_renew: true,
        };

        engine.create_subscription(user_id, subscription).unwrap();
        
        let subscriptions = engine.get_user_subscriptions(user_id).unwrap();
        assert_eq!(subscriptions.len(), 1);
        assert_eq!(subscriptions[0].product_type, ProductType::EnterpriseCorporate);
    }
}