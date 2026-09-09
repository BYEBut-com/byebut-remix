//! Interfaz de línea de comandos
//! 
//! 7 subcomandos:
//! - escanear-feeds
//! - listar-insights
//! - reporte
//! - validar-cruzado
//! - auto-decidir
//! - re-validar-todos
//! - metricas-precision
//! - registrar-resultado
//!
//! Argumentos globales:
//! - --config: Ruta a archivo de configuración
//! - --verbose: Habilita logging verbose (debug)
//! - --db-url: URL de conexión a base de datos
//! - --redis-url: URL de conexión a Redis (opcional)

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use std::path::PathBuf;
use uuid::Uuid;

mod commands;
pub use commands::execute_command;

/// Estructura principal de CLI con argumentos globales y subcomandos
#[derive(Parser, Debug)]
#[command(
    name = "intelligence-feed-poc",
    about = "Sistema de inteligencia con razonamiento profundo - POC",
    long_about = "Sistema autónomo que agrega insights de múltiples fuentes tecnológicas,\napplica 13 tipos de análisis (6 matemáticos, 5 de razonamiento profundo, 1 ético, 1 cross-source),\nvalida mediante consenso de múltiples fuentes, detecta obsolescencia temporal,\ny toma decisiones automáticas basadas en umbrales configurables.",
    version = "0.1.0",
    author = "ByeBut LATAM Team"
)]
pub struct Cli {
    /// Ruta a archivo de configuración (JSON o YAML)
    #[arg(long, global = true, value_name = "PATH")]
    pub config: Option<PathBuf>,

    /// Habilita output verbose (DEBUG level logging)
    #[arg(short, long, global = true)]
    pub verbose: bool,

    /// URL de conexión a base de datos (Supabase Postgres)
    #[arg(long, global = true, value_name = "URL")]
    pub db_url: Option<String>,

    /// URL de conexión a Redis para caching (opcional)
    #[arg(long, global = true, value_name = "URL")]
    pub redis_url: Option<String>,

    /// Subcomando a ejecutar
    #[command(subcommand)]
    pub comando: Comando,
}

/// Enumeración de los 7 subcomandos disponibles
#[derive(Subcommand, Debug)]
pub enum Comando {
    /// Escanea todas las fuentes activas y detecta nuevos insights
    /// 
    /// Ejecuta el Sistema de Agregación que fetch y parsea contenido de las 5 fuentes
    /// configuradas (RSS, JSON API, HTML scraping) y calcula puntajes de relevancia.
    #[command(about = "Escanea fuentes activas", long_about = None)]
    EscanearFeeds {
        /// Limita el escaneo a fuentes específicas (separadas por comas)
        #[arg(long, value_name = "SOURCES")]
        sources: Option<String>,

        /// Limita número máximo de items procesados por fuente
        #[arg(long, default_value = "50", value_name = "N")]
        limit: u32,

        /// Fuerza re-escaneo incluso de fuentes ya procesadas
        #[arg(long)]
        force: bool,
    },

    /// Lista insights detectados ordenados por puntaje
    /// 
    /// Muestra tabla ASCII con todos los insights almacenados, filtrable y ordenable.
    #[command(about = "Lista insights detectados", long_about = None)]
    ListarInsights {
        /// Campo de ordenamiento: puntaje, fecha, fuente
        #[arg(long, default_value = "puntaje", value_name = "FIELD")]
        sort: String,

        /// Dirección de ordenamiento: asc, desc
        #[arg(long, default_value = "desc", value_name = "ORDER")]
        order: String,

        /// Filtra insights de una fuente específica
        #[arg(long, value_name = "SOURCE")]
        fuente: Option<String>,

        /// Limita número de resultados mostrados
        #[arg(long, default_value = "100", value_name = "N")]
        limit: usize,

        /// Usa colores ANSI en output: verde (alto), amarillo (medio), normal (bajo)
        #[arg(long, default_value = "true")]
        color: bool,
    },

    /// Muestra reporte detallado de un insight
    /// 
    /// Genera reporte completo con todos los 13 análisis, validaciones y decisión.
    #[command(about = "Muestra reporte de insight", long_about = None)]
    Reporte {
        /// UUID del insight a reportar
        #[arg(value_name = "ID")]
        insight_id: Uuid,

        /// Incluye metadata completa (JSON) en el output
        #[arg(long)]
        metadata: bool,

        /// Exporta reporte a archivo (JSON, CSV, o MARKDOWN)
        #[arg(long, value_name = "FILE")]
        export: Option<PathBuf>,
    },

    /// Ejecuta validación cruzada de fuentes para un insight
    /// 
    /// Valida el insight contra 4 fuentes alternativas y calcula consenso.
    #[command(about = "Valida cruzado insight", long_about = None)]
    ValidarCruzado {
        /// UUID del insight a validar
        #[arg(value_name = "ID")]
        insight_id: Uuid,

        /// Incluye explicaciones de contradicciones encontradas
        #[arg(long)]
        explain: bool,

        /// Fuerza re-validación incluso si ya existe
        #[arg(long)]
        force: bool,
    },

    /// Ejecuta pipeline completo de análisis y toma decisión
    /// 
    /// Ejecuta los 13 análisis en paralelo, valida, y genera decisión auto-ejecutable.
    #[command(about = "Auto-decide para insight", long_about = None)]
    AutoDecidir {
        /// UUID del insight a analizar
        #[arg(value_name = "ID")]
        insight_id: Uuid,

        /// Timeout máximo en segundos (default: 20)
        #[arg(long, default_value = "20", value_name = "SECS")]
        timeout: u64,

        /// Mide y muestra tiempos de ejecución de cada análisis
        #[arg(long)]
        benchmark: bool,

        /// No ejecuta si Decision = EjecutarAhora (dry-run)
        #[arg(long)]
        dry_run: bool,
    },

    /// Re-valida todos los insights detectando obsoletos
    /// 
    /// Iteración batch que aplica detector de obsolescencia y busca versiones actualizadas.
    #[command(about = "Re-valida todos insights", long_about = None)]
    ReValidarTodos {
        /// Limita número de insights a re-validar
        #[arg(long, value_name = "N")]
        limit: Option<usize>,

        /// Solo re-valida insights más antiguos que N días
        #[arg(long, default_value = "7", value_name = "DAYS")]
        older_than: u32,

        /// No actualiza BD, solo reporta qué cambiaría
        #[arg(long)]
        dry_run: bool,
    },

    /// Calcula y muestra métricas de precisión del POC
    /// 
    /// Recompila estadísticas agregadas y calcula RMSE vs. resultados reales.
    #[command(about = "Muestra métricas precisión", long_about = None)]
    MetricasPrecision {
        /// Filtro por categoría (security, api, performance, etc.)
        #[arg(long, value_name = "CAT")]
        categoria: Option<String>,

        /// Limita análisis a últimas N decisiones
        #[arg(long, value_name = "N")]
        last_n: Option<usize>,

        /// Exporta métricas a archivo JSON
        #[arg(long, value_name = "FILE")]
        export: Option<PathBuf>,

        /// Incluye gráficos ASCII en output
        #[arg(long)]
        graphs: bool,
    },

    /// Registra el resultado real de una decisión para alimentar el aprendizaje
    #[command(about = "Registra resultado real de una decision", long_about = None)]
    RegistrarResultado {
        /// UUID del insight analizado
        #[arg(value_name = "ID")]
        insight_id: Uuid,

        /// ROI real observado en porcentaje
        #[arg(long, value_name = "PERCENT")]
        roi_real: Option<f64>,

        /// Tiempo real de implementación en días
        #[arg(long, value_name = "DAYS")]
        tiempo_real_dias: Option<f64>,

        /// Resultado libre, por ejemplo: "implementado sin regresiones"
        #[arg(long, value_name = "TEXT")]
        resultado: String,

        /// Lección aprendida para futuras decisiones
        #[arg(long, value_name = "TEXT")]
        leccion: Option<String>,
    },
}

impl Cli {
    /// Valida argumentos globales y retorna Configuración
    pub fn validate_globals(&self) -> Result<()> {
        // Si db_url no está presente en args globales, debe estar en ENV
        if self.db_url.is_none() && std::env::var("DATABASE_URL").is_err() {
            anyhow::bail!(
                "DATABASE_URL no configurada. Proporcionar con --db-url o env var DATABASE_URL"
            );
        }

        Ok(())
    }
}

/// Punto de entrada principal de CLI
pub async fn run() -> Result<()> {
    let cli = Cli::parse();

    // Validar argumentos globales
    cli.validate_globals()
        .context("Validación de argumentos globales falló")?;

    // Ejecutar subcomando apropiado
    execute_command(&cli).await
}
