//! Interactive Layer
//!
//! This module provides real-time interactive communication with the system:
//! - Voice/audio interface for natural conversation
//! - Dialogue system with Meta-Orchestrator (brain agent)
//! - Human validation and decision making
//! - Real-time collaboration between human and AI

pub mod dialogue_manager;
pub mod human_validator;
pub mod voice_interface;
pub mod voice_pipeline;

pub use dialogue_manager::DialogueManager;
pub use human_validator::HumanValidator;
pub use voice_interface::VoiceInterface;
