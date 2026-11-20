//! Speech-to-Text API endpoints
//!
//! Provides local speech recognition using Whisper (zero-egress)

use crate::api::agent::AgentAuth;
use crate::ml::{tts::TtsError, TTSConfig, TTSEngine, TextToSpeechEngine};
use crate::speech::{transcribe_audio, AudioData};
use actix_web::{http::StatusCode, web, HttpResponse, Responder};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};

const SYNTHESIS_CONTRACT: &str = "byebut.speech.synthesize.v1";

/// Request body for audio transcription
#[derive(Deserialize)]
struct TranscribeRequest {
    samples: Vec<f32>,
    sample_rate: u32,
    channels: u16,
}

/// Response from audio transcription
#[derive(Serialize)]
struct TranscribeResponse {
    text: String,
    success: bool,
    error: Option<String>,
}

#[derive(Deserialize)]
struct SynthesizeRequest {
    text: String,
    config: Option<TTSConfig>,
}

#[derive(Serialize)]
struct SynthesizeResponse {
    audio_base64: String,
    content_type: &'static str,
    contract: &'static str,
}

#[derive(Serialize)]
struct SynthesizeErrorResponse {
    contract: &'static str,
    error: String,
}

/// POST /api/v1/speech/transcribe - Transcribe audio to text using Whisper
async fn transcribe_endpoint(req_body: web::Json<TranscribeRequest>) -> impl Responder {
    let audio_data = AudioData {
        samples: req_body.samples.clone(),
        sample_rate: req_body.sample_rate,
        channels: req_body.channels,
    };

    match transcribe_audio(&audio_data).await {
        Ok(text) => HttpResponse::Ok().json(TranscribeResponse {
            text,
            success: true,
            error: None,
        }),
        Err(e) => HttpResponse::InternalServerError().json(TranscribeResponse {
            text: String::new(),
            success: false,
            error: Some(format!("{:#}", e)),
        }),
    }
}

/// POST /api/v1/speech/synthesize - Generate local Flite speech as WAV.
async fn synthesize_endpoint(
    _auth: AgentAuth,
    req_body: web::Json<SynthesizeRequest>,
) -> impl Responder {
    let config = req_body.config.clone().unwrap_or_default();
    match TextToSpeechEngine::new()
        .synthesize(&req_body.text, config)
        .await
    {
        Ok(audio) => HttpResponse::build(StatusCode::OK)
            .insert_header(("X-ByeBut-Contract", SYNTHESIS_CONTRACT))
            .insert_header(("X-Audio-Content-Type", "audio/wav"))
            .json(SynthesizeResponse {
                audio_base64: STANDARD.encode(audio),
                content_type: "audio/wav",
                contract: SYNTHESIS_CONTRACT,
            }),
        Err(error) => {
            let status = if error
                .downcast_ref::<TtsError>()
                .is_some_and(TtsError::is_invalid_input)
            {
                StatusCode::BAD_REQUEST
            } else {
                StatusCode::SERVICE_UNAVAILABLE
            };

            HttpResponse::build(status)
                .insert_header(("X-ByeBut-Contract", SYNTHESIS_CONTRACT))
                .json(SynthesizeErrorResponse {
                    contract: SYNTHESIS_CONTRACT,
                    error: error.to_string(),
                })
        }
    }
}

/// Configure speech routes
pub fn configure_speech_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/transcribe", web::post().to(transcribe_endpoint))
        .route("/synthesize", web::post().to(synthesize_endpoint));
}

#[cfg(test)]
mod tests {
    use super::*;
    use actix_web::{test, App};

    #[actix_web::test]
    async fn rejects_invalid_synthesis_parameters_with_contract_header() {
        let app = test::init_service(App::new().configure(configure_speech_routes)).await;
        let request = test::TestRequest::post()
            .uri("/synthesize")
            .peer_addr(std::net::SocketAddr::from(([127, 0, 0, 1], 1234)))
            .set_json(serde_json::json!({
                "text": "hello",
                "config": {
                    "voice_profile": { "gender": "neutral", "accent": "neutral" },
                    "speed": 3.0,
                    "pitch": 1.0
                }
            }))
            .to_request();

        let response = test::call_service(&app, request).await;
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        assert_eq!(
            response
                .headers()
                .get("X-ByeBut-Contract")
                .and_then(|value| value.to_str().ok()),
            Some(SYNTHESIS_CONTRACT)
        );
    }

    #[actix_web::test]
    async fn rejects_non_loopback_synthesis_requests() {
        let app = test::init_service(App::new().configure(configure_speech_routes)).await;
        let request = test::TestRequest::post()
            .uri("/synthesize")
            .peer_addr(std::net::SocketAddr::from(([192, 0, 2, 1], 1234)))
            .set_json(serde_json::json!({ "text": "hello" }))
            .to_request();

        let response = test::call_service(&app, request).await;
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
    }
}
