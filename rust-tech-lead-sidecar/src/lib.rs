//! TECH_LEAD — Director Técnico Autónomo del swarm ByeBut.
//!
//! Un sidecar soberano que observa a los agentes del swarm, lee su código
//! Rust, diagnostica mejoras, propone patches quirúrgicos, los verifica
//! con el compilador real (`cargo check`) y los registra en la battery
//! canónica. No es un agente más: es la capa que mejora a los agentes.
//!
//! Modos (`BYEBUT_TECHLEAD_MODE`):
//! - `observe` — solo diagnostica y reporta (cero escritura)
//! - `propose` — diagnostica + genera patches en dry-run (no escribe)
//! - `auto`    — aplica patches verificados (default; risk alto → cola humana)
//!
//! Kill-switch: `BYEBUT_TECHLEAD=off` o archivo `.agents/data/techlead/HALT`.

pub mod battery;
pub mod config;
pub mod cycle;
pub mod engine;
pub mod observer;
pub mod patcher;
pub mod pending;
pub mod reader;
pub mod registry;
pub mod safety;
pub mod verifier;
