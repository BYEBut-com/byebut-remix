//! Engine Bridge - Connects Game Dev SDK to rust-sidecar modules
//!
//! This module provides bridges to:
//! - Sovereign Render Engine (via Service Bridge to rust-media-sidecar:8083)
//! - Character Consistency Engine
//! - Code Generator

use std::fmt;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum BridgeError {
    #[error("Service bridge error: {0}")]
    ServiceBridgeError(String),

    #[error("Invalid configuration: {0}")]
    InvalidConfig(String),

    #[error("Asset generation failed: {0}")]
    AssetGenerationFailed(String),

    #[error("Character consistency check failed: {0}")]
    ConsistencyCheckFailed(String),

    #[error("Code generation failed: {0}")]
    CodeGenerationFailed(String),
}

pub type BridgeResult<T> = Result<T, BridgeError>;

// ============================================================================
// SOVEREIGN RENDER BRIDGE
// ============================================================================

pub struct SovereignRenderBridge {
    pub prompt: String,
    pub output_type: String,
    pub format: String,
    pub duration_secs: u32,
    pub quality: String,
    pub with_audio: bool,
    pub custom_width: u32,
    pub custom_height: u32,
    pub width: u32,
    pub height: u32,
}

impl SovereignRenderBridge {
    pub fn new(
        prompt: String,
        output_type: String,
        format: String,
        duration_secs: u32,
        quality: String,
        with_audio: bool,
        custom_width: u32,
        custom_height: u32,
    ) -> Self {
        Self {
            prompt,
            output_type,
            format,
            duration_secs,
            quality,
            with_audio,
            custom_width,
            custom_height,
            width: 1024,  // Default
            height: 1024, // Default
        }
    }

    pub fn execute(&mut self) -> BridgeResult<Vec<u8>> {
        // NOT IMPLEMENTED: el bridge a rust-media-sidecar:8083 todavía no
        // existe. Devolvemos error honesto (el FFI lo propaga como -2) en vez
        // de bytes vacíos que el engine interpretaría como asset válido.
        Err(BridgeError::ServiceBridgeError(
            "not implemented: bridge a rust-media-sidecar pendiente".to_string(),
        ))
    }
}

// ============================================================================
// CHARACTER CONSISTENCY BRIDGE
// ============================================================================

pub struct CharacterConsistencyBridge {
    pub model_path: Option<String>,
}

impl Default for CharacterConsistencyBridge {
    fn default() -> Self {
        Self::new()
    }
}

impl CharacterConsistencyBridge {
    pub fn new() -> Self {
        Self { model_path: None }
    }

    pub fn check_consistency(
        &self,
        _frames_data: *const u8,
        frame_count: i32,
        width: i32,
        height: i32,
    ) -> BridgeResult<f32> {
        // NOT IMPLEMENTED: no hay motor ML de consistencia todavía. Un score
        // hardcodeado (0.95) se presentaría como medición real — error honesto.
        tracing::info!(
            "Character consistency check requested: frames={}, width={}, height={}",
            frame_count,
            width,
            height
        );

        Err(BridgeError::ConsistencyCheckFailed(
            "not implemented: motor de consistencia de personaje pendiente".to_string(),
        ))
    }
}

// ============================================================================
// CODE GENERATOR BRIDGE
// ============================================================================

pub struct CodeGenBridge {
    pub language: String,
    pub patterns_db: Option<String>,
}

impl Default for CodeGenBridge {
    fn default() -> Self {
        Self::new()
    }
}

impl CodeGenBridge {
    pub fn new() -> Self {
        Self {
            language: "csharp".to_string(),
            patterns_db: None,
        }
    }

    pub fn generate(&self, prompt: &str, language: &str, _context: &str) -> BridgeResult<String> {
        // NOT IMPLEMENTED: el generador real vive en el sidecar
        // (/api/v1/game-dev/translate vía LLM); este bridge FFI no tiene
        // transporte todavía. Error honesto en vez de código plantilla.
        tracing::info!(
            "Code generation requested via SDK bridge: prompt={}, language={}",
            prompt,
            language
        );

        Err(BridgeError::CodeGenerationFailed(
            "not implemented: bridge FFI a /api/v1/game-dev/translate pendiente".to_string(),
        ))
    }
}

impl fmt::Display for SovereignRenderBridge {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "SovereignRenderBridge(prompt={}, output_type={}, format={})",
            self.prompt, self.output_type, self.format
        )
    }
}
