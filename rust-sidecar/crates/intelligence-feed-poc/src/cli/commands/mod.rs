//! Manejadores de comandos CLI
//!
//! Cada módulo corresponde a un subcomando:
//! - escanear_feeds: Escanea fuentes y detecta insights
//! - listar_insights: Lista insights con filtros y ordenamiento
//! - reporte: Muestra reporte completo de un insight
//! - validar_cruzado: Valida insight contra múltiples fuentes
//! - auto_decidir: Ejecuta pipeline completo de análisis y decisión
//! - re_validar_todos: Re-valida todos los insights y detecta obsolescencia
//! - metricas_precision: Calcula y muestra métricas de precisión

pub mod escanear_feeds;
pub mod listar_insights;
pub mod reporte;
pub mod validar_cruzado;
pub mod auto_decidir;
pub mod re_validar_todos;
pub mod metricas_precision;
pub mod registrar_resultado;

use crate::cli::{Cli, Comando};
use anyhow::Result;
use tracing::{debug, info};

/// Ejecuta el subcomando especificado
pub async fn execute_command(cli: &Cli) -> Result<()> {
    // Cargar configuración y base de datos
    let config = crate::config::Configuracion::from_env()?;
    let db_pool = crate::persistencia::create_pool(&config.database_url).await?;

    // Aplicar nivel de logging si --verbose está activado
    if cli.verbose {
        debug!("Modo verbose activado - LOG_LEVEL = DEBUG");
    }

    // Log de parámetros globales
    if let Some(config_file) = &cli.config {
        info!("Config file specified: {:?}", config_file);
    }
    if let Some(db_url) = &cli.db_url {
        debug!("Custom DB URL provided (env override): {}", db_url);
    }
    if let Some(_redis_url) = &cli.redis_url {
        info!("Redis URL provided for caching: [URL configured]");
    }

    match &cli.comando {
        Comando::EscanearFeeds {
            sources,
            limit,
            force,
        } => {
            info!("Ejecutando comando escanear-feeds");
            escanear_feeds::escanear_feeds(
                db_pool,
                config,
                sources.as_deref(),
                *limit,
                *force,
            )
            .await?;
            Ok(())
        }

        Comando::ListarInsights {
            sort,
            order,
            fuente,
            limit,
            color,
        } => {
            info!("Ejecutando comando listar-insights");
            listar_insights::listar_insights(
                db_pool,
                sort,
                order,
                fuente.as_deref(),
                *limit,
                *color,
            )
            .await?;
            Ok(())
        }

        Comando::Reporte {
            insight_id,
            metadata,
            export,
        } => {
            info!("Ejecutando comando reporte para insight: {}", insight_id);
            reporte::reporte(
                db_pool,
                *insight_id,
                *metadata,
                export.as_deref().and_then(|p| p.to_str()),
            )
            .await?;
            Ok(())
        }

        Comando::ValidarCruzado {
            insight_id,
            explain,
            force,
        } => {
            info!("Ejecutando comando validar-cruzado para insight: {}", insight_id);
            validar_cruzado::validar_cruzado(
                db_pool,
                config,
                *insight_id,
                *explain,
                *force,
            )
            .await?;
            Ok(())
        }

        Comando::AutoDecidir {
            insight_id,
            timeout,
            benchmark,
            dry_run,
        } => {
            info!("Ejecutando comando auto-decidir para insight: {}", insight_id);
            auto_decidir::auto_decidir(
                db_pool,
                config,
                *insight_id,
                *timeout,
                *benchmark,
                *dry_run,
            )
            .await?;
            Ok(())
        }

        Comando::ReValidarTodos {
            limit,
            older_than,
            dry_run,
        } => {
            info!("Ejecutando comando re-validar-todos");
            re_validar_todos::re_validar_todos(
                db_pool,
                config,
                limit.map(|l| l as u32),
                *older_than,
                *dry_run,
            )
            .await?;
            Ok(())
        }

        Comando::MetricasPrecision {
            categoria,
            last_n,
            export,
            graphs,
        } => {
            info!("Ejecutando comando metricas-precision");
            metricas_precision::metricas_precision(
                db_pool,
                config,
                categoria.as_deref(),
                last_n.map(|n| n as u32),
                export.as_deref().and_then(|p| p.to_str()),
                *graphs,
            )
            .await?;
            Ok(())
        }

        Comando::RegistrarResultado {
            insight_id,
            roi_real,
            tiempo_real_dias,
            resultado,
            leccion,
        } => {
            info!("Ejecutando comando registrar-resultado para insight: {}", insight_id);
            registrar_resultado::registrar_resultado(
                db_pool,
                *insight_id,
                *roi_real,
                *tiempo_real_dias,
                resultado,
                leccion.as_deref(),
            )
            .await?;
            Ok(())
        }
    }
}
