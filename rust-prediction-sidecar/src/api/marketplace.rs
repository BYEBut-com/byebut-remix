use actix_web::{web, HttpResponse, Responder};
use rust_shared_modules::marketplace::{CarbonMarketplace, MarketStats};
use serde::Deserialize;
use std::sync::Arc;

#[derive(Debug, Deserialize)]
pub struct ListCreditsRequest {
    pub seller_id: String,
    pub credits_amount: f64,
    pub price_usd_per_credit: f64,
    pub co2_offset_tonnes: f64,
}

pub struct MarketplaceState {
    pub marketplace: Arc<CarbonMarketplace>,
}

pub async fn list_credits(
    state: web::Data<MarketplaceState>,
    req: web::Json<ListCreditsRequest>,
) -> impl Responder {
    match state.marketplace.list_credits(
        req.seller_id.clone(),
        req.credits_amount,
        req.price_usd_per_credit,
        req.co2_offset_tonnes,
    ) {
        Ok(listing) => HttpResponse::Created().json(listing),
        Err(err) => HttpResponse::BadRequest().json(serde_json::json!({ "error": err })),
    }
}

pub async fn buy_credits() -> impl Responder {
    HttpResponse::NotImplemented().json(serde_json::json!({
        "error": "SETTLEMENT_UNAVAILABLE",
        "message": "Purchases are disabled until verified credit custody and payment settlement are integrated."
    }))
}

pub async fn get_listings(state: web::Data<MarketplaceState>) -> impl Responder {
    match state.marketplace.get_active_listings() {
        Ok(listings) => HttpResponse::Ok().json(listings),
        Err(error) => {
            HttpResponse::InternalServerError().json(serde_json::json!({ "error": error }))
        }
    }
}

pub async fn get_stats(state: web::Data<MarketplaceState>) -> impl Responder {
    let stats: Result<MarketStats, String> = state.marketplace.get_market_stats();
    match stats {
        Ok(stats) => HttpResponse::Ok().json(stats),
        Err(error) => {
            HttpResponse::InternalServerError().json(serde_json::json!({ "error": error }))
        }
    }
}

pub async fn health() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "module": "carbon-marketplace",
        "version": "1.0.0",
        "settlement_available": false,
        "storage_scope": "ephemeral_in_memory_demo"
    }))
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/marketplace")
            .route("/list", web::post().to(list_credits))
            .route("/buy", web::post().to(buy_credits))
            .route("/listings", web::get().to(get_listings))
            .route("/stats", web::get().to(get_stats))
            .route("/health", web::get().to(health)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{test, App};

    #[actix_web::test]
    async fn purchase_endpoint_fails_closed_without_settlement() {
        let market = Arc::new(CarbonMarketplace::new());
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(MarketplaceState {
                    marketplace: market.clone(),
                }))
                .configure(configure),
        )
        .await;

        let request = test::TestRequest::post()
            .uri("/api/v1/marketplace/buy")
            .to_request();
        let response = test::call_service(&app, request).await;
        assert_eq!(
            response.status(),
            actix_web::http::StatusCode::NOT_IMPLEMENTED
        );

        let listings = market
            .get_active_listings()
            .expect("market remains readable");
        assert!(listings.is_empty());
    }
}
