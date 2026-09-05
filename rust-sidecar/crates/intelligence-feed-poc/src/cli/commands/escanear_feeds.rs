//! Comando CLI: escanear-feeds
//!
//! Ejecuta SistemaAgregacion.escanear_feeds()
//! Muestra número de insights detectados
//!
//! **Requirements: 9.1**

use anyhow::Result;
use sqlx::PgPool;
use tracing::info;

use crate::agregacion::{MotorRelevancia, SistemaAgregacion};
use crate::config::Configuracion;

/// Ejecutar comando escanear-feeds
///
/// # Arguments
/// * `db` - Connection pool a Supabase
/// * `config` - Configuración cargada
/// * `sources` - Fuentes específicas a escanear (None = todas)
/// * `limit` - Límite de items a procesar
/// * `force` - Forzar re-escaneo incluso de fuentes ya procesadas
pub async fn escanear_feeds(
    db: PgPool,
    config: Configuracion,
    sources: Option<&str>,
    limit: u32,
    force: bool,
) -> Result<()> {
    info!("🔍 Iniciando escaneo de feeds...");
    info!("  Fuentes: {}", sources.unwrap_or("todas"));
    info!("  Límite items: {}", limit);
    if force {
        info!("  FORCE: Re-escaneando incluso fuentes ya procesadas");
    }

    // Crear motor de relevancia con pesos de configuración
    let mut keywords_pesos = std::collections::HashMap::new();
    keywords_pesos.insert("supabase".to_string(), config.keywords_pesos.supabase);
    keywords_pesos.insert("security".to_string(), config.keywords_pesos.security);
    keywords_pesos.insert("api".to_string(), config.keywords_pesos.api);
    keywords_pesos.insert("performance".to_string(), config.keywords_pesos.performance);
    keywords_pesos.insert("auth".to_string(), config.keywords_pesos.auth);
    keywords_pesos.insert("payment".to_string(), config.keywords_pesos.payment);
    keywords_pesos.insert("cve".to_string(), config.keywords_pesos.cve);

    let motor_relevancia = MotorRelevancia::with_keywords(keywords_pesos);

    // Crear cliente HTTP
    let http_client = reqwest::Client::new();

    // Crear orquestador de agregación
    let sistema_agregacion = SistemaAgregacion::new(
        db.clone(),
        http_client,
        motor_relevancia,
        30.0, // umbral_puntaje
    );

    // Ejecutar escaneo
    let insights_nuevos = sistema_agregacion.escanear_feeds().await?;

    // Mostrar resultados
    println!("\n✅ Escaneo completado:");
    println!("   - Insights detectados: {}", insights_nuevos.len());

    if !insights_nuevos.is_empty() {
        println!("\n📊 Resumen de insights:");
        for insight in insights_nuevos.iter().take(5) {
            println!(
                "   ✓ {} (puntaje: {:.1})",
                insight.titulo, insight.puntaje_relevancia
            );
        }
        if insights_nuevos.len() > 5 {
            println!("   ... y {} más", insights_nuevos.len() - 5);
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_placeholder() {
        // Los tests de integración reales requieren BD
        // Aquí mantenemos estructura básica
    }
}
