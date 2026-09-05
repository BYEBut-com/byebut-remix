//! Módulo de agregación de feeds
//! 
//! Responsable de fetch y parseo de 5 fuentes tecnológicas:
//! - RSS feeds (Supabase, Google AI)
//! - JSON API (NVD CVE)
//! - HTML scraping (MercadoPago, GitHub)

pub mod parsers;
pub mod motor_relevancia;
pub mod sistema_agregacion;

// Re-exports
pub use motor_relevancia::MotorRelevancia;
pub use sistema_agregacion::SistemaAgregacion;
