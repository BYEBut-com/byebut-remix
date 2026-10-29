//! Modelo Bayesiano - Análisis probabilístico con actualización de creencias
//!
//! Calcula probabilidades usando Bayes theorem:
//! - Prior: Probabilidad base de éxito histórica para la categoría
//! - Likelihood: Probabilidad del insight actual basada en relevancia + Monte Carlo
//! - Posterior: Probabilidad actualizada = (prior * likelihood) / evidence
//! - Evidence: Normalización = prior * likelihood + (1-prior) * (1-likelihood)
//!
//! Requisitos: 2.10, 2.11, 2.12, 2.13

use crate::persistencia::models::{Insight, ResultadoBayesiano};
use anyhow::Result;
use sqlx::PgPool;

/// Constante para prior por defecto cuando no hay historial
const PRIOR_DEFAULT: f64 = 0.50;

/// Calcula el prior probability basándose en decisiones históricas de la categoría
///
/// # Arguments
/// * `pool` - Pool de conexiones a Postgres
/// * `categoria` - Categoría del insight (cve, api_change, research, etc)
///
/// # Returns
/// Prior probability (0-1) calculado como tasa de éxito histórica
/// Default 0.50 si no hay historial
///
/// # Note
/// Asume que "éxito" es cuando roi_real es positivo
/// Si no hay datos históricos, retorna PRIOR_DEFAULT
async fn calcular_prior_from_history(pool: &PgPool, categoria: &str) -> Result<f64> {
    // Query insights relacionados a esta categoría que tengan decisiones históricas
    // Usamos query raw para evitar problemas de compile-time checking
    let sql = r#"
        SELECT 
            COUNT(*) as total_count,
            SUM(CASE 
                WHEN dh.roi_real IS NOT NULL AND dh.roi_real > 0 THEN 1 
                ELSE 0 
            END) as success_count
        FROM intelligence.decisiones_historicas dh
        INNER JOIN intelligence.insights i ON dh.insight_original_id = i.id
        WHERE i.categoria = $1
    "#;

    let result: Option<(Option<i64>, Option<i64>)> = sqlx::query_as(sql)
        .bind(categoria)
        .fetch_optional(pool)
        .await?;

    match result {
        Some((Some(total), Some(successes))) if total > 0 => {
            let total_f64 = total as f64;
            let success_f64 = successes as f64;

            // Calcular tasa de éxito histórica
            let prior = success_f64 / total_f64;
            Ok(prior.clamp(0.0, 1.0))
        }
        Some((Some(total), _)) if total == 0 => {
            // Si no hay datos históricos, usar default
            Ok(PRIOR_DEFAULT)
        }
        _ => Ok(PRIOR_DEFAULT),
    }
}

/// Calcula la likelihood basada en puntaje de relevancia y tasa de éxito Monte Carlo
///
/// # Arguments
/// * `puntaje_relevancia` - Score 0-100 del insight
/// * `monte_carlo_success_rate` - Tasa de éxito de simulaciones (0-1)
///
/// # Returns
/// Likelihood probability (0-1)
///
/// # Calculation
/// likelihood = (puntaje_relevancia / 100) * monte_carlo_success_rate
///
/// # Note
/// Combina dos señales de confianza:
/// - Relevancia del insight basada en keywords
/// - Probabilidad de éxito estimada por Monte Carlo
fn calcular_likelihood(puntaje_relevancia: f64, monte_carlo_success_rate: f64) -> f64 {
    // Normalizar puntaje_relevancia a 0-1
    let relevancia_normalized = (puntaje_relevancia / 100.0).clamp(0.0, 1.0);

    // Combinar con Monte Carlo success rate
    let likelihood = relevancia_normalized * monte_carlo_success_rate;

    likelihood.clamp(0.0, 1.0)
}

/// Calcula la probabilidad posterior usando Bayes theorem
///
/// # Arguments
/// * `prior` - Prior probability
/// * `likelihood` - Likelihood probability
///
/// # Returns
/// Tupla (posterior, evidence)
///
/// # Calculation
/// evidence = prior * likelihood + (1 - prior) * (1 - likelihood)
/// posterior = (prior * likelihood) / evidence
///
/// # Panic
/// Panics si evidence es 0 (teóricamente imposible con probabilidades válidas)
fn calcular_posterior_y_evidence(prior: f64, likelihood: f64) -> (f64, f64) {
    // Calcular evidence (normalización)
    let evidence = (prior * likelihood) + ((1.0 - prior) * (1.0 - likelihood));

    // Evitar división por cero (teóricamente imposible, pero ser defensivos)
    if evidence == 0.0 {
        // Si evidence es 0, retornar posterior basado en prior
        return (prior, 1e-10);
    }

    // Calcular posterior
    let posterior = (prior * likelihood) / evidence;

    (posterior.clamp(0.0, 1.0), evidence)
}

/// Calcula probabilidad posterior usando Bayes theorem con prior histórico
///
/// # Arguments
/// * `pool` - Pool de conexiones a Postgres para queries
/// * `insight` - Insight con categoría, puntaje_relevancia
/// * `monte_carlo_success_rate` - Tasa de éxito del simulador Monte Carlo (0-1)
///
/// # Returns
/// `ResultadoBayesiano` con prior, likelihood, posterior, evidence
///
/// # Flow
/// 1. Query decisiones_historicas para calcular prior por categoría
/// 2. Usar default 0.50 si no hay historial
/// 3. Calcular likelihood de (puntaje_relevancia / 100) * monte_carlo_rate
/// 4. Aplicar Bayes theorem: posterior = (prior * likelihood) / evidence
/// 5. Calcular evidence: prior * likelihood + (1-prior) * (1-likelihood)
///
/// # Requirements
/// Validates: Requirements 2.10, 2.11, 2.12, 2.13
pub async fn calcular_posterior(
    pool: &PgPool,
    insight: &Insight,
    monte_carlo_success_rate: f64,
) -> Result<ResultadoBayesiano> {
    // 1. Calcular prior basado en historial de categoría
    let prior = calcular_prior_from_history(pool, &insight.categoria).await?;

    // 2. Calcular likelihood basado en relevancia y Monte Carlo
    let likelihood = calcular_likelihood(insight.puntaje_relevancia, monte_carlo_success_rate);

    // 3. Calcular posterior y evidence usando Bayes theorem
    let (posterior, evidence) = calcular_posterior_y_evidence(prior, likelihood);

    Ok(ResultadoBayesiano {
        prior,
        likelihood,
        posterior,
        evidence,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use uuid::Uuid;

    /// Helper para crear un insight de prueba
    fn crear_insight_test(categoria: &str, puntaje_relevancia: f64) -> Insight {
        Insight {
            id: Uuid::new_v4(),
            fuente: "test".to_string(),
            titulo: "Test Insight".to_string(),
            resumen: "Test".to_string(),
            url: "https://test.com".to_string(),
            categoria: categoria.to_string(),
            puntaje_relevancia,
            detectado_en: Utc::now(),
            keywords: vec!["test".to_string()],
            metadata: serde_json::json!({}),
            created_at: Utc::now(),
        }
    }

    // =========================================================================
    // Tests: calcular_likelihood
    // =========================================================================

    #[test]
    fn test_likelihood_both_perfect() {
        // Si puntaje=100 y monte_carlo=1.0, likelihood debe ser 1.0
        let likelihood = calcular_likelihood(100.0, 1.0);
        assert_eq!(likelihood, 1.0);
    }

    #[test]
    fn test_likelihood_both_zero() {
        // Si puntaje=0 y monte_carlo=0.0, likelihood debe ser 0.0
        let likelihood = calcular_likelihood(0.0, 0.0);
        assert_eq!(likelihood, 0.0);
    }

    #[test]
    fn test_likelihood_half_half() {
        // Si puntaje=50 y monte_carlo=0.50, likelihood debe ser 0.25
        let likelihood = calcular_likelihood(50.0, 0.50);
        assert!((likelihood - 0.25).abs() < 1e-10);
    }

    #[test]
    fn test_likelihood_75_50() {
        // Si puntaje=75 y monte_carlo=0.50, likelihood debe ser 0.375
        let likelihood = calcular_likelihood(75.0, 0.50);
        assert!((likelihood - 0.375).abs() < 1e-10);
    }

    #[test]
    fn test_likelihood_exceeds_one_clamped() {
        // Si valores son válidos, likelihood nunca debe exceder 1.0
        let likelihood = calcular_likelihood(100.0, 1.5); // monte_carlo > 1.0
        assert!(likelihood <= 1.0);
    }

    #[test]
    fn test_likelihood_negative_clamped() {
        // Si valores son negativos, likelihood debe ser 0.0
        let likelihood = calcular_likelihood(-50.0, -0.5);
        assert!(likelihood >= 0.0);
    }

    // =========================================================================
    // Tests: calcular_posterior_y_evidence
    // =========================================================================

    #[test]
    fn test_posterior_with_certainty() {
        // Si prior=1.0 y likelihood=1.0, posterior debe ser 1.0
        let (posterior, evidence) = calcular_posterior_y_evidence(1.0, 1.0);
        assert_eq!(posterior, 1.0);
        // evidence = 1.0 * 1.0 + (1-1.0) * (1-1.0) = 1.0
        assert_eq!(evidence, 1.0);
    }

    #[test]
    fn test_posterior_with_no_certainty() {
        // Si prior=0.0 y likelihood=0.0, posterior debe ser 0.0
        let (posterior, evidence) = calcular_posterior_y_evidence(0.0, 0.0);
        assert_eq!(posterior, 0.0);
        // evidence = 0.0 * 0.0 + (1-0.0) * (1-0.0) = 1.0
        assert_eq!(evidence, 1.0);
    }

    #[test]
    fn test_posterior_equal_prior_likelihood() {
        // Si prior=0.5 y likelihood=0.5
        // evidence = 0.5 * 0.5 + 0.5 * 0.5 = 0.5
        // posterior = (0.5 * 0.5) / 0.5 = 0.5
        let (posterior, evidence) = calcular_posterior_y_evidence(0.5, 0.5);
        assert!((posterior - 0.5).abs() < 1e-10);
        assert!((evidence - 0.5).abs() < 1e-10);
    }

    #[test]
    fn test_posterior_high_prior_low_likelihood() {
        // Si prior=0.8 y likelihood=0.2
        // evidence = 0.8 * 0.2 + 0.2 * 0.8 = 0.32
        // posterior = (0.8 * 0.2) / 0.32 = 0.5
        let (posterior, evidence) = calcular_posterior_y_evidence(0.8, 0.2);
        assert!((posterior - 0.5).abs() < 1e-10);
        assert!((evidence - 0.32).abs() < 1e-10);
    }

    #[test]
    fn test_posterior_low_prior_high_likelihood() {
        // Si prior=0.2 y likelihood=0.8
        // evidence = 0.2 * 0.8 + 0.8 * 0.2 = 0.32
        // posterior = (0.2 * 0.8) / 0.32 = 0.5
        let (posterior, evidence) = calcular_posterior_y_evidence(0.2, 0.8);
        assert!((posterior - 0.5).abs() < 1e-10);
        assert!((evidence - 0.32).abs() < 1e-10);
    }

    #[test]
    fn test_posterior_strongly_supported() {
        // Si prior=0.6 y likelihood=0.8
        // evidence = 0.6 * 0.8 + 0.4 * 0.2 = 0.48 + 0.08 = 0.56
        // posterior = (0.6 * 0.8) / 0.56 ≈ 0.857
        let (posterior, _evidence) = calcular_posterior_y_evidence(0.6, 0.8);
        let expected_posterior = (0.6 * 0.8) / 0.56;
        assert!((posterior - expected_posterior).abs() < 1e-10);
    }

    #[test]
    fn test_posterior_strongly_opposed() {
        // Si prior=0.6 y likelihood=0.2
        // evidence = 0.6 * 0.2 + 0.4 * 0.8 = 0.12 + 0.32 = 0.44
        // posterior = (0.6 * 0.2) / 0.44 ≈ 0.273
        let (posterior, _evidence) = calcular_posterior_y_evidence(0.6, 0.2);
        let expected_posterior = (0.6 * 0.2) / 0.44;
        assert!((posterior - expected_posterior).abs() < 1e-10);
    }

    // =========================================================================
    // Tests: integración básica sin base de datos
    // =========================================================================

    #[test]
    fn test_likelihood_integration_high_relevance_high_mc() {
        // Insight muy relevante + Monte Carlo favorable
        let insight = crear_insight_test("api_change", 85.0);
        let mc_rate = 0.75;
        let likelihood = calcular_likelihood(insight.puntaje_relevancia, mc_rate);

        // (85/100) * 0.75 = 0.6375
        assert!((likelihood - 0.6375).abs() < 1e-10);
    }

    #[test]
    fn test_likelihood_integration_low_relevance_low_mc() {
        // Insight poco relevante + Monte Carlo desfavorable
        let insight = crear_insight_test("research", 20.0);
        let mc_rate = 0.3;
        let likelihood = calcular_likelihood(insight.puntaje_relevancia, mc_rate);

        // (20/100) * 0.3 = 0.06
        assert!((likelihood - 0.06).abs() < 1e-10);
    }

    #[test]
    fn test_posterior_integration_default_prior() {
        // Usar prior default 0.50 (sin base de datos)
        let prior = PRIOR_DEFAULT;
        let insight = crear_insight_test("cve", 50.0);
        let mc_rate = 0.5;

        let likelihood = calcular_likelihood(insight.puntaje_relevancia, mc_rate);
        let (posterior, evidence) = calcular_posterior_y_evidence(prior, likelihood);

        // prior=0.5, likelihood=0.25
        // evidence = 0.5*0.25 + 0.5*0.75 = 0.125 + 0.375 = 0.5
        // posterior = 0.125 / 0.5 = 0.25
        assert!((likelihood - 0.25).abs() < 1e-10);
        assert!((evidence - 0.5).abs() < 1e-10);
        assert!((posterior - 0.25).abs() < 1e-10);
    }

    #[test]
    fn test_bayesian_result_structure() {
        // Verificar que ResultadoBayesiano se construye correctamente
        let resultado = ResultadoBayesiano {
            prior: 0.5,
            likelihood: 0.25,
            posterior: 0.25,
            evidence: 0.5,
        };

        assert_eq!(resultado.prior, 0.5);
        assert_eq!(resultado.likelihood, 0.25);
        assert_eq!(resultado.posterior, 0.25);
        assert_eq!(resultado.evidence, 0.5);
    }

    // =========================================================================
    // Property-based style tests
    // =========================================================================

    #[test]
    fn test_posterior_bounded_zero_one() {
        // Property: posterior siempre está en [0, 1]
        let test_cases = vec![
            (0.0, 0.0),
            (1.0, 1.0),
            (0.5, 0.5),
            (0.3, 0.7),
            (0.9, 0.1),
            (0.01, 0.99),
        ];

        for (prior, likelihood) in test_cases {
            let (posterior, _) = calcular_posterior_y_evidence(prior, likelihood);
            assert!(
                posterior >= 0.0 && posterior <= 1.0,
                "posterior out of bounds: {} for prior={}, likelihood={}",
                posterior,
                prior,
                likelihood
            );
        }
    }

    #[test]
    fn test_evidence_bounded_zero_one() {
        // Property: evidence siempre está en [0, 1]
        let test_cases = vec![
            (0.0, 0.0),
            (1.0, 1.0),
            (0.5, 0.5),
            (0.3, 0.7),
            (0.9, 0.1),
            (0.01, 0.99),
        ];

        for (prior, likelihood) in test_cases {
            let (_, evidence) = calcular_posterior_y_evidence(prior, likelihood);
            assert!(
                evidence >= 0.0 && evidence <= 1.0,
                "evidence out of bounds: {} for prior={}, likelihood={}",
                evidence,
                prior,
                likelihood
            );
        }
    }

    #[test]
    fn test_bayes_symmetry_property() {
        // Property: Bayes theorem es simétrico en ciertos casos
        // Si prior=p1 likelihood=l1 y prior=l1 likelihood=p1,
        // los posteriores deberían ser iguales
        let test_cases = vec![(0.3, 0.7), (0.2, 0.8), (0.1, 0.9), (0.5, 0.5)];

        for (prior, likelihood) in test_cases {
            let (post1, _) = calcular_posterior_y_evidence(prior, likelihood);
            let (post2, _) = calcular_posterior_y_evidence(likelihood, prior);
            assert!(
                (post1 - post2).abs() < 1e-10,
                "Bayes asymmetry detected: prior={}, likelihood={}",
                prior,
                likelihood
            );
        }
    }

    #[test]
    fn test_likelihood_normalization_property() {
        // Property: likelihood siempre está en [0, 1]
        let test_cases = vec![
            (0.0, 0.0),
            (100.0, 1.0),
            (50.0, 0.5),
            (75.0, 0.75),
            (-10.0, 0.0), // Should clamp to 0
            (150.0, 1.0), // Should clamp to 1
        ];

        for (relevancia, mc) in test_cases {
            let likelihood = calcular_likelihood(relevancia, mc);
            assert!(
                likelihood >= 0.0 && likelihood <= 1.0,
                "likelihood out of bounds: {} for relevancia={}, mc={}",
                likelihood,
                relevancia,
                mc
            );
        }
    }
}
