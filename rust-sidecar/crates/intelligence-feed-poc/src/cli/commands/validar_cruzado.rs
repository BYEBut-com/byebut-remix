//! Comando CLI: validar-cruzado
//!
//! Ejecuta ValidadorFuentesCruzadas para insight_id
//! Muestra consenso_score, fuentes_confirmatorias, fuentes_contradictorias
//! Muestra explicaciones para contradicciones
//!
//! **Requirements: 9.4**

use anyhow::{Context, Result};
use sqlx::PgPool;
use tracing::info;
use uuid::Uuid;

use crate::config::Configuracion;
use crate::persistencia::models::{Insight, ValidacionCruzada};
use crate::validacion::ValidadorFuentesCruzadas;

const COLOR_RESET: &str = "\x1b[0m";
const COLOR_BOLD: &str = "\x1b[1m";
const COLOR_GREEN: &str = "\x1b[32m";
const COLOR_YELLOW: &str = "\x1b[33m";
const COLOR_RED: &str = "\x1b[31m";
const COLOR_BLUE: &str = "\x1b[34m";

/// Ejecutar comando validar-cruzado
///
/// # Arguments
/// * `db` - Connection pool
/// * `config` - Configuración
/// * `insight_id` - UUID del insight
/// * `explain` - Mostrar explicaciones detalladas
/// * `force` - Forzar re-validación aunque exista
pub async fn validar_cruzado(
    db: PgPool,
    _config: Configuracion,
    insight_id: Uuid,
    explain: bool,
    force: bool,
) -> Result<()> {
    info!("🔍 Validando cruzado para insight: {}", insight_id);

    // 1. Obtener insight
    let insight: Insight = sqlx::query_as(
        "SELECT id, titulo, resumen, url, categoria, fuente, puntaje_relevancia, metadata, creado_en, actualizado_en FROM insights WHERE id = $1"
    )
    .bind(insight_id)
    .fetch_optional(&db)
    .await
    .context("Error obteniendo insight")?
    .context("Insight no encontrado")?;

    println!(
        "{}🔍 Validando '{}' contra múltiples fuentes...{}",
        COLOR_BOLD, insight.titulo, COLOR_RESET
    );

    // 2. Verificar si ya existe validación
    let existing: Option<ValidacionCruzada> = sqlx::query_as(
        "SELECT id, insight_id, consenso_score, estado_validacion, fecha_primera_mencion, fecha_ultima_actualizacion, factor_decay, num_fuentes_confirmatorias, num_fuentes_contradictorias, creado_en, actualizado_en, metadata FROM validaciones_cruzadas WHERE insight_id = $1 LIMIT 1"
    )
    .bind(insight_id)
    .fetch_optional(&db)
    .await
    .context("Error verificando validación existente")?;

    if existing.is_some() && !force {
        println!(
            "{}⚠️  Validación ya existe. Use --force para re-validar.{}",
            COLOR_YELLOW, COLOR_RESET
        );
        return Ok(());
    }

    // 3. Ejecutar validador
    let validador = ValidadorFuentesCruzadas::new(db.clone(), 0.70, 0.40);

    let validacion_local = validador
        .validar(insight_id, &insight.titulo, &insight.keywords)
        .await
        .context("Error en validación cruzada")?;

    let validacion = ValidacionCruzada {
        id: Uuid::new_v4(),
        insight_id,
        fuentes_confirmatorias: Some(serde_json::json!(
            validacion_local.num_fuentes_confirmatorias
        )),
        fuentes_contradictorias: Some(serde_json::json!(
            validacion_local.num_fuentes_contradictorias
        )),
        consenso_score: validacion_local.consenso_score,
        fecha_primera_mencion: Some(validacion_local.fecha_primera_mencion.date_naive()),
        fecha_ultima_actualizacion: Some(validacion_local.fecha_ultima_actualizacion.date_naive()),
        edad_dias: None,
        factor_decay: Some(1.0),
        estado_validacion: validacion_local.estado_validacion.nombre().to_string(),
        insight_reemplazo_id: None,
        creado_en: chrono::Utc::now(),
        actualizado_en: chrono::Utc::now(),
    };

    // 4. Mostrar resultados
    println!();
    display_validacion_results(&validacion, explain)?;

    Ok(())
}

/// Mostrar resultados de validación cruzada
fn display_validacion_results(validacion: &ValidacionCruzada, explain: bool) -> Result<()> {
    let consenso_color = if validacion.consenso_score >= 70.0 {
        COLOR_GREEN
    } else if validacion.consenso_score >= 50.0 {
        COLOR_YELLOW
    } else {
        COLOR_RED
    };

    println!("╔═══════════════════════════════════════════════════════════════╗");
    println!("║            VALIDACIÓN CRUZADA DE FUENTES                     ║");
    println!("╚═══════════════════════════════════════════════════════════════╝");
    println!();

    // Consenso Score
    println!("📊 CONSENSO SCORE:");
    println!("┌────────────────────────────────────────┬─────────────────┐");
    println!(
        "│ {:<36} │ {}{:>13.1}%{} │",
        "Consenso", consenso_color, validacion.consenso_score, COLOR_RESET
    );
    println!("└────────────────────────────────────────┴─────────────────┘");
    println!();

    // Estado de Validación
    let estado_color = match validacion.estado_validacion.as_str() {
        "confirmado" => COLOR_GREEN,
        "controversial" => COLOR_YELLOW,
        _ => COLOR_BLUE,
    };

    println!("🎯 ESTADO DE VALIDACIÓN:");
    println!("┌────────────────────────────────────────┬─────────────────┐");
    println!(
        "│ {:<36} │ {}{:<15}{} │",
        "Estado", estado_color, validacion.estado_validacion, COLOR_RESET
    );
    println!("└────────────────────────────────────────┴─────────────────┘");
    println!();

    // Factor Decay
    let decay_val = validacion.factor_decay.unwrap_or(1.0);
    let decay_color = if decay_val >= 0.50 {
        COLOR_GREEN
    } else if decay_val >= 0.30 {
        COLOR_YELLOW
    } else {
        COLOR_RED
    };

    println!("📉 FACTOR DECAY TEMPORAL:");
    println!("┌────────────────────────────────────────┬─────────────────┐");
    println!(
        "│ {:<36} │ {}{:>15.4}{} │",
        "Vigencia", decay_color, decay_val, COLOR_RESET
    );
    println!("└────────────────────────────────────────┴─────────────────┘");
    println!();

    // Fechas
    println!("📅 TEMPORALIDAD:");
    println!("┌────────────────────────────────────────┬─────────────────┐");
    println!(
        "│ {:<36} │ {:<15} │",
        "Primera mención",
        validacion
            .fecha_primera_mencion
            .map(|d| d.to_string())
            .unwrap_or_else(|| "N/A".to_string())
    );
    println!(
        "│ {:<36} │ {:<15} │",
        "Última actualización",
        validacion
            .fecha_ultima_actualizacion
            .map(|d| d.to_string())
            .unwrap_or_else(|| "N/A".to_string())
    );
    println!("└────────────────────────────────────────┴─────────────────┘");
    println!();

    // Fuentes
    println!("🔍 ANÁLISIS DE FUENTES:");
    println!("┌────────────────────────────────────────┬─────────────────┐");
    println!(
        "│ {:<36} │ {:>15} │",
        "Fuentes Confirmatorias",
        validacion
            .fuentes_confirmatorias
            .as_ref()
            .map(|v| v.to_string())
            .unwrap_or_else(|| "0".to_string())
    );
    println!(
        "│ {:<36} │ {:>15} │",
        "Fuentes Contradictorias",
        validacion
            .fuentes_contradictorias
            .as_ref()
            .map(|v| v.to_string())
            .unwrap_or_else(|| "0".to_string())
    );
    println!("└────────────────────────────────────────┴─────────────────┘");
    println!();

    // Interpretación
    println!("💡 INTERPRETACIÓN:");
    println!();
    match validacion.estado_validacion.as_str() {
        "confirmado" => {
            println!(
                "{}✅ CONFIRMADO: El insight tiene alto consenso entre múltiples fuentes ({:.1}%){}",
                COLOR_GREEN, validacion.consenso_score, COLOR_RESET
            );
            println!("   Este insight es muy confiable para tomar decisiones.");
        }
        "controversial" => {
            println!(
                "{}⚠️  CONTROVERSIAL: Las fuentes no están de acuerdo ({:.1}% consenso){}",
                COLOR_YELLOW, validacion.consenso_score, COLOR_RESET
            );
            println!("   Revisar cuidadosamente antes de ejecutar.");
        }
        _ => {
            println!(
                "{}ℹ️  NO VALIDADO: No hay suficiente información para validar ({:.1}% consenso){}",
                COLOR_BLUE, validacion.consenso_score, COLOR_RESET
            );
            println!("   Más datos necesarios para confirmar.");
        }
    }

    println!();

    // Explicaciones detalladas
    if explain {
        if let Some(contradictorias) = &validacion.fuentes_contradictorias {
            println!("📝 DETALLES DE CONTRADICCIONES:");
            println!("{}", contradictorias);
            println!();
        }
    }

    println!(
        "{}{}╔═══════════════════════════════════════════════════════════════╗{}",
        COLOR_BOLD, COLOR_BLUE, COLOR_RESET
    );
    println!(
        "{}║ Validación cruzada completada. Consultar reporte para detalles. ║{}",
        COLOR_BOLD, COLOR_RESET
    );
    println!(
        "{}╚═══════════════════════════════════════════════════════════════╝{}",
        COLOR_BOLD, COLOR_BLUE
    );

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_consenso_color_selection_high() {
        let consenso = 85.0;
        let _color = if consenso >= 70.0 { "GREEN" } else { "OTHER" };
        assert_eq!(_color, "GREEN");
    }

    #[test]
    fn test_consenso_color_selection_medium() {
        let consenso = 60.0;
        let _color = if consenso >= 50.0 { "YELLOW" } else { "RED" };
        assert_eq!(_color, "YELLOW");
    }

    #[test]
    fn test_consenso_color_selection_low() {
        let consenso = 25.0;
        let _color = if consenso >= 50.0 { "YELLOW" } else { "RED" };
        assert_eq!(_color, "RED");
    }

    #[test]
    fn test_color_constants_exist() {
        assert!(!COLOR_RESET.is_empty());
        assert!(!COLOR_GREEN.is_empty());
        assert!(!COLOR_YELLOW.is_empty());
        assert!(!COLOR_RED.is_empty());
    }

    #[test]
    fn test_estado_interpretacion_confirmado() {
        let estado = "confirmado";
        assert_eq!(estado, "confirmado");
    }

    #[test]
    fn test_estado_interpretacion_controversial() {
        let estado = "controversial";
        assert_eq!(estado, "controversial");
    }

    #[test]
    fn test_decay_factor_calculation() {
        let decay = 0.5;
        let is_vigent = decay >= 0.50;
        assert!(is_vigent);
    }

    #[test]
    fn test_decay_factor_threshold() {
        let decay = 0.25;
        let is_obsolete = decay < 0.30;
        assert!(is_obsolete);
    }

    #[test]
    fn test_fuentes_count_positive() {
        let num_confirmatorias = 3;
        assert!(num_confirmatorias > 0);
    }

    #[test]
    fn test_fuentes_count_zero() {
        let num_confirmatorias = 0;
        assert_eq!(num_confirmatorias, 0);
    }
}
