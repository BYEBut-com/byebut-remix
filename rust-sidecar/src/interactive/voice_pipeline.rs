//! Local speech-to-speech flow: cached Whisper, loopback-only Ollama, and Flite.
//!
//! Flite provides basic English speech synthesis only; this pipeline does not
//! claim Spanish or multilingual TTS support.

use crate::{
    ml::{tts::TtsError, TTSConfig, TTSEngine, TextToSpeechEngine},
    speech::{speech_to_text::transcribe_audio_offline, AudioData},
};
use base64::Engine as _;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use std::{sync::Arc, time::Duration};
use thiserror::Error;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

const MAX_AUDIO_SECONDS: usize = 30;
const MAX_SAMPLE_RATE: u32 = 48_000;
const MAX_AUDIO_CHANNELS: u16 = 2;
const MAX_TRANSCRIPTION_BYTES: usize = 4_096;
const MAX_RESPONSE_BYTES: usize = 2_048;
const OLLAMA_TIMEOUT: Duration = Duration::from_secs(90);
const DEFAULT_OLLAMA_MODEL: &str = "bye-but-local";
static PIPELINE_CAPACITY: Lazy<Arc<Semaphore>> = Lazy::new(|| Arc::new(Semaphore::new(1)));

/// DTO accepted by the local speech-to-speech endpoint.
#[derive(Debug, Clone, Deserialize)]
pub struct VoicePipelineRequest {
    pub samples: Vec<f32>,
    pub sample_rate: u32,
    pub channels: u16,
    pub config: Option<TTSConfig>,
}

/// Completed local voice interaction.
#[derive(Debug, Clone, Serialize)]
pub struct VoicePipelineResponse {
    pub transcription: String,
    pub text: String,
    pub audio_base64: String,
    pub content_type: &'static str,
}

#[derive(Debug, Error)]
pub enum VoicePipelineError {
    #[error("audio is invalid or exceeds the 30-second input limit")]
    InvalidAudio,
    #[error("transcription is too long for the local speech pipeline")]
    TranscriptionTooLong,
    #[error("local speech pipeline is at capacity")]
    CapacityExceeded,
    #[error("model not available offline: configured Ollama model is not installed locally")]
    OllamaModelUnavailable,
    #[error("local Ollama service is unavailable or returned an invalid response")]
    OllamaUnavailable,
    #[error("local speech transcription failed")]
    TranscriptionFailed,
    #[error("model not available offline: cached openai/whisper-tiny files were not found")]
    WhisperModelUnavailable,
    #[error("local Flite synthesis rejected the generated response")]
    TtsInvalidInput,
    #[error("local Flite synthesis is unavailable")]
    TtsUnavailable,
}

pub fn validate_audio(audio: &AudioData) -> Result<(), VoicePipelineError> {
    if audio.samples.is_empty()
        || audio.sample_rate == 0
        || audio.sample_rate > MAX_SAMPLE_RATE
        || audio.channels == 0
        || audio.channels > MAX_AUDIO_CHANNELS
        || audio.samples.len() % usize::from(audio.channels) != 0
        || audio.samples.iter().any(|sample| !sample.is_finite())
    {
        return Err(VoicePipelineError::InvalidAudio);
    }

    let max_samples = (audio.sample_rate as usize)
        .saturating_mul(MAX_AUDIO_SECONDS)
        .saturating_mul(usize::from(audio.channels));
    if audio.samples.len() > max_samples {
        return Err(VoicePipelineError::InvalidAudio);
    }
    Ok(())
}

pub async fn process(
    request: VoicePipelineRequest,
) -> Result<VoicePipelineResponse, VoicePipelineError> {
    let audio = AudioData {
        samples: request.samples,
        sample_rate: request.sample_rate,
        channels: request.channels,
    };
    validate_audio(&audio)?;
    let _permit: OwnedSemaphorePermit = PIPELINE_CAPACITY
        .clone()
        .try_acquire_owned()
        .map_err(|_| VoicePipelineError::CapacityExceeded)?;

    let transcription = transcribe_audio_offline(&audio).await.map_err(|error| {
        if error.to_string().contains("model not available offline") {
            VoicePipelineError::WhisperModelUnavailable
        } else {
            VoicePipelineError::TranscriptionFailed
        }
    })?;
    if transcription.trim().is_empty() || transcription.len() > MAX_TRANSCRIPTION_BYTES {
        return Err(VoicePipelineError::TranscriptionTooLong);
    }

    let text = OllamaClient::from_env().respond(&transcription).await?;
    if text.trim().is_empty() || text.len() > MAX_RESPONSE_BYTES {
        return Err(VoicePipelineError::OllamaUnavailable);
    }

    let config = request.config.unwrap_or_default();
    let audio = TextToSpeechEngine::new()
        .synthesize(&text, config)
        .await
        .map_err(|error| {
            if error
                .downcast_ref::<TtsError>()
                .is_some_and(TtsError::is_invalid_input)
            {
                VoicePipelineError::TtsInvalidInput
            } else {
                VoicePipelineError::TtsUnavailable
            }
        })?;

    Ok(VoicePipelineResponse {
        transcription,
        text,
        audio_base64: base64::engine::general_purpose::STANDARD.encode(audio),
        content_type: "audio/wav",
    })
}

struct OllamaClient {
    model: String,
    http: reqwest::Client,
}

impl OllamaClient {
    fn from_env() -> Self {
        let model =
            std::env::var("LOCAL_AI_MODEL").unwrap_or_else(|_| DEFAULT_OLLAMA_MODEL.to_string());
        let http = reqwest::Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(2))
            .timeout(OLLAMA_TIMEOUT)
            .build()
            .expect("static local Ollama HTTP client configuration is valid");
        Self { model, http }
    }

    async fn respond(&self, transcription: &str) -> Result<String, VoicePipelineError> {
        let tags: OllamaTags = self
            .http
            .get("http://127.0.0.1:11434/api/tags")
            .send()
            .await
            .map_err(|_| VoicePipelineError::OllamaUnavailable)?
            .error_for_status()
            .map_err(|_| VoicePipelineError::OllamaUnavailable)?
            .json()
            .await
            .map_err(|_| VoicePipelineError::OllamaUnavailable)?;

        if !tags.models.iter().any(|model| model.name == self.model) {
            return Err(VoicePipelineError::OllamaModelUnavailable);
        }

        let payload = ollama_chat_payload(&self.model, transcription);
        let response: OllamaChatResponse = self
            .http
            .post("http://127.0.0.1:11434/api/chat")
            .json(&payload)
            .send()
            .await
            .map_err(|_| VoicePipelineError::OllamaUnavailable)?
            .error_for_status()
            .map_err(|_| VoicePipelineError::OllamaUnavailable)?
            .json()
            .await
            .map_err(|_| VoicePipelineError::OllamaUnavailable)?;
        Ok(response.message.content)
    }
}

fn ollama_chat_payload(model: &str, transcription: &str) -> serde_json::Value {
    serde_json::json!({
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "Answer concisely in English, suitable for basic English Flite speech synthesis."
            },
            { "role": "user", "content": transcription }
        ],
        "stream": false,
        "options": { "num_predict": 256 }
    })
}

#[derive(Deserialize)]
struct OllamaTags {
    models: Vec<OllamaModel>,
}

#[derive(Deserialize)]
struct OllamaModel {
    name: String,
}

#[derive(Deserialize)]
struct OllamaChatResponse {
    message: OllamaMessage,
}

#[derive(Deserialize)]
struct OllamaMessage {
    content: String,
}

#[cfg(test)]
mod tests {
    use super::{ollama_chat_payload, validate_audio, VoicePipelineError};
    use crate::speech::AudioData;

    #[test]
    fn validates_finite_audio_shape_and_duration() {
        let valid = AudioData {
            samples: vec![0.0; 16_000],
            sample_rate: 16_000,
            channels: 1,
        };
        assert!(validate_audio(&valid).is_ok());

        let mut invalid = valid.clone();
        invalid.samples[0] = f32::NAN;
        assert!(matches!(
            validate_audio(&invalid),
            Err(VoicePipelineError::InvalidAudio)
        ));

        let invalid = AudioData {
            samples: vec![0.0; 3],
            sample_rate: 16_000,
            channels: 2,
        };
        assert!(matches!(
            validate_audio(&invalid),
            Err(VoicePipelineError::InvalidAudio)
        ));

        let invalid = AudioData {
            samples: vec![0.0; 16_000 * 31],
            sample_rate: 16_000,
            channels: 1,
        };
        assert!(matches!(
            validate_audio(&invalid),
            Err(VoicePipelineError::InvalidAudio)
        ));
    }

    #[test]
    fn builds_local_ollama_prompt_without_logging_private_text() {
        let transcription = "private test phrase";
        let payload = ollama_chat_payload("local-model", transcription);
        assert_eq!(payload["model"], "local-model");
        assert_eq!(payload["messages"][1]["content"], transcription);
        assert_eq!(payload["stream"], false);
        assert!(payload["messages"][0]["content"]
            .as_str()
            .expect("system prompt")
            .contains("English"));
    }
}
