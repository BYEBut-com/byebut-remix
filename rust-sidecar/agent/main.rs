mod core;
mod comm;
mod crypto;
mod enforcement;
mod state;
mod platform;

use clap::{Parser, Subcommand};
use tracing_subscriber;

#[derive(Parser)]
#[command(name = "byebut-agent")]
#[command(about = "ByeBut Device Agent - Secure parental control agent for child devices")]
#[command(version = env!("CARGO_PKG_VERSION"))]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Register this device with the ByeBut backend
    Register,
    
    /// Run the agent (heartbeat loop + enforcement)
    Run,
    
    /// Show current agent status
    Status,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Inicializar logging
    tracing_subscriber::fmt()
        .with_env_filter(
            std::env::var("RUST_LOG")
                .unwrap_or_else(|_| "byebut_agent=info,warn".to_string())
        )
        .init();

    let cli = Cli::parse();

    match cli.command {
        Commands::Register => core::register().await?,
        Commands::Run => core::run().await?,
        Commands::Status => core::status().await?,
    }

    Ok(())
}