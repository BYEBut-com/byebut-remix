//! # Speech-to-Text with Whisper (Candle 0.11)
//!
//! Implementación de transcripción de audio local usando Whisper con Candle 0.11.
//! Zero-egress: todo el procesamiento es local, sin envío de audio a servicios externos.
//!
//! ## Modelo
//! - Modelo: `openai/whisper-tiny` (versión ligera para baja latencia)
//! - La ruta heredada descarga desde HuggingFace Hub al primer uso
//! - Cache local en `~/.cache/huggingface/hub/`
//! - Las rutas nuevas pueden elegir `WhisperEngine::new_offline()` y nunca descargan
//!
//! La implementación está integrada en el módulo público `speech` del Sidecar.
//! El banco de filtros mel se distribuye junto al ejemplo Whisper de Candle 0.11.

use anyhow::{Context, Result};
use candle_core::{Device, IndexOp, Tensor};
use candle_nn::VarBuilder;
use candle_transformers::models::whisper::{self as m, audio, Config};
use hf_hub::{api::sync::Api, Repo, RepoType};
use std::path::PathBuf;
use tokenizers::Tokenizer;

/// Audio data from frontend
#[derive(Debug, Clone)]
pub struct AudioData {
    pub samples: Vec<f32>,
    pub sample_rate: u32,
    pub channels: u16,
}

/// Whisper transcription engine
pub struct WhisperEngine {
    model: Option<m::model::Whisper>,
    tokenizer: Option<Tokenizer>,
    device: Device,
    model_path: PathBuf,
    config: Option<Config>,
    offline_only: bool,
}

impl WhisperEngine {
    /// Create a new Whisper engine
    pub fn new() -> Self {
        Self {
            model: None,
            tokenizer: None,
            device: Device::Cpu,
            model_path: PathBuf::new(),
            config: None,
            offline_only: false,
        }
    }

    /// Create a Whisper engine that only accepts an already-cached model.
    pub fn new_offline() -> Self {
        Self {
            offline_only: true,
            ..Self::new()
        }
    }

    /// Download Whisper model from HuggingFace Hub if not cached
    fn download_model(model_id: &str) -> Result<PathBuf> {
        let api = Api::new()?;
        let repo = Repo::with_revision(model_id.to_string(), RepoType::Model, "main".to_string());

        let api_repo = api.repo(repo);
        api_repo.get("config.json")?;
        api_repo.get("tokenizer.json")?;
        let model_file = api_repo.get("model.safetensors")?;
        model_file
            .parent()
            .map(PathBuf::from)
            .context("HuggingFace model file has no parent directory")
    }

    /// Load Whisper model (lazy loading)
    pub async fn load_model(&mut self) -> Result<()> {
        if self.model.is_some() {
            tracing::info!("Whisper model already loaded");
            return Ok(());
        }

        tracing::info!("Loading Whisper model from local cache...");

        // Model ID: openai/whisper-tiny (lightweight, ~75MB)
        let model_id = "openai/whisper-tiny";

        let model_dir = if self.offline_only {
            find_cached_model(&cache_roots())
                .ok_or_else(|| anyhow::anyhow!(offline_model_missing_message()))?
        } else {
            Self::download_model(model_id).context("Failed to download Whisper model")?
        };
        self.model_path = model_dir.clone();

        // Load tokenizer
        let tokenizer_path = model_dir.join("tokenizer.json");
        let tokenizer = Tokenizer::from_file(tokenizer_path)
            .map_err(|e| anyhow::anyhow!("Failed to load Whisper tokenizer: {}", e))?;
        self.tokenizer = Some(tokenizer);

        // Load config
        let config_path = model_dir.join("config.json");
        let config: Config = serde_json::from_str(
            &std::fs::read_to_string(config_path).context("Failed to read Whisper config")?,
        )
        .context("Failed to parse Whisper config")?;
        self.config = Some(config.clone());

        // Load model weights using candle 0.11 API
        let model_path = model_dir.join("model.safetensors");
        let vb = unsafe {
            VarBuilder::from_mmaped_safetensors(&[model_path.as_path()], m::DTYPE, &self.device)
        }
        .context("Failed to load Whisper model weights")?;

        // Initialize Whisper model
        let model = m::model::Whisper::load(&vb, config.clone())
            .context("Failed to initialize Whisper model")?;
        self.model = Some(model);

        tracing::info!("Whisper model loaded successfully");
        Ok(())
    }

    /// Transcribe audio to text
    pub async fn transcribe(&mut self, audio_data: &AudioData) -> Result<String> {
        anyhow::ensure!(
            audio_data.sample_rate > 0,
            "Audio sample rate must be positive"
        );
        anyhow::ensure!(
            audio_data.channels > 0,
            "Audio must have at least one channel"
        );
        anyhow::ensure!(
            !audio_data.samples.is_empty(),
            "Audio samples must not be empty"
        );
        anyhow::ensure!(
            audio_data.samples.len() % audio_data.channels as usize == 0,
            "Audio sample count must be divisible by the channel count"
        );
        anyhow::ensure!(
            audio_data.samples.iter().all(|sample| sample.is_finite()),
            "Audio samples must all be finite"
        );

        if self.model.is_none() {
            self.load_model().await?;
        }

        let tokenizer = self
            .tokenizer
            .as_ref()
            .context("Whisper tokenizer not loaded")?;
        let config = self.config.as_ref().context("Whisper config not loaded")?;
        let mono_samples = if audio_data.channels > 1 {
            self.stereo_to_mono(&audio_data.samples, audio_data.channels)?
        } else {
            audio_data.samples.clone()
        };
        let samples = if audio_data.sample_rate != m::SAMPLE_RATE as u32 {
            self.resample_audio(&mono_samples, audio_data.sample_rate, m::SAMPLE_RATE as u32)?
        } else {
            mono_samples
        };

        let mut samples = samples;
        samples.truncate(m::N_SAMPLES);
        samples.resize(m::N_SAMPLES, 0.0);
        let mel_filters = parse_mel_filters(include_bytes!("melfilters.bytes"))?;
        anyhow::ensure!(
            mel_filters.len() == config.num_mel_bins * (m::N_FFT / 2 + 1),
            "Whisper mel filter asset does not match the model configuration"
        );
        let mel = audio::pcm_to_mel(config, &samples, &mel_filters);
        anyhow::ensure!(
            mel.len() % config.num_mel_bins == 0,
            "Whisper mel spectrogram has an invalid shape"
        );
        let mel_frames = mel.len() / config.num_mel_bins;
        let mel_tensor = Tensor::from_vec(mel, (1, config.num_mel_bins, mel_frames), &self.device)
            .context("Failed to create mel tensor")?;
        // pcm_to_mel paddea a multiplo de 1500 + 1500 extra (4500 frames
        // para 30s de audio) — el encoder espera <= N_FRAMES (3000)
        // porque tras conv stride-2 quedan 1500 pasos posicionales.
        let mel_tensor = if mel_frames > m::N_FRAMES {
            mel_tensor.narrow(2, 0, m::N_FRAMES)?
        } else {
            mel_tensor
        };

        let model = self.model.as_mut().context("Whisper model not loaded")?;
        let audio_features = model
            .encoder
            .forward(&mel_tensor, true)
            .context("Failed to run Whisper encoder")?;
        let token_id = |token: &str| {
            tokenizer
                .token_to_id(token)
                .with_context(|| format!("Whisper tokenizer is missing token {token}"))
        };
        let eot_token = token_id(m::EOT_TOKEN)?;
        let mut tokens = vec![token_id(m::SOT_TOKEN)?];
        let max_steps = config.max_target_positions.saturating_sub(tokens.len());

        for step in 0..max_steps {
            let tokens_t = Tensor::new(tokens.as_slice(), &self.device)?.unsqueeze(0)?;
            let decoded = model
                .decoder
                .forward(&tokens_t, &audio_features, step == 0)
                .context("Failed to run Whisper decoder")?;
            let (_, seq_len, _) = decoded.dims3()?;
            let logits = model
                .decoder
                .final_linear(&decoded.i((..1, seq_len - 1..))?)?
                .i(0)?
                .i(0)?;
            let logits_v = logits.to_vec1::<f32>()?;
            let next_token = logits_v
                .iter()
                .enumerate()
                .max_by(|(_, left), (_, right)| left.total_cmp(right))
                .map(|(index, _)| index as u32)
                .context("Whisper decoder returned no token scores")?;
            if next_token == eot_token {
                break;
            }
            tokens.push(next_token);
        }

        let text = tokenizer
            .decode(&tokens[1..], true)
            .map_err(|error| anyhow::anyhow!("Failed to decode Whisper tokens: {error}"))?;
        tracing::info!("Transcription completed: {} chars", text.len());
        Ok(text)
    }

    /// Resample audio from source sample rate to target sample rate
    fn resample_audio(&self, samples: &[f32], from_rate: u32, to_rate: u32) -> Result<Vec<f32>> {
        anyhow::ensure!(
            from_rate > 0 && to_rate > 0,
            "Audio sample rates must be positive"
        );
        if from_rate == to_rate {
            return Ok(samples.to_vec());
        }

        let ratio = to_rate as f64 / from_rate as f64;
        let new_len = (samples.len() as f64 * ratio) as usize;
        let mut resampled = Vec::with_capacity(new_len);

        for i in 0..new_len {
            let src_idx = (i as f64 / ratio) as usize;
            if src_idx < samples.len() {
                resampled.push(samples[src_idx]);
            }
        }

        Ok(resampled)
    }

    /// Convert stereo audio to mono by averaging channels
    fn stereo_to_mono(&self, samples: &[f32], channels: u16) -> Result<Vec<f32>> {
        if channels == 1 {
            return Ok(samples.to_vec());
        }

        let mut mono = Vec::with_capacity(samples.len() / channels as usize);
        for chunk in samples.chunks(channels as usize) {
            let avg: f32 = chunk.iter().sum::<f32>() / chunk.len() as f32;
            mono.push(avg);
        }

        Ok(mono)
    }
}

fn parse_mel_filters(bytes: &[u8]) -> Result<Vec<f32>> {
    anyhow::ensure!(
        bytes.len() % std::mem::size_of::<f32>() == 0,
        "Whisper mel filter asset has an invalid byte length"
    );
    Ok(bytes
        .chunks_exact(std::mem::size_of::<f32>())
        .map(|chunk| f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
        .collect())
}

impl Default for WhisperEngine {
    fn default() -> Self {
        Self::new()
    }
}

fn cache_roots() -> Vec<PathBuf> {
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from);
    let mut roots = Vec::new();

    for variable in ["HF_HUB_CACHE", "HUGGINGFACE_HUB_CACHE"] {
        if let Some(path) = std::env::var_os(variable) {
            roots.push(PathBuf::from(path));
        }
    }
    if let Some(path) = std::env::var_os("HF_HOME") {
        roots.push(PathBuf::from(&path).join("hub"));
        roots.push(PathBuf::from(path));
    }
    if let Some(home) = home {
        roots.push(home.join(".cache").join("huggingface").join("hub"));
    }

    roots.sort();
    roots.dedup();
    roots
}

fn find_cached_model(cache_roots: &[PathBuf]) -> Option<PathBuf> {
    for root in cache_roots {
        let repository = root.join("models--openai--whisper-tiny");
        if model_files_exist(&repository) {
            return Some(repository);
        }

        let snapshots = repository.join("snapshots");
        let Ok(entries) = std::fs::read_dir(snapshots) else {
            continue;
        };
        let mut candidates: Vec<PathBuf> = entries
            .filter_map(std::result::Result::ok)
            .map(|entry| entry.path())
            .collect();
        candidates.sort();
        candidates.reverse();
        if let Some(snapshot) = candidates.into_iter().find(|path| model_files_exist(path)) {
            return Some(snapshot);
        }
    }
    None
}

fn model_files_exist(model_dir: &std::path::Path) -> bool {
    ["config.json", "tokenizer.json", "model.safetensors"]
        .iter()
        .all(|file| model_dir.join(file).is_file())
}

fn offline_model_missing_message() -> String {
    "model not available offline: cache for openai/whisper-tiny must contain config.json, tokenizer.json, and model.safetensors".to_string()
}

/// Global Whisper engine instance, serialized because the model is mutable.
static WHISPER_ENGINE: tokio::sync::Mutex<Option<WhisperEngine>> =
    tokio::sync::Mutex::const_new(None);
static OFFLINE_WHISPER_ENGINE: tokio::sync::Mutex<Option<WhisperEngine>> =
    tokio::sync::Mutex::const_new(None);

/// Transcribe audio to text using Whisper
pub async fn transcribe_audio(audio_data: &AudioData) -> Result<String> {
    let mut engine = WHISPER_ENGINE.lock().await;
    engine
        .get_or_insert_with(WhisperEngine::new)
        .transcribe(audio_data)
        .await
}

/// Transcribe audio using only an already-cached `openai/whisper-tiny` model.
/// This function never calls HuggingFace or any other network service.
pub async fn transcribe_audio_offline(audio_data: &AudioData) -> Result<String> {
    let mut engine = OFFLINE_WHISPER_ENGINE.lock().await;
    engine
        .get_or_insert_with(WhisperEngine::new_offline)
        .transcribe(audio_data)
        .await
}

#[cfg(test)]
mod tests {
    use super::{
        find_cached_model, offline_model_missing_message, parse_mel_filters, AudioData,
        WhisperEngine,
    };
    use std::path::PathBuf;

    #[test]
    fn parses_candle_mel_filter_asset_as_little_endian_f32() {
        let filters = parse_mel_filters(include_bytes!("melfilters.bytes"))
            .expect("the bundled Candle asset should be valid");

        assert_eq!(filters.len(), 80 * 201);
        assert!(filters.iter().all(|value| value.is_finite()));
        assert!(filters.iter().any(|value| *value > 0.0));
    }

    #[test]
    fn rejects_mel_filter_assets_with_partial_float_bytes() {
        assert!(parse_mel_filters(&[0, 0, 0]).is_err());
    }

    #[tokio::test]
    async fn rejects_invalid_audio_before_loading_the_model() {
        let mut engine = WhisperEngine::new();
        let audio = AudioData {
            samples: Vec::new(),
            sample_rate: 16_000,
            channels: 1,
        };

        let error = engine
            .transcribe(&audio)
            .await
            .expect_err("empty audio must be rejected");

        assert!(error.to_string().contains("must not be empty"));
    }

    #[test]
    fn offline_cache_lookup_checks_the_huggingface_repository_layout_without_network() {
        let cache_root = PathBuf::from(r"C:\cache\huggingface\hub");
        let model_path = cache_root
            .join("models--openai--whisper-tiny")
            .join("snapshots");
        assert!(find_cached_model(&[cache_root]).is_none());
        assert!(model_path.ends_with(r"models--openai--whisper-tiny\snapshots"));
        assert!(offline_model_missing_message().contains("model not available offline"));
    }

    #[test]
    fn offline_engine_is_explicit_and_separate_from_legacy_default() {
        assert!(!WhisperEngine::new().offline_only);
        assert!(WhisperEngine::new_offline().offline_only);
    }
}
