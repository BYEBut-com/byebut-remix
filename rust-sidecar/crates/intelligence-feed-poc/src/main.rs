use anyhow::Result;
use intelligence_feed_poc::cli;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() -> Result<()> {
    // Inicializar logging
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "intelligence_feed_poc=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    // Cargar variables de entorno
    dotenv::dotenv().ok();

    // Ejecutar CLI
    cli::run().await?;

    Ok(())
}
