//! Modules re-exported from rust-shared-modules and 6 Innovation Engines Integrations

pub mod chronos_integration;
pub mod diana_integration;
pub mod guardian_integration;
pub mod marketing_integration;
pub mod nexus_integration;
pub mod omni_test_integration;
pub mod spark_integration;

pub use chronos_integration::ChronosIntegration;
pub use diana_integration::DianaIntegration;
pub use guardian_integration::GuardianIntegration;
pub use marketing_integration::MarketingIntegration;
pub use marketing_integration::MarketingError;
pub use nexus_integration::NexusIntegration;
pub use omni_test_integration::OmniTestIntegration;
pub use spark_integration::SparkIntegration;

// Aliases verificados (2026-11-11): solo re-exports con nombre fiel.
// Eliminados los aliases mentirosos que apuntaban a módulos equivocados
// (error_pattern_database→diana, code_quality→spark, dead_code_detector→omni_test,
// documentation_generator→llm) — solo los usaba código muerto, ahora en _attic/.
pub use rust_shared_modules::llm::ollama as ollama_client;
pub use rust_shared_modules::guardian as security_scanner;
