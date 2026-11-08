//! API Routes for rust-sidecar-core
//!
//! This module provides REST API endpoints for core features.

pub mod blockchain;
pub mod blind_relay;
pub mod co2;
pub mod esg_drp;
pub mod imperial_intelligence;
pub mod wellness;
pub mod zkp;
// Temporarily disabled due to pqcrypto compilation issues on Windows
// pub mod certificates;
