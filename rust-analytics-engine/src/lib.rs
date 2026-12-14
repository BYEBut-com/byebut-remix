//! rust-analytics-engine — spike Fase 0.
//!
//! Capa analítica en memoria (patrón HANA/columnar) sobre la telemetría
//! caliente del swarm: predictions, agent_perf, oracle outcomes.
//!
//! Este crate hoy solo tiene el benchmark (`src/bin/bench.rs`) que demuestra
//! si DataFusion+Arrow en memoria es ≥10x más rápido que el baseline naive
//! sobre el volumen real (~300K prediction records).

pub mod engine;
