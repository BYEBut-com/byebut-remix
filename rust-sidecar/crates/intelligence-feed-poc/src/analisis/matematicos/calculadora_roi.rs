//! Calculadora ROI - Análisis matemático de retorno sobre inversión
//!
//! Calcula:
//! - ROI porcentaje: ((beneficio - costo) / costo) * 100
//! - Payback period: costo / beneficio_mensual
//!
//! Requisitos: 2.2, 2.3, 2.4, 2.5

use crate::persistencia::models::{Insight, ResultadoROI};
use anyhow::Result;

/// Constante por defecto para costo de implementación (USD)
const COSTO_IMPLEMENTACION_DEFAULT: f64 = 1000.0;

/// Extrae el costo de implementación desde metadata del insight
///
/// # Arguments
/// * `insight` - Insight con metadata que puede contener costo_implementacion
///
/// # Returns
/// Costo en USD (mínimo 0.1 para evitar división por cero)
fn extraer_costo_implementacion(insight: &Insight) -> f64 {
    // Intenta extraer costo_implementacion de metadata
    if let Some(costo_obj) = insight.metadata.get("costo_implementacion") {
        if let Some(costo_f64) = costo_obj.as_f64() {
            // Asegurar que el costo sea positivo
            return costo_f64.max(0.1);
        }
    }

    // Usar default si no existe o no es un número
    COSTO_IMPLEMENTACION_DEFAULT
}

/// Extrae el beneficio estimado mensual desde metadata del insight
///
/// # Arguments
/// * `insight` - Insight con metadata que puede contener beneficio_estimado_mensual
///
/// # Returns
/// Beneficio mensual en USD (0 si no existe)
fn extraer_beneficio_mensual(insight: &Insight) -> f64 {
    // Intenta extraer beneficio_estimado_mensual de metadata
    if let Some(beneficio_obj) = insight.metadata.get("beneficio_estimado_mensual") {
        if let Some(beneficio_f64) = beneficio_obj.as_f64() {
            return beneficio_f64;
        }
    }

    // Default a 0 si no existe o no es un número
    0.0
}

/// Calcula ROI porcentaje: ((beneficio - costo) / costo) * 100
///
/// # Arguments
/// * `costo` - Costo de implementación en USD
/// * `beneficio_anual` - Beneficio anual en USD
///
/// # Returns
/// ROI porcentaje (puede ser negativo si beneficio < costo)
///
/// # Note
/// Si costo es <= 0, retorna -100.0 (pérdida total)
fn calcular_roi_porcentaje(costo: f64, beneficio_anual: f64) -> f64 {
    if costo <= 0.0 {
        // Caso de error: costo inválido, retornar -100%
        return -100.0;
    }

    ((beneficio_anual - costo) / costo) * 100.0
}

/// Calcula payback period en meses: costo / beneficio_mensual
///
/// # Arguments
/// * `costo` - Costo de implementación en USD
/// * `beneficio_mensual` - Beneficio mensual en USD
///
/// # Returns
/// Payback period en meses (f64::INFINITY si beneficio_mensual es 0 o negativo)
fn calcular_payback_period(costo: f64, beneficio_mensual: f64) -> f64 {
    if beneficio_mensual <= 0.0 {
        // Caso de error: beneficio cero o negativo, nunca recupera inversión
        return f64::INFINITY;
    }

    costo / beneficio_mensual
}

/// Calcula ROI y payback period para un insight
///
/// # Arguments
/// * `insight` - Insight con metadata que contiene costo_implementacion y beneficio_estimado_mensual
///
/// # Returns
/// `ResultadoROI` con los cálculos completados
///
/// # Requirements
/// Validates: Requirements 2.2, 2.3, 2.4, 2.5
pub fn calcular_roi(insight: &Insight) -> Result<ResultadoROI> {
    // Extraer valores de metadata con defaults
    let costo_implementacion = extraer_costo_implementacion(insight);
    let beneficio_mensual = extraer_beneficio_mensual(insight);
    let beneficio_anual = beneficio_mensual * 12.0;

    // Calcular ROI porcentaje
    let roi_porcentaje = calcular_roi_porcentaje(costo_implementacion, beneficio_anual);

    // Calcular payback period
    let payback_period_meses = calcular_payback_period(costo_implementacion, beneficio_mensual);

    Ok(ResultadoROI {
        costo_implementacion,
        beneficio_anual,
        roi_porcentaje,
        payback_period_meses,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use uuid::Uuid;

    /// Helper para crear un insight de prueba con metadata
    fn crear_insight_test(costo: Option<f64>, beneficio_mensual: Option<f64>) -> Insight {
        let mut metadata = serde_json::json!({});

        if let Some(c) = costo {
            metadata["costo_implementacion"] = serde_json::json!(c);
        }
        if let Some(b) = beneficio_mensual {
            metadata["beneficio_estimado_mensual"] = serde_json::json!(b);
        }

        Insight {
            id: Uuid::new_v4(),
            fuente: "test".to_string(),
            titulo: "Test Insight".to_string(),
            resumen: "Test".to_string(),
            url: "https://test.com".to_string(),
            categoria: "test".to_string(),
            puntaje_relevancia: 50.0,
            detectado_en: Utc::now(),
            keywords: vec!["test".to_string()],
            metadata,
            created_at: Utc::now(),
        }
    }

    #[test]
    fn test_roi_happy_path_positivo() {
        // Given: insight con beneficio > costo
        let insight = crear_insight_test(Some(1000.0), Some(200.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: ROI es positivo
        assert_eq!(resultado.costo_implementacion, 1000.0);
        assert_eq!(resultado.beneficio_anual, 2400.0); // 200 * 12

        // ROI = ((2400 - 1000) / 1000) * 100 = 140%
        assert!((resultado.roi_porcentaje - 140.0).abs() < 0.01);

        // Payback = 1000 / 200 = 5 meses
        assert!((resultado.payback_period_meses - 5.0).abs() < 0.01);
    }

    #[test]
    fn test_roi_happy_path_negativo() {
        // Given: insight con beneficio < costo
        let insight = crear_insight_test(Some(1000.0), Some(50.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: ROI es negativo
        assert_eq!(resultado.costo_implementacion, 1000.0);
        assert_eq!(resultado.beneficio_anual, 600.0); // 50 * 12

        // ROI = ((600 - 1000) / 1000) * 100 = -40%
        assert!((resultado.roi_porcentaje - (-40.0)).abs() < 0.01);

        // Payback = 1000 / 50 = 20 meses
        assert!((resultado.payback_period_meses - 20.0).abs() < 0.01);
    }

    #[test]
    fn test_roi_costo_zero() {
        // Given: insight con costo 0
        let insight = crear_insight_test(Some(0.0), Some(100.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: costo se ajusta a 0.1 mínimo
        assert_eq!(resultado.costo_implementacion, 0.1); // Mínimo aplicado
        assert_eq!(resultado.beneficio_anual, 1200.0);

        // ROI = ((1200 - 0.1) / 0.1) * 100 = 1199900%
        assert!(resultado.roi_porcentaje > 10000.0);
    }

    #[test]
    fn test_roi_costo_negativo() {
        // Given: insight con costo negativo (inválido)
        let insight = crear_insight_test(Some(-500.0), Some(100.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: costo se ajusta a 0.1 mínimo
        assert_eq!(resultado.costo_implementacion, 0.1);
    }

    #[test]
    fn test_roi_beneficio_cero() {
        // Given: insight con beneficio 0
        let insight = crear_insight_test(Some(1000.0), Some(0.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: ROI es -100% (total pérdida)
        assert_eq!(resultado.costo_implementacion, 1000.0);
        assert_eq!(resultado.beneficio_anual, 0.0);

        // ROI = ((0 - 1000) / 1000) * 100 = -100%
        assert!((resultado.roi_porcentaje - (-100.0)).abs() < 0.01);

        // Payback = INFINITY (nunca recupera)
        assert_eq!(resultado.payback_period_meses, f64::INFINITY);
    }

    #[test]
    fn test_roi_beneficio_negativo() {
        // Given: insight con beneficio negativo (loss)
        let insight = crear_insight_test(Some(1000.0), Some(-50.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: ROI es más de -100% (pérdida mayor que inversión)
        assert_eq!(resultado.costo_implementacion, 1000.0);
        assert_eq!(resultado.beneficio_anual, -600.0);

        // ROI = ((-600 - 1000) / 1000) * 100 = -160%
        assert!((resultado.roi_porcentaje - (-160.0)).abs() < 0.01);

        // Payback = INFINITY (genera pérdidas cada mes)
        assert_eq!(resultado.payback_period_meses, f64::INFINITY);
    }

    #[test]
    fn test_roi_metadata_vacia() {
        // Given: insight sin metadata de costos/beneficios
        let insight = crear_insight_test(None, None);

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: usa defaults
        assert_eq!(resultado.costo_implementacion, COSTO_IMPLEMENTACION_DEFAULT);
        assert_eq!(resultado.beneficio_anual, 0.0);

        // ROI = ((0 - 1000) / 1000) * 100 = -100%
        assert!((resultado.roi_porcentaje - (-100.0)).abs() < 0.01);

        // Payback = INFINITY
        assert_eq!(resultado.payback_period_meses, f64::INFINITY);
    }

    #[test]
    fn test_roi_break_even() {
        // Given: insight donde beneficio anual == costo
        let insight = crear_insight_test(Some(1000.0), Some(1000.0 / 12.0)); // ~83.33 / mes

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: ROI es aproximadamente 0%
        assert!((resultado.roi_porcentaje - 0.0).abs() < 0.1);

        // Payback = 1000 / 83.33 = 12 meses (1 año)
        assert!((resultado.payback_period_meses - 12.0).abs() < 0.1);
    }

    #[test]
    fn test_roi_large_values() {
        // Given: valores grandes (e.g. millones)
        let insight = crear_insight_test(Some(1_000_000.0), Some(250_000.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: cálculos mantienen precisión
        assert_eq!(resultado.costo_implementacion, 1_000_000.0);
        assert_eq!(resultado.beneficio_anual, 3_000_000.0);

        // ROI = ((3M - 1M) / 1M) * 100 = 200%
        assert!((resultado.roi_porcentaje - 200.0).abs() < 0.01);

        // Payback = 1M / 250K = 4 meses
        assert!((resultado.payback_period_meses - 4.0).abs() < 0.01);
    }

    #[test]
    fn test_roi_small_values() {
        // Given: valores muy pequeños
        let insight = crear_insight_test(Some(10.0), Some(2.0));

        // When: calculamos ROI
        let resultado = calcular_roi(&insight).unwrap();

        // Then: cálculos son precisos
        assert_eq!(resultado.costo_implementacion, 10.0);
        assert_eq!(resultado.beneficio_anual, 24.0);

        // ROI = ((24 - 10) / 10) * 100 = 140%
        assert!((resultado.roi_porcentaje - 140.0).abs() < 0.01);

        // Payback = 10 / 2 = 5 meses
        assert!((resultado.payback_period_meses - 5.0).abs() < 0.01);
    }

    #[test]
    fn test_extraer_costo_implementacion_present() {
        let insight = crear_insight_test(Some(500.0), None);
        let costo = extraer_costo_implementacion(&insight);
        assert_eq!(costo, 500.0);
    }

    #[test]
    fn test_extraer_costo_implementacion_missing() {
        let insight = crear_insight_test(None, None);
        let costo = extraer_costo_implementacion(&insight);
        assert_eq!(costo, COSTO_IMPLEMENTACION_DEFAULT);
    }

    #[test]
    fn test_extraer_beneficio_mensual_present() {
        let insight = crear_insight_test(None, Some(250.0));
        let beneficio = extraer_beneficio_mensual(&insight);
        assert_eq!(beneficio, 250.0);
    }

    #[test]
    fn test_extraer_beneficio_mensual_missing() {
        let insight = crear_insight_test(None, None);
        let beneficio = extraer_beneficio_mensual(&insight);
        assert_eq!(beneficio, 0.0);
    }

    #[test]
    fn test_calcular_roi_porcentaje_valido() {
        let roi = calcular_roi_porcentaje(1000.0, 2000.0);
        assert!((roi - 100.0).abs() < 0.01); // 100% ROI
    }

    #[test]
    fn test_calcular_roi_porcentaje_costo_cero() {
        let roi = calcular_roi_porcentaje(0.0, 1000.0);
        assert_eq!(roi, -100.0);
    }

    #[test]
    fn test_calcular_roi_porcentaje_costo_negativo() {
        let roi = calcular_roi_porcentaje(-500.0, 1000.0);
        assert_eq!(roi, -100.0);
    }

    #[test]
    fn test_calcular_payback_beneficio_cero() {
        let payback = calcular_payback_period(1000.0, 0.0);
        assert_eq!(payback, f64::INFINITY);
    }

    #[test]
    fn test_calcular_payback_beneficio_negativo() {
        let payback = calcular_payback_period(1000.0, -100.0);
        assert_eq!(payback, f64::INFINITY);
    }

    #[test]
    fn test_calcular_payback_valido() {
        let payback = calcular_payback_period(1000.0, 200.0);
        assert!((payback - 5.0).abs() < 0.01);
    }
}
