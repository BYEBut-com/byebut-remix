//! Casino games — motores deterministas + manifest vendible.
//!
//! Principio rector: la matemática del juego es Rust puro y auditable
//! (RNG seeded + commit-reveal). El LLM solo diseña specs/temas/assets —
//! nunca decide resultados.
//!
//! Todo es play-money/B2B: este módulo NO procesa apuestas con dinero
//! real ni implementa wallets canjeables.

pub mod games;
pub mod manifest;
pub mod rng;
pub mod self_play;
pub mod self_play_policy;
