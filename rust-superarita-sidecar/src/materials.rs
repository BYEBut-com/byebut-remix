//! Presets de materiales PBR para el gemelo digital SuperARITA.
//!
//! Bevy 0.14 `StandardMaterial` (metallic-roughness). La piel usa
//! roughness alta + tono cálido para aproximar subsurface scattering;
//! el "visor" emite para el look robótico.

use bevy::color::LinearRgba;
use bevy::pbr::StandardMaterial;
use bevy::prelude::Color;

/// Piel humana — tono cálido, roughness media-alta, sin metal.
pub fn skin_material() -> StandardMaterial {
    StandardMaterial {
        base_color: Color::srgb(0.78, 0.60, 0.48),
        perceptual_roughness: 0.55,
        metallic: 0.0,
        ..Default::default()
    }
}

/// Tejido de ropa — azul oscuro mate.
pub fn cloth_material() -> StandardMaterial {
    StandardMaterial {
        base_color: Color::srgb(0.10, 0.14, 0.24),
        perceptual_roughness: 0.9,
        metallic: 0.0,
        ..Default::default()
    }
}

/// Cabello — marrón oscuro, algo de spec.
pub fn hair_material() -> StandardMaterial {
    StandardMaterial {
        base_color: Color::srgb(0.16, 0.10, 0.07),
        perceptual_roughness: 0.45,
        metallic: 0.05,
        ..Default::default()
    }
}

/// Armadura/estructura — metal pulido.
pub fn metal_material() -> StandardMaterial {
    StandardMaterial {
        base_color: Color::srgb(0.55, 0.58, 0.65),
        perceptual_roughness: 0.25,
        metallic: 0.9,
        ..Default::default()
    }
}

/// Visor/ojos ARITA — emite cyan suave (identidad robótica).
pub fn visor_material() -> StandardMaterial {
    StandardMaterial {
        base_color: Color::srgb(0.05, 0.35, 0.55),
        emissive: LinearRgba::rgb(0.1, 0.8, 1.0),
        perceptual_roughness: 0.15,
        metallic: 0.6,
        ..Default::default()
    }
}

/// Suela/zapatos — negro mate.
pub fn shoe_material() -> StandardMaterial {
    StandardMaterial {
        base_color: Color::srgb(0.06, 0.06, 0.08),
        perceptual_roughness: 0.85,
        metallic: 0.0,
        ..Default::default()
    }
}
