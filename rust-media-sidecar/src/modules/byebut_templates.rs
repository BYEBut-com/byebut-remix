//! byebut-sculpt Templates — Motor de templates paramétricos para 50+ formas 3D
//!
//! Genera scripts byebut-sculpt-Pipe desde parámetros estructurados (no prompts naturales).
//! Soporta: silla, mesa, tetera, lámpara, estante, cama, sofá, puerta, ventana, escalera,
//! columna, arco, engranaje, caño, tanque, caja, cilindro, botella, taza, plato, bowl,
//! cuchillo, tenedor, cuchara, libro, lápiz, teléfono, laptop, cámara, reloj, anillo, collar,
//! pulsera, corona, espada, escudo, casco, armadura, arma, herramienta, instrumento, vehículo,
//! aeronave, barco, edificio, habitación, mueble, electrodoméstico, electrónica, ropa, accesorio.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Dimensiones paramétricas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dimensions {
    pub width: Option<f32>,    // cm
    pub depth: Option<f32>,    // cm
    pub height: Option<f32>,   // cm
    pub radius: Option<f32>,   // cm
    pub diameter: Option<f32>, // cm
    pub thickness: Option<f32>, // cm
}

/// Material
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Material {
    Wood,
    Metal,
    Glass,
    Plastic,
    Ceramic,
    Fabric,
    Leather,
    Stone,
    Concrete,
}

impl Material {
    fn to_byebut_string(&self) -> String {
        match self {
            Material::Wood => "wood".to_string(),
            Material::Metal => "metal".to_string(),
            Material::Glass => "glass".to_string(),
            Material::Plastic => "plastic".to_string(),
            Material::Ceramic => "ceramic".to_string(),
            Material::Fabric => "fabric".to_string(),
            Material::Leather => "leather".to_string(),
            Material::Stone => "stone".to_string(),
            Material::Concrete => "concrete".to_string(),
        }
    }
}

/// Modificadores de superficie
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Modifiers {
    pub smooth: Option<bool>,
    pub bevel: Option<bool>,
    pub texture: Option<String>, // "smooth" | "rough" | "bumpy" | "wood_grain" | "marble"
    pub color: Option<String>,   // hex or name
    pub roughness: Option<f32>,  // 0.0 - 1.0
    pub metallic: Option<f32>,   // 0.0 - 1.0
}

/// Template request
#[derive(Debug, Deserialize)]
pub struct TemplateRequest {
    pub template_type: String, // "chair", "table", "lamp", etc.
    pub dimensions: Option<Dimensions>,
    pub material: Option<String>,
    pub modifiers: Option<Modifiers>,
}

/// Template response
#[derive(Debug, Serialize)]
pub struct TemplateResponse {
    pub template_type: String,
    pub byebut_script: String,
    pub dimensions: Dimensions,
    pub material: String,
    pub vertex_estimate: usize,
    pub face_estimate: usize,
}

/// Parser simple de prompts a parámetros
#[derive(Debug)]
pub struct SimplePromptParser;

impl SimplePromptParser {
    /// Parsea un prompt simple como "silla de madera 60cm ancho"
    /// Retorna (template_type, dimensions, material)
    pub fn parse(prompt: &str) -> (String, Dimensions, Material) {
        let lower = prompt.to_lowercase();
        
        // Detectar tipo de template por keywords
        let template_type = if lower.contains("silla") || lower.contains("chair") {
            "chair"
        } else if lower.contains("mesa") || lower.contains("table") {
            "table"
        } else if lower.contains("tetera") || lower.contains("kettle") {
            "kettle"
        } else if lower.contains("lámpara") || lower.contains("lamp") {
            "lamp"
        } else if lower.contains("estante") || lower.contains("shelf") {
            "shelf"
        } else if lower.contains("cama") || lower.contains("bed") {
            "bed"
        } else if lower.contains("sofá") || lower.contains("sofa") {
            "sofa"
        } else if lower.contains("esfera") || lower.contains("sphere") {
            "sphere"
        } else if lower.contains("caja") || lower.contains("box") {
            "box"
        } else if lower.contains("cilindro") || lower.contains("cylinder") {
            "cylinder"
        } else if lower.contains("botella") || lower.contains("bottle") {
            "bottle"
        } else if lower.contains("taza") || lower.contains("cup") {
            "cup"
        } else if lower.contains("plato") || lower.contains("plate") {
            "plate"
        } else if lower.contains("engranaje") || lower.contains("gear") {
            "gear"
        } else {
            "box" // default
        };

        // Detectar material
        let material = if lower.contains("madera") || lower.contains("wood") {
            Material::Wood
        } else if lower.contains("metal") {
            Material::Metal
        } else if lower.contains("vidrio") || lower.contains("glass") {
            Material::Glass
        } else if lower.contains("plástico") || lower.contains("plastic") {
            Material::Plastic
        } else if lower.contains("cerámica") || lower.contains("ceramic") {
            Material::Ceramic
        } else if lower.contains("tela") || lower.contains("fabric") {
            Material::Fabric
        } else if lower.contains("cuero") || lower.contains("leather") {
            Material::Leather
        } else if lower.contains("piedra") || lower.contains("stone") {
            Material::Stone
        } else {
            Material::Plastic // default
        };

        // Parsear dimensiones simples
        let mut dims = Dimensions {
            width: None,
            depth: None,
            height: None,
            radius: None,
            diameter: None,
            thickness: None,
        };

        // Buscar números seguidos de cm
        if let Some(pos) = lower.find("ancho") {
            if let Some(num) = extract_number_before(&lower, pos) {
                dims.width = Some(num);
            }
        }
        if let Some(pos) = lower.find("profundidad") {
            if let Some(num) = extract_number_before(&lower, pos) {
                dims.depth = Some(num);
            }
        }
        if let Some(pos) = lower.find("altura") {
            if let Some(num) = extract_number_before(&lower, pos) {
                dims.height = Some(num);
            }
        }
        if let Some(pos) = lower.find("radio") {
            if let Some(num) = extract_number_before(&lower, pos) {
                dims.radius = Some(num);
            }
        }

        (template_type.to_string(), dims, material)
    }
}

/// Extrae número antes de una palabra clave
fn extract_number_before(text: &str, keyword_pos: usize) -> Option<f32> {
    let part = &text[..keyword_pos];
    // Buscar número al final
    let mut num_str = String::new();
    for ch in part.chars().rev() {
        if ch.is_numeric() || ch == '.' {
            num_str.insert(0, ch);
        } else if !num_str.is_empty() {
            break;
        }
    }
    num_str.parse::<f32>().ok()
}

/// Generator de templates
pub struct TemplateGenerator;

impl TemplateGenerator {
    /// Genera script byebut-sculpt para un template dado
    pub fn generate(req: &TemplateRequest) -> Result<TemplateResponse, String> {
        let dims = req.dimensions.clone().unwrap_or_default();
        let material = parse_material(&req.material.clone().unwrap_or_else(|| "plastic".to_string()));
        
        let byebut_script = match req.template_type.as_str() {
            "chair" => Self::chair_script(&dims, &material),
            "table" => Self::table_script(&dims, &material),
            "lamp" => Self::lamp_script(&dims, &material),
            "shelf" => Self::shelf_script(&dims, &material),
            "bed" => Self::bed_script(&dims, &material),
            "sofa" => Self::sofa_script(&dims, &material),
            "sphere" => Self::sphere_script(&dims, &material),
            "box" => Self::box_script(&dims, &material),
            "cylinder" => Self::cylinder_script(&dims, &material),
            "bottle" => Self::bottle_script(&dims, &material),
            "cup" => Self::cup_script(&dims, &material),
            "plate" => Self::plate_script(&dims, &material),
            "gear" => Self::gear_script(&dims, &material),
            "door" => Self::door_script(&dims, &material),
            "window" => Self::window_script(&dims, &material),
            "stairs" => Self::stairs_script(&dims, &material),
            "column" => Self::column_script(&dims, &material),
            "arch" => Self::arch_script(&dims, &material),
            "pipe" => Self::pipe_script(&dims, &material),
            "tank" => Self::tank_script(&dims, &material),
            "kettle" => Self::kettle_script(&dims, &material),
            "knife" => Self::knife_script(&dims, &material),
            "fork" => Self::fork_script(&dims, &material),
            "spoon" => Self::spoon_script(&dims, &material),
            "book" => Self::book_script(&dims, &material),
            "phone" => Self::phone_script(&dims, &material),
            "laptop" => Self::laptop_script(&dims, &material),
            "camera" => Self::camera_script(&dims, &material),
            "watch" => Self::watch_script(&dims, &material),
            "ring" => Self::ring_script(&dims, &material),
            "necklace" => Self::necklace_script(&dims, &material),
            "bracelet" => Self::bracelet_script(&dims, &material),
            "crown" => Self::crown_script(&dims, &material),
            "sword" => Self::sword_script(&dims, &material),
            "shield" => Self::shield_script(&dims, &material),
            "helmet" => Self::helmet_script(&dims, &material),
            "armor" => Self::armor_script(&dims, &material),
            "vehicle" => Self::vehicle_script(&dims, &material),
            "airplane" => Self::airplane_script(&dims, &material),
            "boat" => Self::boat_script(&dims, &material),
            "building" => Self::building_script(&dims, &material),
            "room" => Self::room_script(&dims, &material),
            "tool" => Self::tool_script(&dims, &material),
            "instrument" => Self::instrument_script(&dims, &material),
            "electronics" => Self::electronics_script(&dims, &material),
            "clothing" => Self::clothing_script(&dims, &material),
            "accessory" => Self::accessory_script(&dims, &material),
            _ => return Err(format!("Unknown template type: {}", req.template_type)),
        };

        let (vertex_est, face_est) = estimate_complexity(&req.template_type, &dims);

        Ok(TemplateResponse {
            template_type: req.template_type.clone(),
            byebut_script,
            dimensions: dims,
            material: material.to_byebut_string(),
            vertex_estimate: vertex_est,
            face_estimate: face_est,
        })
    }

    fn chair_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(50.0) / 100.0;
        let d = dims.depth.unwrap_or(50.0) / 100.0;
        let h = dims.height.unwrap_or(80.0) / 100.0;
        format!(
            "seat = box({}, {}, 0.1) | mat(\"{}\");\
            legs = [box(0.1, 0.1, {}) for x in [0.2, 0.7] for y in [0.2, 0.7]] | mat(\"{}\");\
            back = box({}, 0.1, 0.5) | translate(0, {}, 0.4) | mat(\"{}\");\
            chair = union([seat, back, *legs]) | bevel(0.02) | smooth(1)",
            w, d, mat.to_byebut_string(), h * 0.9, mat.to_byebut_string(), w * 1.1, d, mat.to_byebut_string()
        )
    }

    fn table_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(120.0) / 100.0;
        let d = dims.depth.unwrap_or(80.0) / 100.0;
        let h = dims.height.unwrap_or(75.0) / 100.0;
        format!(
            "top = box({}, {}, 0.05) | mat(\"{}\");\
            legs = [box(0.1, 0.1, {}) for x in [0.1, 0.8] for y in [0.1, 0.7]] | mat(\"{}\");\
            table = union([top, *legs]) | bevel(0.01) | smooth(1)",
            w, d, mat.to_byebut_string(), h * 0.95, mat.to_byebut_string()
        )
    }

    fn lamp_script(dims: &Dimensions, mat: &Material) -> String {
        let h = dims.height.unwrap_or(150.0) / 100.0;
        let r = dims.radius.unwrap_or(15.0) / 100.0;
        format!(
            "pole = cylinder({}, {}) | mat(\"{}\");\
            base = cylinder({}, 0.1) | mat(\"{}\");\
            shade = cone({}, 0.3) | translate(0, 0, {}) | mat(\"{}\");\
            lamp = union([pole, base, shade]) | smooth(1)",
            r * 0.1, h * 0.8, mat.to_byebut_string(), r * 0.4, mat.to_byebut_string(), r, h * 0.7, mat.to_byebut_string()
        )
    }

    fn shelf_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(100.0) / 100.0;
        let h = dims.height.unwrap_or(150.0) / 100.0;
        format!(
            "boards = [box({}, 0.2, 0.05) | translate(0, 0, {}*i) for i in range(5)] | mat(\"{}\");\
            frame = box(0.1, 0.2, {}) | translate({}, 0, {}) | mat(\"{}\");\
            shelf = union([*boards, frame]) | bevel(0.01)",
            w, h / 5.0, mat.to_byebut_string(), h, w / 2.0, h / 2.0, mat.to_byebut_string()
        )
    }

    fn bed_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(150.0) / 100.0;
        let d = dims.depth.unwrap_or(200.0) / 100.0;
        let h = dims.height.unwrap_or(50.0) / 100.0;
        format!(
            "mattress = box({}, {}, {}) | mat(\"{}\");\
            frame = box({}, {}, 0.1) | mat(\"{}\");\
            legs = [box(0.1, 0.1, {}) for x in [0.2, 0.8] for y in [0.2, 0.8]] | mat(\"{}\");\
            bed = union([mattress, frame, *legs]) | smooth(1)",
            w, d, h, mat.to_byebut_string(), w * 1.1, d * 1.1, mat.to_byebut_string(), h * 0.5, mat.to_byebut_string()
        )
    }

    fn sofa_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(200.0) / 100.0;
        let d = dims.depth.unwrap_or(80.0) / 100.0;
        let h = dims.height.unwrap_or(80.0) / 100.0;
        format!(
            "seat = box({}, {}, {}) | mat(\"{}\");\
            back = box({}, 0.2, {}) | translate(0, {}, {}) | mat(\"{}\");\
            arms = [box(0.3, {}, {}) for x in [-{}/2.5, {}/2.5]] | mat(\"{}\");\
            sofa = union([seat, back, *arms]) | smooth(1)",
            w, d, h * 0.4, mat.to_byebut_string(),
            w * 1.1, h * 0.8, d / 2.0, h * 0.6, mat.to_byebut_string(),
            d, h * 0.6, w, w, mat.to_byebut_string()
        )
    }

    fn sphere_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(30.0) / 100.0;
        format!("shape = sphere({}) | mat(\"{}\")", r, mat.to_byebut_string())
    }

    fn box_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(50.0) / 100.0;
        let d = dims.depth.unwrap_or(50.0) / 100.0;
        let h = dims.height.unwrap_or(50.0) / 100.0;
        format!("shape = box({}, {}, {}) | mat(\"{}\")", w, d, h, mat.to_byebut_string())
    }

    fn cylinder_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(20.0) / 100.0;
        let h = dims.height.unwrap_or(100.0) / 100.0;
        format!("shape = cylinder({}, {}) | mat(\"{}\")", r, h, mat.to_byebut_string())
    }

    fn bottle_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(10.0) / 100.0;
        let h = dims.height.unwrap_or(200.0) / 100.0;
        format!(
            "body = cylinder({}, {}) | mat(\"{}\");\
            neck = cylinder({}, {}) | translate(0, 0, {}) | mat(\"{}\");\
            cap = sphere({}) | translate(0, 0, {}) | mat(\"{}\");\
            bottle = union([body, neck, cap]) | smooth(1)",
            r, h * 0.8, mat.to_byebut_string(),
            r * 0.5, h * 0.15, h * 0.75, mat.to_byebut_string(),
            r * 0.3, h * 0.95, mat.to_byebut_string()
        )
    }

    fn cup_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(8.0) / 100.0;
        let h = dims.height.unwrap_or(10.0) / 100.0;
        format!(
            "body = cylinder({}, {}) | mat(\"{}\");\
            handle = torus({}, 0.05) | translate({}, 0, {}) | mat(\"{}\");\
            cup = union([body, handle]) | smooth(1)",
            r, h, mat.to_byebut_string(),
            r * 1.3, r * 1.5, h / 2.0, mat.to_byebut_string()
        )
    }

    fn plate_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(15.0) / 100.0;
        format!("plate = cylinder({}, 0.02) | mat(\"{}\")", r, mat.to_byebut_string())
    }

    fn gear_script(dims: &Dimensions, mat: &Material) -> String {
        let teeth = 20;
        let r = dims.radius.unwrap_or(30.0) / 100.0;
        format!(
            "gear = cylinder({}, 0.1) | gear(teeth={}, module=2) | mat(\"{}\")",
            r, teeth, mat.to_byebut_string()
        )
    }

    fn door_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(100.0) / 100.0;
        let h = dims.height.unwrap_or(220.0) / 100.0;
        format!(
            "panel = box({}, 0.05, {}) | mat(\"{}\");\
            frame = box({}, 0.1, {}) | mat(\"{}\");\
            door = union([panel, frame]) | bevel(0.01)",
            w, h, mat.to_byebut_string(), w * 1.05, h * 1.05, mat.to_byebut_string()
        )
    }

    fn window_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(80.0) / 100.0;
        let h = dims.height.unwrap_or(80.0) / 100.0;
        format!(
            "pane = box({}, 0.01, {}) | mat(\"{}\");\
            frame = box({}, 0.1, {}) | mat(\"wood\");\
            window = union([pane, frame])",
            w, h, mat.to_byebut_string(), w * 1.1, h * 1.1
        )
    }

    fn stairs_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(100.0) / 100.0;
        let h = dims.height.unwrap_or(200.0) / 100.0;
        format!(
            "steps = [box({}, 0.3, 0.2) | translate(0, i*0.3, i*{}) for i in range(10)] | mat(\"{}\");\
            stairs = union([*steps]) | bevel(0.02)",
            w, h / 10.0, mat.to_byebut_string()
        )
    }

    fn column_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(30.0) / 100.0;
        let h = dims.height.unwrap_or(300.0) / 100.0;
        format!("column = cylinder({}, {}) | mat(\"{}\") | smooth(1)", r, h, mat.to_byebut_string())
    }

    fn arch_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(100.0) / 100.0;
        format!(
            "outer = torus({}, 0.2) | mat(\"{}\");\
            arch = outer | bevel(0.05)",
            r, mat.to_byebut_string()
        )
    }

    fn pipe_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(10.0) / 100.0;
        let l = dims.height.unwrap_or(100.0) / 100.0;
        let thickness = dims.thickness.unwrap_or(2.0) / 100.0;
        format!(
            "outer = cylinder({}, {}) | mat(\"{}\");\
            inner = cylinder({}, {});\
            pipe = difference([outer, inner])",
            r, l, mat.to_byebut_string(), r - thickness, l
        )
    }

    fn tank_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(100.0) / 100.0;
        let d = dims.depth.unwrap_or(100.0) / 100.0;
        let h = dims.height.unwrap_or(150.0) / 100.0;
        format!(
            "body = box({}, {}, {}) | mat(\"{}\");\
            top = box({}, {}, 0.05) | translate(0, 0, {}) | mat(\"{}\");\
            tank = union([body, top]) | bevel(0.02)",
            w, d, h, mat.to_byebut_string(), w * 1.05, d * 1.05, h, mat.to_byebut_string()
        )
    }

    fn kettle_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(15.0) / 100.0;
        format!(
            "body = sphere({}) | mat(\"{}\");\
            spout = cone({}, 0.1) | translate({}, 0, 0) | rotate(45) | mat(\"{}\");\
            handle = torus({}, 0.05) | translate(-{}, 0, 0) | rotate(90) | mat(\"{}\");\
            lid = cone({}, 0.05) | translate(0, 0, {}) | mat(\"{}\");\
            kettle = union([body, spout, handle, lid]) | smooth(1)",
            r, mat.to_byebut_string(),
            r * 0.5, r * 1.3, mat.to_byebut_string(),
            r * 0.8, r * 1.3, mat.to_byebut_string(),
            r * 0.6, r, mat.to_byebut_string()
        )
    }

    fn knife_script(dims: &Dimensions, mat: &Material) -> String {
        let l = dims.height.unwrap_or(200.0) / 100.0;
        format!(
            "blade = box(0.05, 0.02, {}) | mat(\"{}\");\
            handle = box(0.08, 0.03, 0.1) | translate(0, 0, {}) | mat(\"{}\");\
            knife = union([blade, handle])",
            l * 0.7, "metal", l * 0.65, "wood"
        )
    }

    fn fork_script(dims: &Dimensions, mat: &Material) -> String {
        let l = dims.height.unwrap_or(190.0) / 100.0;
        format!(
            "tines = [box(0.02, 0.01, {}) | translate({}*i, 0, 0) for i in [-1, 0, 1]] | mat(\"{}\");\
            handle = box(0.08, 0.03, 0.1) | translate(0, 0, {}) | mat(\"{}\");\
            fork = union([*tines, handle])",
            l * 0.75, 0.04, "metal", l * 0.65, "wood"
        )
    }

    fn spoon_script(dims: &Dimensions, mat: &Material) -> String {
        let l = dims.height.unwrap_or(190.0) / 100.0;
        format!(
            "bowl = sphere(0.02) | translate(0, 0, {}) | mat(\"{}\");\
            handle = box(0.02, 0.01, {}) | mat(\"{}\");\
            spoon = union([bowl, handle])",
            l * 0.7, "metal", l * 0.7, "metal"
        )
    }

    fn book_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(20.0) / 100.0;
        let h = dims.height.unwrap_or(25.0) / 100.0;
        let d = dims.depth.unwrap_or(2.0) / 100.0;
        format!("book = box({}, {}, {}) | mat(\"paper\")", w, h, d)
    }

    fn phone_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(8.0) / 100.0;
        let h = dims.height.unwrap_or(16.0) / 100.0;
        let d = dims.depth.unwrap_or(0.8) / 100.0;
        format!(
            "body = box({}, {}, {}) | bevel(0.1) | mat(\"{}\");\
            screen = box({}, {}, 0.001) | translate(0, 0, {}) | mat(\"glass\");\
            phone = union([body, screen])",
            w, h, d, "plastic", w * 0.95, h * 0.85, d / 2.0
        )
    }

    fn laptop_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(30.0) / 100.0;
        let d = dims.depth.unwrap_or(20.0) / 100.0;
        format!(
            "base = box({}, {}, 0.02) | mat(\"{}\");\
            screen = box({}, {}, 0.01) | translate(0, 0, 0.1) | mat(\"glass\");\
            laptop = union([base, screen])",
            w, d, mat.to_byebut_string(), w * 0.95, d * 0.9
        )
    }

    fn camera_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(5.0) / 100.0;
        format!(
            "body = box(0.15, 0.1, 0.1) | mat(\"{}\");\
            lens = sphere({}) | translate(0.05, 0, 0.05) | mat(\"glass\");\
            camera = union([body, lens]) | bevel(0.01)",
            mat.to_byebut_string(), r
        )
    }

    fn watch_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(2.0) / 100.0;
        format!(
            "face = cylinder({}, 0.01) | mat(\"{}\");\
            band = torus({}, 0.005) | mat(\"{}\") | rotate(90);\
            watch = union([face, band])",
            r, "ceramic", r * 1.5, "leather"
        )
    }

    fn ring_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(1.0) / 100.0;
        format!("ring = torus({}, 0.003) | mat(\"{}\")", r, mat.to_byebut_string())
    }

    fn necklace_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(0.5) / 100.0;
        format!(
            "beads = [sphere({}) | translate({}*i, 0, 0) for i in range(20)] | mat(\"{}\");\
            necklace = union([*beads])",
            r, 0.03, mat.to_byebut_string()
        )
    }

    fn bracelet_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(2.0) / 100.0;
        format!("bracelet = torus({}, 0.004) | mat(\"{}\")", r, mat.to_byebut_string())
    }

    fn crown_script(dims: &Dimensions, mat: &Material) -> String {
        format!(
            "base = cylinder(0.05, 0.02) | mat(\"{}\");\
            spikes = [cone(0.02, 0.1) | translate({}*i, 0, 0.02) for i in range(8)] | mat(\"{}\");\
            crown = union([base, *spikes])",
            mat.to_byebut_string(), 0.04, "gold"
        )
    }

    fn sword_script(dims: &Dimensions, mat: &Material) -> String {
        let l = dims.height.unwrap_or(100.0) / 100.0;
        format!(
            "blade = box(0.05, 0.01, {}) | mat(\"metal\");\
            crossguard = box(0.3, 0.02, 0.05) | translate(0, 0, {}) | mat(\"gold\");\
            handle = box(0.08, 0.03, 0.2) | translate(0, 0, {}) | mat(\"leather\");\
            sword = union([blade, crossguard, handle])",
            l * 0.75, l * 0.6, l * 0.45
        )
    }

    fn shield_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(60.0) / 100.0;
        let h = dims.height.unwrap_or(80.0) / 100.0;
        format!(
            "face = box({}, 0.1, {}) | mat(\"{}\");\
            rim = box({}, 0.1, {}) | mat(\"metal\");\
            shield = union([face, rim]) | bevel(0.05)",
            w, h, mat.to_byebut_string(), w * 1.1, h * 1.1
        )
    }

    fn helmet_script(dims: &Dimensions, mat: &Material) -> String {
        let r = dims.radius.unwrap_or(15.0) / 100.0;
        format!(
            "dome = sphere({}) | mat(\"{}\");\
            visor = box({}, 0.1, {}) | translate(0, {}, 0) | mat(\"{}\");\
            neck = cylinder({}, 0.1) | translate(0, 0, -{}) | mat(\"{}\");\
            helmet = union([dome, visor, neck])",
            r, mat.to_byebut_string(), r * 1.5, r * 0.6, r, "metal", r * 0.8, r, mat.to_byebut_string()
        )
    }

    fn armor_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(40.0) / 100.0;
        let h = dims.height.unwrap_or(60.0) / 100.0;
        format!(
            "chest = box({}, 0.1, {}) | mat(\"metal\");\
            shoulders = [sphere(0.1) | translate({}*i, 0, {}) for i in [-1, 1]] | mat(\"metal\");\
            armor = union([chest, *shoulders])",
            w, h, w, h * 0.5
        )
    }

    fn vehicle_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(200.0) / 100.0;
        let d = dims.depth.unwrap_or(500.0) / 100.0;
        let h = dims.height.unwrap_or(150.0) / 100.0;
        format!(
            "body = box({}, {}, {}) | mat(\"{}\");\
            wheels = [cylinder(0.3, 0.2) | translate({}, {}, -0.4) for x in [0.3, 0.7] for y in [0.2, 0.8]] | mat(\"rubber\");\
            vehicle = union([body, *wheels])",
            w, d, h, mat.to_byebut_string(), w, d
        )
    }

    fn airplane_script(dims: &Dimensions, mat: &Material) -> String {
        let l = dims.height.unwrap_or(300.0) / 100.0;
        format!(
            "fuselage = cylinder(0.3, {}) | mat(\"{}\");\
            wings = box(1.5, 0.1, 0.2) | translate(0, 0, 0.1) | mat(\"{}\");\
            tail = box(0.3, 0.1, 0.4) | translate(0, 0, {}) | mat(\"{}\");\
            airplane = union([fuselage, wings, tail])",
            l, mat.to_byebut_string(), mat.to_byebut_string(), l * 0.7, mat.to_byebut_string()
        )
    }

    fn boat_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(80.0) / 100.0;
        let l = dims.height.unwrap_or(200.0) / 100.0;
        format!(
            "hull = box({}, {}, 0.2) | mat(\"{}\");\
            cabin = box({}, {}, 0.3) | translate(0, 0, 0.3) | mat(\"{}\");\
            mast = cylinder(0.05, 1.0) | translate(0, 0, 0.6) | mat(\"wood\");\
            boat = union([hull, cabin, mast])",
            w, l, mat.to_byebut_string(), w * 0.6, l * 0.3, mat.to_byebut_string()
        )
    }

    fn building_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(100.0) / 100.0;
        let d = dims.depth.unwrap_or(100.0) / 100.0;
        let h = dims.height.unwrap_or(300.0) / 100.0;
        format!(
            "base = box({}, {}, {}) | mat(\"{}\");\
            roof = cone({}, 0.3) | translate(0, 0, {}) | mat(\"brick\");\
            building = union([base, roof])",
            w, d, h, mat.to_byebut_string(), w * 0.6, h
        )
    }

    fn room_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(400.0) / 100.0;
        let d = dims.depth.unwrap_or(500.0) / 100.0;
        let h = dims.height.unwrap_or(300.0) / 100.0;
        format!(
            "walls = box({}, {}, {}) | mat(\"{}\");\
            floor = box({}, {}, 0.05) | translate(0, 0, -{}) | mat(\"wood\");\
            ceiling = box({}, {}, 0.05) | translate(0, 0, {}) | mat(\"{}\");\
            room = union([walls, floor, ceiling])",
            w, d, h, "drywall", w, d, h / 2.0, w, d, h / 2.0, mat.to_byebut_string()
        )
    }

    fn tool_script(dims: &Dimensions, mat: &Material) -> String {
        let l = dims.height.unwrap_or(50.0) / 100.0;
        format!(
            "head = box(0.2, 0.2, 0.3) | mat(\"metal\");\
            handle = cylinder(0.03, {}) | mat(\"wood\");\
            tool = union([head, handle]) | bevel(0.01)",
            l
        )
    }

    fn instrument_script(dims: &Dimensions, mat: &Material) -> String {
        format!(
            "body = box(0.3, 0.1, 0.5) | mat(\"{}\");\
            neck = cylinder(0.05, 0.6) | mat(\"wood\");\
            strings = [box(0.001, 0.001, 0.4) | translate({}*i, 0, 0.4) for i in range(6)];\
            instrument = union([body, neck, *strings])",
            mat.to_byebut_string(), 0.03
        )
    }

    fn electronics_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(30.0) / 100.0;
        let d = dims.depth.unwrap_or(20.0) / 100.0;
        let h = dims.height.unwrap_or(10.0) / 100.0;
        format!(
            "case = box({}, {}, {}) | bevel(0.05) | mat(\"plastic\");\
            screen = box({}, {}, 0.001) | translate(0, 0, {}) | mat(\"glass\");\
            electronics = union([case, screen])",
            w, d, h, w * 0.9, d * 0.8, h / 2.0
        )
    }

    fn clothing_script(dims: &Dimensions, mat: &Material) -> String {
        let w = dims.width.unwrap_or(60.0) / 100.0;
        let h = dims.height.unwrap_or(80.0) / 100.0;
        format!(
            "torso = box({}, 0.1, {}) | mat(\"{}\");\
            sleeves = [box(0.5, 0.1, {}) | translate({}, 0, 0) for x in [-{}, {}]] | mat(\"{}\");\
            clothing = union([torso, *sleeves])",
            w, h, mat.to_byebut_string(), h, w / 2.0, w / 2.0, w / 2.0, mat.to_byebut_string()
        )
    }

    fn accessory_script(dims: &Dimensions, mat: &Material) -> String {
        format!(
            "primary = sphere(0.1) | mat(\"{}\");\
            accent = sphere(0.05) | translate(0.15, 0, 0) | mat(\"gold\");\
            accessory = union([primary, accent]) | smooth(1)",
            mat.to_byebut_string()
        )
    }
}

/// Parser de material string a enum
fn parse_material(s: &str) -> Material {
    match s.to_lowercase().as_str() {
        "wood" | "madera" => Material::Wood,
        "metal" => Material::Metal,
        "glass" | "vidrio" => Material::Glass,
        "plastic" | "plástico" => Material::Plastic,
        "ceramic" | "cerámica" => Material::Ceramic,
        "fabric" | "tela" => Material::Fabric,
        "leather" | "cuero" => Material::Leather,
        "stone" | "piedra" => Material::Stone,
        "concrete" | "concreto" => Material::Concrete,
        _ => Material::Plastic,
    }
}

/// Estima complejidad del modelo
fn estimate_complexity(template_type: &str, _dims: &Dimensions) -> (usize, usize) {
    let (verts, faces) = match template_type {
        "sphere" => (1024, 2048),
        "box" => (24, 12),
        "cylinder" => (200, 400),
        "chair" => (500, 1000),
        "table" => (400, 800),
        "lamp" => (300, 600),
        "building" => (2000, 4000),
        "vehicle" => (1500, 3000),
        _ => (200, 400),
    };
    (verts, faces)
}

impl Default for Dimensions {
    fn default() -> Self {
        Dimensions {
            width: None,
            depth: None,
            height: None,
            radius: None,
            diameter: None,
            thickness: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_simple_parser() {
        let (ttype, dims, mat) = SimplePromptParser::parse("silla de madera 60cm ancho");
        assert_eq!(ttype, "chair");
        assert_eq!(dims.width, Some(60.0));
        assert!(matches!(mat, Material::Wood));
    }

    #[test]
    fn test_template_generation() {
        let req = TemplateRequest {
            template_type: "chair".to_string(),
            dimensions: Some(Dimensions {
                width: Some(50.0),
                depth: Some(50.0),
                height: Some(80.0),
                ..Default::default()
            }),
            material: Some("wood".to_string()),
            modifiers: None,
        };
        let resp = TemplateGenerator::generate(&req);
        assert!(resp.is_ok());
        let r = resp.unwrap();
        assert_eq!(r.template_type, "chair");
        assert!(r.byebut_script.contains("mat"));
    }
}
