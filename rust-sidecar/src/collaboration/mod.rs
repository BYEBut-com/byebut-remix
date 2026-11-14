//! Collaboration Layer
//!
//! This module provides multi-user collaboration capabilities:
//! - Multi-User Collaboration: Multiple humans collaborating with same brain
//! - Real-time Messaging: Instant communication between participants
//! - Shared Tasks: Task management and assignment
//! - Session Management: Collaboration session lifecycle

pub mod multi_user;

pub use multi_user::{
    CollaborationSession, CollaborationStatistics, MultiUserCollaborationManager,
};
