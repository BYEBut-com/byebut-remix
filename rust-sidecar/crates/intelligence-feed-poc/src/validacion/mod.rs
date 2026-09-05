//! Módulo de validación cruzada y obsolescencia
//! 
//! - Validador de fuentes cruzadas (consenso)
//! - Detector de obsolescencia (decay temporal)
//! - Procesador de re-validación batch

pub mod validador_fuentes_cruzadas;
pub mod detector_obsolescencia;
pub mod procesador_revalidacion;

pub use validador_fuentes_cruzadas::ValidadorFuentesCruzadas;
pub use detector_obsolescencia::{DetectorObsolescencia, HalflifeConfig};
pub use procesador_revalidacion::{ProcesadorRevalidacion, ResultadoRevalidacion};
