//! Landing Asset Coordinator
//!
//! Orquesta la generación de assets BSRE en tiempo real para landing pages.
//! Genera hero images, logos, OG images y audio usando BSRE.
//!
//! Part of the ByeBut Landing Generation Disruption Strategy (2026-11-03)

use crate::modules::landing_generator::{AppBlueprint, LandingAssets};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

// ─── Types ────────────────────────────────────────────────────────────────

/// Asset generation result with base64 encoding
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneratedAsset {
    pub asset_type: AssetType,
    pub base64: String,
    pub mime_type: String,
    pub generation_time_ms: u64,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AssetType {
    HeroImage,
    Logo,
    OGImage,
    ClickSound,
}

/// Session cache for generated assets
#[derive(Debug, Clone)]
struct AssetCache {
    session_id: Uuid,
    assets: HashMap<String, GeneratedAsset>,
    created_at: chrono::DateTime<chrono::Utc>,
}

impl AssetCache {
    fn new(session_id: Uuid) -> Self {
        Self {
            session_id,
            assets: HashMap::new(),
            created_at: chrono::Utc::now(),
        }
    }

    fn get(&self, key: &str) -> Option<&GeneratedAsset> {
        self.assets.get(key)
    }

    fn insert(&mut self, key: String, asset: GeneratedAsset) {
        self.assets.insert(key, asset);
    }

    fn is_expired(&self, ttl_minutes: i64) -> bool {
        let elapsed = chrono::Utc::now() - self.created_at;
        elapsed.num_minutes() > ttl_minutes
    }
}

// ─── Landing Asset Coordinator ───────────────────────────────────────────────

pub struct LandingAssetCoordinator {
    /// In-memory cache per session
    cache: Arc<RwLock<HashMap<Uuid, AssetCache>>>,
    /// BSRE base URL
    bsre_base_url: String,
    /// Cache TTL in minutes
    cache_ttl_minutes: i64,
}

impl LandingAssetCoordinator {
    pub fn new() -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
            bsre_base_url: "http://127.0.0.1:8083".to_string(),
            cache_ttl_minutes: 30, // 30 minutes cache
        }
    }

    pub fn with_bsre_url(bsre_base_url: String) -> Self {
        Self {
            cache: Arc::new(RwLock::new(HashMap::new())),
            bsre_base_url,
            cache_ttl_minutes: 30,
        }
    }

    /// Generate all landing assets for a blueprint
    pub async fn generate_landing_assets(
        &self,
        blueprint: &AppBlueprint,
        session_id: Uuid,
    ) -> Result<LandingAssets, String> {
        // Check cache first
        {
            let cache = self
                .cache
                .read()
                .map_err(|e| format!("Lock error: {}", e))?;
            if let Some(session_cache) = cache.get(&session_id) {
                if !session_cache.is_expired(self.cache_ttl_minutes) {
                    // Return cached assets if available
                    if let (Some(logo), Some(hero), Some(og), Some(sound)) = (
                        session_cache.get("logo"),
                        session_cache.get("hero"),
                        session_cache.get("og"),
                        session_cache.get("sound"),
                    ) {
                        return Ok(LandingAssets {
                            logo_url: Some(format!(
                                "data:{};base64,{}",
                                logo.mime_type, logo.base64
                            )),
                            hero_image_url: Some(format!(
                                "data:{};base64,{}",
                                hero.mime_type, hero.base64
                            )),
                            click_sound_url: Some(format!(
                                "data:{};base64,{}",
                                sound.mime_type, sound.base64
                            )),
                            og_image_url: Some(format!(
                                "data:{};base64,{}",
                                og.mime_type, og.base64
                            )),
                        });
                    }
                }
            }
        }

        // Generate assets in parallel
        let app_name = &blueprint.app_name;
        let app_type = &blueprint.app_type;

        let (hero_result, logo_result, og_result, sound_result) = tokio::join!(
            self.generate_hero_image(app_name, app_type),
            self.generate_logo(app_name),
            self.generate_og_image(app_name, app_type),
            self.generate_click_sound()
        );

        let hero = hero_result?;
        let logo = logo_result?;
        let og = og_result?;
        let sound = sound_result?;

        // Cache assets
        {
            let mut cache = self
                .cache
                .write()
                .map_err(|e| format!("Lock error: {}", e))?;
            let session_cache = cache
                .entry(session_id)
                .or_insert_with(|| AssetCache::new(session_id));
            session_cache.insert("hero".to_string(), hero.clone());
            session_cache.insert("logo".to_string(), logo.clone());
            session_cache.insert("og".to_string(), og.clone());
            session_cache.insert("sound".to_string(), sound.clone());
        }

        Ok(LandingAssets {
            logo_url: Some(format!("data:{};base64,{}", logo.mime_type, logo.base64)),
            hero_image_url: Some(format!("data:{};base64,{}", hero.mime_type, hero.base64)),
            click_sound_url: Some(format!("data:{};base64,{}", sound.mime_type, sound.base64)),
            og_image_url: Some(format!("data:{};base64,{}", og.mime_type, og.base64)),
        })
    }

    /// Generate hero image using BSRE
    async fn generate_hero_image(
        &self,
        app_name: &str,
        app_type: &str,
    ) -> Result<GeneratedAsset, String> {
        let prompt = format!(
            "{} {} landing hero banner, modern sleek design",
            app_name, app_type
        );

        // Call BSRE generate-image endpoint
        let client = reqwest::Client::new();
        let response = client
            .post(&format!(
                "{}/api/v1/media/generate-image",
                self.bsre_base_url
            ))
            .json(&serde_json::json!({
                "prompt": prompt,
                "provider": "sovereign",
                "size": "hd", // 1280x720
                "style": Some("modern")
            }))
            .send()
            .await
            .map_err(|e| format!("BSRE request failed: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("BSRE returned error: {}", response.status()));
        }

        let response_json: serde_json::Value = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse BSRE response: {}", e))?;

        let image_base64 = response_json
            .get("image_base64")
            .and_then(|v| v.as_str())
            .ok_or("Missing image_base64 in response")?;

        // Extract mime type if present (data:image/png;base64,...)
        let (mime_type, base64_data) = if image_base64.starts_with("data:") {
            let parts: Vec<&str> = image_base64.splitn(2, ';').collect();
            let mime = parts[0].to_string();
            let data = parts.get(1).unwrap_or(&image_base64).to_string();
            (mime, data)
        } else {
            ("image/png".to_string(), image_base64.to_string())
        };

        Ok(GeneratedAsset {
            asset_type: AssetType::HeroImage,
            base64: base64_data,
            mime_type,
            generation_time_ms: response_json
                .get("execution_time_ms")
                .and_then(|v| v.as_u64())
                .unwrap_or(0),
            width: Some(1280),
            height: Some(720),
        })
    }

    /// Generate logo using BSRE
    async fn generate_logo(&self, app_name: &str) -> Result<GeneratedAsset, String> {
        let prompt = format!("{} logo, minimalist modern design", app_name);

        let client = reqwest::Client::new();
        let response = client
            .post(&format!(
                "{}/api/v1/media/generate-image",
                self.bsre_base_url
            ))
            .json(&serde_json::json!({
                "prompt": prompt,
                "provider": "sovereign",
                "size": "square", // 512x512
                "style": Some("minimal")
            }))
            .send()
            .await
            .map_err(|e| format!("BSRE request failed: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("BSRE returned error: {}", response.status()));
        }

        let response_json: serde_json::Value = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse BSRE response: {}", e))?;

        let image_base64 = response_json
            .get("image_base64")
            .and_then(|v| v.as_str())
            .ok_or("Missing image_base64 in response")?;

        let (mime_type, base64_data) = if image_base64.starts_with("data:") {
            let parts: Vec<&str> = image_base64.splitn(2, ';').collect();
            let mime = parts[0].to_string();
            let data = parts.get(1).unwrap_or(&image_base64).to_string();
            (mime, data)
        } else {
            ("image/png".to_string(), image_base64.to_string())
        };

        Ok(GeneratedAsset {
            asset_type: AssetType::Logo,
            base64: base64_data,
            mime_type,
            generation_time_ms: response_json
                .get("execution_time_ms")
                .and_then(|v| v.as_u64())
                .unwrap_or(0),
            width: Some(512),
            height: Some(512),
        })
    }

    /// Generate OG image using BSRE
    async fn generate_og_image(
        &self,
        app_name: &str,
        app_type: &str,
    ) -> Result<GeneratedAsset, String> {
        let prompt = format!(
            "{} {} social share card, optimized for 1200x630",
            app_name, app_type
        );

        let client = reqwest::Client::new();
        let response = client
            .post(&format!(
                "{}/api/v1/media/generate-image",
                self.bsre_base_url
            ))
            .json(&serde_json::json!({
                "prompt": prompt,
                "provider": "sovereign",
                "size": "custom",
                "custom_width": Some(1200),
                "custom_height": Some(630),
                "style": Some("professional")
            }))
            .send()
            .await
            .map_err(|e| format!("BSRE request failed: {}", e))?;

        if !response.status().is_success() {
            return Err(format!("BSRE returned error: {}", response.status()));
        }

        let response_json: serde_json::Value = response
            .json()
            .await
            .map_err(|e| format!("Failed to parse BSRE response: {}", e))?;

        let image_base64 = response_json
            .get("image_base64")
            .and_then(|v| v.as_str())
            .ok_or("Missing image_base64 in response")?;

        let (mime_type, base64_data) = if image_base64.starts_with("data:") {
            let parts: Vec<&str> = image_base64.splitn(2, ';').collect();
            let mime = parts[0].to_string();
            let data = parts.get(1).unwrap_or(&image_base64).to_string();
            (mime, data)
        } else {
            ("image/png".to_string(), image_base64.to_string())
        };

        Ok(GeneratedAsset {
            asset_type: AssetType::OGImage,
            base64: base64_data,
            mime_type,
            generation_time_ms: response_json
                .get("execution_time_ms")
                .and_then(|v| v.as_u64())
                .unwrap_or(0),
            width: Some(1200),
            height: Some(630),
        })
    }

    /// Generate click sound (procedural audio synthesis)
    ///
    /// Síntesis WAV real: ráfaga de seno ~2.2kHz con decaimiento exponencial
    /// y ruido determinista (LFSR) para evitar un chirrido puro.
    /// 8kHz, mono, PCM 16-bit, ~90ms — suficiente para un click de UI.
    async fn generate_click_sound(&self) -> Result<GeneratedAsset, String> {
        let sample_rate: u32 = 8000;
        let n_samples = (sample_rate as f64 * 0.09) as usize;
        let freq = 2200.0f64;

        let mut pcm = Vec::with_capacity(n_samples * 2);
        for i in 0..n_samples {
            let t = i as f64 / sample_rate as f64;
            let env = (-t / 0.018).exp();
            let noise =
                (((i.wrapping_mul(1103515245).wrapping_add(12345) as usize) >> 16) & 0x7fff) as f64
                    / 32768.0
                    - 0.5;
            let s = (2.0 * std::f64::consts::PI * freq * t).sin() * env * 0.7 + noise * env * 0.15;
            let v = (s.clamp(-1.0, 1.0) * 32767.0) as i16;
            pcm.extend_from_slice(&v.to_le_bytes());
        }

        let data_len = pcm.len() as u32;
        let mut wav = Vec::with_capacity(44 + pcm.len());
        wav.extend_from_slice(b"RIFF");
        wav.extend_from_slice(&(36 + data_len).to_le_bytes());
        wav.extend_from_slice(b"WAVEfmt ");
        wav.extend_from_slice(&16u32.to_le_bytes());
        wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
        wav.extend_from_slice(&1u16.to_le_bytes()); // mono
        wav.extend_from_slice(&sample_rate.to_le_bytes());
        wav.extend_from_slice(&(sample_rate * 2).to_le_bytes()); // byte rate
        wav.extend_from_slice(&2u16.to_le_bytes()); // block align
        wav.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
        wav.extend_from_slice(b"data");
        wav.extend_from_slice(&data_len.to_le_bytes());
        wav.extend_from_slice(&pcm);

        use base64::{engine::general_purpose::STANDARD, Engine as _};
        Ok(GeneratedAsset {
            asset_type: AssetType::ClickSound,
            base64: STANDARD.encode(&wav),
            mime_type: "audio/wav".to_string(),
            generation_time_ms: 10,
            width: None,
            height: None,
        })
    }

    /// Clear expired cache entries
    pub async fn clear_expired_cache(&self) -> Result<usize, String> {
        let mut cache = self
            .cache
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        let initial_count = cache.len();

        cache.retain(|_, session_cache| !session_cache.is_expired(self.cache_ttl_minutes));

        Ok(initial_count - cache.len())
    }

    /// Clear cache for a specific session
    pub async fn clear_session_cache(&self, session_id: Uuid) -> Result<bool, String> {
        let mut cache = self
            .cache
            .write()
            .map_err(|e| format!("Lock error: {}", e))?;
        Ok(cache.remove(&session_id).is_some())
    }
}

impl Default for LandingAssetCoordinator {
    fn default() -> Self {
        Self::new()
    }
}

// ─── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_asset_cache() {
        let session_id = Uuid::new_v4();
        let mut cache = AssetCache::new(session_id);

        let asset = GeneratedAsset {
            asset_type: AssetType::HeroImage,
            base64: "test".to_string(),
            mime_type: "image/png".to_string(),
            generation_time_ms: 100,
            width: Some(100),
            height: Some(100),
        };

        cache.insert("test".to_string(), asset);
        assert!(cache.get("test").is_some());
    }

    #[test]
    fn test_cache_expiration() {
        let session_id = Uuid::new_v4();
        let cache = AssetCache::new(session_id);

        // Fresh cache should not be expired
        assert!(!cache.is_expired(30));

        // Create cache with old timestamp
        let old_cache = AssetCache {
            session_id,
            assets: HashMap::new(),
            created_at: chrono::Utc::now() - chrono::Duration::minutes(31),
        };

        // Should be expired
        assert!(old_cache.is_expired(30));
    }
}
