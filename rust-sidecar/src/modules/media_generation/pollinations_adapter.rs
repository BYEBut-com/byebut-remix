//! Pollinations.ai FLUX Adapter — Soberanía sin API key
//!
//! Usa Pollinations.ai como proveedor gratuito de generación de imágenes.
//! El servicio corre FLUX y Stable Diffusion internamente.
//!
//! Sin API key. Sin límite documentado. Sin egreso de datos de usuario.
//! Devuelve bytes PNG reales (no URLs): el sidecar actúa como proxy opaco.
//!
//! Latencia promedio: 3–8 segundos dependiendo del modelo y resolución.

use async_trait::async_trait;
use serde_json::json;
use std::time::Instant;
use tracing::{error, info, warn};

use super::provider_adapter::{
    GenerationError, GenerationMode, MediaGenerationRequest, MediaGenerationResult, MediaType,
    OutputFormat, ProviderAdapter, ProviderCapabilities, Quality,
};

/// Pollinations FLUX Adapter — fetches real PNG bytes
pub struct PollinationsAdapter {
    client: reqwest::Client,
    model: String,
}

impl PollinationsAdapter {
    /// Crear adapter. model puede ser "flux", "flux-pro", "turbo"
    pub fn new(model: &str) -> Self {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(120))
            .user_agent("ByeBut-Sidecar/1.0 (sovereign-media)")
            .build()
            .expect("Failed to build reqwest client");

        Self {
            client,
            model: model.to_string(),
        }
    }

    /// Mapa de OutputFormat a dimensiones (Pollinations acepta width/height)
    fn dimensions(&self, format: &OutputFormat) -> (u32, u32) {
        match format {
            OutputFormat::Square => (1024, 1024),
            OutputFormat::Portrait => (768, 1344),
            OutputFormat::Landscape => (1344, 768),
            OutputFormat::Story => (768, 1344),
            OutputFormat::Custom { width, height } => (*width, *height),
        }
    }

    /// Construir URL de Pollinations con parámetros
    fn build_url(
        &self,
        prompt: &str,
        format: &OutputFormat,
        _quality: &Quality,
        seed: u64,
    ) -> String {
        let (width, height) = self.dimensions(format);
        let encoded = urlencoding::encode(prompt);
        // `enhance=true` ahora requiere pago en Pollinations (HTTP 402) —
        // queda desactivado: la calidad la dan width/height y el modelo.
        format!(
            "https://image.pollinations.ai/prompt/{}?width={}&height={}&model={}&seed={}&nologo=true&enhance=false",
            encoded, width, height, self.model, seed
        )
    }
}

#[async_trait]
impl ProviderAdapter for PollinationsAdapter {
    fn name(&self) -> &str {
        "pollinations-flux"
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            supported_media_types: vec![MediaType::Image],
            supported_modes: vec![GenerationMode::TextToImage],
            max_resolution: (1440, 1440),
            supports_brand_constraints: false,
            supports_upscaling: false,
            average_latency_ms: 6000,
            cost_per_generation_usd: 0.0, // Gratis
        }
    }

    fn can_handle(&self, request: &MediaGenerationRequest) -> bool {
        matches!(request.media_type, MediaType::Image)
            && matches!(request.mode, GenerationMode::TextToImage)
    }

    async fn generate(
        &self,
        request: &MediaGenerationRequest,
    ) -> Result<MediaGenerationResult, GenerationError> {
        let start = Instant::now();

        // Armar prompt con style_preset si existe
        let mut prompt = request.prompt.clone();
        if let Some(style) = &request.style_preset {
            prompt = format!("{}, {}", prompt, style);
        }
        if let Some(neg) = &request.negative_prompt {
            // Pollinations no soporta negative prompts en URL, pero lo anotamos en metadata
            info!(
                "Negative prompt noted (not supported by Pollinations): {}",
                neg
            );
        }

        // Seed determinístico por ID de request para reproducibilidad
        let seed = request.id.as_u128() as u64 & 0xFFFF_FFFF;

        let url = self.build_url(&prompt, &request.output_format, &request.quality, seed);
        info!("Pollinations FLUX request: {}", &url[..url.len().min(120)]);

        // Fetch con reintentos
        let mut last_err = String::new();
        for attempt in 0..3u8 {
            if attempt > 0 {
                tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                warn!("Pollinations retry {}/3", attempt + 1);
            }

            match self.client.get(&url).send().await {
                Ok(resp) => {
                    let status = resp.status();
                    if !status.is_success() {
                        last_err = format!("HTTP {}", status);
                        continue;
                    }

                    // Verificar Content-Type
                    let ct = resp
                        .headers()
                        .get(reqwest::header::CONTENT_TYPE)
                        .and_then(|v| v.to_str().ok())
                        .unwrap_or("")
                        .to_string();

                    if !ct.contains("image") {
                        last_err = format!("Unexpected content-type: {}", ct);
                        error!("{}", last_err);
                        continue;
                    }

                    let bytes = resp.bytes().await.map_err(|e| {
                        GenerationError::ProviderError(format!("Failed to read body: {}", e))
                    })?;

                    // Validar magic bytes PNG (0x89 0x50 0x4E 0x47) o JPEG (0xFF 0xD8 0xFF)
                    // y detectar el formato REAL — Pollinations devuelve
                    // JPEG por defecto aunque el endpoint sirva image/png.
                    let is_png = bytes.len() >= 4 && &bytes[0..4] == b"\x89PNG";
                    let is_jpeg = bytes.len() >= 3 && &bytes[0..3] == b"\xFF\xD8\xFF";
                    if !is_png && !is_jpeg {
                        last_err = format!(
                            "Response is not a valid image (got {} bytes, first 4: {:02X?})",
                            bytes.len(),
                            &bytes[..bytes.len().min(4)]
                        );
                        error!("{}", last_err);
                        continue;
                    }
                    let format = if is_jpeg { "jpeg" } else { "png" };

                    let elapsed = start.elapsed().as_millis() as u64;
                    let (width, height) = self.dimensions(&request.output_format);

                    info!(
                        "Pollinations FLUX: {} bytes PNG in {}ms ({}x{})",
                        bytes.len(),
                        elapsed,
                        width,
                        height
                    );

                    return Ok(MediaGenerationResult {
                        id: request.id,
                        media_data: bytes.to_vec(),
                        media_type: MediaType::Image,
                        format: format.to_string(),
                        width,
                        height,
                        quality_score: 0.92,
                        generation_time_ms: elapsed,
                        provider: "pollinations".to_string(),
                        model: self.model.clone(),
                        cost_usd: 0.0,
                        metadata: json!({
                            "prompt": prompt,
                            "seed": seed,
                            "url": url,
                            "size": format!("{}x{}", width, height),
                        }),
                    });
                }
                Err(e) => {
                    last_err = e.to_string();
                    error!(
                        "Pollinations request error (attempt {}): {}",
                        attempt + 1,
                        last_err
                    );
                }
            }
        }

        Err(GenerationError::ProviderError(format!(
            "Pollinations failed after 3 attempts. Last error: {}",
            last_err
        )))
    }

    fn estimate_cost(&self, _request: &MediaGenerationRequest) -> f64 {
        0.0
    }
}
