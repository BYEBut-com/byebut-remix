//! Modules re-exported from rust-shared-modules and 6 Innovation Engines Integrations

pub mod chronos_integration;
pub mod diana_integration;
pub mod guardian_integration;
pub mod nexus_integration;
pub mod omni_test_integration;
pub mod spark_integration;

pub use chronos_integration::ChronosIntegration;
pub use diana_integration::DianaIntegration;
pub use guardian_integration::GuardianIntegration;
pub use nexus_integration::NexusIntegration;
pub use omni_test_integration::OmniTestIntegration;
pub use spark_integration::SparkIntegration;

// Compatibility re-exports for existing subagents
pub use rust_shared_modules::llm::ollama as ollama_client;
pub use rust_shared_modules::diana as error_pattern_database;
pub use rust_shared_modules::spark as code_quality;
pub use rust_shared_modules::guardian as security_scanner;
pub use rust_shared_modules::omni_test as dead_code_detector;
pub use rust_shared_modules::llm as documentation_generator;
