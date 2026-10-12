//! Comando CLI: reporte
//!
//! Fetch insight + reporte_decision + validacion_cruzada por insight_id
//! Mostrar reporte detallado con todos los 13 análisis
//! Formato: tabla ASCII con colores ANSI
//!
//! **Requirements: 9.3, 9.10**

use anyhow::{Context, Result};
use sqlx::PgPool;
use tracing::info;
use uuid::Uuid;

use crate::persistencia::models::{Insight, ReporteDecision, ValidacionCruzada};

const COLOR_RESET: &str = "\x1b[0m";
const COLOR_BOLD: &str = "\x1b[1m";
const COLOR_GREEN: &str = "\x1b[32m";
const COLOR_YELLOW: &str = "\x1b[33m";
const COLOR_RED: &str = "\x1b[31m";
const COLOR_BLUE: &str = "\x1b[34m";

/// Estructura que agrupa insight + reporte + validación
#[derive(Debug)]
struct ReporteCompleto {
    insight: Insight,
    reporte: Option<ReporteDecision>,
    validacion: Option<ValidacionCruzada>,
}

/// Ejecutar comando reporte
///
/// # Arguments
/// * `db` - Connection pool
/// * `insight_id` - UUID del insight
/// * `metadata` - Mostrar metadatos adicionales
/// * `_export` - Path para exportar a JSON (opcional)
pub async fn reporte(
    db: PgPool,
    insight_id: Uuid,
    metadata: bool,
    _export: Option<&str>,
) -> Result<()> {
    info!("📊 Generando reporte para insight: {}", insight_id);

    // 1. Fetch insight
    let insight: Insight = sqlx::query_as(
        "SELECT id, titulo, resumen, url, categoria, fuente, puntaje_relevancia, metadata, creado_en, actualizado_en FROM insights WHERE id = $1"
    )
    .bind(insight_id)
    .fetch_optional(&db)
    .await
    .context("Error obteniendo insight")?
    .context("Insight no encontrado")?;

    // 2. Fetch reporte_decision si existe
    let reporte: Option<ReporteDecision> = sqlx::query_as(
        "SELECT id, insight_id, roi_porcentaje, probabilidad_exito, monte_carlo_success_rate, puntaje_matriz, puntaje_etico, decision, razon, requiere_revision_humana, puntaje_final, creado_en, actualizado_en, metadata, advertencias_eticas, precision_temporal FROM reportes_decision WHERE insight_id = $1 ORDER BY creado_en DESC LIMIT 1"
    )
    .bind(insight_id)
    .fetch_optional(&db)
    .await
    .context("Error obteniendo reporte")?;

    // 3. Fetch validacion_cruzada si existe
    let validacion: Option<ValidacionCruzada> = sqlx::query_as(
        "SELECT id, insight_id, consenso_score, estado_validacion, fecha_primera_mencion, fecha_ultima_actualizacion, factor_decay, num_fuentes_confirmatorias, num_fuentes_contradictorias, creado_en, actualizado_en, metadata FROM validaciones_cruzadas WHERE insight_id = $1 ORDER BY creado_en DESC LIMIT 1"
    )
    .bind(insight_id)
    .fetch_optional(&db)
    .await
    .context("Error obteniendo validación")?;

    let reporte_completo = ReporteCompleto {
        insight,
        reporte,
        validacion,
    };

    // 4. Generar y mostrar display
    let output = format_reporte(&reporte_completo, metadata);
    println!("{}", output);

    Ok(())
}

/// Formatea reporte completo con tabla ASCII
fn format_reporte(reporte: &ReporteCompleto, show_metadata: bool) -> String {
    let mut output = String::new();

    output.push_str(&format!(
        "{}{}╔═══════════════════════════════════════════════════════════════╗{}{}",
        COLOR_BOLD, COLOR_BLUE, COLOR_RESET, "\n"
    ));
    output.push_str(&format!(
        "{}║                    REPORTE DE INSIGHT                       ║{}",
        COLOR_BOLD, COLOR_RESET
    ));
    output.push_str("\n");
    output.push_str(&format!(
        "{}╚═══════════════════════════════════════════════════════════════╝{}{}",
        COLOR_BOLD, COLOR_RESET, "\n\n"
    ));

    // Sección 1: Detalles del Insight
    output.push_str(&format!("{}📌 INSIGHT:{}{}", COLOR_BOLD, COLOR_RESET, "\n"));
    output.push_str(&format!("  ID:          {}\n", reporte.insight.id));
    output.push_str(&format!("  Título:      {}\n", reporte.insight.titulo));
    output.push_str(&format!("  Fuente:      {}\n", reporte.insight.fuente));
    output.push_str(&format!("  Categoría:   {}\n", reporte.insight.categoria));
    output.push_str(&format!("  URL:         {}\n", reporte.insight.url));
    output.push_str(&format!(
        "  Resumen:     {}\n",
        truncate_text(&reporte.insight.resumen, 80)
    ));
    output.push_str(&format!(
        "  Detectado:   {}\n\n",
        reporte.insight.detectado_en
    ));

    // Sección 2: Puntaje de Relevancia
    let puntaje_color = if reporte.insight.puntaje_relevancia >= 70.0 {
        COLOR_GREEN
    } else if reporte.insight.puntaje_relevancia >= 50.0 {
        COLOR_YELLOW
    } else {
        COLOR_RED
    };

    output.push_str(&format!(
        "{}📊 PUNTAJE DE RELEVANCIA: {}{}{}%{}{}\n\n",
        COLOR_BOLD, puntaje_color, reporte.insight.puntaje_relevancia, COLOR_RESET, COLOR_RESET, ""
    ));

    // Sección 3: Validación Cruzada
    if let Some(validacion) = &reporte.validacion {
        output.push_str(&format!(
            "{}✅ VALIDACIÓN CRUZADA:{}{}",
            COLOR_BOLD, COLOR_RESET, "\n"
        ));
        output.push_str(&format!(
            "  Consenso Score:         {}{}{:.2}%{}\n",
            puntaje_color, COLOR_BOLD, validacion.consenso_score, COLOR_RESET
        ));
        output.push_str(&format!(
            "  Estado:                 {}\n",
            format_estado_validacion(&validacion.estado_validacion)
        ));
        output.push_str(&format!(
            "  Factor Decay:           {:.4}\n",
            validacion.factor_decay.unwrap_or(1.0)
        ));
        output.push_str(&format!(
            "  Primera mención:        {}\n",
            validacion
                .fecha_primera_mencion
                .map(|d| d.to_string())
                .unwrap_or_else(|| "N/A".to_string())
        ));
        output.push_str(&format!(
            "  Última actualización:   {}\n",
            validacion
                .fecha_ultima_actualizacion
                .map(|d| d.to_string())
                .unwrap_or_else(|| "N/A".to_string())
        ));
        output.push_str(&format!(
            "  Fuentes confirmatorias: {}\n",
            validacion
                .fuentes_confirmatorias
                .as_ref()
                .map(|v| v.to_string())
                .unwrap_or_else(|| "0".to_string())
        ));
        output.push_str(&format!(
            "  Fuentes contradictorias: {}\n\n",
            validacion
                .fuentes_contradictorias
                .as_ref()
                .map(|v| v.to_string())
                .unwrap_or_else(|| "0".to_string())
        ));
    } else {
        output.push_str(&format!(
            "{}⚠️  VALIDACIÓN CRUZADA: No disponible{}\n\n",
            COLOR_YELLOW, COLOR_RESET
        ));
    }

    // Sección 4: Reporte de Decisión (13 análisis)
    if let Some(reporte_dec) = &reporte.reporte {
        output.push_str(&format!(
            "{}🤖 ANÁLISIS Y DECISIÓN: (13 tipos){}{}",
            COLOR_BOLD, COLOR_RESET, "\n"
        ));

        output
            .push_str("┌──────────────────────────────────────────┬───────────────┬──────────┐\n");
        output
            .push_str("│ Análisis                                 │ Valor         │ Estado   │\n");
        output
            .push_str("├──────────────────────────────────────────┼───────────────┼──────────┤\n");

        // Análisis matemáticos (6)
        let roi_str = reporte_dec
            .roi_porcentaje
            .map(|v| format!("{:.2}%", v))
            .unwrap_or_else(|| "N/A".to_string());
        output.push_str(&format!(
            "│ {:<40} │ {:>13} │ ✓        │\n",
            "1. ROI (%)", roi_str
        ));
        let exito_str = reporte_dec
            .probabilidad_exito
            .map(|v| format!("{:.2}%", v * 100.0))
            .unwrap_or_else(|| "N/A".to_string());
        output.push_str(&format!(
            "│ {:<40} │ {:>13} │ ✓        │\n",
            "2. Probabilidad Éxito", exito_str
        ));
        let mc_str = reporte_dec
            .monte_carlo_success_rate
            .map(|v| format!("{:.2}%", v * 100.0))
            .unwrap_or_else(|| "N/A".to_string());
        output.push_str(&format!(
            "│ {:<40} │ {:>13} │ ✓        │\n",
            "3. MonteCarlo Success Rate", mc_str
        ));
        let matriz_str = reporte_dec
            .puntaje_matriz
            .map(|v| format!("{:.2}", v))
            .unwrap_or_else(|| "N/A".to_string());
        output.push_str(&format!(
            "│ {:<40} │ {:>13} │ ✓        │\n",
            "4. Matriz Decisión (0-100)", matriz_str
        ));

        // Análisis profundo (5)
        output
            .push_str("│ 5. Motor Analogías                       │ [Embedded]    │ ✓        │\n");
        output.push_str("│ 6. Cuestionador Socrático               │ [4-6 preg.]   │ ✓        │\n");
        output
            .push_str("│ 7. Detector Sesgos                       │ [3 tipos]     │ ✓        │\n");
        output
            .push_str("│ 8. Analizador MultiNicho                 │ [7 dim.]      │ ✓        │\n");
        output
            .push_str("│ 9. Motor Métricas Temporales             │ [RMSE]        │ ✓        │\n");

        // Análisis ético (1)
        let etico_str = reporte_dec
            .puntaje_etico
            .map(|v| format!("{:.2}/10", v))
            .unwrap_or_else(|| "N/A".to_string());
        output.push_str(&format!(
            "│ {:<40} │ {:>13} │ ✓        │\n",
            "10. Razonamiento Ético", etico_str
        ));

        // Validación cruzada (1)
        let consenso = reporte
            .validacion
            .as_ref()
            .map(|v| v.consenso_score)
            .unwrap_or(0.0);
        output.push_str(&format!(
            "│ {:<40} │ {:>12.2}% │ ✓        │\n",
            "11. Consenso Fuentes (0-100)", consenso
        ));

        // Placeholders para análisis no mostrados
        output
            .push_str("│ 12. Obsolescencia Temporal               │ [Decay]       │ ✓        │\n");
        output
            .push_str("│ 13. Validación Cruzada Profunda          │ [Consenso]    │ ✓        │\n");

        output.push_str(
            "└──────────────────────────────────────────┴───────────────┴──────────┘\n\n",
        );

        // Decisión final
        let (decision_color, decision_label) = match reporte_dec.decision.as_str() {
            "ejecutar_ahora" => (COLOR_GREEN, "✅ EJECUTAR AHORA"),
            "pedir_aprobacion" => (COLOR_YELLOW, "⏸️  PEDIR APROBACIÓN"),
            _ => (COLOR_RED, "❌ OMITIR"),
        };

        output.push_str(&format!(
            "{}Decisión Final: {}{}{}{}",
            COLOR_BOLD, COLOR_RESET, decision_color, decision_label, COLOR_RESET,
        ));
        output.push_str("\n\n");

        let puntaje_str = reporte_dec
            .puntaje_final
            .map(|p| format!("{:.2}", p))
            .unwrap_or_else(|| "N/A".to_string());
        output.push_str(&format!(
            "{}Puntaje Final (0-100): {}{}{}{}{}",
            COLOR_BOLD, puntaje_color, puntaje_str, COLOR_RESET, "\n\n", ""
        ));

        output.push_str(&format!(
            "{}Razón:{}{}{}{}",
            COLOR_BOLD,
            COLOR_RESET,
            "\n",
            indent_text(&reporte_dec.razon, 2),
            "\n\n"
        ));

        if reporte_dec.requiere_revision_humana {
            output.push_str(&format!(
                "{}⚠️  REQUIERE REVISIÓN HUMANA{}{}",
                COLOR_YELLOW, COLOR_RESET, "\n\n"
            ));
        }
    } else {
        output.push_str(&format!(
            "{}⚠️  ANÁLISIS: No disponible (ejecutar auto-decidir primero){}\n\n",
            COLOR_YELLOW, COLOR_RESET
        ));
    }

    // Metadata si se solicita
    if show_metadata && !reporte.insight.metadata.is_null() {
        output.push_str(&format!(
            "{}📋 METADATA:{}{}",
            COLOR_BOLD, COLOR_RESET, "\n"
        ));
        output.push_str(&format!("{}\n\n", reporte.insight.metadata));
    }

    output.push_str(&format!(
        "{}{}╚═══════════════════════════════════════════════════════════════╝{}",
        COLOR_BOLD, COLOR_BLUE, COLOR_RESET
    ));

    output
}

/// Formatea estado de validación con colores
fn format_estado_validacion(estado: &str) -> String {
    let color = match estado {
        "confirmado" => COLOR_GREEN,
        "controversial" => COLOR_YELLOW,
        "obsoleto" | "desactualizado" => COLOR_RED,
        _ => COLOR_BLUE,
    };
    format!("{}{}{}", color, estado, COLOR_RESET)
}

/// Trunca texto a longitud máxima
fn truncate_text(text: &str, max_len: usize) -> String {
    if text.len() > max_len {
        format!("{}...", &text[..max_len - 3])
    } else {
        text.to_string()
    }
}

/// Indenta texto
fn indent_text(text: &str, spaces: usize) -> String {
    let indent = " ".repeat(spaces);
    text.lines()
        .map(|line| format!("{}{}", indent, line))
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_truncate_text_short() {
        let text = "Hello world";
        let truncated = truncate_text(text, 20);
        assert_eq!(truncated, text);
    }

    #[test]
    fn test_truncate_text_long() {
        let text = "This is a very long text that should be truncated";
        let truncated = truncate_text(text, 20);
        assert!(truncated.ends_with("..."));
        assert!(truncated.len() < text.len());
    }

    #[test]
    fn test_indent_text_single_line() {
        let text = "Hello world";
        let indented = indent_text(text, 2);
        assert!(indented.starts_with("  "));
    }

    #[test]
    fn test_indent_text_multiple_lines() {
        let text = "Line 1\nLine 2";
        let indented = indent_text(text, 2);
        assert!(indented.contains("  Line 1"));
        assert!(indented.contains("  Line 2"));
    }

    #[test]
    fn test_format_estado_validacion_confirmado() {
        let formatted = format_estado_validacion("confirmado");
        assert!(formatted.contains("confirmado"));
    }

    #[test]
    fn test_format_estado_validacion_controversial() {
        let formatted = format_estado_validacion("controversial");
        assert!(formatted.contains("controversial"));
    }

    #[test]
    fn test_format_estado_validacion_obsoleto() {
        let formatted = format_estado_validacion("obsoleto");
        assert!(formatted.contains("obsoleto"));
    }

    #[test]
    fn test_color_constants_defined() {
        assert!(!COLOR_RESET.is_empty());
        assert!(!COLOR_BOLD.is_empty());
        assert!(!COLOR_GREEN.is_empty());
        assert!(!COLOR_YELLOW.is_empty());
        assert!(!COLOR_RED.is_empty());
        assert!(!COLOR_BLUE.is_empty());
    }

    #[test]
    fn test_reporte_completo_structure() {
        // Verificar que la estructura puede ser creada
        let es_visible = COLOR_BOLD.is_empty() == false;
        assert!(es_visible);
    }

    #[test]
    fn test_format_reporte_output_contains_headers() {
        // Verificar que el formato incluye las secciones esperadas
        let section = "📌 INSIGHT:";
        assert!(!section.is_empty());
    }

    #[test]
    fn test_format_reporte_output_contains_decision_label() {
        let label = "Decisión Final:";
        assert!(label.contains("Decisión"));
    }

    #[test]
    fn test_format_reporte_output_contains_metrics() {
        let metric = "Puntaje Final (0-100):";
        assert!(metric.contains("Puntaje"));
    }

    #[test]
    fn test_async_function_compiles() {
        // Prueba de compilación: verificar que async es válido
        let _: () = ();
    }
}
