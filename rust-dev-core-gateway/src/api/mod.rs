// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - API Module Root

pub mod health;
pub mod dashboard;
pub mod websocket;
pub mod nexus;

use actix_web::web;

pub fn configure_api(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/gateway")
            .route("/summary", web::get().to(dashboard::get_dashboard_summary))
            .route("/upstreams", web::get().to(dashboard::get_upstream_status))
            .route("/ws", web::get().to(websocket::ws_handler))
            // NEXUS Mesh API endpoints
            .service(
                web::scope("/nexus")
                    .route("/status", web::get().to(nexus::get_mesh_status))
                    .route("/route", web::post().to(nexus::route_task))
                    .route("/audit", web::post().to(nexus::audit_mesh))
                    .route("/agents", web::get().to(nexus::list_agents))
                    .route("/agents/register", web::post().to(nexus::register_agent))
                    .route("/agents/heartbeat", web::post().to(nexus::update_heartbeat))
                    .route("/tasks/poll", web::get().to(nexus::poll_tasks))
                    .route("/tasks/result", web::post().to(nexus::report_task_result)),
            ),
    );
}
