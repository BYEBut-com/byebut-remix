//! Cierra una decision con evidencia real.

use anyhow::{Context, Result};
use sqlx::PgPool;
use uuid::Uuid;

use crate::aprendizaje::evaluar_resultado;

/// Guarda el resultado observado y devuelve una recomendacion de recalibracion.
pub async fn registrar_resultado(
    db: PgPool,
    insight_id: Uuid,
    roi_real: Option<f64>,
    tiempo_real_dias: Option<f64>,
    resultado_real: &str,
    leccion_aprendida: Option<&str>,
) -> Result<()> {
    let estimacion: (String, Option<f64>, Option<f64>) = sqlx::query_as(
        "SELECT decision, roi_porcentaje, payback_period_meses FROM intelligence.reportes_decision WHERE insight_id = $1 ORDER BY creado_en DESC LIMIT 1",
    )
    .bind(insight_id)
    .fetch_optional(&db)
    .await
    .context("No se pudo consultar la ultima estimacion")?
    .context("No existe una decision previa para este insight")?;

    let tiempo_estimado_dias = estimacion.2.map(|meses| meses * 30.0);
    let evaluacion = evaluar_resultado(
        estimacion.1,
        roi_real,
        tiempo_estimado_dias,
        tiempo_real_dias,
    );

    let leccion = leccion_aprendida
        .map(str::to_owned)
        .unwrap_or_else(|| evaluacion.recomendacion.clone());

    sqlx::query(
        "INSERT INTO intelligence.decisiones_historicas (insight_original_id, decision_tomada, resultado_real, roi_estimado, roi_real, tiempo_estimado_dias, tiempo_real_dias, leccion_aprendida) SELECT $1, rd.decision, $2, $3, $4, $5, $6, $7 FROM intelligence.reportes_decision rd WHERE rd.insight_id = $1 ORDER BY rd.creado_en DESC LIMIT 1",
    )
    .bind(insight_id)
    .bind(resultado_real)
    .bind(estimacion.1)
    .bind(roi_real)
    .bind(tiempo_estimado_dias)
    .bind(tiempo_real_dias)
    .bind(&leccion)
    .execute(&db)
    .await
    .context("No se pudo guardar el resultado real")?;

    println!("Resultado registrado: {:?}", evaluacion.clasificacion);
    println!("Error ROI absoluto: {:?}", evaluacion.error_roi_absoluto);
    println!("Siguiente mejora sugerida: {}", evaluacion.recomendacion);

    Ok(())
}
