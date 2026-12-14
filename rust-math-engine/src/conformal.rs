//! Split-conformal calibration — intervalos con cobertura marginal
//! garantizada (Vovk et al.), versión determinística para residuos
//! históricos del ensemble.
//!
//! Uso: los `scores` son no-conformidad calibrada (típicamente |residuo|
//! de un holdout reciente). El semiancho devuelto Q satisface
//!   P(|error nuevo| ≤ Q) ≥ 1 − α
//! sobre la distribución de calibración — a diferencia del cuantil
//! empírico, el nivel se ajusta por el factor (n+1)/n.
//!
//! Honestidad: si k = ⌈(n+1)(1−α)⌉ > n el intervalo conformal es
//! infinito — se devuelve `None` en vez de un número que no garantiza
//! cobertura (mismo criterio que MIN_INTERVAL_SAMPLES del ensemble).

use crate::error::MathError;

/// Semiancho conformal para scores de no-conformidad (≥0).
///
/// `alpha` ∈ (0,1) es el nivel de significancia (0.1 → cobertura ≥90%).
/// `scores` se ordenan internamente; no se muta el slice.
/// Devuelve `None` si: scores vacío, alpha fuera de rango, o k > n
/// (cobertura inalcanzable con esa calibración — honesto).
pub fn conformal_halfwidth(scores: &[f64], alpha: f64) -> Result<Option<f64>, MathError> {
    if !(alpha > 0.0 && alpha < 1.0) {
        return Err(MathError::InvalidParams("alpha must be in (0,1)"));
    }
    let n = scores.len();
    if n == 0 {
        return Ok(None);
    }
    if scores.iter().any(|s| !s.is_finite() || *s < 0.0) {
        return Err(MathError::InvalidParams("scores must be finite and >= 0"));
    }

    // Nivel conformal: k = ⌈(n+1)(1−α)⌉, índice 1-based sobre scores
    // ordenados. k > n ⇒ intervalo infinito ⇒ None (sin garantía).
    let k = ((n as f64 + 1.0) * (1.0 - alpha)).ceil() as usize;
    if k > n {
        return Ok(None);
    }
    let mut sorted: Vec<f64> = scores.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    Ok(Some(sorted[k - 1]))
}

/// Cobertura empírica de un semiancho Q sobre scores frescos:
/// fracción de |score| ≤ Q. Sirve para validar en tests/simulaciones
/// que el Q conformal efectivamente cubre ≈ 1−α.
pub fn empirical_coverage(scores: &[f64], halfwidth: f64) -> f64 {
    if scores.is_empty() {
        return 0.0;
    }
    let covered = scores.iter().filter(|s| s.abs() <= halfwidth).count();
    covered as f64 / scores.len() as f64
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_bad_alpha_and_scores() {
        assert!(conformal_halfwidth(&[1.0], 0.0).is_err());
        assert!(conformal_halfwidth(&[1.0], 1.0).is_err());
        assert!(conformal_halfwidth(&[1.0, -0.5], 0.1).is_err());
        assert!(conformal_halfwidth(&[1.0, f64::NAN], 0.1).is_err());
    }

    #[test]
    fn empty_scores_returns_none() {
        assert_eq!(conformal_halfwidth(&[], 0.1).unwrap(), None);
    }

    #[test]
    fn conformal_is_slightly_wider_than_plain_quantile() {
        // n=19, α=0.1 → k = ⌈20·0.9⌉ = 18 → sorted[17].
        // El cuantil empírico 0.9 sobre 19 puntos daría ~sorted[17]
        // también — la diferencia aparece en el borde k=n+1→None.
        let scores: Vec<f64> = (1..=19).map(|i| i as f64).collect();
        let q = conformal_halfwidth(&scores, 0.1).unwrap().unwrap();
        assert_eq!(q, 18.0);
    }

    #[test]
    fn k_greater_than_n_is_honest_none() {
        // n=5, α=0.01 → k = ⌈6·0.99⌉ = 6 > 5 → sin garantía → None.
        assert_eq!(conformal_halfwidth(&[1.0, 2.0, 3.0, 4.0, 5.0], 0.01).unwrap(), None);
        // Pero α=0.2 → k = ⌈6·0.8⌉ = 5 ≤ 5 → sorted[4] = 5.0.
        assert_eq!(conformal_halfwidth(&[1.0, 2.0, 3.0, 4.0, 5.0], 0.2).unwrap(), Some(5.0));
    }

    #[test]
    fn empirical_coverage_matches_level_on_uniform_scores() {
        // Scores ~ U(0,1): Q conformal al 90% debe cubrir ≈90%+.
        // Generados con LCG determinista (sin depender de rand del crate).
        let mut scores = Vec::with_capacity(1000);
        let mut state = 0x9E3779B97F4A7C15u64;
        for _ in 0..1000 {
            state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
            scores.push(((state >> 33) as f64) / (u32::MAX as f64));
        }
        let q = conformal_halfwidth(&scores[..800], 0.1).unwrap().unwrap();
        let cov = empirical_coverage(&scores[800..], q);
        // Cobertura conformal ≥ 1−α marginalmente; en muestra finita
        // puede pasar el objetivo — assert flojo pero significativo.
        assert!(cov >= 0.85, "coverage {} < 0.85 con q={}", cov, q);
    }
}
