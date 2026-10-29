//! Local-only, inert package catalog API.
//!
//! The application must provide initialized `PluginMarketplace` state and mount
//! `configure` under its existing API middleware. This API never fetches or
//! executes package contents.

use actix_web::{web, HttpResponse, Responder};
use serde::Serialize;
use tracing::error;

use crate::api::agent::AgentAuth;
use crate::modules::plugin_marketplace::{
    InstallLocalRequest, PluginMarketplace, PluginMarketplaceError,
};

const MAX_JSON_BODY_BYTES: usize = 16 * 1024 * 1024;

#[derive(Serialize)]
struct ErrorResponse {
    error: &'static str,
    message: String,
}

/// Creates and initializes the sidecar-local store without blocking Actix's
/// async worker. Startup code should propagate errors instead of serving an
/// uninitialized catalog.
pub async fn initialize_marketplace_state() -> Result<web::Data<PluginMarketplace>, String> {
    let marketplace = web::block(PluginMarketplace::initialize_sidecar_default)
        .await
        .map_err(|error| format!("plugin marketplace initialization worker failed: {error}"))?
        .map_err(|error| error.to_string())?;
    Ok(web::Data::new(marketplace))
}

/// Mount with `App::configure(plugins::configure)` after providing initialized
/// `web::Data<PluginMarketplace>` to the application.
pub fn configure(config: &mut web::ServiceConfig) {
    config.service(
        web::scope("/api/v1/plugins/marketplace")
            .app_data(web::JsonConfig::default().limit(MAX_JSON_BODY_BYTES))
            .route("", web::get().to(get_catalog))
            .route("/", web::get().to(get_catalog))
            .route("/install-local", web::post().to(install_local)),
    );
}

async fn get_catalog(
    _auth: AgentAuth,
    marketplace: web::Data<PluginMarketplace>,
) -> impl Responder {
    match web::block(move || marketplace.list_catalog()).await {
        Ok(Ok(entries)) => HttpResponse::Ok().json(entries),
        Ok(Err(error)) => internal_error(error),
        Err(error) => {
            error!(error = %error, "plugin marketplace catalog worker failed");
            HttpResponse::InternalServerError().json(ErrorResponse {
                error: "storage_error",
                message: "The local plugin catalog is unavailable.".to_owned(),
            })
        }
    }
}

async fn install_local(
    _auth: AgentAuth,
    marketplace: web::Data<PluginMarketplace>,
    request: web::Json<InstallLocalRequest>,
) -> impl Responder {
    let request = request.into_inner();
    match web::block(move || marketplace.install_local(request.manifest, request.files)).await {
        Ok(Ok(entry)) => HttpResponse::Created().json(entry),
        Ok(Err(error)) if error.is_invalid_package() => {
            HttpResponse::BadRequest().json(ErrorResponse {
                error: "invalid_package",
                message: error.to_string(),
            })
        }
        Ok(Err(error)) if error.is_duplicate_id() => HttpResponse::Conflict().json(ErrorResponse {
            error: "duplicate_package",
            message: "A package with this id is already staged.".to_owned(),
        }),
        Ok(Err(error)) => internal_error(error),
        Err(error) => {
            error!(error = %error, "plugin marketplace installation worker failed");
            HttpResponse::InternalServerError().json(ErrorResponse {
                error: "storage_error",
                message: "The local plugin package could not be staged.".to_owned(),
            })
        }
    }
}

fn internal_error(error: PluginMarketplaceError) -> HttpResponse {
    error!(error = %error, "plugin marketplace storage operation failed");
    HttpResponse::InternalServerError().json(ErrorResponse {
        error: "storage_error",
        message: "The local plugin catalog is unavailable.".to_owned(),
    })
}
