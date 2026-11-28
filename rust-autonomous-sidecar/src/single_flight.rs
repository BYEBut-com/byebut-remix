//! SingleFlight — alloy E3.4 del mining.
//!
//! La implementación canónica vive en `rust-shared-modules::common`
//! (disponible para todos los sidecars). Este módulo re-exporta para
//! mantener el path `crate::single_flight::SingleFlight`.

pub use rust_shared_modules::common::SingleFlight;
