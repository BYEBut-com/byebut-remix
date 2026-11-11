//! Shim de compatibilidad: la implementación real del Crypto Envelope migró a
//! `rust-sidecar-core`. Re-exporta todo su API pública para que el código
//! legacy del monolito (`crate::modules::crypto_envelope::*`) siga resolviendo.

pub use rust_sidecar_core::modules::crypto_envelope::*;
