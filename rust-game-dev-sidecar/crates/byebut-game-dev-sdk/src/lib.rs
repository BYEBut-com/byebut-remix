//! ByeBut Game Dev SDK - Library
//!
//! Core library for Unity, Unreal, and Godot integration via FFI.
//! Provides C ABI surface for game engine plugins.

pub mod core;
pub mod ffi;
pub mod utils;

// Re-exports for convenience
pub use core::engine_bridge::{CharacterConsistencyBridge, CodeGenBridge, SovereignRenderBridge};
pub use utils::asset_converter::AssetConverter;
