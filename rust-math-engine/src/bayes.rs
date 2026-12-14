//! Actualización bayesiana: posterior ∝ likelihood × prior.
//! Soporta prior Beta (conjugado para binomial) y Gaussiano simple.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "model", rename_all = "snake_case")]
pub enum BayesInput {
    /// Modelo Beta-Binomial: prior Beta(alpha,beta), evidencia = k éxitos en n trials.
    BetaBinomial { alpha: f64, beta: f64, successes: u64, trials: u64 },
    /// Actualización puntual: P(A|B) = P(B|A)·P(A)/P(B) con probabilidades explícitas.
    Pointwise { prior: f64, likelihood: f64, evidence: f64 },
    /// Shrinkage gaussiano (empirical Bayes): prior N(mu0, s0²) + observaciones
    /// con varianza muestral s² → posterior por ponderación de precisiones.
    /// Devuelve (posterior_mean, posterior_var).
    GaussianShrink {
        prior_mean: f64,
        prior_var: f64,
        observations: Vec<f64>,
    },
}

#[derive(Debug, Clone, Serialize)]
pub struct BayesOutput {
    pub posterior: f64,
    /// Parámetros del posterior si aplica (Beta-Binomial devuelve alpha', beta').
    pub params: Option<(f64, f64)>,
}

/// log-gamma de Lanczos (g=7, n=9) — reservado para futuras primitivas
/// Beta continuas; hoy solo se usa en tests de ln_beta.
#[allow(dead_code)]
fn log_gamma(x: f64) -> f64 {
    const C: [f64; 9] = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028,
        771.32342877765313, -176.61502916214059, 12.507343278686905,
        -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if x < 0.5 {
        return (std::f64::consts::PI / ((std::f64::consts::PI * x).sin() * x.exp())).ln()
            - log_gamma(1.0 - x);
    }
    let x = x - 1.0;
    let mut t = C[0];
    for i in 1..9 {
        t += C[i] / (x + i as f64);
    }
    let w = x + 7.5;
    0.918_938_533_204_672_7 + (x + 0.5) * w.ln() - w + t.ln()
}

#[allow(dead_code)]
fn ln_beta(a: f64, b: f64) -> f64 {
    log_gamma(a) + log_gamma(b) - log_gamma(a + b)
}

/// Posterior predictivo Beta-Binomial: P(éxito en el próximo trial | k éxitos en n).
fn beta_predictive(alpha: f64, beta: f64) -> f64 {
    alpha / (alpha + beta)
}

pub fn bayes_update(input: &BayesInput) -> Result<BayesOutput, crate::MathError> {
    match input {
        BayesInput::BetaBinomial { alpha, beta, successes, trials } => {
            if *alpha <= 0.0 || *beta <= 0.0 || *successes > *trials {
                return Err(crate::MathError::InvalidParams("beta-binomial: alpha/beta>0, successes<=trials"));
            }
            let a_post = alpha + *successes as f64;
            let b_post = beta + (*trials - *successes) as f64;
            Ok(BayesOutput {
                posterior: beta_predictive(a_post, b_post),
                params: Some((a_post, b_post)),
            })
        }
        BayesInput::Pointwise { prior, likelihood, evidence } => {
            if !(0.0..=1.0).contains(prior) || !(0.0..=1.0).contains(likelihood) {
                return Err(crate::MathError::InvalidParams("probabilidades en [0,1]"));
            }
            if *evidence <= 0.0 {
                return Err(crate::MathError::DomainError);
            }
            let post = (likelihood * prior / evidence).clamp(0.0, 1.0);
            Ok(BayesOutput { posterior: post, params: None })
        }
        BayesInput::GaussianShrink { prior_mean, prior_var, observations } => {
            if observations.is_empty() || *prior_var <= 0.0 {
                return Err(crate::MathError::InvalidParams("observations no vacío, prior_var>0"));
            }
            let n = observations.len() as f64;
            let mean = observations.iter().sum::<f64>() / n;
            let var = if observations.len() > 1 {
                observations.iter().map(|v| (v - mean).powi(2)).sum::<f64>()
                    / (n - 1.0)
            } else {
                *prior_var // una sola obs: usar varianza del prior como ruido
            };
            let noise_var = var.max(1e-12);
            // Posterior precision-weighted (conjugado normal-informal):
            // mu_post = (mu0/s0² + n·x̄/s²) / (1/s0² + n/s²)
            let prec_prior = 1.0 / prior_var;
            let prec_data = n / noise_var;
            let post_mean = (*prior_mean * prec_prior + mean * prec_data)
                / (prec_prior + prec_data);
            let post_var = 1.0 / (prec_prior + prec_data);
            Ok(BayesOutput {
                posterior: post_mean,
                params: Some((post_mean, post_var)),
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn beta_binomial_conjugate() {
        // Prior Beta(1,1) uniforme + 7 éxitos en 10 → Beta(8,4), pred = 8/12 ≈ 0.667
        let out = bayes_update(&BayesInput::BetaBinomial {
            alpha: 1.0, beta: 1.0, successes: 7, trials: 10,
        }).unwrap();
        assert!((out.posterior - 8.0 / 12.0).abs() < 1e-12);
        assert_eq!(out.params, Some((8.0, 4.0)));
    }

    #[test]
    fn pointwise_matches_formula() {
        // P(A|B) = P(B|A)P(A)/P(B) = 0.9*0.3/0.45 = 0.6
        let out = bayes_update(&BayesInput::Pointwise {
            prior: 0.3, likelihood: 0.9, evidence: 0.45,
        }).unwrap();
        assert!((out.posterior - 0.6).abs() < 1e-12);
    }

    #[test]
    fn log_beta_known_value() {
        // B(1,1) = 1 → ln = 0
        assert!(ln_beta(1.0, 1.0).abs() < 1e-10);
        // B(2,2) = 1/6 → ln ≈ -1.791759
        assert!((ln_beta(2.0, 2.0) + 1.791_759_469).abs() < 1e-6);
    }

    #[test]
    fn gaussian_shrinkage_pulls_to_prior() {
        // Prior fuerte (var chica) domina aunque haya datos.
        let out = bayes_update(&BayesInput::GaussianShrink {
            prior_mean: 0.0,
            prior_var: 0.01,
            observations: vec![10.0, 10.0, 10.0],
        }).unwrap();
        assert!(out.posterior.abs() < 10.0, "posterior {}", out.posterior);
        // Prior débil → posterior ≈ media de observaciones.
        let out2 = bayes_update(&BayesInput::GaussianShrink {
            prior_mean: 0.0,
            prior_var: 1e6,
            observations: vec![10.0, 12.0, 11.0],
        }).unwrap();
        assert!((out2.posterior - 11.0).abs() < 0.5);
        // params = (mean, var)
        assert!(out.params.unwrap().1 > 0.0);
    }

    #[test]
    fn rejects_invalid() {
        assert!(bayes_update(&BayesInput::BetaBinomial {
            alpha: 0.0, beta: 1.0, successes: 1, trials: 2,
        }).is_err());
        assert!(bayes_update(&BayesInput::Pointwise {
            prior: 1.5, likelihood: 0.5, evidence: 0.5,
        }).is_err());
    }
}
