//! Core module - Bridge to rust-sidecar modules
//!
//! This module provides bridges to the main rust-sidecar modules:
//! - Sovereign Render Engine (via rust-media-sidecar)
//! - Character Consistency Engine
//! - Code Generator

pub mod engine_bridge;

pub use engine_bridge::{SovereignRenderBridge, CharacterConsistencyBridge, CodeGenBridge};
