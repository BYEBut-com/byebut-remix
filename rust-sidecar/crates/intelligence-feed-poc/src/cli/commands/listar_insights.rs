//! Comando CLI: listar-insights
//!
//! Query insights desde BD ordenado por puntaje_relevancia DESC
//! Formato: tabla ASCII con columnas: id, titulo, fuente, puntaje_relevancia, detectado_en
//! Flag --sort para opciones de orden
//! ANSI color: verde scores altos, amarillo medios, normal bajos
//!
//! **Requirements: 9.2, 9.10**

use anyhow::{Context, Result};
use sqlx::PgPool;
use tracing::info;

use crate::persistencia::models::Insight;

/// Colores ANSI para terminal
#[derive(Debug, Clone, Copy)]
pub enum AnsiColor {
    Green,
    Yellow,
    Normal,
}

impl AnsiColor {
    pub fn code(&self) -> &'static str {
        match self {
            AnsiColor::Green => "\x1b[32m",
            AnsiColor::Yellow => "\x1b[33m",
            AnsiColor::Normal => "\x1b[0m",
        }
    }

    /// Determinar color basado en puntaje
    pub fn para_puntaje(puntaje: f64) -> Self {
        if puntaje >= 70.0 {
            AnsiColor::Green
        } else if puntaje >= 50.0 {
            AnsiColor::Yellow
        } else {
            AnsiColor::Normal
        }
    }
}

/// Opciones de ordenamiento
#[derive(Debug, Clone, Copy)]
pub enum OpcionSort {
    Relevancia,  // puntaje_relevancia DESC
    Fecha,       // detectado_en DESC
    Fuente,      // fuente ASC
    Titulo,      // titulo ASC
}

impl OpcionSort {
    pub fn sql_clause(&self) -> &'static str {
        match self {
            OpcionSort::Relevancia => "ORDER BY puntaje_relevancia DESC",
            OpcionSort::Fecha => "ORDER BY detectado_en DESC",
            OpcionSort::Fuente => "ORDER BY fuente ASC",
            OpcionSort::Titulo => "ORDER BY titulo ASC",
        }
    }
}

impl std::str::FromStr for OpcionSort {
    type Err = anyhow::Error;

    fn from_str(s: &str) -> Result<Self> {
        match s.to_lowercase().as_str() {
            "relevancia" | "puntaje" => Ok(OpcionSort::Relevancia),
            "fecha" | "deteccion" => Ok(OpcionSort::Fecha),
            "fuente" => Ok(OpcionSort::Fuente),
            "titulo" => Ok(OpcionSort::Titulo),
            _ => Err(anyhow::anyhow!("Opción sort inválida: {}", s)),
        }
    }
}

/// Ejecutar comando listar-insights
///
/// # Arguments
/// * `db` - Connection pool a Supabase
/// * `sort` - Campo de ordenamiento ("relevancia", "fecha", "fuente", "titulo")
/// * `order` - Dirección ("asc", "desc")
/// * `fuente` - Filtro por fuente (None = todas)
/// * `limit` - Número máximo de resultados
/// * `color` - Aplicar colores ANSI
pub async fn listar_insights(
    db: PgPool,
    sort: &str,
    _order: &str,
    fuente: Option<&str>,
    limit: usize,
    color: bool,
) -> Result<()> {
    info!("📋 Listando insights...");
    info!("  Ordenamiento: {}", sort);
    if let Some(f) = fuente {
        info!("  Filtro fuente: {}", f);
    }
    info!("  Límite: {}", limit);
    if color {
        info!("  Colores ANSI: enabled");
    }

    // Parsear opción sort
    let opcion_sort: OpcionSort = sort.parse()
        .context("Opción sort inválida")?;

    // Construir query
    let mut query_sql = "SELECT * FROM insights WHERE 1=1".to_string();

    if let Some(f) = fuente {
        query_sql.push_str(&format!(" AND fuente = '{}'", f));
    }

    query_sql.push(' ');
    query_sql.push_str(opcion_sort.sql_clause());
    query_sql.push_str(" LIMIT ");
    query_sql.push_str(&limit.to_string());

    // Ejecutar query
    let insights: Vec<Insight> = sqlx::query_as(&query_sql)
        .fetch_all(&db)
        .await
        .context("Error fetching insights from database")?;

    // Si no hay resultados
    if insights.is_empty() {
        println!("📭 No hay insights que mostrar");
        return Ok(());
    }

    // Mostrar tabla
    println!("\n📊 Insights Detectados ({} total):\n", insights.len());

    // Encabezado
    print_header();

    // Filas
    for insight in &insights {
        print_row(insight, color);
    }

    println!("\n✅ Total: {} insights", insights.len());

    Ok(())
}

/// Imprimir encabezado de tabla
fn print_header() {
    println!(
        "{:<36} {:<40} {:<15} {:>10} {:<19}",
        "ID", "Titulo", "Fuente", "Puntaje", "Detectado"
    );
    println!(
        "{:-<36} {:-<40} {:-<15} {:-<10} {:-<19}",
        "", "", "", "", ""
    );
}

/// Imprimir fila de tabla
fn print_row(insight: &Insight, use_color: bool) {
    let color = if use_color {
        AnsiColor::para_puntaje(insight.puntaje_relevancia)
    } else {
        AnsiColor::Normal
    };

    let puntaje_str = format!("{:.1}", insight.puntaje_relevancia);
    let color_code = color.code();
    let reset_code = AnsiColor::Normal.code();

    let fecha_str = insight
        .detectado_en
        .format("%Y-%m-%d %H:%M")
        .to_string();

    let titulo_short = if insight.titulo.len() > 40 {
        format!("{}...", &insight.titulo[..37])
    } else {
        insight.titulo.clone()
    };

    let fuente_short = if insight.fuente.len() > 15 {
        format!("{}...", &insight.fuente[..12])
    } else {
        insight.fuente.clone()
    };

    println!(
        "{:<36} {:<40} {:<15} {}{:>10}{} {:<19}",
        insight.id.to_string()[..12].to_string(),
        titulo_short,
        fuente_short,
        color_code,
        puntaje_str,
        reset_code,
        fecha_str
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ansi_color_green() {
        let color = AnsiColor::para_puntaje(80.0);
        assert_eq!(color.code(), "\x1b[32m");
    }

    #[test]
    fn test_ansi_color_yellow() {
        let color = AnsiColor::para_puntaje(60.0);
        assert_eq!(color.code(), "\x1b[33m");
    }

    #[test]
    fn test_ansi_color_normal() {
        let color = AnsiColor::para_puntaje(30.0);
        assert_eq!(color.code(), "\x1b[0m");
    }

    #[test]
    fn test_sort_option_relevancia() {
        let sort = "relevancia".parse::<OpcionSort>();
        assert!(sort.is_ok());
    }

    #[test]
    fn test_sort_option_fecha() {
        let sort = "fecha".parse::<OpcionSort>();
        assert!(sort.is_ok());
    }

    #[test]
    fn test_sort_option_fuente() {
        let sort = "fuente".parse::<OpcionSort>();
        assert!(sort.is_ok());
    }

    #[test]
    fn test_sort_option_titulo() {
        let sort = "titulo".parse::<OpcionSort>();
        assert!(sort.is_ok());
    }

    #[test]
    fn test_sort_option_invalid() {
        let sort = "invalid".parse::<OpcionSort>();
        assert!(sort.is_err());
    }

    #[test]
    fn test_sort_sql_relevancia() {
        let sort = OpcionSort::Relevancia;
        assert!(sort.sql_clause().contains("puntaje_relevancia DESC"));
    }

    #[test]
    fn test_sort_sql_fecha() {
        let sort = OpcionSort::Fecha;
        assert!(sort.sql_clause().contains("detectado_en DESC"));
    }

    #[test]
    fn test_ansi_color_boundary_high() {
        let color = AnsiColor::para_puntaje(70.0);
        assert_eq!(color.code(), "\x1b[32m");
    }

    #[test]
    fn test_ansi_color_boundary_mid() {
        let color = AnsiColor::para_puntaje(50.0);
        assert_eq!(color.code(), "\x1b[33m");
    }

    #[test]
    fn test_ansi_color_boundary_low() {
        let color = AnsiColor::para_puntaje(49.9);
        assert_eq!(color.code(), "\x1b[0m");
    }
}
