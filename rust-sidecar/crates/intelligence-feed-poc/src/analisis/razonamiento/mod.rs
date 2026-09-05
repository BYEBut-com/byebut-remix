//! Análisis de razonamiento profundo
//! 
//! 1. Motor Analogías - Busca insights históricos similares usando similitud coseno
//! 2. Cuestionador Socrático - Genera preguntas críticas
//! 3. Detector Sesgos - Detecta recency, confirmation, sunk cost bias
//! 4. Analizador MultiNicho - Evalúa 7 dimensiones
//! 5. Motor Métricas Temporales - Calcula precisión histórica

pub mod motor_analogias;
pub mod cuestionador_socratico;
pub mod detector_sesgos;
pub mod motor_metricas_temporales;
pub mod analizador_multi_nicho;

pub use motor_metricas_temporales::MotorMetricasTemporales;
pub use analizador_multi_nicho::AnalizadorMultiNicho;

pub use motor_analogias::MotorAnalogias;
pub use cuestionador_socratico::{CuestionadorSocratico, PreguntaSocraticaGenerada, NivelCuestionamiento};
pub use detector_sesgos::DetectorSesgos;
