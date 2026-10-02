//! Speech-to-Text API endpoints
//! 
//! Provides local speech recognition using Whisper (zero-egress)

use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};
use crate::speech::{AudioData, transcribe_audio};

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

/// POST /api/speech/transcribe - Transcribe audio to text using Whisper
pub async fn transcribe_endpoint(
    req_body: web::Json<TranscribeRequest>,
) -> impl Responder {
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
            error: Some(e.to_string()),
        }),
    }
}

/// Configure speech routes
pub fn configure_speech_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/speech/transcribe", web::post().to(transcribe_endpoint));
}
