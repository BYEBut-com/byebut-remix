//! Módulo de validación cruzada y obsolescencia
//!
//! - Validador de fuentes cruzadas (consenso)
//! - Detector de obsolescencia (decay temporal)
//! - Procesador de re-validación batch

pub mod detector_obsolescencia;
pub mod procesador_revalidacion;
pub mod validador_fuentes_cruzadas;

pub use detector_obsolescencia::{DetectorObsolescencia, HalflifeConfig};
pub use procesador_revalidacion::{ProcesadorRevalidacion, ResultadoRevalidacion};
pub use validador_fuentes_cruzadas::ValidadorFuentesCruzadas;
