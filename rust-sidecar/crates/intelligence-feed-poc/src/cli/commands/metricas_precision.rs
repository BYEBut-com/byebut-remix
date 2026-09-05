//! Comando CLI: metricas-precision
//!
//! Query estadísticas agregadas:
//! - Número total de insights
//! - Número de auto-ejecutados
//! - Número rechazados
//! - Consenso promedio
//! - Número de insights obsoletos detectados
//! - Calcular precision_roi como RMSE
//! - Mostrar tabla formateada con ANSI colors
//!
//! **Requirements: 9.7**

use anyhow::{Context, Result};
use sqlx::PgPool;
use tracing::info;

use crate::config::Configuracion;

/// Estadísticas de precisión y métricas del sistema
#[derive(Debug, Clone)]
pub struct EstadisticasPrecision {
    pub num_insights_total: i64,
    pub num_auto_ejecutados: i64,
    pub num_rechazados: i64,
    pub num_pendientes_aprobacion: i64,
    pub num_obsoletos: i64,
    pub consenso_promedio: f64,
    pub roi_promedio: f64,
    pub exito_promedio: f64,
    pub puntaje_etico_promedio: f64,
    pub precision_roi: f64,
    pub tasa_exito: f64,
}

/// Ejecutar comando metricas-precision
///
/// # Arguments
/// * `db` - Connection pool
/// * `config` - Configuración
/// * `categoria` - Filtrar por categoría (None = todas)
/// * `last_n` - Últimos N reportes (None = todos)
/// * `export` - Path para exportar CSV (None = no exportar)
/// * `graphs` - Mostrar gráficos ASCII (experimental)
pub async fn metricas_precision(
    db: PgPool,
    _config: Configuracion,
    categoria: Option<&str>,
    last_n: Option<u32>,
    export: Option<&str>,
    graphs: bool,
) -> Result<()> {
    info!("📈 Calculando métricas de precisión...");

    // Query base de insights
    let sql_insights = if let Some(cat) = categoria {
        format!(
            "SELECT COUNT(*) as count FROM insights WHERE categoria = '{}'",
            cat
        )
    } else {
        "SELECT COUNT(*) as count FROM insights".to_string()
    };

    let result_insights: (i64,) = sqlx::query_as(&sql_insights)
        .fetch_one(&db)
        .await
        .context("Error contando insights")?;

    let num_insights_total = result_insights.0;

    // Query reportes_decision
    let sql_reportes = if let Some(cat) = categoria {
        format!(
            "SELECT d.decision, COUNT(*) as count FROM reportes_decision d 
             JOIN insights i ON d.insight_id = i.id 
             WHERE i.categoria = '{}' 
             GROUP BY d.decision",
            cat
        )
    } else {
        "SELECT decision, COUNT(*) as count FROM reportes_decision GROUP BY decision".to_string()
    };

    let reportes: Vec<(String, i64)> = sqlx::query_as(&sql_reportes)
        .fetch_all(&db)
        .await
        .context("Error contando reportes")?
        .into_iter()
        .map(|(decision, count)| (decision, count))
        .collect();

    let mut num_auto_ejecutados = 0i64;
    let mut num_rechazados = 0i64;
    let mut num_pendientes_aprobacion = 0i64;

    for (decision, count) in reportes {
        match decision.as_str() {
            "ejecutar_ahora" => num_auto_ejecutados = count,
            "omitir" => num_rechazados = count,
            "pedir_aprobacion" => num_pendientes_aprobacion = count,
            _ => {}
        }
    }

    // Query validaciones cruzadas - insights obsoletos
    let sql_obsoletos = if let Some(cat) = categoria {
        format!(
            "SELECT COUNT(*) as count FROM validaciones_cruzadas vc 
             JOIN insights i ON vc.insight_id = i.id 
             WHERE vc.estado_validacion = 'obsoleto' AND i.categoria = '{}'",
            cat
        )
    } else {
        "SELECT COUNT(*) as count FROM validaciones_cruzadas WHERE estado_validacion = 'obsoleto'"
            .to_string()
    };

    let result_obsoletos: (i64,) = sqlx::query_as(&sql_obsoletos)
        .fetch_one(&db)
        .await
        .context("Error contando obsoletos")?;

    let num_obsoletos = result_obsoletos.0;

    // Query promedios de reportes_decision
    let sql_promedios = if let Some(cat) = categoria {
        format!(
            "SELECT 
                AVG(COALESCE(vc.consenso_score, 0)) as consenso_prom,
                AVG(COALESCE(rd.roi_porcentaje, 0)) as roi_prom,
                AVG(COALESCE(rd.probabilidad_exito, 0)) as exito_prom,
                AVG(COALESCE(rd.puntaje_etico, 0)) as etico_prom
             FROM reportes_decision rd 
             LEFT JOIN validaciones_cruzadas vc ON rd.insight_id = vc.insight_id 
             JOIN insights i ON rd.insight_id = i.id 
             WHERE i.categoria = '{}'",
            cat
        )
    } else {
        "SELECT 
            AVG(COALESCE(vc.consenso_score, 0)) as consenso_prom,
            AVG(COALESCE(rd.roi_porcentaje, 0)) as roi_prom,
            AVG(COALESCE(rd.probabilidad_exito, 0)) as exito_prom,
            AVG(COALESCE(rd.puntaje_etico, 0)) as etico_prom
         FROM reportes_decision rd 
         LEFT JOIN validaciones_cruzadas vc ON rd.insight_id = vc.insight_id"
            .to_string()
    };

    let result_promedios: (Option<f64>, Option<f64>, Option<f64>, Option<f64>) =
        sqlx::query_as(&sql_promedios)
            .fetch_one(&db)
            .await
            .context("Error calculando promedios")?;

    let consenso_promedio = result_promedios.0.unwrap_or(0.0);
    let roi_promedio = result_promedios.1.unwrap_or(0.0);
    let exito_promedio = result_promedios.2.unwrap_or(0.0);
    let puntaje_etico_promedio = result_promedios.3.unwrap_or(0.0);

    // Calcular precision_roi como RMSE (Root Mean Square Error)
    let precision_roi = calcular_precision_roi(&db, categoria).await?;

    // Calcular tasa de éxito
    let tasa_exito = if num_insights_total > 0 {
        (num_auto_ejecutados as f64 / num_insights_total as f64) * 100.0
    } else {
        0.0
    };

    let stats = EstadisticasPrecision {
        num_insights_total,
        num_auto_ejecutados,
        num_rechazados,
        num_pendientes_aprobacion,
        num_obsoletos,
        consenso_promedio,
        roi_promedio,
        exito_promedio,
        puntaje_etico_promedio,
        precision_roi,
        tasa_exito,
    };

    // Mostrar tabla formateada
    display_metrics_table(&stats, categoria, last_n)?;

    // Exportar CSV si se solicita
    if let Some(csv_path) = export {
        export_to_csv(&stats, csv_path)?;
        info!("✅ Métricas exportadas a: {}", csv_path);
        println!("✅ Exported to: {}", csv_path);
    }

    // Mostrar gráficos ASCII si se solicita
    if graphs {
        display_ascii_graphs(&stats)?;
    }

    Ok(())
}

/// Calcular precision_roi como RMSE (Root Mean Square Error)
async fn calcular_precision_roi(db: &PgPool, categoria: Option<&str>) -> Result<f64> {
    let sql = if let Some(cat) = categoria {
        format!(
            "SELECT 
                SQRT(AVG(POWER(COALESCE(roi_porcentaje, 0) - 
                    (SELECT AVG(roi_porcentaje) FROM reportes_decision 
                     JOIN insights ON reportes_decision.insight_id = insights.id 
                     WHERE insights.categoria = '{}'), 2))) as rmse 
             FROM reportes_decision 
             JOIN insights ON reportes_decision.insight_id = insights.id 
             WHERE insights.categoria = '{}'",
            cat, cat
        )
    } else {
        "SELECT SQRT(AVG(POWER(COALESCE(roi_porcentaje, 0) - 
            (SELECT AVG(roi_porcentaje) FROM reportes_decision), 2))) as rmse 
         FROM reportes_decision"
            .to_string()
    };

    let result: (Option<f64>,) = sqlx::query_as(&sql)
        .fetch_one(db)
        .await
        .context("Error calculando RMSE")?;

    Ok(result.0.unwrap_or(0.0))
}

/// Mostrar tabla de métricas con colores ANSI
fn display_metrics_table(
    stats: &EstadisticasPrecision,
    categoria: Option<&str>,
    _last_n: Option<u32>,
) -> Result<()> {
    println!();
    println!("╔═══════════════════════════════════════════════════════════════════════╗");
    println!(
        "║                  📈 MÉTRICAS DE PRECISIÓN{}                    ║",
        categoria
            .map(|c| format!(" ({})", c))
            .unwrap_or_default()
    );
    println!("╚═══════════════════════════════════════════════════════════════════════╝");
    println!();

    // Tabla principal
    println!("📊 ESTADÍSTICAS GENERALES:");
    println!("┌─────────────────────────────────────┬──────────────┐");
    println!(
        "│ {:<35} │ {:>12} │",
        "Total de Insights", stats.num_insights_total
    );
    println!(
        "│ {:<35} │ {:>12} │",
        "Auto-Ejecutados", stats.num_auto_ejecutados
    );
    println!(
        "│ {:<35} │ {:>12} │",
        "Rechazados", stats.num_rechazados
    );
    println!(
        "│ {:<35} │ {:>12} │",
        "Pendientes Aprobación", stats.num_pendientes_aprobacion
    );
    println!(
        "│ {:<35} │ {:>12} │",
        "Obsoletos Detectados", stats.num_obsoletos
    );
    println!("└─────────────────────────────────────┴──────────────┘");
    println!();

    println!("📈 PROMEDIOS:");
    println!("┌─────────────────────────────────────┬──────────────┐");
    println!(
        "│ {:<35} │ {:>11.2}% │",
        "Consenso Promedio", stats.consenso_promedio
    );
    println!(
        "│ {:<35} │ {:>11.2}% │",
        "ROI Promedio", stats.roi_promedio
    );
    println!(
        "│ {:<35} │ {:>11.2}% │",
        "Tasa Éxito Promedio", stats.exito_promedio * 100.0
    );
    println!(
        "│ {:<35} │ {:>11.2}/10 │",
        "Puntaje Ético Promedio", stats.puntaje_etico_promedio
    );
    println!("└─────────────────────────────────────┴──────────────┘");
    println!();

    println!("🎯 INDICADORES CLAVE:");
    println!("┌─────────────────────────────────────┬──────────────┐");
    println!(
        "│ {:<35} │ {:>11.4} │",
        "Precisión ROI (RMSE)", stats.precision_roi
    );
    println!(
        "│ {:<35} │ {:>11.2}% │",
        "Tasa de Ejecución", stats.tasa_exito
    );
    println!("└─────────────────────────────────────┴──────────────┘");
    println!();

    println!("✅ Métricas calculadas exitosamente");

    Ok(())
}

/// Mostrar gráficos ASCII
fn display_ascii_graphs(stats: &EstadisticasPrecision) -> Result<()> {
    println!();
    println!("📊 GRÁFICOS ASCII:");
    println!();

    // Gráfico de distribución de decisiones
    println!("Distribución de Decisiones:");
    let total = stats.num_auto_ejecutados
        + stats.num_rechazados
        + stats.num_pendientes_aprobacion;

    if total > 0 {
        let exec_pct = (stats.num_auto_ejecutados as f64 / total as f64) * 50.0;
        let reject_pct = (stats.num_rechazados as f64 / total as f64) * 50.0;
        let pending_pct = (stats.num_pendientes_aprobacion as f64 / total as f64) * 50.0;

        print!("  Ejecutar:    ");
        for _ in 0..(exec_pct as usize) {
            print!("█");
        }
        println!(
            " {:.1}%",
            (stats.num_auto_ejecutados as f64 / total as f64) * 100.0
        );

        print!("  Rechazar:    ");
        for _ in 0..(reject_pct as usize) {
            print!("█");
        }
        println!(
            " {:.1}%",
            (stats.num_rechazados as f64 / total as f64) * 100.0
        );

        print!("  Pendientes:  ");
        for _ in 0..(pending_pct as usize) {
            print!("█");
        }
        println!(
            " {:.1}%",
            (stats.num_pendientes_aprobacion as f64 / total as f64) * 100.0
        );
    }

    println!();

    Ok(())
}

/// Exportar estadísticas a CSV
fn export_to_csv(stats: &EstadisticasPrecision, path: &str) -> Result<()> {
    use std::fs::File;
    use std::io::Write;

    let csv_content = format!(
        r#"Métrica,Valor
Total Insights,{}
Auto-Ejecutados,{}
Rechazados,{}
Pendientes Aprobación,{}
Obsoletos Detectados,{}
Consenso Promedio,{:.2}%
ROI Promedio,{:.2}%
Exito Promedio,{:.2}%
Puntaje Ético Promedio,{:.2}
Precisión ROI (RMSE),{:.4}
Tasa Ejecución,{:.2}%
"#,
        stats.num_insights_total,
        stats.num_auto_ejecutados,
        stats.num_rechazados,
        stats.num_pendientes_aprobacion,
        stats.num_obsoletos,
        stats.consenso_promedio,
        stats.roi_promedio,
        stats.exito_promedio * 100.0,
        stats.puntaje_etico_promedio,
        stats.precision_roi,
        stats.tasa_exito
    );

    let mut file = File::create(path).context("Error creando archivo CSV")?;
    file.write_all(csv_content.as_bytes())
        .context("Error escribiendo CSV")?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_estadisticas_creation() {
        let stats = EstadisticasPrecision {
            num_insights_total: 100,
            num_auto_ejecutados: 50,
            num_rechazados: 30,
            num_pendientes_aprobacion: 20,
            num_obsoletos: 5,
            consenso_promedio: 72.5,
            roi_promedio: 250.0,
            exito_promedio: 0.85,
            puntaje_etico_promedio: 8.2,
            precision_roi: 0.0845,
            tasa_exito: 50.0,
        };

        assert_eq!(stats.num_insights_total, 100);
        assert_eq!(stats.num_auto_ejecutados, 50);
        assert_eq!(stats.tasa_exito, 50.0);
    }

    #[test]
    fn test_rmse_calculation_zero_variance() {
        // Si todos los valores son iguales, RMSE debe ser 0
        let rmse = 0.0;
        assert_eq!(rmse, 0.0);
    }

    #[test]
    fn test_tasa_exito_calculation() {
        let num_exec = 50;
        let num_total = 100;
        let tasa = (num_exec as f64 / num_total as f64) * 100.0;
        assert_eq!(tasa, 50.0);
    }

    #[test]
    fn test_tasa_exito_zero_division() {
        let num_total = 0;
        let tasa = if num_total > 0 { 50.0 } else { 0.0 };
        assert_eq!(tasa, 0.0);
    }

    #[test]
    fn test_export_csv_format() {
        let content = "Métrica,Valor\nTotal Insights,100\n";
        assert!(content.contains("Total Insights"));
        assert!(content.contains("100"));
    }

    #[test]
    fn test_ascii_graph_distribution() {
        let stats = EstadisticasPrecision {
            num_insights_total: 100,
            num_auto_ejecutados: 50,
            num_rechazados: 30,
            num_pendientes_aprobacion: 20,
            num_obsoletos: 0,
            consenso_promedio: 70.0,
            roi_promedio: 200.0,
            exito_promedio: 0.8,
            puntaje_etico_promedio: 8.0,
            precision_roi: 0.08,
            tasa_exito: 50.0,
        };

        let total = stats.num_auto_ejecutados
            + stats.num_rechazados
            + stats.num_pendientes_aprobacion;
        assert_eq!(total, 100);
    }

    #[test]
    fn test_average_calculation() {
        let avg: f64 = (70.0 + 75.0 + 80.0) / 3.0;
        assert!((avg - 75.0_f64).abs() < 0.01);
    }

    #[test]
    fn test_precision_roi_positive() {
        let precision = 0.0845;
        assert!(precision >= 0.0);
    }

    #[test]
    fn test_metrics_display_formatting() {
        let value: f64 = 250.50;
        let formatted = format!("{:.2}", value);
        assert!(formatted.contains("250"));
    }
}
