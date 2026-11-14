//! byebut-lab — laboratorio de experimentación de ByeBut.
//!
//! Extraído de `rust-sidecar/src/modules/` el 2026-11-13 (Plan de Consolidación,
//! Fase 2). Contiene los módulos de "Fusión Divina" que tienen tipos y lógica
//! real pero cuyas dependencias de fusión eran imports fantasma:
//!
//! - `omniscient_tester` — matriz de cobertura + generador de tests (deps fantasma: TestGenerator, BlockchainStressTest, BenchmarkSuite)
//! - `predictive_debugger` — predicciones de bugs + análisis de causa raíz (deps fantasma: AnomalyDetector, Anticipation, Debugger)
//! - `quantum_speculative_engine` — simulaciones por vertical + timelines/universos (auto-contenido)
//! - `quantum_performance_optimizer` — profiling de servicios + detección de bottlenecks (auto-contenido + PerformanceMetrics)
//! - `sentinel_security` — scans de vulnerabilidades + auditorías (deps fantasma: SecuritySentry, CryptoEnvelope, DLP, LegalCompliance)
//! - `central_nervous_system` — pathways neuronales + protocolos de coordinación (los 12 imports estaban comentados)
//!
//! Estado honesto: son stores en memoria con CRUD y algo de lógica de dominio.
//! No son orquestadores funcionales — eso requiere cablear los engines reales
//! de `rust-shared-modules` o implementar los análisis de verdad.
//! `code_clone_army` NO está acá: tiene consumidor vivo (`landing_generator_v2`)
//! y sigue en `byebut_sidecar::modules::code_clone_army`.

pub mod central_nervous_system;
pub mod omniscient_tester;
pub mod predictive_debugger;
pub mod quantum_performance_optimizer;
pub mod quantum_speculative_engine;
pub mod sentinel_security;
