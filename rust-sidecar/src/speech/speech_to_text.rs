// Speech-to-Text module using Whisper with Candle (local, zero-egress)
use anyhow::Result;
// TODO: Update to candle 0.11 Whisper API when available
// use candle_core::{Device, Tensor};
// use candle_nn::VarBuilder;
// use candle_transformers::models::whisper::{self, WhisperConfig};
// use std::path::Path;
// use tokenizers::Tokenizer;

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
        anyhow::bail!("Whisper inference is not implemented: no model is configured")
    }

    /// Transcribe audio to text
    pub async fn transcribe(&mut self, _audio_data: &AudioData) -> Result<String> {
        anyhow::bail!("Whisper inference is not implemented: no model is configured")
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
