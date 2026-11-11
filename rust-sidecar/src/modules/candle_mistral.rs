//! Candle LLM - Inferencia Local Directa sin Ollama
//!
//! Motor de inferencia local usando Candle para Llama/Mistral (GGUF/quantized)
//! Elimina la dependencia de Ollama - inferencia 100% local.
//!
//! 💡 INNOVACIÓN DISRUPTIVA: Zero Ollama dependency
//! - Usa Candle directamente para inferencia
//! - Carga modelo GGUF cuantizado (Llama 2/Mistral Q4_K_M)
//! - Integración con Cohesion Bridge para RAG real
//! - Knowledge específico ByeBut (AGENTS.md + código)

use anyhow::{anyhow, Context, Result};
use candle_core::{DType, Device, Tensor};
use candle_examples::token_output_stream::TokenOutputStream;
use candle_nn::VarBuilder;
use candle_transformers::generation::{LogitsProcessor, Sampling};
use candle_transformers::models::mistral::{Config as MistralConfig, Model as MistralModel};
use hf_hub::api::sync::ApiBuilder;
use lru::LruCache;
use serde_json::Value;
use std::collections::BTreeSet;
use std::num::NonZeroUsize;
use std::path::{Path, PathBuf};
use std::time::Instant;
use tokenizers::Tokenizer;
use tokio::sync::RwLock;
use tracing::{debug, info};

use crate::llm_integration::llm_client::GenerationParams;

const DEFAULT_MODEL_REPO: &str = "mistralai/Mistral-7B-Instruct-v0.2";
const DEFAULT_MODEL_FILE: &str = "model.safetensors";
const MODEL_INDEX_FILE: &str = "model.safetensors.index.json";
const DEFAULT_CACHE_SIZE: usize = 100;
const EOS_TOKEN: &str = "</s>";

struct ModelArtifacts {
    tokenizer: PathBuf,
    config: PathBuf,
    weights: Vec<PathBuf>,
}

#[derive(Debug, Clone)]
pub struct CandleMistralConfig {
    pub model_path: String,
    pub model_repo: String,
    pub model_file: String,
    pub device: Device,
    pub max_context_length: usize,
    pub cache_size: usize,
    pub allow_download: bool,
}

impl Default for CandleMistralConfig {
    fn default() -> Self {
        Self {
            model_path: "models/mistral-7b-instruct-v0.2".to_string(),
            model_repo: DEFAULT_MODEL_REPO.to_string(),
            model_file: DEFAULT_MODEL_FILE.to_string(),
            device: infer_device(),
            max_context_length: 8192,
            cache_size: DEFAULT_CACHE_SIZE,
            allow_download: false,
        }
    }
}

pub struct CandleMistralEngine {
    config: CandleMistralConfig,
    model: Option<MistralModel>,
    tokenizer: Option<Tokenizer>,
    cache: RwLock<LruCache<String, String>>,
    loaded_at: Option<Instant>,
}

impl CandleMistralEngine {
    pub fn new() -> Self {
        Self::with_config(CandleMistralConfig::default())
    }

    pub fn with_config(config: CandleMistralConfig) -> Self {
        let capacity = NonZeroUsize::new(config.cache_size.max(1))
            .expect("cache capacity is clamped to at least one");
        Self {
            config,
            model: None,
            tokenizer: None,
            cache: RwLock::new(LruCache::new(capacity)),
            loaded_at: None,
        }
    }

    pub async fn load_model(&mut self) -> Result<()> {
        let started_at = Instant::now();
        let configured_path = PathBuf::from(&self.config.model_path);
        let model_path = if configured_path.is_absolute() {
            configured_path
        } else {
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(configured_path)
        };

        let artifacts = if model_path.is_dir() {
            local_model_artifacts(&model_path, &self.config.model_file)?
        } else if self.config.allow_download {
            self.download_model()?
        } else {
            return Err(anyhow!(
                "Mistral model directory '{}' is missing; configure allow_download=true to download it explicitly",
                model_path.display()
            ));
        };

        let tokenizer = Tokenizer::from_file(&artifacts.tokenizer)
            .map_err(anyhow::Error::msg)
            .context("Failed to load the local Llama tokenizer")?;

        let model_config: MistralConfig = serde_json::from_slice(
            &std::fs::read(&artifacts.config)
                .with_context(|| format!("Failed to read {}", artifacts.config.display()))?,
        )
        .context("Failed to parse the Llama model configuration")?;

        let dtype = if self.config.device.is_cuda() {
            DType::BF16
        } else {
            DType::F32
        };

        let vb = unsafe {
            VarBuilder::from_mmaped_safetensors(&artifacts.weights, dtype, &self.config.device)
        }
        .context("Failed to memory-map Mistral safetensors")?;

        let model = MistralModel::new(&model_config, vb)
            .context("Failed to initialize the Candle Mistral model")?;

        self.tokenizer = Some(tokenizer);
        self.model = Some(model);
        self.loaded_at = Some(started_at);

        info!(
            model = %self.config.model_repo,
            path = %model_path.display(),
            device = ?self.config.device,
            "Candle Mistral model loaded"
        );
        Ok(())
    }

    fn download_model(&self) -> Result<ModelArtifacts> {
        info!(
            model = %self.config.model_repo,
            "Downloading Mistral safetensors from Hugging Face"
        );
        let api = ApiBuilder::new()
            .with_progress(true)
            .build()
            .context("Failed to initialize the Hugging Face client")?;
        let repo = api.model(self.config.model_repo.clone());

        let tokenizer = repo
            .get("tokenizer.json")
            .context("Failed to download the Mistral tokenizer")?;

        let config = repo
            .get("config.json")
            .context("Failed to download the Mistral model configuration")?;

        let weights = match repo.get(MODEL_INDEX_FILE) {
            Ok(index_path) => {
                let index: Value = serde_json::from_slice(
                    &std::fs::read(&index_path)
                        .with_context(|| format!("Failed to read {}", index_path.display()))?,
                )
                .context("Failed to parse the Mistral safetensors index")?;
                let weight_map = index
                    .get("weight_map")
                    .and_then(Value::as_object)
                    .ok_or_else(|| anyhow!("Mistral safetensors index has no weight_map"))?;
                let shard_names: BTreeSet<&str> = weight_map
                    .values()
                    .map(|value| {
                        value.as_str().ok_or_else(|| {
                            anyhow!("Mistral safetensors index contains an invalid shard name")
                        })
                    })
                    .collect::<Result<_>>()?;
                shard_names
                    .into_iter()
                    .map(|name| {
                        repo.get(name)
                            .with_context(|| format!("Failed to download Mistral shard {name}"))
                    })
                    .collect::<Result<Vec<_>>>()?
            }
            Err(_) => vec![repo
                .get(&self.config.model_file)
                .context("Failed to download the Mistral model weights or safetensors index")?],
        };

        Ok(ModelArtifacts {
            tokenizer,
            config,
            weights,
        })
    }

    pub async fn generate_response(
        &mut self,
        prompt: &str,
        params: &GenerationParams,
    ) -> Result<String> {
        validate_generation(prompt, params)?;

        let cache_key = format!(
            "{}:{}:{:.3}:{:.3}",
            prompt, params.max_tokens, params.temperature, params.top_p
        );
        if let Some(cached) = self.cache.write().await.get(&cache_key).cloned() {
            debug!("Candle Mistral local generation cache hit");
            return Ok(cached);
        }

        let tokenizer = self
            .tokenizer
            .as_ref()
            .ok_or_else(|| anyhow!("Mistral tokenizer is not loaded"))?;

        let input_ids = tokenizer
            .encode(prompt, true)
            .map_err(anyhow::Error::msg)
            .context("Failed to tokenize Mistral prompt")?
            .get_ids()
            .to_vec();

        let output = {
            let model = self
                .model
                .as_mut()
                .ok_or_else(|| anyhow!("Mistral model is not loaded"))?;

            let generated = generate_tokens(
                model,
                &self.config.device,
                input_ids,
                tokenizer,
                params,
                self.config.max_context_length,
                &mut |_| Ok(()),
            );

            tokenizer
                .decode(&generated?, true)
                .map_err(anyhow::Error::msg)
                .context("Failed to decode Mistral response")?
        };

        self.cache.write().await.put(cache_key, output.clone());
        Ok(output)
    }

    pub async fn generate_response_streaming<F>(
        &mut self,
        prompt: &str,
        params: &GenerationParams,
        mut on_token: F,
    ) -> Result<String>
    where
        F: FnMut(&str) -> Result<()>,
    {
        validate_generation(prompt, params)?;
        let tokenizer = self
            .tokenizer
            .as_ref()
            .ok_or_else(|| anyhow!("Mistral tokenizer is not loaded"))?
            .clone();
        let input_ids = tokenizer
            .encode(prompt, true)
            .map_err(anyhow::Error::msg)
            .context("Failed to tokenize Mistral prompt")?
            .get_ids()
            .to_vec();
        let model = self
            .model
            .as_mut()
            .ok_or_else(|| anyhow!("Mistral model is not loaded"))?;
        let generated = generate_tokens(
            model,
            &self.config.device,
            input_ids,
            &tokenizer,
            params,
            self.config.max_context_length,
            &mut on_token,
        )?;
        tokenizer
            .decode(&generated, true)
            .map_err(anyhow::Error::msg)
            .context("Failed to decode streamed Mistral response")
    }

    pub fn is_loaded(&self) -> bool {
        self.model.is_some() && self.tokenizer.is_some()
    }

    pub fn get_load_time(&self) -> Option<std::time::Duration> {
        self.loaded_at.map(|loaded| loaded.elapsed())
    }

    pub async fn clear_cache(&self) {
        self.cache.write().await.clear();
    }

    pub async fn get_cache_stats(&self) -> (usize, usize) {
        let cache = self.cache.read().await;
        (cache.len(), self.config.cache_size.max(1))
    }
}

impl Default for CandleMistralEngine {
    fn default() -> Self {
        Self::new()
    }
}

fn local_model_artifacts(model_path: &Path, model_file: &str) -> Result<ModelArtifacts> {
    let tokenizer = model_path.join("tokenizer.json");
    let config = model_path.join("config.json");

    if !tokenizer.is_file() {
        return Err(anyhow!(
            "tokenizer.json not found in {}",
            model_path.display()
        ));
    }
    if !config.is_file() {
        return Err(anyhow!("config.json not found in {}", model_path.display()));
    }
    let weights = local_safetensors(model_path, model_file)?;

    Ok(ModelArtifacts {
        tokenizer,
        config,
        weights,
    })
}

fn local_safetensors(model_path: &Path, model_file: &str) -> Result<Vec<PathBuf>> {
    let index_path = model_path.join(MODEL_INDEX_FILE);
    if index_path.is_file() {
        let index: Value = serde_json::from_slice(
            &std::fs::read(&index_path)
                .with_context(|| format!("Failed to read {}", index_path.display()))?,
        )
        .context("Failed to parse the local Mistral safetensors index")?;
        let weight_map = index
            .get("weight_map")
            .and_then(Value::as_object)
            .ok_or_else(|| anyhow!("Mistral safetensors index has no weight_map"))?;
        let shard_names: BTreeSet<&str> = weight_map
            .values()
            .map(|value| {
                value.as_str().ok_or_else(|| {
                    anyhow!("Mistral safetensors index contains an invalid shard name")
                })
            })
            .collect::<Result<_>>()?;
        let shards = shard_names
            .into_iter()
            .map(|name| {
                let shard = model_path.join(name);
                if !shard.is_file() {
                    return Err(anyhow!(
                        "Mistral weight shard not found: {}",
                        shard.display()
                    ));
                }
                Ok(shard)
            })
            .collect::<Result<Vec<_>>>()?;
        if shards.is_empty() {
            return Err(anyhow!(
                "Mistral safetensors index contains no weight shards"
            ));
        }
        return Ok(shards);
    }

    let weights = model_path.join(model_file);
    if !weights.is_file() {
        return Err(anyhow!(
            "{} not found in {}",
            model_file,
            model_path.display()
        ));
    }
    Ok(vec![weights])
}

fn validate_generation(prompt: &str, params: &GenerationParams) -> Result<()> {
    if prompt.trim().is_empty() {
        return Err(anyhow!("Mistral prompt cannot be empty"));
    }
    if params.max_tokens == 0
        || !params.temperature.is_finite()
        || params.temperature < 0.0
        || !params.top_p.is_finite()
        || !(0.0..=1.0).contains(&params.top_p)
    {
        return Err(anyhow!("Mistral generation parameters are invalid"));
    }
    Ok(())
}

fn generate_tokens(
    model: &mut MistralModel,
    device: &Device,
    mut input_ids: Vec<u32>,
    tokenizer: &Tokenizer,
    params: &GenerationParams,
    max_context_length: usize,
    on_token: &mut impl FnMut(&str) -> Result<()>,
) -> Result<Vec<u32>> {
    if input_ids.is_empty() || input_ids.len() >= max_context_length {
        return Err(anyhow!(
            "Mistral prompt must contain between 1 and {} tokens",
            max_context_length.saturating_sub(1)
        ));
    }

    model.clear_kv_cache();
    let eos_token = tokenizer.token_to_id(EOS_TOKEN);
    let sampling = if params.temperature <= f32::EPSILON {
        Sampling::ArgMax
    } else if params.top_p < 1.0 {
        Sampling::TopP {
            p: params.top_p as f64,
            temperature: params.temperature as f64,
        }
    } else {
        Sampling::All {
            temperature: params.temperature as f64,
        }
    };

    let mut logits_processor = LogitsProcessor::from_sampling(42, sampling);
    let prompt_length = input_ids.len();
    let mut generated = Vec::with_capacity(params.max_tokens as usize);
    let mut token_stream = TokenOutputStream::new(tokenizer.clone());

    for step in 0..params.max_tokens as usize {
        if prompt_length + step >= max_context_length {
            break;
        }

        let context_size = if step == 0 { input_ids.len() } else { 1 };
        let start_pos = input_ids.len() - context_size;
        let input = Tensor::new(&input_ids[start_pos..], device)?.unsqueeze(0)?;
        let logits = model.forward(&input, start_pos)?;
        let logits = logits.squeeze(0)?.squeeze(0)?;
        let next_token = logits_processor.sample(&logits)?;

        if Some(next_token) == eos_token {
            break;
        }

        input_ids.push(next_token);
        generated.push(next_token);
        if let Some(text) = token_stream
            .next_token(next_token)
            .map_err(anyhow::Error::msg)?
        {
            on_token(&text)?;
        }
    }

    if let Some(text) = token_stream.decode_rest().map_err(anyhow::Error::msg)? {
        on_token(&text)?;
    }

    Ok(generated)
}

fn infer_device() -> Device {
    Device::new_cuda(0)
        .or_else(|_| Device::new_metal(0))
        .unwrap_or(Device::Cpu)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_uses_instruct_mistral_and_does_not_download_implicitly() {
        let config = CandleMistralConfig::default();
        assert_eq!(config.model_repo, DEFAULT_MODEL_REPO);
        assert_eq!(config.model_file, DEFAULT_MODEL_FILE);
        assert!(!config.allow_download);
        assert_eq!(config.max_context_length, 8192);
    }

    #[test]
    fn local_safetensors_index_resolves_all_shards() {
        let directory = tempfile::tempdir().unwrap();
        let index_path = directory.path().join(MODEL_INDEX_FILE);
        std::fs::write(
            &index_path,
            r#"{"weight_map":{"a":"model-00001-of-00002.safetensors","b":"model-00002-of-00002.safetensors"}}"#,
        )
        .unwrap();
        std::fs::write(
            directory.path().join("model-00001-of-00002.safetensors"),
            [],
        )
        .unwrap();
        std::fs::write(
            directory.path().join("model-00002-of-00002.safetensors"),
            [],
        )
        .unwrap();

        let shards = local_safetensors(directory.path(), DEFAULT_MODEL_FILE).unwrap();
        assert_eq!(shards.len(), 2);
    }

    #[test]
    fn local_safetensors_index_requires_every_shard() {
        let directory = tempfile::tempdir().unwrap();
        std::fs::write(
            directory.path().join(MODEL_INDEX_FILE),
            r#"{"weight_map":{"a":"missing.safetensors"}}"#,
        )
        .unwrap();

        assert!(local_safetensors(directory.path(), DEFAULT_MODEL_FILE).is_err());
    }

    #[tokio::test]
    async fn engine_starts_unloaded_with_bounded_cache() {
        let engine = CandleMistralEngine::new();
        assert!(!engine.is_loaded());
        assert_eq!(engine.get_cache_stats().await, (0, DEFAULT_CACHE_SIZE));
    }

    #[tokio::test]
    async fn generation_requires_loaded_model_and_valid_input() {
        let mut engine = CandleMistralEngine::new();
        let params = GenerationParams::default();
        assert!(engine.generate_response("", &params).await.is_err());
        assert!(engine.generate_response("hello", &params).await.is_err());
    }
}
