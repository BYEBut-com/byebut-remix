//! Scene-graph versionado para PNL (Procedural Neural Lite).
//!
//! Este módulo define el formato propio de scene-spec (más rico que Lottie):
//! capas (`layers`), keyframes con easing (`linear` / `cubic-bezier` / `spring`),
//! cámara 2D y metadatos de salida. También expone la lógica de evaluación
//! (interpolación temporal) que el renderer CPU (en otro módulo) consume para
//! producir frames.
//!
//! Ver `docs/PROCEDURAL_NEURAL_LITE_SPEC.md` secciones 2, 4 y 5.

use serde::{Deserialize, Serialize};
use std::fmt;

/// Versión del formato de scene-spec soportada por este sidecar.
pub const SCENE_SPEC_VERSION: u32 = 1;

/// Error de dominio para parsing/validación/evaluación del scene-graph.
#[derive(Debug)]
pub enum SceneGraphError {
    /// La versión del spec no es soportada por esta versión del renderer.
    UnsupportedVersion(u32),
    /// Falta un campo requerido o tiene un valor inválido.
    InvalidField(String),
    /// Una capa referencia un `id` duplicado.
    DuplicateLayerId(String),
    /// No hay keyframes para una capa que los requiere.
    EmptyKeyframes(String),
    /// Parámetros de easing fuera de rango.
    InvalidEasing(String),
}

impl fmt::Display for SceneGraphError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SceneGraphError::UnsupportedVersion(v) => {
                write!(f, "versión de scene-spec no soportada: {v}")
            }
            SceneGraphError::InvalidField(msg) => write!(f, "campo inválido: {msg}"),
            SceneGraphError::DuplicateLayerId(id) => {
                write!(f, "id de capa duplicado: {id}")
            }
            SceneGraphError::EmptyKeyframes(id) => {
                write!(f, "la capa '{id}' no tiene keyframes")
            }
            SceneGraphError::InvalidEasing(msg) => write!(f, "easing inválido: {msg}"),
        }
    }
}

impl std::error::Error for SceneGraphError {}

/// Formato de salida del render.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum OutputFormat {
    Mp4,
    Lottie,
    Both,
}

impl Default for OutputFormat {
    fn default() -> Self {
        OutputFormat::Mp4
    }
}

/// Especificación de salida (dimensiones y formato de export).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutputSpec {
    pub width: u32,
    pub height: u32,
    #[serde(default)]
    pub format: OutputFormat,
}

/// Modo de mezcla de una capa (subconjunto práctico; se puede ampliar).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum BlendMode {
    Normal,
    Multiply,
    Screen,
    Add,
}

impl Default for BlendMode {
    fn default() -> Self {
        BlendMode::Normal
    }
}

/// Transformación 2D rígida con escala y rotación.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Transform2D {
    #[serde(default)]
    pub x: f64,
    #[serde(default)]
    pub y: f64,
    #[serde(default = "default_scale")]
    pub scale_x: f64,
    #[serde(default = "default_scale")]
    pub scale_y: f64,
    #[serde(default)]
    pub rotation_deg: f64,
}

fn default_scale() -> f64 {
    1.0
}

impl Default for Transform2D {
    fn default() -> Self {
        Transform2D {
            x: 0.0,
            y: 0.0,
            scale_x: 1.0,
            scale_y: 1.0,
            rotation_deg: 0.0,
        }
    }
}

impl Transform2D {
    /// Interpola linealmente (en el dominio ya "easeado") entre dos transforms.
    fn lerp(&self, other: &Transform2D, t: f64) -> Transform2D {
        Transform2D {
            x: lerp_f64(self.x, other.x, t),
            y: lerp_f64(self.y, other.y, t),
            scale_x: lerp_f64(self.scale_x, other.scale_x, t),
            scale_y: lerp_f64(self.scale_y, other.scale_y, t),
            rotation_deg: lerp_f64(self.rotation_deg, other.rotation_deg, t),
        }
    }
}

/// Cámara 2D (posición, zoom y rotación) aplicada a toda la escena.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, Default)]
pub struct Camera2D {
    #[serde(default)]
    pub x: f64,
    #[serde(default)]
    pub y: f64,
    #[serde(default = "default_scale")]
    pub zoom: f64,
    #[serde(default)]
    pub rotation_deg: f64,
}

/// Tipo de easing soportado entre dos keyframes consecutivos.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "kebab-case")]
pub enum Easing {
    Linear,
    /// Curva de Bézier cúbica estándar (p1, p2 definen los puntos de control,
    /// análoga a `cubic-bezier(x1,y1,x2,y2)` de CSS).
    CubicBezier { x1: f64, y1: f64, x2: f64, y2: f64 },
    /// Easing tipo "spring" (resorte amortiguado), aproximado por integración
    /// analítica de un oscilador armónico amortiguado crítico/sub-crítico.
    Spring {
        #[serde(default = "default_stiffness")]
        stiffness: f64,
        #[serde(default = "default_damping")]
        damping: f64,
        #[serde(default = "default_mass")]
        mass: f64,
    },
}

fn default_stiffness() -> f64 {
    170.0
}
fn default_damping() -> f64 {
    26.0
}
fn default_mass() -> f64 {
    1.0
}

impl Default for Easing {
    fn default() -> Self {
        Easing::Linear
    }
}

impl Easing {
    /// Valida que los parámetros del easing sean físicamente/numéricamente coherentes.
    fn validate(&self) -> Result<(), SceneGraphError> {
        match self {
            Easing::Linear => Ok(()),
            Easing::CubicBezier { x1, x2, .. } => {
                if !(0.0..=1.0).contains(x1) || !(0.0..=1.0).contains(x2) {
                    return Err(SceneGraphError::InvalidEasing(
                        "x1 y x2 de cubic-bezier deben estar en [0,1]".to_string(),
                    ));
                }
                Ok(())
            }
            Easing::Spring {
                stiffness,
                damping,
                mass,
            } => {
                if *stiffness <= 0.0 || *damping < 0.0 || *mass <= 0.0 {
                    return Err(SceneGraphError::InvalidEasing(
                        "spring requiere stiffness>0, damping>=0, mass>0".to_string(),
                    ));
                }
                Ok(())
            }
        }
    }

    /// Mapea una fracción lineal `t` en `[0,1]` a la fracción "easeada" `[0,1]`.
    pub fn apply(&self, t: f64) -> f64 {
        let t = t.clamp(0.0, 1.0);
        match self {
            Easing::Linear => t,
            Easing::CubicBezier { x1, y1, x2, y2 } => cubic_bezier_ease(t, *x1, *y1, *x2, *y2),
            Easing::Spring {
                stiffness,
                damping,
                mass,
            } => spring_ease(t, *stiffness, *damping, *mass),
        }
    }
}

/// Resuelve `y` para un `x` dado (tiempo normalizado) en una curva de Bézier
/// cúbica con