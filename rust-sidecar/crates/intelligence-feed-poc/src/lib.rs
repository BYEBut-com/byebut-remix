//! # Intelligence Feed POC
//!
//! Sistema de inteligencia automatizada con razonamiento profundo y validación cruzada.
//!
//! ## Módulos principales
//!
//! - `agregacion`: Sistema de agregación de feeds (RSS, JSON API, HTML scraping)
//! - `analisis`: 13 tipos de análisis (6 matemáticos, 5 razonamiento, 1 ético, 1 cross-source)
//! - `validacion`: Validación cruzada de fuentes y detección de obsolescencia
//! - `decision`: Motor de decisión con evaluación de umbrales
//! - `integracion`: Integración con GitHub para auto-creación de issues
//! - `persistencia`: Capa de acceso a datos con SQLx
//! - `cache`: Cache opcional con Redis
//! - `config`: Configuración y carga de environment variables
//! - `cli`: Interfaz de línea de comandos con 7 subcomandos

pub mod agregacion;
pub mod analisis;
pub mod aprendizaje;
pub mod cache;
pub mod cli;
pub mod config;
pub mod decision;
pub mod integracion;
pub mod persistencia;
pub mod validacion;

// Re-exports públicos
pub use config::{Configuracion, Umbrales};
pub use persistencia::models::{Decision as DecisionEnum, Insight};
