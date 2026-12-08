//! API Routes for rust-sidecar-core
//!
//! This module provides REST API endpoints for core features.

pub mod blind_relay;
pub mod co2;
pub mod crypto;
pub mod esg_drp;
pub mod esg_unified;
pub mod imperial_intelligence;
pub mod intelligence;
pub mod sentry;
pub mod swarm_gate; // SWARM_HARNESS gate API (2026-11-18 WIRE_IT)
pub mod wellness;
pub mod zkp;
pub mod zkp_relay_auth; // Pilar 2: ZKP Auth para Blind Relay
                        // DEPRECATED: Certificates and Blockchain APIs moved to specialized services
                        // - Certificates: See rust-sidecar/src/modules/crypto_envelope.rs
                        // - Blockchain: See rust-sidecar/src/modules/blockchain/ or dedicated L1 implementation
