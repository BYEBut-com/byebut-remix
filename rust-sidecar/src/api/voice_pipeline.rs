//! Agent-authenticated local speech-to-speech endpoint.
//!
//! Mount `configure_voice_pipeline_routes` under `/api/v1/speech` (or the
//! sidecar's equivalent versioned speech scope). Flite output is basic English.

use crate::{
    api::agent::AgentAuth,
    interactive::voice_pipeline::{self, VoicePipelineError, VoicePipelineRequest},
};
use actix_web::{http::StatusCode, web, HttpResponse, Responder};
use serde::Serialize;

#[derive(Serialize)]
struct ErrorResponse {
    error: String,
}

async fn speech_to_speech(
    _auth: AgentAuth,
    request: web::Json<VoicePipelineRequest>,
) -> impl Responder {
    match voice_pipeline::process(request.into_inner()).await {
        Ok(response) => HttpResponse::Ok().json(response),
        Err(error) => {
            let status = match &error {
                VoicePipelineError::InvalidAudio
                | VoicePipelineError::TranscriptionTooLong
                | VoicePipelineError::TtsInvalidInput => StatusCode::BAD_REQUEST,
                _ => StatusCode::SERVICE_UNAVAILABLE,
            };
            HttpResponse::build(status).json(ErrorResponse {
                error: error.to_string(),
            })
        }
    }
}

/// Configure the `/speech-to-speech` route for a versioned speech scope.
pub fn configure_voice_pipeline_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/speech-to-speech", web::post().to(speech_to_speech));
}

#[cfg(test)]
mod tests {
    use super::configure_voice_pipeline_routes;
    use actix_web::{http::StatusCode, test, web, App};

    #[actix_web::test]
    async fn rejects_invalid_audio_before_accessing_local_models() {
        let app = test::init_service(
            App::new()
                .app_data(web::JsonConfig::default().limit(16 * 1024 * 1024))
                .configure(configure_voice_pipeline_routes),
        )
        .await;
        let request = test::TestRequest::post()
            .uri("/speech-to-speech")
            .peer_addr(std::net::SocketAddr::from(([127, 0, 0, 1], 1234)))
            .set_json(serde_json::json!({
                "samples": [0.0, 0.0, 0.0],
                "sample_rate": 16000,
                "channels": 2
            }))
            .to_request();

        let response = test::call_service(&app, request).await;
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    }

    #[actix_web::test]
    async fn endpoint_requires_loopback_agent_auth() {
        let app = test::init_service(App::new().configure(configure_voice_pipeline_routes)).await;
        let request = test::TestRequest::post()
            .uri("/speech-to-speech")
            .peer_addr(std::net::SocketAddr::from(([192, 0, 2, 1], 1234)))
            .set_json(serde_json::json!({
                "samples": [0.0],
                "sample_rate": 16000,
                "channels": 1
            }))
            .to_request();

        let response = test::call_service(&app, request).await;
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
    }
}
