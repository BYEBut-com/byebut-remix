//! rust-math-engine — primitivas matemáticas puras y determinísticas.
//!
//! Contrato duro (docs/MATH_PRIMITIVES_ENGINE_SPEC.md):
//! - Funciones puras: sin I/O, sin estado global, sin reloj.
//! - Todo lo estocástico exige `seed` y es reproducible bit a bit.
//! - Límites enforceados acá (no solo en el contrato del agente).
//! - Ninguna primitiva conoce semántica de vertical: números adentro,
//!   números afuera. La semántica la pone el caller.

pub mod bayes;
pub mod bigint;
pub mod changepoint;
pub mod conformal;
pub mod control;
pub mod error;
pub mod finance;
pub mod genetic;
pub mod isotonic;
pub mod network;
pub mod optimize;
mod rng;
pub mod physics;
pub mod signal;
pub mod stats;

pub use error::MathError;
pub use optimize::{gradient_descent, GradientResult, Objective};
pub use bayes::{bayes_update, BayesInput};
pub use stats::{least_squares, LeastSquaresResult};
pub use finance::{npv, kelly, monte_carlo, DistSpec, MonteCarloResult};
pub use physics::{integrate, Integrator, Vector3, vec_dot, vec_cross, vec_norm};
pub use signal::{fft, FftResult};
pub use control::{pid_step, PidState, PidParams};
pub use network::{solve_circuit, CircuitEdge, CircuitResult};
pub use genetic::{genetic_optimize, GeneticConfig, GeneticResult};
pub use isotonic::IsotonicCalibrator;
pub use conformal::{conformal_halfwidth, empirical_coverage};
pub use changepoint::{cusum_detect, CusumDirection, CusumResult};
pub use bigint::{bigint_operation, BigIntOp, BigIntResult};
