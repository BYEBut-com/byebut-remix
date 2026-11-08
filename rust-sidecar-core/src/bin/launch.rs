//! LAUNCH BIN — Punto de entrada para orquestación P0 autónoma.
//! Ejecuta: cargo run --bin launch --release

use std::path::PathBuf;
use rust_sidecar_core::launch_orchestrator::LaunchOrchestrator;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Determinar repo root.
    let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .and_then(|p| p.parent())
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."));

    eprintln!("🔥 ByeBut P0 Autonomous Launch Engine");
    eprintln!("================================");
    eprintln!();

    let mut orchestrator = LaunchOrchestrator::new(repo_root);
    let final_state = orchestrator.execute().await?;

    // Serializar estado final para logging/debugging.
    let report = serde_json::to_string_pretty(&final_state)?;
    println!("\n📋 FINAL STATE:\n{}", report);

    // Exportar a JSON para auditoría.
    std::fs::write(
        "launch_state_final.json",
        report,
    )?;

    eprintln!("\n✅ Orchestration complete. State saved to launch_state_final.json");

    Ok(())
}
