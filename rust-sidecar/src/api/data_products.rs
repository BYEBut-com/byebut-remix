//! Data Products API
//!
//! Endpoints for:
//! - Listing available data products
//! - Purchasing data products
//! - Accessing purchased insights
//! - Managing data product licenses

use crate::data_aggregation::LicenseManager;
use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use std::sync::Arc;

/// Data product listing
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataProduct {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    pub target_audience: String,
    pub price: f64,
    pub pricing_model: String,
    pub is_active: bool,
}

/// Data product purchase request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataProductPurchase {
    pub product_id: String,
    pub organization_id: String,
    pub license_type: String, // 'single_use', 'annual', 'unlimited'
}

/// Data product purchase response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataProductPurchaseResponse {
    pub success: bool,
    pub license_key: String,
    pub expires_at: Option<String>,
    pub access_url: String,
}

/// Insight request
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InsightRequest {
    pub license_key: String,
    pub insight_type: String,
    pub filters: serde_json::Value,
}

/// Insight response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InsightResponse {
    pub insight_type: String,
    pub data: serde_json::Value,
    pub metadata: serde_json::Value,
}

/// List available data products
pub async fn list_data_products() -> impl Responder {
    let products = vec![
        DataProduct {
            id: "benchmark_productivity_2026".to_string(),
            name: "Productivity Benchmark 2026".to_string(),
            description: "Compare your organization's productivity with industry averages"
                .to_string(),
            category: "benchmarking".to_string(),
            target_audience: "enterprise".to_string(),
            price: 50000.0,
            pricing_model: "annual".to_string(),
            is_active: true,
        },
        DataProduct {
            id: "burnout_analysis_enterprise".to_string(),
            name: "Enterprise Burnout Analysis".to_string(),
            description: "Analyze burnout risk across departments with AI insights".to_string(),
            category: "wellness".to_string(),
            target_audience: "enterprise".to_string(),
            price: 75000.0,
            pricing_model: "annual".to_string(),
            is_active: true,
        },
        DataProduct {
            id: "education_wellness_report".to_string(),
            name: "Education Wellness Report".to_string(),
            description: "Digital wellness insights for schools and districts".to_string(),
            category: "education".to_string(),
            target_audience: "school".to_string(),
            price: 30000.0,
            pricing_model: "annual".to_string(),
            is_active: true,
        },
        DataProduct {
            id: "government_service_efficiency".to_string(),
            name: "Government Service Efficiency".to_string(),
            description: "Benchmark public service efficiency across municipalities".to_string(),
            category: "government".to_string(),
            target_audience: "government".to_string(),
            price: 100000.0,
            pricing_model: "annual".to_string(),
            is_active: true,
        },
    ];

    HttpResponse::Ok().json(products)
}

/// Purchase a data product
pub async fn purchase_data_product(
    req: web::Json<DataProductPurchase>,
    license_manager: web::Data<Arc<LicenseManager>>,
) -> impl Responder {
    // En producción, esto procesaría el pago y generaría la licencia
    let license_type = match req.license_type.as_str() {
        "single_use" => crate::data_aggregation::LicenseType::SingleUse,
        "annual" => crate::data_aggregation::LicenseType::Annual,
        "unlimited" => crate::data_aggregation::LicenseType::Unlimited,
        _ => crate::data_aggregation::LicenseType::Annual,
    };

    match license_manager
        .generate_license(
            req.product_id.clone(),
            req.organization_id.clone(),
            license_type,
        )
        .await
    {
        Ok(license) => {
            let expires_at = license
                .expires_at
                .and_then(|t| chrono::DateTime::from_timestamp(t, 0))
                .map(|dt| dt.to_rfc3339());

            HttpResponse::Ok().json(DataProductPurchaseResponse {
                success: true,
                license_key: license.license_key.clone(),
                expires_at,
                access_url: format!("/api/data-products/insights/{}", license.license_key),
            })
        }
        Err(_) => HttpResponse::InternalServerError().json(serde_json::json!({
            "success": false,
            "error": "Failed to generate license"
        })),
    }
}

/// Get insights (with license validation)
pub async fn get_insights(
    req: web::Json<InsightRequest>,
    license_manager: web::Data<Arc<LicenseManager>>,
) -> impl Responder {
    // Validate license
    let is_valid = license_manager.validate_license(&req.license_key).await;

    if is_valid.is_err() || !is_valid.unwrap() {
        return HttpResponse::Unauthorized().json(serde_json::json!({
            "error": "Invalid or expired license"
        }));
    }

    // Increment access count
    let _ = license_manager.increment_access(&req.license_key).await;

    // En producción, esto validaría la licencia y generaría insights reales
    let insight_data = serde_json::json!({
        "organization_rank": "Top 15%",
        "industry_median": 0.72,
        "your_score": 0.88,
        "comparison": "Your organization's productivity is 22% above industry median",
        "recommendations": [
            "Your engineering team shows excellent deep work metrics",
            "Consider expanding your meeting-free hours policy to other departments"
        ]
    });

    HttpResponse::Ok().json(InsightResponse {
        insight_type: req.insight_type.clone(),
        data: insight_data,
        metadata: serde_json::json!({
            "generated_at": chrono::Utc::now().to_rfc3339(),
            "data_points": 1500,
            "period": "Q3 2026"
        }),
    })
}

/// Data products routes
pub fn data_products_routes() -> actix_web::Scope {
    web::scope("/data-products")
        .route("/list", web::get().to(list_data_products))
        .route("/purchase", web::post().to(purchase_data_product))
        .route("/insights", web::post().to(get_insights))
}
