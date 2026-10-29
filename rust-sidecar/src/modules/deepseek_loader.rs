//! DeepSeek-V2 local inference using Candle.

use std::collections::BTreeSet;
use std::num::NonZeroUsize;
use std::path::{Path, PathBuf};
use std::time::Instant;

use anyhow::{anyhow, Context, Result};
use candle_core::{DType, Device, Tensor};
use candle_nn::VarBuilder;
use candle_transformers::generation::{LogitsProcessor, Sampling};
use candle_transformers::models::deepseek2::{DeepSeekV2, DeepSeekV2Config};
use hf_hub::api::sync::ApiBuilder;
use lru::LruCache;
use serde_json::Value;
use tokenizers::Tokenizer;
use tokio::sync::RwLock;
use tracing::{debug, info};

use crate::llm_integration::llm_client::GenerationParams;

const DEFAULT_MODEL_REPO: &str = "deepseek-ai/DeepSeek-Coder-V2-Lite-Instruct";
const DEFAULT_CACHE_SIZE: usize = 100;
const EOS_TOKEN: &str = "<｜end▁of▁sentence｜>";

struct ModelArtifacts {
    tokenizer: PathBuf,
    config: PathBuf,
    weights: Vec<PathBuf>,
}

#[derive(Debug, Clone)]
pub struct DeepSeekConfig {
    pub model_path: String,
    pub model_repo: String,
    pub device: Device,
    pub max_context_length: usize,
    pub cache_size: usize,
    pub allow_download: bool,
}

impl Default for DeepSeekConfig {
    fn default() -> Self {
        Self {
            model_path: "models/deepseek-v2".to_string(),
            model_repo: DEFAULT_MODEL_REPO.to_string(),
            device: infer_device(),
            max_context_length: 8192,
            cache_size: DEFAULT_CACHE_SIZE,
            allow_download: false,
        }
    }
}

pub struct DeepSeekEngine {
    config: DeepSeekConfig,
    model: Option<DeepSeekV2>,
    tokenizer: Option<Tokenizer>,
    cache: RwLock<LruCache<String, String>>,
    loaded_at: Option<Instant>,
}

impl DeepSeekEngine {
    pub fn new() -> Self {
        Self::with_config(DeepSeekConfig::default())
    }

    pub fn with_config(config: DeepSeekConfig) -> Self {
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
            local_model_artifacts(&model_path)?
        } else if self.config.allow_download {
            self.download_model()?
        } else {
            return Err(anyhow!(
                "DeepSeek model directory '{}' is missing; set DEEPSEEK_LOCAL_DOWNLOAD=true to download the configured model",
                model_path.display()
            ));
        };

        let tokenizer = Tokenizer::from_file(&artifacts.tokenizer)
            .map_err(anyhow::Error::msg)
            .context("Failed to load the local DeepSeek tokenizer")?;
        let model_config: DeepSeekV2Config = serde_json::from_slice(
            &std::fs::read(&artifacts.config)
                .with_context(|| format!("Failed to read {}", artifacts.config.display()))?,
        )
        .context("Failed to parse the DeepSeek-V2 model configuration")?;

        let dtype = if self.config.device.is_cpu() {
            DType::F16
        } else {
            DType::BF16
        };
        // The model files must not be modified while Candle memory-maps them.
        let variable_builder = unsafe {
            VarBuilder::from_mmaped_safetensors(&artifacts.weights, dtype, &self.config.device)
        }
        .context("Failed to memory-map DeepSeek safetensors")?;
        let model = DeepSeekV2::new(&model_config, variable_builder)
            .context("Failed to initialize the Candle DeepSeek-V2 model")?;

        self.tokenizer = Some(tokenizer);
        self.model = Some(model);
        self.loaded_at = Some(started_at);
        info!(
            model = %self.config.model_repo,
            path = %model_path.display(),
            device = ?self.config.device,
            "DeepSeek-V2 Candle model loaded"
        );
        Ok(())
    }

    fn download_model(&self) -> Result<ModelArtifacts> {
        info!(
            model = %self.config.model_repo,
            "Downloading DeepSeek model weights from Hugging Face"
        );
        let api = ApiBuilder::new()
            .with_progress(true)
            .build()
            .context("Failed to initialize the Hugging Face client")?;
        let repo = api.model(self.config.model_repo.clone());
        let tokenizer = repo
            .get("tokenizer.json")
            .context("Failed to download the DeepSeek tokenizer")?;
        let config = repo
            .get("config.json")
            .context("Failed to download the DeepSeek model configuration")?;
        let index_file = repo
            .get("model.safetensors.index.json")
            .context("DeepSeek repository has no safetensors index")?;
        let weights = safetensors_from_index(&index_file, |filename| {
            repo.get(filename)
                .with_context(|| format!("Failed to download model shard {filename}"))
        })?;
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
        if prompt.trim().is_empty() {
            return Err(anyhow!("DeepSeek prompt cannot be empty"));
        }
        if params.max_tokens == 0
            || !params.temperature.is_finite()
            || params.temperature < 0.0
            || !params.top_p.is_finite()
            || !(0.0..=1.0).contains(&params.top_p)
        {
            return Err(anyhow!("DeepSeek generation parameters are invalid"));
        }

        let cache_key = format!(
            "{}:{}:{:.3}:{:.3}",
            prompt, params.max_tokens, params.temperature, params.top_p
        );
        if let Some(cached) = self.cache.write().await.get(&cache_key).cloned() {
            debug!("DeepSeek local generation cache hit");
            return Ok(cached);
        }

        let tokenizer = self
            .tokenizer
            .as_ref()
            .ok_or_else(|| anyhow!("DeepSeek tokenizer is not loaded"))?;
        let input_ids = tokenizer
            .encode(prompt, true)
            .map_err(anyhow::Error::msg)
            .context("Failed to tokenize DeepSeek prompt")?
            .get_ids()
            .to_vec();
        let output = {
            let model = self
                .model
                .as_mut()
                .ok_or_else(|| anyhow!("DeepSeek model is not loaded"))?;
            let generated = generate_tokens(
                model,
                &self.config.device,
                input_ids,
                tokenizer,
                params,
                self.config.max_context_length,
            );
            model.clear_kv_cache();
            tokenizer
                .decode(&generated?, true)
                .map_err(anyhow::Error::msg)
                .context("Failed to decode DeepSeek response")?
        };

        self.cache.write().await.put(cache_key, output.clone());
        Ok(output)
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

impl Default for DeepSeekEngine {
    fn default() -> Self {
        Self::new()
    }
}

fn local_model_artifacts(model_path: &Path) -> Result<ModelArtifacts> {
    let tokenizer = model_path.join("tokenizer.json");
    let config = model_path.join("config.json");
    let index_path = model_path.join("model.safetensors.index.json");
    if index_path.is_file() {
        let weights =
            safetensors_from_index(&index_path, |filename| Ok(model_path.join(filename)))?;
        return Ok(ModelArtifacts {
            tokenizer,
            config,
            weights,
        });
    }
    let single_file = model_path.join("model.safetensors");
    if single_file.is_file() {
        return Ok(ModelArtifacts {
            tokenizer,
            config,
            weights: vec![single_file],
        });
    }
    Err(anyhow!(
        "No model.safetensors.index.json or model.safetensors found in {}",
        model_path.display()
    ))
}

fn safetensors_from_index(
    index_path: &Path,
    mut resolve_shard: impl FnMut(&str) -> Result<PathBuf>,
) -> Result<Vec<PathBuf>> {
    let index: Value = serde_json::from_slice(
        &std::fs::read(index_path)
            .with_context(|| format!("Failed to read {}", index_path.display()))?,
    )
    .context("Failed to parse DeepSeek safetensors index")?;
    let weight_map = index
        .get("weight_map")
        .and_then(Value::as_object)
        .ok_or_else(|| anyhow!("Safetensors index does not contain a weight_map"))?;
    let shard_names = weight_map
        .values()
        .filter_map(Value::as_str)
        .map(str::to_string)
        .collect::<BTreeSet<_>>();
    if shard_names.is_empty() {
        return Err(anyhow!("Safetensors index contains no weight shards"));
    }
    shard_names
        .iter()
        .map(|filename| {
            let path = Path::new(filename);
            if path.components().count() != 1
                || path.file_name().and_then(|name| name.to_str()) != Some(filename)
            {
                return Err(anyhow!("Invalid safetensors shard path in model index"));
            }
            resolve_shard(filename)
        })
        .collect()
}

fn generate_tokens(
    model: &mut DeepSeekV2,
    device: &Device,
    mut input_ids: Vec<u32>,
    tokenizer: &Tokenizer,
    params: &GenerationParams,
    max_context_length: usize,
) -> Result<Vec<u32>> {
    if input_ids.is_empty() || input_ids.len() >= max_context_length {
        return Err(anyhow!(
            "DeepSeek prompt must contain between 1 and {} tokens",
            max_context_length.saturating_sub(1)
        ));
    }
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

    for step in 0..params.max_tokens as usize {
        if prompt_length + step >= max_context_length {
            break;
        }
        let context_size = if step == 0 { input_ids.len() } else { 1 };
        let start_pos = input_ids.len() - context_size;
        let input = Tensor::new(&input_ids[start_pos..], device)?.unsqueeze(0)?;
        let logits = model.forward(&input, start_pos)?.squeeze(0)?;
        let next_token = logits_processor.sample(&logits)?;
        input_ids.push(next_token);
        generated.push(next_token);
        if Some(next_token) == eos_token {
            generated.pop();
            break;
        }
    }
    Ok(generated)
}

fn infer_device() -> Device {
    Device::new_cuda(0)
        .or_else(|_| Device::new_metal(0))
        .unwrap_or(Device::Cpu)
}

pub fn infer_device_from_config(_config: &crate::llm_integration::LLMConfig) -> Device {
    infer_device()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_uses_candle_deepseek_v2_and_does_not_download_implicitly() {
        let config = DeepSeekConfig::default();
        assert_eq!(config.model_repo, DEFAULT_MODEL_REPO);
        assert!(!config.allow_download);
        assert_eq!(config.max_context_length, 8192);
    }

    #[tokio::test]
    async fn engine_starts_unloaded_with_bounded_cache() {
        let engine = DeepSeekEngine::new();
        assert!(!engine.is_loaded());
        assert_eq!(engine.get_cache_stats().await, (0, DEFAULT_CACHE_SIZE));
    }

    #[tokio::test]
    async fn generation_requires_loaded_model_and_valid_input() {
        let mut engine = DeepSeekEngine::new();
        let params = GenerationParams::default();
        assert!(engine.generate_response("", &params).await.is_err());
        assert!(engine.generate_response("hello", &params).await.is_err());
    }
}
