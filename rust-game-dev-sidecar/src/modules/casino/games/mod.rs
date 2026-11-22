//! Juegos de casino — motores deterministas puros (sin LLM, sin I/O).
//!
//! Cada juego recibe un `ChaCha20Rng` ya sembrado por `casino::rng`
//! (commit-reveal) y devuelve outcomes 100% reproducibles.

pub mod baccarat;
pub mod crash;
pub mod dice;
pub mod mines;
pub mod plinko;
pub mod roulette;
pub mod slots;
