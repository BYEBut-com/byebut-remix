//! # Estado de implementación — Whisper / Candle 0.11
//!
//! La implementación está **desactivada** (todo el código de inferencia está commentado).
//! Candle 0.11 está declarado en Cargo.toml pero no se usa actualmente.
//!
//! ## Para reactivar
//! 1. Descomentar los imports de `candle_core`, `candle_nn`, `candle_transformers`.
//! 2. Usar la API de candle 0.11:
//!    ```rust
//!    use candle_transformers::models::whisper::{self, Config};
//!    use candle_core::{Device, Tensor};
//!    // El modelo se carga desde HuggingFace Hub o path local.
//!    ```
//! 3. Requiere modelo `openai/whisper-base` descargado vía `hf-hub` (ya en deps).
//! 4. Habilitar feature flag `speech-recognition` en Cargo.toml (aún no existe).
//!
// TODO [2026-10-11][pending]: Implementar inferencia Whisper con candle 0.11
//   Owner: asignar al módulo speech cuando se defina el modelo a usar
//   Fecha revisión: 2026-11-01
//   Prerrequisito: definir modelo (whisper-tiny, whisper-base) y política de descarga

// Speech-to-Text module using Whisper with Candle (local, zero-egress)
use anyhow::Result;
// Relevant types when implementing:
//   use candle_core::{Device, Tensor};
//   use candle_nn::VarBuilder;
//   use candle_transformers::models::whisper::{self, Config as WhisperConfig};
//   use std::path::Path;
//   use tokenizers::Tokenizer;

/// Audio data from frontend
#[derive(Debug)]
pub struct AudioData {
    pub samples: Vec<f32>,
    pub sample_rate: u32,
    pub channels: u16,
}

/// Whisper transcription engine
pub struct WhisperEngine {
    // model: Option<whisper::Whisper>,
    // tokenizer: Option<Tokenizer>,
    // device: Device,
}

impl WhisperEngine {
    /// Create a new Whisper engine
    pub fn new() -> Self {
        Self {
            // model: None,
            // tokenizer: None,
            // device: Device::Cpu,
        }
    }

    /// Load Whisper model (lazy loading)
    pub async fn load_model(&mut self) -> Result<()> {
        // TODO [2026-10-11][pending]: Implementar con candle 0.11 — ver docstring del módulo
        anyhow::bail!("Whisper: implementación pendiente (ver TODO en speech_to_text.rs)")
    }

    /// Transcribe audio to text
    pub async fn transcribe(&mut self, _audio_data: &AudioData) -> Result<String> {
        // TODO [2026-10-11][pending]: Implementar con candle 0.11 — ver docstring del módulo
        anyhow::bail!("Whisper: implementación pendiente (ver TODO en speech_to_text.rs)")
    }

}

impl Default for WhisperEngine {
    fn default() -> Self {
        Self::new()
    }
}

/// Global Whisper engine instance, serialized because the model is mutable.
static WHISPER_ENGINE: tokio::sync::Mutex<Option<WhisperEngine>> =
    tokio::sync::Mutex::const_new(None);

/// Transcribe audio to text using Whisper
pub async fn transcribe_audio(audio_data: &AudioData) -> Result<String> {
    let mut engine = WHISPER_ENGINE.lock().await;
    engine
        .get_or_insert_with(WhisperEngine::new)
        .transcribe(audio_data)
        .await
}
