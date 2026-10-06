use actix_web::{web, HttpResponse, Scope};

fn analysis_not_implemented() -> HttpResponse {
    HttpResponse::NotImplemented().json(serde_json::json!({
        "success": false,
        "code": "NOT_IMPLEMENTED",
        "error": "File and image analysis are not implemented"
    }))
}

/// POST /api/v1/analyze/file - Analyze uploaded file
pub async fn analyze_file_endpoint() -> HttpResponse {
    analysis_not_implemented()
}

/// POST /api/v1/analyze/image - Analyze uploaded image
pub async fn analyze_image_endpoint() -> HttpResponse {
    analysis_not_implemented()
}

/// Configure analysis routes
pub fn configure_analysis_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/file", web::post().to(analyze_file_endpoint))
        .route("/image", web::post().to(analyze_image_endpoint));
}

/// Analysis routes scope
pub fn analysis_routes() -> Scope {
    web::scope("/api")
        .configure(configure_analysis_routes)
}
