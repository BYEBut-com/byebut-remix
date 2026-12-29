//! byebut-sculpt Procedural Textures — Sintetizador de texturas PBR sin IA, sin GPU
//!
//! Genera texturas (color, rugosidad, metálico, normal) desde parámetros.
//! 30+ presets: madera (roble, pino, nogal, caoba, bambú), metal (acero, aluminio, cobre, latón, titanio, cromo),
//! piedra (mármol, granito, caliza, arenisca, pizarra), tela (algodón, lana, seda, denim, cuero),
//! plástico (ABS, PVC, acrílico, policarbonato), vidrio (transparente, esmerilado, tintado, emplomado)

use serde::{Deserialize, Serialize};

/// Presets de texturas
#[derive(Debug, Clone)]
pub enum TexturePreset {
    // Madera
    Oak,
    Pine,
    Walnut,
    Mahogany,
    Bamboo,
    // Metal
    Steel,
    Aluminum,
    Copper,
    Brass,
    Titanium,
    Chrome,
    // Piedra
    Marble,
    Granite,
    Limestone,
    Sandstone,
    Slate,
    // Tela
    Cotton,
    Wool,
    Silk,
    Denim,
    Leather,
    // Plástico
    ABS,
    PVC,
    Acrylic,
    Polycarbonate,
    // Vidrio
    ClearGlass,
    FrostedGlass,
    TintedGlass,
    LeadedGlass,
}

impl TexturePreset {
    pub fn from_string(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "oak" => Some(TexturePreset::Oak),
            "pine" => Some(TexturePreset::Pine),
            "walnut" => Some(TexturePreset::Walnut),
            "mahogany" => Some(TexturePreset::Mahogany),
            "bamboo" => Some(TexturePreset::Bamboo),
            "steel" => Some(TexturePreset::Steel),
            "aluminum" => Some(TexturePreset::Aluminum),
            "copper" => Some(TexturePreset::Copper),
            "brass" => Some(TexturePreset::Brass),
            "titanium" => Some(TexturePreset::Titanium),
            "chrome" => Some(TexturePreset::Chrome),
            "marble" => Some(TexturePreset::Marble),
            "granite" => Some(TexturePreset::Granite),
            "limestone" => Some(TexturePreset::Limestone),
            "sandstone" => Some(TexturePreset::Sandstone),
            "slate" => Some(TexturePreset::Slate),
            "cotton" => Some(TexturePreset::Cotton),
            "wool" => Some(TexturePreset::Wool),
            "silk" => Some(TexturePreset::Silk),
            "denim" => Some(TexturePreset::Denim),
            "leather" => Some(TexturePreset::Leather),
            "abs" => Some(TexturePreset::ABS),
            "pvc" => Some(TexturePreset::PVC),
            "acrylic" => Some(TexturePreset::Acrylic),
            "polycarbonate" => Some(TexturePreset::Polycarbonate),
            "clear_glass" | "clear glass" => Some(TexturePreset::ClearGlass),
            "frosted_glass" | "frosted glass" => Some(TexturePreset::FrostedGlass),
            "tinted_glass" | "tinted glass" => Some(TexturePreset::TintedGlass),
            "leaded_glass" | "leaded glass" => Some(TexturePreset::LeadedGlass),
            _ => None,
        }
    }

    pub fn name(&self) -> &str {
        match self {
            TexturePreset::Oak => "oak",
            TexturePreset::Pine => "pine",
            TexturePreset::Walnut => "walnut",
            TexturePreset::Mahogany => "mahogany",
            TexturePreset::Bamboo => "bamboo",
            TexturePreset::Steel => "steel",
            TexturePreset::Aluminum => "aluminum",
            TexturePreset::Copper => "copper",
            TexturePreset::Brass => "brass",
            TexturePreset::Titanium => "titanium",
            TexturePreset::Chrome => "chrome",
            TexturePreset::Marble => "marble",
            TexturePreset::Granite => "granite",
            TexturePreset::Limestone => "limestone",
            TexturePreset::Sandstone => "sandstone",
            TexturePreset::Slate => "slate",
            TexturePreset::Cotton => "cotton",
            TexturePreset::Wool => "wool",
            TexturePreset::Silk => "silk",
            TexturePreset::Denim => "denim",
            TexturePreset::Leather => "leather",
            TexturePreset::ABS => "abs",
            TexturePreset::PVC => "pvc",
            TexturePreset::Acrylic => "acrylic",
            TexturePreset::Polycarbonate => "polycarbonate",
            TexturePreset::ClearGlass => "clear_glass",
            TexturePreset::FrostedGlass => "frosted_glass",
            TexturePreset::TintedGlass => "tinted_glass",
            TexturePreset::LeadedGlass => "leaded_glass",
        }
    }
}

/// PBR material properties
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PBRMaterial {
    pub name: String,
    pub base_color: (f32, f32, f32),     // RGB 0.0-1.0
    pub roughness: f32,                  // 0.0-1.0
    pub metallic: f32,                   // 0.0-1.0
    pub normal_scale: f32,               // 0.0-1.0
    pub displacement_scale: f32,         // 0.0-1.0
    pub ao_strength: f32,                // 0.0-1.0 (ambient occlusion)
}

/// Layer mask (arriba, abajo, bordes, cavidad)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LayerMask {
    Top,
    Bottom,
    Edges,
    Cavity,
    Custom(String),
}

/// Texture layer para composición
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TextureLayer {
    pub texture: PBRMaterial,
    pub mask: LayerMask,
    pub opacity: f32, // 0.0-1.0
}

/// Texture synthesis request
#[derive(Debug, Deserialize)]
pub struct TextureSynthesisRequest {
    pub preset: String,
    #[serde(default)]
    pub layers: Option<Vec<TextureLayer>>,
    #[serde(default)]
    pub generate_normal_map: bool,
    #[serde(default)]
    pub generate_displacement: bool,
    #[serde(default)]
    pub scale: Option<f32>, // UV scale
}

/// Texture synthesis response
#[derive(Debug, Serialize)]
pub struct TextureSynthesisResponse {
    pub preset: String,
    pub byebut_script: String,
    pub base_color: (f32, f32, f32),
    pub roughness: f32,
    pub metallic: f32,
    pub file_format: String,
    pub description: String,
}

/// Sintetizador de texturas
pub struct TextureSynthesizer;

impl TextureSynthesizer {
    /// Genera script byebut-sculpt con texturas PBR
    pub fn synthesize(req: &TextureSynthesisRequest) -> Result<TextureSynthesisResponse, String> {
        let preset = TexturePreset::from_string(&req.preset)
            .ok_or_else(|| format!("Unknown preset: {}", req.preset))?;

        let material = Self::get_material(&preset);
        let scale = req.scale.unwrap_or(1.0);

        // Construir paint() calls con colores
        let (base_color, roughness, metallic) = Self::get_pbr_params(&preset);
        
        let mut script = format!(
            "paint(\"{}\", colors=[{}, {}], scale={}, roughness={}, metallic={})",
            preset.name(),
            format_color(&base_color),
            Self::get_secondary_color(&preset),
            scale,
            roughness,
            metallic
        );

        // Agregar normal map si se pide
        if req.generate_normal_map {
            script.push_str(&format!(" | normal_map(strength={})", material.normal_scale));
        }

        // Agregar displacement si se pide
        if req.generate_displacement {
            script.push_str(&format!(" | displacement_map(strength={})", material.displacement_scale));
        }

        // Agregar capas si las hay
        if let Some(layers) = &req.layers {
            for layer in layers {
                let layer_script = Self::layer_to_script(&layer, &preset);
                script.push_str(&format!(" | {}", layer_script));
            }
        }

        Ok(TextureSynthesisResponse {
            preset: req.preset.clone(),
            byebut_script: script,
            base_color,
            roughness,
            metallic,
            file_format: "glb".to_string(),
            description: material.name,
        })
    }

    fn get_material(preset: &TexturePreset) -> PBRMaterial {
        match preset {
            // Madera
            TexturePreset::Oak => PBRMaterial {
                name: "Oak Wood".to_string(),
                base_color: (0.6, 0.4, 0.2),
                roughness: 0.3,
                metallic: 0.0,
                normal_scale: 0.4,
                displacement_scale: 0.2,
                ao_strength: 0.3,
            },
            TexturePreset::Pine => PBRMaterial {
                name: "Pine Wood".to_string(),
                base_color: (0.7, 0.5, 0.3),
                roughness: 0.35,
                metallic: 0.0,
                normal_scale: 0.3,
                displacement_scale: 0.15,
                ao_strength: 0.25,
            },
            TexturePreset::Walnut => PBRMaterial {
                name: "Walnut Wood".to_string(),
                base_color: (0.4, 0.25, 0.15),
                roughness: 0.3,
                metallic: 0.0,
                normal_scale: 0.4,
                displacement_scale: 0.2,
                ao_strength: 0.35,
            },
            TexturePreset::Mahogany => PBRMaterial {
                name: "Mahogany Wood".to_string(),
                base_color: (0.65, 0.35, 0.2),
                roughness: 0.28,
                metallic: 0.0,
                normal_scale: 0.35,
                displacement_scale: 0.18,
                ao_strength: 0.3,
            },
            TexturePreset::Bamboo => PBRMaterial {
                name: "Bamboo".to_string(),
                base_color: (0.75, 0.6, 0.4),
                roughness: 0.25,
                metallic: 0.0,
                normal_scale: 0.2,
                displacement_scale: 0.1,
                ao_strength: 0.2,
            },

            // Metal
            TexturePreset::Steel => PBRMaterial {
                name: "Steel".to_string(),
                base_color: (0.5, 0.5, 0.55),
                roughness: 0.3,
                metallic: 1.0,
                normal_scale: 0.2,
                displacement_scale: 0.05,
                ao_strength: 0.2,
            },
            TexturePreset::Aluminum => PBRMaterial {
                name: "Aluminum".to_string(),
                base_color: (0.7, 0.7, 0.75),
                roughness: 0.35,
                metallic: 1.0,
                normal_scale: 0.15,
                displacement_scale: 0.08,
                ao_strength: 0.15,
            },
            TexturePreset::Copper => PBRMaterial {
                name: "Copper".to_string(),
                base_color: (0.95, 0.6, 0.4),
                roughness: 0.25,
                metallic: 1.0,
                normal_scale: 0.2,
                displacement_scale: 0.1,
                ao_strength: 0.25,
            },
            TexturePreset::Brass => PBRMaterial {
                name: "Brass".to_string(),
                base_color: (0.9, 0.75, 0.5),
                roughness: 0.2,
                metallic: 1.0,
                normal_scale: 0.15,
                displacement_scale: 0.08,
                ao_strength: 0.2,
            },
            TexturePreset::Titanium => PBRMaterial {
                name: "Titanium".to_string(),
                base_color: (0.6, 0.6, 0.65),
                roughness: 0.35,
                metallic: 1.0,
                normal_scale: 0.1,
                displacement_scale: 0.05,
                ao_strength: 0.1,
            },
            TexturePreset::Chrome => PBRMaterial {
                name: "Chrome".to_string(),
                base_color: (0.75, 0.75, 0.8),
                roughness: 0.1,
                metallic: 1.0,
                normal_scale: 0.08,
                displacement_scale: 0.02,
                ao_strength: 0.08,
            },

            // Piedra
            TexturePreset::Marble => PBRMaterial {
                name: "Marble".to_string(),
                base_color: (0.9, 0.9, 0.9),
                roughness: 0.2,
                metallic: 0.0,
                normal_scale: 0.15,
                displacement_scale: 0.08,
                ao_strength: 0.2,
            },
            TexturePreset::Granite => PBRMaterial {
                name: "Granite".to_string(),
                base_color: (0.6, 0.6, 0.65),
                roughness: 0.5,
                metallic: 0.0,
                normal_scale: 0.6,
                displacement_scale: 0.4,
                ao_strength: 0.4,
            },
            TexturePreset::Limestone => PBRMaterial {
                name: "Limestone".to_string(),
                base_color: (0.85, 0.82, 0.75),
                roughness: 0.6,
                metallic: 0.0,
                normal_scale: 0.5,
                displacement_scale: 0.3,
                ao_strength: 0.35,
            },
            TexturePreset::Sandstone => PBRMaterial {
                name: "Sandstone".to_string(),
                base_color: (0.8, 0.7, 0.6),
                roughness: 0.65,
                metallic: 0.0,
                normal_scale: 0.6,
                displacement_scale: 0.4,
                ao_strength: 0.4,
            },
            TexturePreset::Slate => PBRMaterial {
                name: "Slate".to_string(),
                base_color: (0.4, 0.4, 0.45),
                roughness: 0.7,
                metallic: 0.0,
                normal_scale: 0.5,
                displacement_scale: 0.3,
                ao_strength: 0.35,
            },

            // Tela
            TexturePreset::Cotton => PBRMaterial {
                name: "Cotton".to_string(),
                base_color: (0.85, 0.85, 0.85),
                roughness: 0.8,
                metallic: 0.0,
                normal_scale: 0.4,
                displacement_scale: 0.1,
                ao_strength: 0.3,
            },
            TexturePreset::Wool => PBRMaterial {
                name: "Wool".to_string(),
                base_color: (0.7, 0.7, 0.68),
                roughness: 0.85,
                metallic: 0.0,
                normal_scale: 0.6,
                displacement_scale: 0.15,
                ao_strength: 0.4,
            },
            TexturePreset::Silk => PBRMaterial {
                name: "Silk".to_string(),
                base_color: (0.9, 0.9, 0.95),
                roughness: 0.2,
                metallic: 0.0,
                normal_scale: 0.1,
                displacement_scale: 0.02,
                ao_strength: 0.1,
            },
            TexturePreset::Denim => PBRMaterial {
                name: "Denim".to_string(),
                base_color: (0.2, 0.3, 0.5),
                roughness: 0.7,
                metallic: 0.0,
                normal_scale: 0.5,
                displacement_scale: 0.2,
                ao_strength: 0.35,
            },
            TexturePreset::Leather => PBRMaterial {
                name: "Leather".to_string(),
                base_color: (0.4, 0.3, 0.2),
                roughness: 0.5,
                metallic: 0.0,
                normal_scale: 0.4,
                displacement_scale: 0.15,
                ao_strength: 0.3,
            },

            // Plástico
            TexturePreset::ABS => PBRMaterial {
                name: "ABS Plastic".to_string(),
                base_color: (0.3, 0.3, 0.3),
                roughness: 0.3,
                metallic: 0.0,
                normal_scale: 0.1,
                displacement_scale: 0.05,
                ao_strength: 0.1,
            },
            TexturePreset::PVC => PBRMaterial {
                name: "PVC Plastic".to_string(),
                base_color: (0.4, 0.4, 0.4),
                roughness: 0.35,
                metallic: 0.0,
                normal_scale: 0.08,
                displacement_scale: 0.03,
                ao_strength: 0.08,
            },
            TexturePreset::Acrylic => PBRMaterial {
                name: "Acrylic".to_string(),
                base_color: (0.95, 0.95, 1.0),
                roughness: 0.1,
                metallic: 0.0,
                normal_scale: 0.05,
                displacement_scale: 0.0,
                ao_strength: 0.05,
            },
            TexturePreset::Polycarbonate => PBRMaterial {
                name: "Polycarbonate".to_string(),
                base_color: (0.9, 0.9, 0.95),
                roughness: 0.15,
                metallic: 0.0,
                normal_scale: 0.08,
                displacement_scale: 0.02,
                ao_strength: 0.08,
            },

            // Vidrio
            TexturePreset::ClearGlass => PBRMaterial {
                name: "Clear Glass".to_string(),
                base_color: (1.0, 1.0, 1.0),
                roughness: 0.0,
                metallic: 0.0,
                normal_scale: 0.0,
                displacement_scale: 0.0,
                ao_strength: 0.0,
            },
            TexturePreset::FrostedGlass => PBRMaterial {
                name: "Frosted Glass".to_string(),
                base_color: (0.95, 0.95, 0.95),
                roughness: 0.5,
                metallic: 0.0,
                normal_scale: 0.3,
                displacement_scale: 0.08,
                ao_strength: 0.2,
            },
            TexturePreset::TintedGlass => PBRMaterial {
                name: "Tinted Glass".to_string(),
                base_color: (0.6, 0.8, 0.9),
                roughness: 0.05,
                metallic: 0.0,
                normal_scale: 0.02,
                displacement_scale: 0.0,
                ao_strength: 0.05,
            },
            TexturePreset::LeadedGlass => PBRMaterial {
                name: "Leaded Glass".to_string(),
                base_color: (0.7, 0.7, 0.75),
                roughness: 0.2,
                metallic: 0.1,
                normal_scale: 0.1,
                displacement_scale: 0.02,
                ao_strength: 0.1,
            },
        }
    }

    fn get_pbr_params(preset: &TexturePreset) -> ((f32, f32, f32), f32, f32) {
        let mat = Self::get_material(preset);
        (mat.base_color, mat.roughness, mat.metallic)
    }

    fn get_secondary_color(preset: &TexturePreset) -> String {
        let (r, g, b) = match preset {
            TexturePreset::Oak => (0.75, 0.55, 0.3),
            TexturePreset::Pine => (0.8, 0.6, 0.4),
            TexturePreset::Walnut => (0.5, 0.35, 0.25),
            TexturePreset::Mahogany => (0.75, 0.45, 0.3),
            TexturePreset::Bamboo => (0.85, 0.7, 0.5),
            TexturePreset::Steel => (0.6, 0.6, 0.65),
            TexturePreset::Aluminum => (0.8, 0.8, 0.85),
            TexturePreset::Copper => (1.0, 0.7, 0.5),
            TexturePreset::Brass => (1.0, 0.85, 0.6),
            TexturePreset::Titanium => (0.7, 0.7, 0.75),
            TexturePreset::Chrome => (0.85, 0.85, 0.9),
            TexturePreset::Marble => (0.95, 0.95, 0.95),
            TexturePreset::Granite => (0.7, 0.7, 0.75),
            TexturePreset::Limestone => (0.9, 0.9, 0.85),
            TexturePreset::Sandstone => (0.9, 0.8, 0.7),
            TexturePreset::Slate => (0.5, 0.5, 0.55),
            TexturePreset::Cotton => (0.95, 0.95, 0.95),
            TexturePreset::Wool => (0.8, 0.8, 0.78),
            TexturePreset::Silk => (1.0, 1.0, 1.0),
            TexturePreset::Denim => (0.3, 0.4, 0.6),
            TexturePreset::Leather => (0.5, 0.4, 0.3),
            TexturePreset::ABS => (0.4, 0.4, 0.4),
            TexturePreset::PVC => (0.5, 0.5, 0.5),
            TexturePreset::Acrylic => (1.0, 1.0, 1.0),
            TexturePreset::Polycarbonate => (1.0, 1.0, 1.0),
            TexturePreset::ClearGlass => (1.0, 1.0, 1.0),
            TexturePreset::FrostedGlass => (1.0, 1.0, 1.0),
            TexturePreset::TintedGlass => (0.7, 0.9, 1.0),
            TexturePreset::LeadedGlass => (0.8, 0.8, 0.85),
        };
        format!("({}, {}, {})", r, g, b)
    }

    fn layer_to_script(layer: &TextureLayer, _preset: &TexturePreset) -> String {
        let mask_name = match &layer.mask {
            LayerMask::Top => "mask_top",
            LayerMask::Bottom => "mask_bottom",
            LayerMask::Edges => "mask_edges",
            LayerMask::Cavity => "mask_cavity",
            LayerMask::Custom(s) => s,
        };

        format!(
            "layer(texture={}, mask={}, opacity={})",
            format_color(&layer.texture.base_color),
            mask_name,
            layer.opacity
        )
    }
}

/// Format color tuple to string
fn format_color(color: &(f32, f32, f32)) -> String {
    format!("({}, {}, {})", color.0, color.1, color.2)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_texture_synthesis() {
        let req = TextureSynthesisRequest {
            preset: "marble".to_string(),
            layers: None,
            generate_normal_map: true,
            generate_displacement: true,
            scale: Some(0.1),
        };
        let resp = TextureSynthesizer::synthesize(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert!(r.byebut_script.contains("paint"));
        assert!(r.byebut_script.contains("normal_map"));
        assert!(r.byebut_script.contains("displacement_map"));
    }

    #[test]
    fn test_preset_lookup() {
        assert!(TexturePreset::from_string("oak").is_some());
        assert!(TexturePreset::from_string("marble").is_some());
        assert!(TexturePreset::from_string("chrome").is_some());
        assert!(TexturePreset::from_string("invalid").is_none());
    }

    #[test]
    fn test_pbr_params() {
        let (base, rough, metal) = TextureSynthesizer::get_pbr_params(&TexturePreset::Steel);
        assert!(metal > 0.5); // Steel should be metallic
        let (base, rough, metal) = TextureSynthesizer::get_pbr_params(&TexturePreset::Marble);
        assert!(metal < 0.5); // Marble should not be metallic
    }
}
