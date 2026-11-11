//! Shim de compatibilidad: la implementación real del Intelligence Engine
//! migró a `rust-sidecar-core`. Re-exporta todo su API pública para que el
//! código legacy del monolito (`crate::modules::intelligence_engine::*`)
//! siga resolviendo.

pub use rust_sidecar_core::modules::intelligence_engine::*;
