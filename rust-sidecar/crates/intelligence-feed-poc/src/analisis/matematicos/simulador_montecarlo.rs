//! Simulador Monte Carlo - Análisis probabilístico de ROI con paralelismo rayon
//!
//! Ejecuta 1000 simulaciones paralelas muestreando distribuciones normales para:
//! - Costo: μ=estimate, σ=20%
//! - Beneficio: μ=estimate, σ=30%
//!
//! Calcula:
//! - Percentiles P10, P50, P90 de la distribución ROI
//! - success_rate: porcentaje de simulaciones donde ROI > umbral
//! - Advertencia si success_rate < 0.50 (alta volatilidad)
//!
//! Requisitos: 2.6, 2.7, 2.8, 2.9, 10.2

use crate::persistencia::models::{Insight, ResultadoMonteCarlo};
use anyhow::Result;
use rayon::prelude::*;
use tracing::warn;

/// Número de simulaciones a ejecutar
const NUM_SIMULACIONES: usize = 1000;

/// Desviación estándar para costo: 20%
const SIGMA_COSTO_PCT: f64 = 0.20;

/// Desviación estándar para beneficio: 30%
const SIGMA_BENEFICIO_PCT: f64 = 0.30;

/// Extrae el costo de implementación desde metadata del insight
fn extraer_costo_implementacion(insight: &Insight) -> f64 {
    if let Some(costo_obj) = insight.metadata.get("costo_implementacion") {
        if let Some(costo_f64) = costo_obj.as_f64() {
            return costo_f64.max(0.1);
        }
    }
    1000.0 // Default
}

/// Extrae el beneficio estimado mensual desde metadata del insight
fn extraer_beneficio_mensual(insight: &Insight) -> f64 {
    if let Some(beneficio_obj) = insight.metadata.get("beneficio_estimado_mensual") {
        if let Some(beneficio_f64) = beneficio_obj.as_f64() {
            return beneficio_f64.max(0.0);
        }
    }
    0.0
}

/// Calcula ROI porcentaje: ((beneficio - costo) / costo) * 100
fn calcular_roi_porcentaje(costo: f64, beneficio_anual: f64) -> f64 {
    if costo <= 0.0 {
        -100.0
    } else {
        ((beneficio_anual - costo) / costo) * 100.0
    }
}

/// Genera una muestra aleatoria de una distribución normal
///
/// # Arguments
/// * `mu` - Media de la distribución
/// * `sigma` - Desviación estándar de la distribución
///
/// # Returns
/// Valor muestreado de la distribución normal
fn generar_muestra_normal(mu: f64, sigma: f64) -> f64 {
    // Generar dos números aleatorios uniformes en [0, 1)
    let u1: f64 = rand::random::<f64>();
    let u2: f64 = rand::random::<f64>();
    
    // Box-Muller transform
    let z0: f64 = (-2.0 * u1.ln()).sqrt() * (2.0 * std::f64::consts::PI * u2).cos();
    
    // Transformar a distribución normal con parámetros mu, sigma
    mu + z0 * sigma
}

/// Ejecuta una simulación individual retornando el ROI
///
/// # Arguments
/// * `costo_mu` - Media del costo (estimación)
/// * `costo_sigma` - Desviación estándar del costo (20% de mu)
/// * `beneficio_mu` - Media del beneficio mensual
/// * `beneficio_sigma` - Desviación estándar del beneficio (30% de mu)
///
/// # Returns
/// ROI porcentaje calculado para esta simulación
fn ejecutar_simulacion(
    costo_mu: f64,
    costo_sigma: f64,
    beneficio_mu: f64,
    beneficio_sigma: f64,
) -> f64 {
    // Muestrear costo de distribución normal
    let costo_sample = generar_muestra_normal(costo_mu, costo_sigma).max(0.1);
    
    // Muestrear beneficio mensual de distribución normal
    let beneficio_mensual_sample = generar_muestra_normal(beneficio_mu, beneficio_sigma).max(0.0);
    
    // Beneficio anual
    let beneficio_anual = beneficio_mensual_sample * 12.0;
    
    // Calcular ROI para esta simulación
    calcular_roi_porcentaje(costo_sample, beneficio_anual)
}

/// Calcula percentil de una distribución ordenada
///
/// # Arguments
/// * `datos` - Vector ordenado de valores
/// * `percentil` - Percentil deseado (0-100)
///
/// # Returns
/// Valor en el percentil especificado
fn calcular_percentil(datos: &[f64], percentil: f64) -> f64 {
    if datos.is_empty() {
        return 0.0;
    }
    
    if datos.len() == 1 {
        return datos[0];
    }
    
    // Normalizar percentil a [0, 1]
    let p = (percentil / 100.0).clamp(0.0, 1.0);
    
    // Calcular índice
    let index = p * (datos.len() as f64 - 1.0);
    let lower_index = index.floor() as usize;
    let upper_index = (lower_index + 1).min(datos.len() - 1);
    let fraction = index - lower_index as f64;
    
    // Interpolación lineal
    datos[lower_index] * (1.0 - fraction) + datos[upper_index] * fraction
}

/// Ejecuta 1000 simulaciones Monte Carlo paralelas y calcula estadísticas
///
/// # Arguments
/// * `insight` - Insight con metadata que contiene costo_implementacion y beneficio_estimado_mensual
/// * `umbral_roi` - Umbral ROI para calcular success_rate (típicamente AUTO_EXEC_ROI_MINIMO)
///
/// # Returns
/// `ResultadoMonteCarlo` con percentiles, success_rate y advertencias
///
/// # Requirements
/// Validates: Requirements 2.6, 2.7, 2.8, 2.9, 10.2
pub fn simular_montecarlo(insight: &Insight, umbral_roi: f64) -> Result<ResultadoMonteCarlo> {
    // Extraer parámetros del insight
    let costo_estimado = extraer_costo_implementacion(insight);
    let beneficio_estimado_mensual = extraer_beneficio_mensual(insight);
    
    // Calcular desviaciones estándar (σ = μ * porcentaje)
    let costo_sigma = costo_estimado * SIGMA_COSTO_PCT;
    let beneficio_sigma = beneficio_estimado_mensual * SIGMA_BENEFICIO_PCT;
    
    // Ejecutar 1000 simulaciones en paralelo usando rayon
    let resultados_roi: Vec<f64> = (0..NUM_SIMULACIONES)
        .into_par_iter()
        .map(|_| {
            ejecutar_simulacion(
                costo_estimado,
                costo_sigma,
                beneficio_estimado_mensual,
                beneficio_sigma,
            )
        })
        .collect();
    
    // Ordenar resultados para calcular percentiles
    let mut resultados_ordenados = resultados_roi.clone();
    resultados_ordenados.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    
    // Calcular percentiles P10, P50, P90
    let percentil_10 = calcular_percentil(&resultados_ordenados, 10.0);
    let percentil_50 = calcular_percentil(&resultados_ordenados, 50.0);
    let percentil_90 = calcular_percentil(&resultados_ordenados, 90.0);
    
    // Calcular success_rate: porcentaje de simulaciones donde ROI > umbral
    let num_exitosas = resultados_roi.iter().filter(|&&roi| roi > umbral_roi).count();
    let success_rate = num_exitosas as f64 / NUM_SIMULACIONES as f64;
    
    // Generar advertencias
    let mut advertencias = Vec::new();
    
    if success_rate < 0.50 {
        let msg = format!(
            "Alta volatilidad detectada: success_rate = {:.2}% (< 50%). P10={:.2}%, P50={:.2}%, P90={:.2}%",
            success_rate * 100.0,
            percentil_10,
            percentil_50,
            percentil_90
        );
        warn!("{}", msg);
        advertencias.push(msg);
    }
    
    Ok(ResultadoMonteCarlo {
        num_simulaciones: NUM_SIMULACIONES,
        success_rate,
        percentil_10,
        percentil_50,
        percentil_90,
        advertencias,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use uuid::Uuid;

    /// Helper para crear un insight de prueba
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
    fn test_montecarlo_retorna_estructura_correcta() {
        // Given: insight con costo y beneficio estimados
        let insight = crear_insight_test(Some(1000.0), Some(200.0));
        let umbral = 50.0;
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: estructura contiene valores válidos
        assert_eq!(resultado.num_simulaciones, 1000);
        assert!(resultado.success_rate >= 0.0 && resultado.success_rate <= 1.0);
        assert!(!resultado.percentil_10.is_nan());
        assert!(!resultado.percentil_50.is_nan());
        assert!(!resultado.percentil_90.is_nan());
    }

    #[test]
    fn test_montecarlo_percentiles_ordenados() {
        // Given: insight con ROI positivo esperado
        let insight = crear_insight_test(Some(1000.0), Some(200.0));
        let umbral = 50.0;
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: P10 < P50 < P90
        assert!(resultado.percentil_10 <= resultado.percentil_50);
        assert!(resultado.percentil_50 <= resultado.percentil_90);
    }

    #[test]
    fn test_montecarlo_high_roi_high_success_rate() {
        // Given: insight con ROI muy alto (1000% esperado)
        // Costo: 100, Beneficio mensual: 100 -> Beneficio anual: 1200
        // ROI = ((1200 - 100) / 100) * 100 = 1100%
        let insight = crear_insight_test(Some(100.0), Some(100.0));
        let umbral = 50.0;
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: success_rate debería ser alto (la mayoría superarán umbral)
        assert!(resultado.success_rate > 0.7, "success_rate = {}", resultado.success_rate);
    }

    #[test]
    fn test_montecarlo_zero_beneficio_low_success_rate() {
        // Given: insight con beneficio nulo
        let insight = crear_insight_test(Some(1000.0), Some(0.0));
        let umbral = 0.1; // Muy bajo
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: success_rate debería ser bajo (la mayoría serán negativos)
        assert!(resultado.success_rate < 0.5, "success_rate = {}", resultado.success_rate);
    }

    #[test]
    fn test_montecarlo_warning_cuando_success_rate_bajo() {
        // Given: insight con beneficio bajo (umbral alto)
        let insight = crear_insight_test(Some(1000.0), Some(10.0));
        let umbral = 500.0; // ROI esperado ~ 20%, umbral es 500%
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: success_rate < 0.50 y hay advertencia
        if resultado.success_rate < 0.50 {
            assert!(!resultado.advertencias.is_empty());
            assert!(resultado.advertencias[0].contains("Alta volatilidad"));
        }
    }

    #[test]
    fn test_montecarlo_percentil_calculation() {
        // Given: datos de prueba ordenados [1, 2, 3, 4, 5]
        let datos = vec![1.0, 2.0, 3.0, 4.0, 5.0];
        
        // When: calculamos percentiles
        let p10 = calcular_percentil(&datos, 10.0);
        let p50 = calcular_percentil(&datos, 50.0);
        let p90 = calcular_percentil(&datos, 90.0);
        
        // Then: percentiles son aproximadamente correctos
        assert!(p10 < 2.0); // P10 debe estar cerca del inicio
        assert!(p50 > 2.0 && p50 < 4.0); // P50 debe estar en la mitad (~3)
        assert!(p90 > 4.0); // P90 debe estar cerca del final
    }

    #[test]
    fn test_montecarlo_no_nan_values() {
        // Given: insight con valores razonables
        let insight = crear_insight_test(Some(500.0), Some(150.0));
        let umbral = 25.0;
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: no hay valores NaN
        assert!(!resultado.percentil_10.is_nan());
        assert!(!resultado.percentil_50.is_nan());
        assert!(!resultado.percentil_90.is_nan());
        assert!(!resultado.success_rate.is_nan());
    }

    #[test]
    fn test_montecarlo_resultado_reproducible_distribution() {
        // Given: mismo insight ejecutado dos veces
        let insight = crear_insight_test(Some(1000.0), Some(200.0));
        let umbral = 50.0;
        
        // When: ejecutamos Monte Carlo dos veces
        let resultado1 = simular_montecarlo(&insight, umbral).unwrap();
        let resultado2 = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: Los percentiles deben ser similares (dentro de margen estadístico)
        // No idénticos porque es probabilístico, pero similar distribución
        let diferencia_p50 = (resultado1.percentil_50 - resultado2.percentil_50).abs();
        
        // Permitir diferencia de hasta 50% del ROI estimado (fluctuación normal)
        assert!(diferencia_p50 < 200.0);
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
    fn test_generar_muestra_normal_dentro_rango() {
        // Given: parámetros de distribución normal
        let mu = 100.0;
        let sigma = 20.0;
        
        // When: generamos múltiples muestras
        let muestras: Vec<f64> = (0..100)
            .map(|_| generar_muestra_normal(mu, sigma))
            .collect();
        
        // Then: la mayoría están dentro de 3 sigmas
        let count_dentro_3sigma = muestras
            .iter()
            .filter(|&&x| (x - mu).abs() <= 3.0 * sigma)
            .count();
        
        // Esperamos ~99.7% dentro de 3 sigmas
        assert!(count_dentro_3sigma >= 97); // Al menos 97 de 100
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
        assert_eq!(costo, 1000.0);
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
    fn test_montecarlo_metadata_vacia() {
        // Given: insight sin metadata
        let insight = crear_insight_test(None, None);
        let umbral = 50.0;
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: retorna resultado válido con defaults
        assert_eq!(resultado.num_simulaciones, 1000);
        assert!(resultado.success_rate >= 0.0 && resultado.success_rate <= 1.0);
    }

    #[test]
    fn test_montecarlo_gran_costo() {
        // Given: insight con costo muy grande
        let insight = crear_insight_test(Some(1_000_000.0), Some(100_000.0));
        let umbral = 50.0;
        
        // When: ejecutamos Monte Carlo
        let resultado = simular_montecarlo(&insight, umbral).unwrap();
        
        // Then: calcula correctamente sin overflow
        assert!(!resultado.percentil_50.is_infinite());
        assert!(!resultado.percentil_90.is_infinite());
    }
}
