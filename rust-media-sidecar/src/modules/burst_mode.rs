//! Burst Mode Module (Puro Rust - BSRE Multi-Variant Generation)
//! Genera 6 variantes creativas en paralelo usando BSRE con diferentes seeds
//! Sin dependencias externas (no LLM para variaciones, solo hash determinístico)

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Debug, Serialize, Deserialize)]
pub struct BurstModeRequest {
    pub prompt: String,
    pub output_type: String, // "image" o "video"
    pub format: String, // "square", "hd", etc.
    pub variants: u32, // cantidad de variantes (default 6)
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BurstModeResponse {
    pub variants: Vec<String>, // base64 de cada variante
    pub prompt_used: String,
    pub latency_ms: u64,
}

/// Genera N variantes usando BSRE con seeds diferentes
pub fn generate_burst(req: &BurstModeRequest) -> Result<BurstModeResponse, String> {
    let start = std::time::Instant::now();

    let variants_count = req.variants.clamp(2, 12);
    let mut results = Vec::new();

    // Generar variantes en paralelo (usando threads simples)
    let prompt_arc = Arc::new(req.prompt.clone());
    let output_type_arc = Arc::new(req.output_type.clone());
    let format_arc = Arc::new(req.format.clone());

    let mut handles = Vec::new();

    for i in 0..variants_count {
        let prompt = prompt_arc.clone();
        let output_type = output_type_arc.clone();
        let format = format_arc.clone();

        let handle = std::thread::spawn(move || {
            // Modificar prompt con seed determinística
            let seed_prompt = format!("{} [variant {}]", prompt, i);

            // Llamar a BSRE (reutilizamos la función pública)
            use crate::modules::sovereign_render_engine::SovereignRequest;
            let bsre_req = SovereignRequest {
                prompt: seed_prompt,
                output_type: output_type.as_ref().to_string(),
                format: format.as_ref().to_string(),
                duration_secs: None,
                quality: None,
                with_audio: false,
                custom_width: None,
                custom_height: None,
                stereo: None,
            };

            // Si es imagen
            if output_type.as_ref() == "image" {
                use crate::modules::sovereign_render_engine::generate_image;
                let result = generate_image(&bsre_req);
                if result.error.is_none() {
                    Some(base64::engine::general_purpose::STANDARD.encode(&result.bytes))
                } else {
                    None
                }
            } else {
                // Video no soportado en burst por ahora (demasiado pesado)
                None
            }
        });

        handles.push(handle);
    }

    // Recoger resultados
    for handle in handles {
        if let Ok(Some(result)) = handle.join() {
            results.push(result);
        }
    }

    Ok(BurstModeResponse {
        variants: results,
        prompt_used: req.prompt.clone(),
        latency_ms: start.elapsed().as_millis() as u64,
    })
}
