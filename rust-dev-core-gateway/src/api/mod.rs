// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - API Module Root

pub mod dashboard;
pub mod health;
pub mod nexus;
pub mod websocket;

use actix_web::web;

fn gateway_scope() -> actix_web::Scope {
    web::scope("/gateway")
        .route("/summary", web::get().to(dashboard::get_dashboard_summary))
        .route("/metrics", web::get().to(dashboard::get_gateway_metrics))
        .route("/verify-chain", web::get().to(dashboard::get_chain_verify))
        .route("/debt", web::get().to(dashboard::get_debt_status))
        .route("/upstreams", web::get().to(dashboard::get_upstream_status))
        .route("/ws", web::get().to(websocket::ws_handler))
        // Nested /nexus within /gateway for backward compatibility
        .service(nexus_scope())
}

fn nexus_scope() -> actix_web::Scope {
    web::scope("/nexus")
        .route("/status", web::get().to(nexus::get_mesh_status))
        .route("/route", web::post().to(nexus::route_task))
        .route("/audit", web::post().to(nexus::audit_mesh))
        .route("/agents", web::get().to(nexus::list_agents))
        .route("/agents/register", web::post().to(nexus::register_agent))
        .route("/agents/heartbeat", web::post().to(nexus::update_heartbeat))
        .route("/tasks/poll", web::get().to(nexus::poll_tasks))
        .route("/tasks/result", web::post().to(nexus::report_task_result))
}

pub fn configure_api(cfg: &mut web::ServiceConfig) {
    // Canonical versioned endpoints: /api/v1/*
    cfg.service(
        web::scope("/api/v1")
            .service(gateway_scope())
            .service(nexus_scope())
            .service(web::scope("/subagents").service(nexus_scope())),
    );

    // Backward compatibility endpoints: /api/gateway/* and /nexus/*
    cfg.service(web::scope("/api").service(gateway_scope()));
    cfg.service(nexus_scope());
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::GatewayConfig;
    use crate::dispatcher::TaskDispatcher;
    use crate::proxy::ProxyState;
    use actix_web::{http::StatusCode, test, App};
    use std::sync::Arc;

    #[actix_web::test]
    async fn test_api_routes_canonical_and_compat() {
        let config = GatewayConfig::default();
        let proxy_state = Arc::new(ProxyState::new(config));
        let task_dispatcher = Arc::new(TaskDispatcher::new());

        let app = test::init_service(
            App::new()
                .app_data(web::Data::new(proxy_state))
                .app_data(web::Data::new(task_dispatcher))
                .configure(configure_api),
        )
        .await;

        // Canonical /api/v1/gateway/summary
        let req = test::TestRequest::get()
            .uri("/api/v1/gateway/summary")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);

        // Canonical /api/v1/nexus/status
        let req = test::TestRequest::get()
            .uri("/api/v1/nexus/status")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);

        // Canonical /api/v1/subagents/nexus/status
        let req = test::TestRequest::get()
            .uri("/api/v1/subagents/nexus/status")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);

        // Compat /api/gateway/summary
        let req = test::TestRequest::get()
            .uri("/api/gateway/summary")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);

        // Compat /nexus/status
        let req = test::TestRequest::get().uri("/nexus/status").to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), StatusCode::OK);
    }
}
