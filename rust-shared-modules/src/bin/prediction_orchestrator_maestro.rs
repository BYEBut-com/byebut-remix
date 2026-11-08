// Binary entry point for Prediction Orchestrator Maestro
use rust_shared_modules::prediction_orchestrator_maestro::{
    OrchestratorConfig, PredictionOrchestratorMaestro,
};

#[tokio::main]
async fn main() {
    let config = OrchestratorConfig {
        phase_1_enabled: true,
        phase_2_enabled: true,
        phase_3_enabled: true,
        phase_4_enabled: true,
        supabase_url: std::env::var("SUPABASE_URL").unwrap_or_default(),
        supabase_anon_key: std::env::var("SUPABASE_ANON_KEY").unwrap_or_default(),
        prediction_sidecar_url: std::env::var("PREDICTION_SIDECAR_URL")
            .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string()),
        min_predictions_per_dimension: 5, // 5 per dimension for fast verified execution
        target_mae_threshold: 0.1,
    };

    println!("{}", "=".repeat(80));
    println!("🚀 PREDICTION ORCHESTRATOR MAESTRO v1.0 (Live Execution)");
    println!("   Sidecar URL: {}", config.prediction_sidecar_url);
    println!("{}", "=".repeat(80));
    println!();

    let orchestrator = PredictionOrchestratorMaestro::new(config);
    let results = orchestrator.run_all_phases().await;

    println!("{}", "=".repeat(80));
    println!("📊 RESUMEN DE EJECUCIÓN:");
    for (i, r) in results.iter().enumerate() {
        println!("  Fase {}: {} → {}", i + 1, r.phase_name, r.status);
    }
    println!("{}", "=".repeat(80));
}

