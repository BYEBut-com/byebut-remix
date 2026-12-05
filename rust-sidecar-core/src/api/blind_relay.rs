// BYEBUT PROPRIETARY - TRADE SECRET
// Blind Relay API Handlers

use crate::modules::blind_relay::{self, BlindRelayState};
use actix_web::{web, HttpResponse, Responder};
use std::sync::{Arc, Mutex};

pub async fn get_blind_relay_status(
    state: web::Data<Arc<Mutex<BlindRelayState>>>,
) -> impl Responder {
    let locked = match state.lock() {
        Ok(guard) => guard,
        Err(_) => {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "status": "error",
                "error": "Failed to acquire relay state lock"
            }));
        }
    };

    HttpResponse::Ok().json(serde_json::json!({
        "status": "ready",
        "service": "blind-relay",
        "active_sessions_count": locked.active_sessions_count(),
        "connected_devices_count": locked.connected_devices_count(),
        "zero_knowledge": true,
        "e2e_encryption": "SignalProtocol/X3DH",
        "version": env!("CARGO_PKG_VERSION")
    }))
}

pub fn configure(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/blind-relay")
            .route("/status", web::get().to(get_blind_relay_status))
            .route("/session", web::post().to(blind_relay::create_session))
            .route(
                "/session/{id}/stats",
                web::get().to(blind_relay::get_session_stats),
            ),
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{http::StatusCode, test, App};

    #[actix_web::test]
    async fn test_blind_relay_status_endpoint() {
        let state = Arc::new(Mutex::new(BlindRelayState::new()));
        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(state))
                .configure(configure),
        )
        .await;

        let req = test::TestRequest::get()
            .uri("/api/v1/blind-relay/status")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);
    }
}
