pub mod crypto_health;
pub mod domain_predictors;
pub mod factcheck;
pub mod factcheck_billing;
pub mod factcheck_store;
pub mod marketplace;
pub mod messaging;
pub mod meta_orchestrator;
pub mod ollama_inference;
pub mod predictions;
#[cfg(test)]
mod predictions_tests;
pub mod repo;
pub mod state;
pub mod validation;

pub use crypto_health::configure_crypto_health;
pub use domain_predictors::configure_domain_predictors;
pub use factcheck::configure_factcheck;
pub use marketplace::configure as configure_marketplace;
pub use messaging::configure_messaging;
pub use meta_orchestrator::configure as configure_meta_orchestrator;
pub use ollama_inference::configure as configure_ollama_inference;
pub use predictions::configure_predictions;
pub use state::configure_state;
pub use validation::configure_validation;
