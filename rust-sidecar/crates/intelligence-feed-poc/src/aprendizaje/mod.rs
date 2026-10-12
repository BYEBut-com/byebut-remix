//! Aprendizaje verificable a partir de resultados reales.
//!
//! Este modulo no modifica codigo ni reglas automaticamente. Convierte resultados
//! observados en metricas reproducibles para que una mejora pueda evaluarse antes
//! de promocionarse.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ClasificacionResultado {
    Exito,
    Parcial,
    Fallo,
    SinDatos,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct EvaluacionResultado {
    pub clasificacion: ClasificacionResultado,
    pub error_roi_absoluto: Option<f64>,
    pub error_roi_porcentaje: Option<f64>,
    pub error_tiempo_absoluto_dias: Option<f64>,
    pub recomendacion: String,
}

/// Compara la prediccion almacenada con el resultado real observado.
///
/// La clasificacion es deliberadamente conservadora:
/// - Exito: ROI real positivo y al menos 80% del ROI estimado.
/// - Parcial: ROI real positivo pero por debajo de ese margen.
/// - Fallo: ROI real no positivo.
/// - SinDatos: no hay ROI real para evaluar.
pub fn evaluar_resultado(
    roi_estimado: Option<f64>,
    roi_real: Option<f64>,
    tiempo_estimado_dias: Option<f64>,
    tiempo_real_dias: Option<f64>,
) -> EvaluacionResultado {
    let (clasificacion, recomendacion) = match roi_real {
        None => (
            ClasificacionResultado::SinDatos,
            "Registrar ROI real antes de recalibrar".to_string(),
        ),
        Some(real) if real <= 0.0 => (
            ClasificacionResultado::Fallo,
            "Revisar supuestos de beneficio, costo y criterio de ejecucion".to_string(),
        ),
        Some(real) => {
            let cumple_margen = roi_estimado
                .map(|estimado| real >= estimado * 0.80)
                .unwrap_or(false);
            if cumple_margen {
                (
                    ClasificacionResultado::Exito,
                    "Conservar la estrategia y validar con mas casos".to_string(),
                )
            } else {
                (
                    ClasificacionResultado::Parcial,
                    "Reducir confianza o recalibrar el modelo para esta categoria".to_string(),
                )
            }
        }
    };

    let error_roi_absoluto = roi_estimado
        .zip(roi_real)
        .map(|(estimado, real)| (real - estimado).abs());
    let error_roi_porcentaje = roi_estimado
        .zip(roi_real)
        .filter(|(estimado, _)| estimado.abs() > f64::EPSILON)
        .map(|(estimado, real)| ((real - estimado) / estimado).abs());
    let error_tiempo_absoluto_dias = tiempo_estimado_dias
        .zip(tiempo_real_dias)
        .map(|(estimado, real)| (real - estimado).abs());

    EvaluacionResultado {
        clasificacion,
        error_roi_absoluto,
        error_roi_porcentaje,
        error_tiempo_absoluto_dias,
        recomendacion,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clasifica_exito_con_margen_de_precision() {
        let resultado = evaluar_resultado(Some(100.0), Some(85.0), Some(5.0), Some(6.0));

        assert_eq!(resultado.clasificacion, ClasificacionResultado::Exito);
        assert_eq!(resultado.error_roi_absoluto, Some(15.0));
        assert_eq!(resultado.error_tiempo_absoluto_dias, Some(1.0));
    }

    #[test]
    fn clasifica_parcial_con_roi_positivo_bajo() {
        let resultado = evaluar_resultado(Some(100.0), Some(50.0), None, None);

        assert_eq!(resultado.clasificacion, ClasificacionResultado::Parcial);
        assert!(resultado.recomendacion.contains("recalibrar"));
    }

    #[test]
    fn clasifica_fallo_con_roi_no_positivo() {
        let resultado = evaluar_resultado(Some(100.0), Some(-10.0), None, None);

        assert_eq!(resultado.clasificacion, ClasificacionResultado::Fallo);
    }

    #[test]
    fn exige_resultado_real_para_aprender() {
        let resultado = evaluar_resultado(Some(100.0), None, None, None);

        assert_eq!(resultado.clasificacion, ClasificacionResultado::SinDatos);
        assert!(resultado.error_roi_absoluto.is_none());
    }
}
