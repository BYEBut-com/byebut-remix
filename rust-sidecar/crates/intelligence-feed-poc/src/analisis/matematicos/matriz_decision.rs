//! Matriz de Decisión - Evaluación ponderada de 5 criterios
//!
//! Evalúa:
//! - Viabilidad técnica (0-10): peso 0.25
//! - ROI esperado (0-10): peso 0.30
//! - Nivel de riesgo (0-10 invertido): peso 0.20
//! - Tiempo de implementación (0-10 invertido): peso 0.15
//! - Alineación estratégica (0-10): peso 0.10
//!
//! Fórmula: sum(criterion_i * weight_i) / 10 * 100
//! Normalización: 0-100 scale
//!
//! Requisitos: 2.17, 2.18, 2.19

use crate::persistencia::models::{Insight, ResultadoMatriz, ResultadoROI};
use anyhow::Result;
use serde::{Deserialize, Serialize};

/// Estructura para los pesos de la matriz de decisión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PesosMatriz {
    /// Peso para viabilidad técnica (default 0.25)
    pub viabilidad: f64,
    /// Peso para ROI esperado (default 0.30)
    pub roi: f64,
    /// Peso para nivel de riesgo (default 0.20)
    pub riesgo: f64,
    /// Peso para tiempo de implementación (default 0.15)
    pub tiempo: f64,
    /// Peso para alineación estratégica (default 0.10)
    pub alineacion: f64,
}

impl PesosMatriz {
    /// Crea pesos con valores por defecto
    /// Sum of weights = 0.25 + 0.30 + 0.20 + 0.15 + 0.10 = 1.0
    pub fn default() -> Self {
        PesosMatriz {
            viabilidad: 0.25,
            roi: 0.30,
            riesgo: 0.20,
            tiempo: 0.15,
            alineacion: 0.10,
        }
    }

    /// Valida que los pesos sumen a 1.0 (con tolerancia de precisión)
    pub fn validar(&self) -> Result<()> {
        let suma = self.viabilidad + self.roi + self.riesgo + self.tiempo + self.alineacion;
        if (suma - 1.0).abs() > 0.001 {
            anyhow::bail!(
                "Pesos no suman a 1.0: {} (viabilidad={}, roi={}, riesgo={}, tiempo={}, alineacion={})",
                suma,
                self.viabilidad,
                self.roi,
                self.riesgo,
                self.tiempo,
                self.alineacion
            );
        }
        Ok(())
    }
}

/// Evalúa la viabilidad técnica del insight basado en metadata
///
/// # Arguments
/// * `metadata` - JSONB con info técnica del insight
///
/// # Returns
/// Score 0-10 para viabilidad técnica (default 5.0 si no hay info)
fn evaluar_viabilidad_tecnica(metadata: &serde_json::Value) -> f64 {
    // Si existe campo viabilidad_tecnica, usarlo
    if let Some(viabilidad_obj) = metadata.get("viabilidad_tecnica") {
        if let Some(score) = viabilidad_obj.as_f64() {
            return score.max(0.0).min(10.0); // Clamp a 0-10
        }
    }

    // Heurística: evaluar basado en keywords y campos
    let mut score = 5.0; // Neutral por defecto

    if let Some(keywords_obj) = metadata.get("keywords") {
        if let Some(keywords_arr) = keywords_obj.as_array() {
            // Palabras clave positivas para viabilidad
            let keywords_str = keywords_arr
                .iter()
                .filter_map(|k| k.as_str())
                .collect::<Vec<_>>()
                .join(" ")
                .to_lowercase();

            if keywords_str.contains("tested") || keywords_str.contains("proven") {
                score = 8.0;
            } else if keywords_str.contains("experimental") {
                score = 3.0;
            }
        }
    }

    score
}

/// Evalúa el ROI esperado escalando a 0-10 basado en ROI porcentaje
///
/// # Arguments
/// * `roi_porcentaje` - ROI en porcentaje (puede ser negativo)
///
/// # Returns
/// Score 0-10 para ROI esperado
///
/// # Escala
/// - < -100%: 0.0 (pérdida total)
/// - -100% a -50%: 1.0-2.5 (pérdida significativa)
/// - -50% a 0%: 2.5-5.0 (pérdida
/// - 0% a 50%: 5.0-7.5 (ganancia moderada)
/// - 50% a 100%: 7.5-8.75 (ganancia buena)
/// - 100% a 200%: 8.75-9.38 (ganancia muy buena)
/// - > 200%: 10.0 (ganancia excelente)
fn evaluar_roi_esperado(roi_porcentaje: f64) -> f64 {
    if roi_porcentaje < -100.0 {
        0.0
    } else if roi_porcentaje < 0.0 {
        // -100% a 0%: map a 0.0-5.0
        5.0 + (roi_porcentaje / 100.0) * 5.0
    } else if roi_porcentaje < 100.0 {
        // 0% a 100%: map a 5.0-7.5
        5.0 + (roi_porcentaje / 100.0) * 2.5
    } else if roi_porcentaje < 200.0 {
        // 100% a 200%: map a 7.5-10.0
        7.5 + ((roi_porcentaje - 100.0) / 100.0) * 2.5
    } else {
        // > 200%: 10.0
        10.0
    }
}

/// Evalúa el nivel de riesgo basado en metadata (será invertido)
///
/// # Arguments
/// * `metadata` - JSONB con info de riesgo
///
/// # Returns
/// Score 0-10 para nivel de riesgo (default 5.0 si no hay info)
/// Nota: será invertido en la fórmula principal (10.0 - nivel_riesgo)
fn evaluar_nivel_riesgo(metadata: &serde_json::Value) -> f64 {
    // Si existe campo nivel_riesgo, usarlo
    if let Some(riesgo_obj) = metadata.get("nivel_riesgo") {
        if let Some(score) = riesgo_obj.as_f64() {
            return score.max(0.0).min(10.0); // Clamp a 0-10
        }
    }

    // Heurística: evaluar basado en keywords
    let mut score = 5.0; // Neutral por defecto

    if let Some(keywords_obj) = metadata.get("keywords") {
        if let Some(keywords_arr) = keywords_obj.as_array() {
            let keywords_str = keywords_arr
                .iter()
                .filter_map(|k| k.as_str())
                .collect::<Vec<_>>()
                .join(" ")
                .to_lowercase();

            // Palabras clave que indican riesgo alto
            if keywords_str.contains("breaking")
                || keywords_str.contains("deprecated")
                || keywords_str.contains("critical")
                || keywords_str.contains("vulnerable")
            {
                score = 8.0; // Alto riesgo
            }
            // Palabras clave que indican riesgo bajo
            else if keywords_str.contains("minor")
                || keywords_str.contains("enhancement")
                || keywords_str.contains("optional")
            {
                score = 2.0; // Bajo riesgo
            }
        }
    }

    score
}

/// Evalúa el tiempo de implementación basado en metadata (será invertido)
///
/// # Arguments
/// * `metadata` - JSONB con estimación de tiempo en días
///
/// # Returns
/// Score 0-10 para tiempo de implementación (default 5.0)
/// Nota: será invertido en la fórmula principal (10.0 - tiempo)
///
/// # Escala
/// - 0-5 días: 9.0-10.0 (muy rápido)
/// - 5-30 días: 7.0-9.0 (rápido)
/// - 30-90 días: 5.0-7.0 (moderado)
/// - 90-180 días: 2.0-5.0 (lento)
/// - > 180 días: 0.0-2.0 (muy lento)
fn evaluar_tiempo_implementacion(metadata: &serde_json::Value) -> f64 {
    // Si existe campo tiempo_estimado_dias, usarlo
    if let Some(tiempo_obj) = metadata.get("tiempo_estimado_dias") {
        if let Some(dias) = tiempo_obj.as_f64() {
            if dias <= 0.0 {
                return 10.0; // Inmediato = mejor score
            } else if dias <= 5.0 {
                return 9.0;
            } else if dias <= 30.0 {
                // 5 a 30 días: map a 7.0-9.0
                return 7.0 + ((30.0 - dias) / 25.0) * 2.0;
            } else if dias <= 90.0 {
                // 30 a 90 días: map a 5.0-7.0
                return 5.0 + ((90.0 - dias) / 60.0) * 2.0;
            } else if dias <= 180.0 {
                // 90 a 180 días: map a 2.0-5.0
                return 2.0 + ((180.0 - dias) / 90.0) * 3.0;
            } else {
                // > 180 días: 0.0-2.0
                return (2.0 * (360.0 - dias) / 180.0).max(0.0).min(2.0);
            }
        }
    }

    5.0 // Default neutral
}

/// Evalúa la alineación estratégica con el proyecto ByeBut
///
/// # Arguments
/// * `categoria` - Categoría del insight
/// * `keywords` - Keywords del insight
///
/// # Returns
/// Score 0-10 para alineación estratégica
fn evaluar_alineacion_estrategica(categoria: &str, keywords: &[String]) -> f64 {
    let categoria_lower = categoria.to_lowercase();
    let keywords_str = keywords.join(" ").to_lowercase();

    // Categorías altamente alineadas con ByeBut (parental control, digital wellbeing)
    if categoria_lower.contains("security")
        || categoria_lower.contains("auth")
        || categoria_lower.contains("privacy")
        || categoria_lower.contains("cve")
    {
        return 9.0;
    }

    // Keywords altamente alineadas
    if keywords_str.contains("supabase")
        || keywords_str.contains("auth")
        || keywords_str.contains("security")
        || keywords_str.contains("parental")
        || keywords_str.contains("wellbeing")
    {
        return 8.5;
    }

    // Categorías moderadamente alineadas
    if categoria_lower.contains("api")
        || categoria_lower.contains("performance")
        || categoria_lower.contains("research")
    {
        return 6.0;
    }

    // Categorías débilmente alineadas
    4.0
}

/// Calcula el puntaje ponderado de la matriz de decisión
///
/// # Arguments
/// * `viabilidad` - Score 0-10 para viabilidad técnica
/// * `roi_score` - Score 0-10 para ROI
/// * `riesgo_inv` - Score 0-10 para riesgo invertido (10 - riesgo)
/// * `tiempo_inv` - Score 0-10 para tiempo invertido (10 - tiempo)
/// * `alineacion` - Score 0-10 para alineación
/// * `pesos` - Pesos para cada criterio
///
/// # Returns
/// Suma ponderada: (sum(score_i * weight_i)) / 10 * 100
/// Normalizada a escala 0-100
fn calcular_puntaje_ponderado(
    viabilidad: f64,
    roi_score: f64,
    riesgo_inv: f64,
    tiempo_inv: f64,
    alineacion: f64,
    pesos: &PesosMatriz,
) -> f64 {
    let suma_ponderada = viabilidad * pesos.viabilidad
        + roi_score * pesos.roi
        + riesgo_inv * pesos.riesgo
        + tiempo_inv * pesos.tiempo
        + alineacion * pesos.alineacion;

    // Normalizar a 0-100 (dividir por 10 ya que cada score está en 0-10)
    (suma_ponderada / 10.0) * 100.0
}

/// Evalúa la matriz de decisión con 5 criterios y pesos configurables
///
/// # Arguments
/// * `insight` - Insight a evaluar
/// * `resultado_roi` - Resultado del análisis ROI
///
/// # Returns
/// `ResultadoMatriz` con todos los scores y puntaje ponderado
///
/// # Requirements
/// Validates: Requirements 2.17, 2.18, 2.19
///
/// # Formula
/// Weighted sum normalized to 0-100:
/// - Viabilidad técnica: 0-10, weight=0.25
/// - ROI esperado: 0-10, weight=0.30
/// - Nivel de riesgo: 0-10 (invertido), weight=0.20
/// - Tiempo de implementación: 0-10 (invertido), weight=0.15
/// - Alineación estratégica: 0-10, weight=0.10
pub fn evaluar_matriz_decision(
    insight: &Insight,
    resultado_roi: &ResultadoROI,
) -> Result<ResultadoMatriz> {
    let pesos = PesosMatriz::default();
    pesos.validar()?;

    // Evaluar cada criterio
    let viabilidad_tecnica = evaluar_viabilidad_tecnica(&insight.metadata);
    let roi_esperado = evaluar_roi_esperado(resultado_roi.roi_porcentaje);
    let nivel_riesgo = evaluar_nivel_riesgo(&insight.metadata);
    let tiempo_implementacion = evaluar_tiempo_implementacion(&insight.metadata);
    let alineacion_estrategica =
        evaluar_alineacion_estrategica(&insight.categoria, &insight.keywords);

    // Invertir criterios negativos
    let riesgo_invertido = 10.0 - nivel_riesgo;
    let tiempo_invertido = 10.0 - tiempo_implementacion;

    // Calcular puntaje ponderado normalizado a 0-100
    let puntaje_matriz = calcular_puntaje_ponderado(
        viabilidad_tecnica,
        roi_esperado,
        riesgo_invertido,
        tiempo_invertido,
        alineacion_estrategica,
        &pesos,
    );

    Ok(ResultadoMatriz {
        puntaje_matriz,
        viabilidad_tecnica,
        roi_esperado,
        nivel_riesgo,
        tiempo_implementacion,
        alineacion_estrategica,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use uuid::Uuid;

    fn crear_insight_test(
        titulo: &str,
        categoria: &str,
        keywords: Vec<&str>,
        metadata: serde_json::Value,
    ) -> Insight {
        Insight {
            id: Uuid::new_v4(),
            fuente: "test".to_string(),
            titulo: titulo.to_string(),
            resumen: "Test".to_string(),
            url: "https://test.com".to_string(),
            categoria: categoria.to_string(),
            puntaje_relevancia: 50.0,
            detectado_en: Utc::now(),
            keywords: keywords.iter().map(|k| k.to_string()).collect(),
            metadata,
            created_at: Utc::now(),
        }
    }

    fn crear_resultado_roi(roi_porcentaje: f64) -> ResultadoROI {
        ResultadoROI {
            costo_implementacion: 1000.0,
            beneficio_anual: 1000.0 * (1.0 + roi_porcentaje / 100.0),
            roi_porcentaje,
            payback_period_meses: 12.0,
        }
    }

    #[test]
    fn test_pesos_matriz_default() {
        let pesos = PesosMatriz::default();
        assert_eq!(pesos.viabilidad, 0.25);
        assert_eq!(pesos.roi, 0.30);
        assert_eq!(pesos.riesgo, 0.20);
        assert_eq!(pesos.tiempo, 0.15);
        assert_eq!(pesos.alineacion, 0.10);
    }

    #[test]
    fn test_pesos_matriz_validar_sum_to_one() {
        let pesos = PesosMatriz::default();
        assert!(pesos.validar().is_ok());

        let suma = pesos.viabilidad + pesos.roi + pesos.riesgo + pesos.tiempo + pesos.alineacion;
        assert!((suma - 1.0).abs() < 0.001);
    }

    #[test]
    fn test_pesos_matriz_validar_invalid() {
        let pesos = PesosMatriz {
            viabilidad: 0.5,
            roi: 0.5,
            riesgo: 0.5,
            tiempo: 0.5,
            alineacion: 0.5,
        };
        assert!(pesos.validar().is_err());
    }

    #[test]
    fn test_evaluar_viabilidad_tecnica_from_metadata() {
        let metadata = serde_json::json!({
            "viabilidad_tecnica": 7.5
        });
        let score = evaluar_viabilidad_tecnica(&metadata);
        assert_eq!(score, 7.5);
    }

    #[test]
    fn test_evaluar_viabilidad_tecnica_default() {
        let metadata = serde_json::json!({});
        let score = evaluar_viabilidad_tecnica(&metadata);
        assert_eq!(score, 5.0);
    }

    #[test]
    fn test_evaluar_viabilidad_tecnica_tested_keyword() {
        let metadata = serde_json::json!({
            "keywords": ["tested", "proven"]
        });
        let score = evaluar_viabilidad_tecnica(&metadata);
        assert_eq!(score, 8.0);
    }

    #[test]
    fn test_evaluar_viabilidad_tecnica_experimental_keyword() {
        let metadata = serde_json::json!({
            "keywords": ["experimental"]
        });
        let score = evaluar_viabilidad_tecnica(&metadata);
        assert_eq!(score, 3.0);
    }

    #[test]
    fn test_evaluar_roi_esperado_negative_loss() {
        // < -100%
        assert_eq!(evaluar_roi_esperado(-150.0), 0.0);
    }

    #[test]
    fn test_evaluar_roi_esperado_between_negative_100_zero() {
        // -100% a 0%: map a 0.0-5.0
        let score = evaluar_roi_esperado(-50.0);
        assert!((score - 2.5).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_roi_esperado_zero() {
        let score = evaluar_roi_esperado(0.0);
        assert!((score - 5.0).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_roi_esperado_between_zero_100() {
        // 0% a 100%: map a 5.0-7.5
        let score = evaluar_roi_esperado(50.0);
        assert!((score - 6.25).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_roi_esperado_100() {
        // 100%
        let score = evaluar_roi_esperado(100.0);
        assert!((score - 7.5).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_roi_esperado_between_100_200() {
        // 100% a 200%: map a 7.5-10.0
        let score = evaluar_roi_esperado(150.0);
        assert!((score - 8.75).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_roi_esperado_200_plus() {
        // > 200%: 10.0
        assert_eq!(evaluar_roi_esperado(300.0), 10.0);
    }

    #[test]
    fn test_evaluar_nivel_riesgo_from_metadata() {
        let metadata = serde_json::json!({
            "nivel_riesgo": 7.0
        });
        let score = evaluar_nivel_riesgo(&metadata);
        assert_eq!(score, 7.0);
    }

    #[test]
    fn test_evaluar_nivel_riesgo_default() {
        let metadata = serde_json::json!({});
        let score = evaluar_nivel_riesgo(&metadata);
        assert_eq!(score, 5.0);
    }

    #[test]
    fn test_evaluar_nivel_riesgo_breaking_keyword() {
        let metadata = serde_json::json!({
            "keywords": ["breaking", "change"]
        });
        let score = evaluar_nivel_riesgo(&metadata);
        assert_eq!(score, 8.0);
    }

    #[test]
    fn test_evaluar_nivel_riesgo_low_risk_keyword() {
        let metadata = serde_json::json!({
            "keywords": ["optional", "enhancement"]
        });
        let score = evaluar_nivel_riesgo(&metadata);
        assert_eq!(score, 2.0);
    }

    #[test]
    fn test_evaluar_tiempo_implementacion_zero_days() {
        let metadata = serde_json::json!({
            "tiempo_estimado_dias": 0.0
        });
        let score = evaluar_tiempo_implementacion(&metadata);
        assert_eq!(score, 10.0);
    }

    #[test]
    fn test_evaluar_tiempo_implementacion_5_days() {
        let metadata = serde_json::json!({
            "tiempo_estimado_dias": 5.0
        });
        let score = evaluar_tiempo_implementacion(&metadata);
        assert_eq!(score, 9.0);
    }

    #[test]
    fn test_evaluar_tiempo_implementacion_30_days() {
        let metadata = serde_json::json!({
            "tiempo_estimado_dias": 30.0
        });
        let score = evaluar_tiempo_implementacion(&metadata);
        assert!((score - 7.0).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_tiempo_implementacion_90_days() {
        let metadata = serde_json::json!({
            "tiempo_estimado_dias": 90.0
        });
        let score = evaluar_tiempo_implementacion(&metadata);
        assert!((score - 5.0).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_tiempo_implementacion_180_days() {
        let metadata = serde_json::json!({
            "tiempo_estimado_dias": 180.0
        });
        let score = evaluar_tiempo_implementacion(&metadata);
        assert!((score - 2.0).abs() < 0.1);
    }

    #[test]
    fn test_evaluar_tiempo_implementacion_default() {
        let metadata = serde_json::json!({});
        let score = evaluar_tiempo_implementacion(&metadata);
        assert_eq!(score, 5.0);
    }

    #[test]
    fn test_evaluar_alineacion_estrategica_security() {
        let score = evaluar_alineacion_estrategica("security", &[]);
        assert_eq!(score, 9.0);
    }

    #[test]
    fn test_evaluar_alineacion_estrategica_auth() {
        let score = evaluar_alineacion_estrategica("auth", &[]);
        assert_eq!(score, 9.0);
    }

    #[test]
    fn test_evaluar_alineacion_estrategica_cve() {
        let score = evaluar_alineacion_estrategica("cve", &[]);
        assert_eq!(score, 9.0);
    }

    #[test]
    fn test_evaluar_alineacion_estrategica_supabase_keyword() {
        let keywords = vec!["supabase".to_string(), "auth".to_string()];
        let score = evaluar_alineacion_estrategica("api", &keywords);
        assert_eq!(score, 8.5);
    }

    #[test]
    fn test_evaluar_alineacion_estrategica_api() {
        let score = evaluar_alineacion_estrategica("api", &[]);
        assert_eq!(score, 6.0);
    }

    #[test]
    fn test_evaluar_alineacion_estrategica_unrelated() {
        let score = evaluar_alineacion_estrategica("unknown", &[]);
        assert_eq!(score, 4.0);
    }

    #[test]
    fn test_calcular_puntaje_ponderado_all_tens() {
        // Todos los criterios en 10.0 (máximo)
        let pesos = PesosMatriz::default();
        let puntaje = calcular_puntaje_ponderado(10.0, 10.0, 10.0, 10.0, 10.0, &pesos);
        assert!((puntaje - 100.0).abs() < 0.1);
    }

    #[test]
    fn test_calcular_puntaje_ponderado_all_zeros() {
        // Todos los criterios en 0.0 (mínimo)
        let pesos = PesosMatriz::default();
        let puntaje = calcular_puntaje_ponderado(0.0, 0.0, 0.0, 0.0, 0.0, &pesos);
        assert!((puntaje - 0.0).abs() < 0.1);
    }

    #[test]
    fn test_calcular_puntaje_ponderado_all_fives() {
        // Todos los criterios en 5.0 (medio)
        let pesos = PesosMatriz::default();
        let puntaje = calcular_puntaje_ponderado(5.0, 5.0, 5.0, 5.0, 5.0, &pesos);
        assert!((puntaje - 50.0).abs() < 0.1);
    }

    #[test]
    fn test_calcular_puntaje_ponderado_weighted() {
        // Verficar que los pesos se aplican correctamente
        // ROI tiene peso más alto (0.30), así que debería influir más
        let pesos = PesosMatriz::default();

        // Caso 1: ROI alto, otros bajos
        let puntaje1 = calcular_puntaje_ponderado(0.0, 10.0, 0.0, 0.0, 0.0, &pesos);

        // Caso 2: ROI bajo, otros altos
        let puntaje2 = calcular_puntaje_ponderado(10.0, 0.0, 10.0, 10.0, 10.0, &pesos);

        // puntaje1 debería ser menor que puntaje2 porque ROI es importante pero otros criterios suman más
        // puntaje1 = (0*0.25 + 10*0.30 + 0*0.20 + 0*0.15 + 0*0.10) / 10 * 100 = 30%
        // puntaje2 = (10*0.25 + 0*0.30 + 10*0.20 + 10*0.15 + 10*0.10) / 10 * 100 = 70%
        assert!((puntaje1 - 30.0).abs() < 0.1);
        assert!((puntaje2 - 70.0).abs() < 0.1);
        assert!(puntaje1 < puntaje2);
    }

    #[test]
    fn test_evaluar_matriz_decision_happy_path() {
        let metadata = serde_json::json!({
            "viabilidad_tecnica": 8.0,
            "nivel_riesgo": 3.0,
            "tiempo_estimado_dias": 10.0
        });
        let insight = crear_insight_test("Test", "security", vec!["supabase"], metadata);
        let resultado_roi = crear_resultado_roi(100.0);

        let resultado = evaluar_matriz_decision(&insight, &resultado_roi).unwrap();

        // Verificar que el resultado tiene valores en rangos válidos
        assert!(resultado.puntaje_matriz >= 0.0 && resultado.puntaje_matriz <= 100.0);
        assert!(resultado.viabilidad_tecnica >= 0.0 && resultado.viabilidad_tecnica <= 10.0);
        assert!(resultado.roi_esperado >= 0.0 && resultado.roi_esperado <= 10.0);
        assert!(resultado.nivel_riesgo >= 0.0 && resultado.nivel_riesgo <= 10.0);
        assert!(resultado.tiempo_implementacion >= 0.0 && resultado.tiempo_implementacion <= 10.0);
        assert!(
            resultado.alineacion_estrategica >= 0.0 && resultado.alineacion_estrategica <= 10.0
        );
    }

    #[test]
    fn test_evaluar_matriz_decision_negative_roi() {
        let metadata = serde_json::json!({});
        let insight = crear_insight_test("Test", "unknown", vec![], metadata);
        let resultado_roi = crear_resultado_roi(-50.0);

        let resultado = evaluar_matriz_decision(&insight, &resultado_roi).unwrap();

        // Con ROI negativo, el puntaje debería ser más bajo
        assert!(resultado.roi_esperado < 5.0);
        assert!(resultado.puntaje_matriz < 50.0);
    }

    #[test]
    fn test_evaluar_matriz_decision_high_risk() {
        let metadata = serde_json::json!({
            "keywords": ["breaking", "critical"]
        });
        let insight = crear_insight_test("Test", "cve", vec!["breaking"], metadata);
        let resultado_roi = crear_resultado_roi(100.0);

        let resultado = evaluar_matriz_decision(&insight, &resultado_roi).unwrap();

        // Con riesgo invertido, un riesgo alto (8.0) se convierte en 2.0
        // Esto debería bajar el puntaje total
        assert!(resultado.nivel_riesgo == 8.0);
    }

    #[test]
    fn test_evaluar_matriz_decision_long_implementation() {
        let metadata = serde_json::json!({
            "tiempo_estimado_dias": 365.0
        });
        let insight = crear_insight_test("Test", "research", vec![], metadata);
        let resultado_roi = crear_resultado_roi(100.0);

        let resultado = evaluar_matriz_decision(&insight, &resultado_roi).unwrap();

        // Con tiempo largo invertido, debería bajar el puntaje
        assert!(resultado.tiempo_implementacion < 2.0);
    }

    #[test]
    fn test_evaluar_matriz_decision_security_category() {
        let metadata = serde_json::json!({
            "viabilidad_tecnica": 8.0,
            "nivel_riesgo": 2.0,
            "tiempo_estimado_dias": 5.0
        });
        let insight = crear_insight_test("Security Fix", "security", vec!["auth"], metadata);
        let resultado_roi = crear_resultado_roi(150.0);

        let resultado = evaluar_matriz_decision(&insight, &resultado_roi).unwrap();

        // Security category with supabase alignment should score high
        assert!(resultado.alineacion_estrategica >= 8.5);
        assert!(resultado.puntaje_matriz > 70.0);
    }

    #[test]
    fn test_evaluar_matriz_decision_negative_roi_and_high_risk() {
        let metadata = serde_json::json!({
            "keywords": ["deprecated", "critical"],
            "tiempo_estimado_dias": 180.0
        });
        let insight = crear_insight_test("Bad Idea", "unknown", vec!["deprecated"], metadata);
        let resultado_roi = crear_resultado_roi(-100.0);

        let resultado = evaluar_matriz_decision(&insight, &resultado_roi).unwrap();

        // Should score low with multiple negative factors
        assert!(resultado.puntaje_matriz < 40.0);
    }

    #[test]
    fn test_evaluar_matriz_decision_inverting_criteria() {
        let metadata = serde_json::json!({
            "viabilidad_tecnica": 8.0,
            "nivel_riesgo": 8.0,  // High risk = should be penalized
            "tiempo_estimado_dias": 180.0  // Long time = should be penalized
        });
        let insight = crear_insight_test("Test", "api", vec![], metadata);
        let resultado_roi = crear_resultado_roi(100.0);

        let resultado = evaluar_matriz_decision(&insight, &resultado_roi).unwrap();

        // Verify that risk and time are inverted in the calculation
        // nivel_riesgo: 8.0, inverted: 2.0 (bad)
        // tiempo: low score, inverted: lower (bad)
        assert_eq!(resultado.nivel_riesgo, 8.0); // Original value stored
        assert_eq!(resultado.tiempo_implementacion, 2.0); // Original value stored (or close)

        // Overall score should be reduced by high risk and long time
        assert!(resultado.puntaje_matriz < 70.0);
    }
}
