// BYEBUT PROPRIETARY - TRADE SECRET
// Wellness & Curfew API Handlers

use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::Serialize;

#[derive(Serialize)]
pub struct CurfewStatusResponse {
    pub status: &'static str,
    pub is_active: bool,
    pub strict_mode: bool,
    pub minutes_remaining: u64,
    pub message: &'static str,
    pub timestamp: String,
}

pub async fn get_curfew_status() -> impl Responder {
    HttpResponse::Ok().json(CurfewStatusResponse {
        status: "inactive",
        is_active: false,
        strict_mode: false,
        minutes_remaining: 0,
        message: "No active curfew enforcement currently in session",
        timestamp: Utc::now().to_rfc3339(),
    })
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/wellness")
            .route("/curfew/status", web::get().to(get_curfew_status)),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn test_curfew_status_endpoint() {
        let app = test::init_service(App::new().configure(configure)).await;
        let req = test::TestRequest::get()
            .uri("/api/v1/wellness/curfew/status")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);
    }
}

