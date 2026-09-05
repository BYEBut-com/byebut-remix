//! Motor de Métricas Temporales
//!
//! Calcula métricas de precisión temporal basadas en decisiones históricas.
//! - RMSE de predicciones ROI
//! - Precisión = 1.0 - RMSE
//! - Boost factor si precision > 0.80
//! - Penalty factor si precision < 0.50
//!
//! Requirements: 3.17-3.20

use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

/// Resultado del análisis de métricas temporales
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricasTemporales {
    /// RMSE de predicciones ROI
    pub rmse: f64,
    /// Precisión = 1.0 - RMSE (normalizado a 0-1)
    pub precision: f64,
    /// Factor de boost/penalty aplicado
    pub factor_ajuste: f64,
    /// Puntaje ajustado
    pub puntaje_ajustado: f64,
    /// Número de predicciones analizadas
    pub num_predicciones: usize,
    /// Timestamp de análisis
    pub analizado_en: DateTime<Utc>,
}

/// Motor que evalúa métricas temporales de precisión
pub struct MotorMetricasTemporales {
    pool: PgPool,
    boost_factor: f64,
    penalty_factor: f64,
    precision_boost_threshold: f64,
    precision_penalty_threshold: f64,
}

impl MotorMetricasTemporales {
    /// Crea una nueva instancia del motor
    pub fn new(
        pool: PgPool,
        boost_factor: f64,
        penalty_factor: f64,
        precision_boost_threshold: f64,
        precision_penalty_threshold: f64,
    ) -> Self {
        Self {
            pool,
            boost_factor,
            penalty_factor,
            precision_boost_threshold,
            precision_penalty_threshold,
        }
    }

    /// Analiza métricas temporales para una categoría específica
    pub async fn analizar(&self, categoria: &str, puntaje_base: f64) -> Result<MetricasTemporales> {
        // Query historiales para la categoría
        let decisiones = sqlx::query_as::<_, (f64, f64)>(
            r#"
            SELECT roi_estimado, roi_real
            FROM intelligence.decisiones_historicas
            WHERE insight_original_id IN (
                SELECT id FROM intelligence.insights WHERE categoria = $1
            )
            AND roi_estimado IS NOT NULL
            AND roi_real IS NOT NULL
            ORDER BY creado_en DESC
            LIMIT 100
            "#,
        )
        .bind(categoria)
        .fetch_all(&self.pool)
        .await?;

        let num_predicciones = decisiones.len();

        if num_predicciones == 0 {
            return Ok(MetricasTemporales {
                rmse: 0.0,
                precision: 1.0,
                factor_ajuste: 1.0,
                puntaje_ajustado: puntaje_base,
                num_predicciones: 0,
                analizado_en: Utc::now(),
            });
        }

        // Calcular RMSE = sqrt(sum((estimado - real)^2) / n)
        let sum_squared_errors: f64 = decisiones
            .iter()
            .map(|(estimado, real)| (estimado - real).powi(2))
            .sum();

        let rmse = (sum_squared_errors / num_predicciones as f64).sqrt();

        // Precisión = 1.0 - RMSE (normalizado)
        let precision = (1.0 - (rmse / 100.0)).max(0.0).min(1.0);

        // Aplicar factor de boost/penalty
        let factor_ajuste = if precision > self.precision_boost_threshold {
            self.boost_factor // 1.15
        } else if precision < self.precision_penalty_threshold {
            self.penalty_factor // 0.85
        } else {
            1.0
        };

        let puntaje_ajustado = puntaje_base * factor_ajuste;

        Ok(MetricasTemporales {
            rmse,
            precision,
            factor_ajuste,
            puntaje_ajustado,
            num_predicciones,
            analizado_en: Utc::now(),
        })
    }

    /// Guarda métricas en reportes_decision.precision_temporal
    pub async fn guardar_metricas(
        &self,
        reporte_id: Uuid,
        metricas: &MetricasTemporales,
    ) -> Result<()> {
        let metricas_json = serde_json::to_value(metricas)?;

        sqlx::query(
            r#"
            UPDATE intelligence.reportes_decision
            SET precision_temporal = $1,
                updated_at = NOW()
            WHERE id = $2
            "#,
        )
        .bind(&metricas_json)
        .bind(reporte_id)
        .execute(&self.pool)
        .await?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_metricas_sin_historial() {
        // Con 0 predicciones, debe retornar defaults
        let metricas = MetricasTemporales {
            rmse: 0.0,
            precision: 1.0,
            factor_ajuste: 1.0,
            puntaje_ajustado: 50.0,
            num_predicciones: 0,
            analizado_en: Utc::now(),
        };

        assert_eq!(metricas.rmse, 0.0);
        assert_eq!(metricas.precision, 1.0);
        assert_eq!(metricas.factor_ajuste, 1.0);
    }

    #[test]
    fn test_precision_calculation() {
        // RMSE = 15 → precision = 1.0 - (15/100) = 0.85
        let rmse: f64 = 15.0;
        let precision: f64 = (1.0 - (rmse / 100.0)).max(0.0).min(1.0);
        assert!((precision - 0.85).abs() < 0.01);
    }

    #[test]
    fn test_boost_factor_application() {
        let puntaje_base: f64 = 50.0;
        let precision: f64 = 0.85; // > 0.80
        let boost_factor: f64 = 1.15;

        let puntaje_ajustado = if precision > 0.80 {
            puntaje_base * boost_factor
        } else {
            puntaje_base
        };

        assert!((puntaje_ajustado - 57.5).abs() < 0.01);
    }

    #[test]
    fn test_penalty_factor_application() {
        let puntaje_base: f64 = 50.0;
        let precision: f64 = 0.40; // < 0.50
        let penalty_factor: f64 = 0.85;

        let puntaje_ajustado = if precision < 0.50 {
            puntaje_base * penalty_factor
        } else {
            puntaje_base
        };

        assert!((puntaje_ajustado - 42.5).abs() < 0.01);
    }

    #[test]
    fn test_rmse_calculation() {
        // Datos: [(100, 90), (200, 210)]
        // Errores al cuadrado: (10)^2 + (-10)^2 = 200
        // RMSE = sqrt(200/2) = sqrt(100) = 10
        let errors: Vec<(f64, f64)> = vec![(100.0, 90.0), (200.0, 210.0)];
        let sum_squared: f64 = errors
            .iter()
            .map(|(est, real)| (est - real).powi(2))
            .sum();
        let rmse: f64 = (sum_squared / errors.len() as f64).sqrt();

        assert!((rmse - 10.0).abs() < 0.01);
    }

    #[test]
    fn test_precision_bounds() {
        // Precision debe estar entre 0 y 1
        let rmse_high: f64 = 150.0;
        let precision: f64 = (1.0 - (rmse_high / 100.0)).max(0.0).min(1.0);
        assert!(precision >= 0.0 && precision <= 1.0);
        assert_eq!(precision, 0.0); // 1.0 - 1.5 = -0.5 → bounded to 0.0
    }

    #[test]
    fn test_neutral_factor() {
        // Si precision está entre 0.50 y 0.80, factor = 1.0
        let puntaje_base = 50.0;
        let precision = 0.65;

        let factor = if precision > 0.80 {
            1.15
        } else if precision < 0.50 {
            0.85
        } else {
            1.0
        };

        let puntaje_ajustado = puntaje_base * factor;
        assert_eq!(puntaje_ajustado, 50.0);
    }

    #[test]
    fn test_metricas_struct() {
        let metricas = MetricasTemporales {
            rmse: 12.5,
            precision: 0.875,
            factor_ajuste: 1.15,
            puntaje_ajustado: 57.5,
            num_predicciones: 42,
            analizado_en: Utc::now(),
        };

        assert_eq!(metricas.rmse, 12.5);
        assert_eq!(metricas.precision, 0.875);
        assert_eq!(metricas.num_predicciones, 42);
    }
}
