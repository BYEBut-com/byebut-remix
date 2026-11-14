//! UI Generation Module
//!
//! Este módulo proporciona funcionalidades para generación de componentes UI-aware
//! que aceptan media generado por el sistema.

pub mod adaptive_components;

pub use adaptive_components::{
    AdaptiveComponentGenerator, BatchComponentGenerator, ComponentGenerationError,
    ComponentRequest, ComponentResult, ComponentType, Framework, MediaAsset, MediaAssetBundle,
    StylingPreference,
};
