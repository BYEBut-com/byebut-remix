//! Análisis matemáticos
//! 
//! 1. Calculadora ROI
//! 2. Simulador MonteCarlo
//! 3. Modelo Bayesiano
//! 4. Analizador Sensibilidad
//! 5. Matriz Decisión
//! 6. Calculadora Intervalo

pub mod calculadora_roi;
pub mod matriz_decision;
pub mod simulador_montecarlo;
pub mod modelo_bayesiano;
pub mod orquestador_paralelo;

pub use simulador_montecarlo::simular_montecarlo;
pub use orquestador_paralelo::OrquestadorParalelo;
