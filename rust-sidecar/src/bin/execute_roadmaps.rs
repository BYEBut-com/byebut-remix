//! CLI runner for roadmap execution
use byebut_sidecar::autonomous::subagents::executor_engine::SubagentExecutorEngine;
use std::path::PathBuf;
use std::sync::Arc;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt::init();
    println!("Iniciando ejecutor de roadmaps de subagentes...");

    let workspace_root = PathBuf::from(".");
    let engine = Arc::new(SubagentExecutorEngine::new(workspace_root));
    let results = engine.execute_all_roadmaps().await;

    println!(
        "Ejecución de roadmaps finalizada con éxito. Tareas ejecutadas: {}",
        results.len()
    );
    Ok(())
}
