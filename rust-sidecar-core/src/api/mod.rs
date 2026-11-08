//! API Routes for rust-sidecar-core
//!
//! This module provides REST API endpoints for core features.

pub mod blind_relay;
pub mod co2;
pub mod esg_drp;
pub mod imperial_intelligence;
pub mod wellness;
pub mod zkp;
// DEPRECATED: Certificates and Blockchain APIs moved to specialized services
// - Certificates: See rust-sidecar/src/modules/crypto_envelope.rs
// - Blockchain: See rust-sidecar/src/modules/blockchain/ or dedicated L1 implementation
