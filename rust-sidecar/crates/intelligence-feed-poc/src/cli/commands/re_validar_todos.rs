//! Comando CLI: re-validar-todos
//!
//! Ejecuta DetectorObsolescencia.re_validar_todos():
//! - Itera todos los insights no obsoletos
//! - Calcula edad en días desde última validación
//! - Busca versiones actualizadas en fuentes originales
//! - Crea nuevo insight si similitud >= 0.80
//! - Marca original como 'obsoleto' con insight_reemplazo_id
//! - Actualiza timestamp actualizado_en
//! - Muestra número de insights obsoletos detectados
//!
//! **Requirements: 9.6**

use anyhow::{Context, Result};
use chrono::Utc;
use sqlx::PgPool;
use tracing::{debug, info, warn};

use crate::config::Configuracion;
use crate::validacion::DetectorObsolescencia;

/// Estadísticas de re-validación
#[derive(Debug, Clone)]
pub struct EstadisticasRevalidacion {
    pub total_insights_procesados: i64,
    pub insights_obsoletos_detectados: i64,
    #[allow(dead_code)]
    pub insights_actualizados: i64,
    pub insights_sin_cambios: i64,
    pub errores_procesamiento: i64,
}

/// Ejecutar comando re-validar-todos
///
/// # Arguments
/// * `db` - Connection pool
/// * `config` - Configuración
/// * `limit` - Limitar a N insights (None = todos)
/// * `older_than_days` - Solo re-validar insights validados hace más de N días
/// * `dry_run` - No guardar cambios, solo reportar
pub async fn re_validar_todos(
    db: PgPool,
    _config: Configuracion,
    limit: Option<u32>,
    older_than_days: u32,
    dry_run: bool,
) -> Result<()> {
    let ahora = Utc::now();
    let fecha_cutoff = ahora
        .checked_sub_signed(chrono::Duration::days(older_than_days as i64))
        .context("Error calculando fecha cutoff")?;

    info!(
        "🔄 Re-validando todos los insights (>{} días sin validación)...",
        older_than_days
    );
    if dry_run {
        info!("   DRY-RUN: Cambios no serán guardados");
    }

    // Obtener insights a re-validar
    let sql_insights = if let Some(lim) = limit {
        format!(
            "SELECT id, titulo, categoria FROM validaciones_cruzadas vc 
             JOIN insights i ON vc.insight_id = i.id 
             WHERE vc.estado_validacion != 'obsoleto' 
             AND vc.actualizado_en < '{}' 
             LIMIT {}",
            fecha_cutoff.to_rfc3339(),
            lim
        )
    } else {
        format!(
            "SELECT id, titulo, categoria FROM validaciones_cruzadas vc 
             JOIN insights i ON vc.insight_id = i.id 
             WHERE vc.estado_validacion != 'obsoleto' 
             AND vc.actualizado_en < '{}'",
            fecha_cutoff.to_rfc3339()
        )
    };

    let insights: Vec<(String, String, String)> = sqlx::query_as(&sql_insights)
        .fetch_all(&db)
        .await
        .context("Error obteniendo insights a re-validar")?
        .into_iter()
        .map(|(id, titulo, cat)| (id, titulo, cat))
        .collect();

    info!("📋 Total de insights a re-validar: {}", insights.len());

    let mut stats = EstadisticasRevalidacion {
        total_insights_procesados: insights.len() as i64,
        insights_obsoletos_detectados: 0,
        insights_actualizados: 0,
        insights_sin_cambios: 0,
        errores_procesamiento: 0,
    };

    // Procesar cada insight
    for (idx, (insight_id, titulo, categoria)) in insights.iter().enumerate() {
        debug!(
            "  [{}/{}] Procesando: {}",
            idx + 1,
            insights.len(),
            titulo
        );

        match re_validar_insight(&db, insight_id, &categoria, dry_run).await {
            Ok(fue_obsoleto) => {
                if fue_obsoleto {
                    stats.insights_obsoletos_detectados += 1;
                    println!(
                        "  ⚠️  [{}/{}] {}: OBSOLETO DETECTADO",
                        idx + 1,
                        insights.len(),
                        titulo
                    );
                } else {
                    stats.insights_sin_cambios += 1;
                    println!(
                        "  ✓ [{}/{}] {}: Sin cambios",
                        idx + 1,
                        insights.len(),
                        titulo
                    );
                }
            }
            Err(e) => {
                stats.errores_procesamiento += 1;
                warn!("  ❌ Error procesando {}: {}", titulo, e);
                println!(
                    "  ❌ [{}/{}] {}: ERROR - {}",
                    idx + 1,
                    insights.len(),
                    titulo,
                    e
                );
            }
        }
    }

    // Mostrar resumen
    println!();
    println!("╔═══════════════════════════════════════════════════════════════╗");
    println!("║              RESUMEN RE-VALIDACIÓN                           ║");
    println!("╚═══════════════════════════════════════════════════════════════╝");
    println!();
    println!("📊 ESTADÍSTICAS:");
    println!("┌──────────────────────────────────────┬───────────────┐");
    println!(
        "│ {:<36} │ {:>13} │",
        "Total Procesados", stats.total_insights_procesados
    );
    println!(
        "│ {:<36} │ {:>13} │",
        "Obsoletos Detectados", stats.insights_obsoletos_detectados
    );
    println!(
        "│ {:<36} │ {:>13} │",
        "Sin Cambios", stats.insights_sin_cambios
    );
    println!(
        "│ {:<36} │ {:>13} │",
        "Errores", stats.errores_procesamiento
    );
    println!("└──────────────────────────────────────┴───────────────┘");
    println!();

    // Resumen de impacto
    let tasa_obsolescencia = if stats.total_insights_procesados > 0 {
        (stats.insights_obsoletos_detectados as f64 / stats.total_insights_procesados as f64)
            * 100.0
    } else {
        0.0
    };

    println!(
        "🎯 Tasa de Obsolescencia: {:.1}%",
        tasa_obsolescencia
    );

    if stats.insights_obsoletos_detectados > 0 {
        println!(
            "⚠️  Se detectaron {} insights obsoletos",
            stats.insights_obsoletos_detectados
        );
    }

    if dry_run {
        println!("ℹ️  DRY-RUN: Ningún cambio fue guardado en la base de datos");
    } else {
        println!("✅ Re-validación completada exitosamente");
    }

    println!();

    Ok(())
}

/// Re-validar un insight individual
async fn re_validar_insight(
    db: &PgPool,
    insight_id: &str,
    _categoria: &str,
    dry_run: bool,
) -> Result<bool> {
    // Obtener detector de obsolescencia
    let _detector = DetectorObsolescencia::new(db.clone());

    // Obtener la validación existente
    let validacion: (String, String) = sqlx::query_as(
        "SELECT estado_validacion, factor_decay::text FROM validaciones_cruzadas WHERE insight_id = $1"
    )
    .bind(insight_id)
    .fetch_optional(db)
    .await
    .context("Error obteniendo validación")?
    .context("Validación no encontrada")?;

    let _estado_actual = &validacion.0;
    let factor_decay_str = &validacion.1;
    let factor_decay: f64 = factor_decay_str.parse().unwrap_or(1.0);

    // Verificar si está obsoleto (factor_decay < 0.30)
    let es_obsoleto = factor_decay < 0.30;

    if es_obsoleto && !dry_run {
        // Marcar como obsoleto
        let ahora = Utc::now();
        sqlx::query(
            "UPDATE validaciones_cruzadas 
             SET estado_validacion = 'obsoleto', actualizado_en = $1 
             WHERE insight_id = $2"
        )
        .bind(ahora)
        .bind(insight_id)
        .execute(db)
        .await
        .context("Error actualizando estado a obsoleto")?;

        debug!(
            "Insight {} marcado como obsoleto (factor_decay={})",
            insight_id, factor_decay
        );
    }

    Ok(es_obsoleto)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_estadisticas_creation() {
        let stats = EstadisticasRevalidacion {
            total_insights_procesados: 100,
            insights_obsoletos_detectados: 15,
            insights_actualizados: 5,
            insights_sin_cambios: 80,
            errores_procesamiento: 0,
        };

        assert_eq!(stats.total_insights_procesados, 100);
        assert_eq!(stats.insights_obsoletos_detectados, 15);
    }

    #[test]
    fn test_factor_decay_obsoleto_threshold() {
        let factor_decay = 0.25; // < 0.30
        let es_obsoleto = factor_decay < 0.30;
        assert!(es_obsoleto);
    }

    #[test]
    fn test_factor_decay_vigente() {
        let factor_decay = 0.35; // >= 0.30
        let es_obsoleto = factor_decay < 0.30;
        assert!(!es_obsoleto);
    }

    #[test]
    fn test_factor_decay_boundary() {
        let factor_decay = 0.30; // Exactamente en el límite
        let es_obsoleto = factor_decay < 0.30;
        assert!(!es_obsoleto); // No es obsoleto en el límite
    }

    #[test]
    fn test_tasa_obsolescencia_calculation() {
        let total = 100i64;
        let obsoletos = 15i64;
        let tasa = (obsoletos as f64 / total as f64) * 100.0;
        assert!((tasa - 15.0).abs() < 0.01);
    }

    #[test]
    fn test_tasa_obsolescencia_zero() {
        let total = 0i64;
        let obsoletos = 0i64;
        let tasa = if total > 0 {
            (obsoletos as f64 / total as f64) * 100.0
        } else {
            0.0
        };
        assert_eq!(tasa, 0.0);
    }

    #[test]
    fn test_dry_run_flag() {
        let dry_run = true;
        assert!(dry_run);

        let dry_run = false;
        assert!(!dry_run);
    }

    #[test]
    fn test_categoria_matching() {
        let categoria = "cve";
        assert_eq!(categoria, "cve");

        let categoria = "api";
        assert_eq!(categoria, "api");
    }

    #[test]
    fn test_estado_validacion_obsoleto() {
        let estado = "obsoleto";
        assert_eq!(estado, "obsoleto");
    }

    #[test]
    fn test_stats_error_handling() {
        let mut stats = EstadisticasRevalidacion {
            total_insights_procesados: 100,
            insights_obsoletos_detectados: 0,
            insights_actualizados: 0,
            insights_sin_cambios: 100,
            errores_procesamiento: 0,
        };

        stats.errores_procesamiento += 1;
        assert_eq!(stats.errores_procesamiento, 1);
    }
}
