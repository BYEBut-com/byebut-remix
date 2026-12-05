/// BNF (Bayesian Probabilistic Generation) Engine
/// Generates probabilistic models using Bayesian inference.
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BNFRequest {
    pub domain: String,
    pub priors: HashMap<String, f64>,
    pub observations: Vec<Observation>,
    pub num_samples: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Observation {
    pub variable: String,
    pub value: f64,
    pub uncertainty: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BNFResponse {
    pub posterior: HashMap<String, Distribution>,
    pub credible_intervals: HashMap<String, CredibleInterval>,
    pub samples: Vec<HashMap<String, f64>>,
    pub execution_time_ms: u64,
    pub log_likelihood: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Distribution {
    pub mean: f64,
    pub variance: f64,
    pub std_dev: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CredibleInterval {
    pub lower_bound: f64,
    pub upper_bound: f64,
    pub confidence_level: f64,
}

pub struct BNFEngine {
    num_mcmc_iterations: u32,
}

impl Default for BNFEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl BNFEngine {
    pub fn new() -> Self {
        Self {
            num_mcmc_iterations: 1000,
        }
    }

    pub fn with_iterations(num_mcmc_iterations: u32) -> Self {
        Self {
            num_mcmc_iterations,
        }
    }

    pub async fn sample(&self, request: BNFRequest) -> Result<BNFResponse, String> {
        let start = Instant::now();
        let num_samples = request.num_samples.unwrap_or(1000);

        // Initialize posteriors from priors
        let mut posteriors: HashMap<String, Vec<f64>> = HashMap::new();
        for (var, prior) in &request.priors {
            posteriors.insert(var.clone(), vec![*prior]);
        }

        // MCMC sampling with Metropolis-Hastings
        let mut samples = Vec::new();
        let mut current_state = request.priors.clone();

        for _ in 0..self.num_mcmc_iterations {
            // Propose new state
            let proposed_state = self.propose_state(&current_state);

            // Compute acceptance ratio
            let acceptance_ratio = self.compute_acceptance_ratio(
                &current_state,
                &proposed_state,
                &request.observations,
            );

            // Accept or reject
            if rand::random::<f64>() < acceptance_ratio {
                current_state = proposed_state.clone();
            }

            // Store sample (after burn-in)
            if samples.len() < num_samples as usize {
                samples.push(current_state.clone());

                // Update posterior statistics
                for (var, value) in &current_state {
                    posteriors.entry(var.clone()).or_default().push(*value);
                }
            }
        }

        // Compute posterior distributions and credible intervals
        let mut posterior_dists = HashMap::new();
        let mut credible_intervals = HashMap::new();

        for (var, samples_vec) in &posteriors {
            if !samples_vec.is_empty() {
                let dist = self.compute_distribution(samples_vec);
                posterior_dists.insert(var.clone(), dist.clone());

                let ci = self.compute_credible_interval(samples_vec, 0.95);
                credible_intervals.insert(var.clone(), ci);
            }
        }

        let execution_time_ms = start.elapsed().as_millis() as u64;
        let log_likelihood = self.compute_log_likelihood(&current_state, &request.observations);

        Ok(BNFResponse {
            posterior: posterior_dists,
            credible_intervals,
            samples,
            execution_time_ms,
            log_likelihood,
        })
    }

    fn propose_state(&self, current: &HashMap<String, f64>) -> HashMap<String, f64> {
        // Random walk proposal
        current
            .iter()
            .map(|(k, v)| {
                let delta = (rand::random::<f64>() - 0.5) * 0.1;
                (k.clone(), v + delta)
            })
            .collect()
    }

    fn compute_acceptance_ratio(
        &self,
        current: &HashMap<String, f64>,
        proposed: &HashMap<String, f64>,
        observations: &[Observation],
    ) -> f64 {
        let current_likelihood = self.compute_likelihood(current, observations);
        let proposed_likelihood = self.compute_likelihood(proposed, observations);

        // Metropolis-Hastings ratio
        (proposed_likelihood / current_likelihood).min(1.0)
    }

    fn compute_likelihood(
        &self,
        state: &HashMap<String, f64>,
        observations: &[Observation],
    ) -> f64 {
        let mut likelihood = 1.0;

        for obs in observations {
            if let Some(&state_value) = state.get(&obs.variable) {
                let error = (state_value - obs.value).abs();
                let uncertainty = obs.uncertainty.unwrap_or(0.1);

                // Gaussian likelihood
                let gauss = (-error * error / (2.0 * uncertainty * uncertainty)).exp()
                    / (uncertainty * (2.0 * std::f64::consts::PI).sqrt());
                likelihood *= gauss;
            }
        }

        likelihood.max(1e-10) // Avoid zero
    }

    fn compute_distribution(&self, samples: &[f64]) -> Distribution {
        let mean = samples.iter().sum::<f64>() / samples.len() as f64;
        let variance =
            samples.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / samples.len() as f64;
        let std_dev = variance.sqrt();

        Distribution {
            mean,
            variance,
            std_dev,
        }
    }

    fn compute_credible_interval(&self, samples: &[f64], confidence: f64) -> CredibleInterval {
        let mut sorted = samples.to_vec();
        sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));

        let lower_idx = ((1.0 - confidence) / 2.0 * sorted.len() as f64) as usize;
        let upper_idx = (confidence + (1.0 - confidence) / 2.0 * sorted.len() as f64) as usize;

        CredibleInterval {
            lower_bound: sorted[lower_idx.min(sorted.len() - 1)],
            upper_bound: sorted[upper_idx.min(sorted.len() - 1)],
            confidence_level: confidence,
        }
    }

    fn compute_log_likelihood(
        &self,
        state: &HashMap<String, f64>,
        observations: &[Observation],
    ) -> f64 {
        self.compute_likelihood(state, observations).ln()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_bnf_sampling() {
        let engine = BNFEngine::with_iterations(100);
        let mut priors = HashMap::new();
        priors.insert("mean".to_string(), 0.0);
        priors.insert("variance".to_string(), 1.0);

        let observations = vec![
            Observation {
                variable: "mean".to_string(),
                value: 5.0,
                uncertainty: Some(0.5),
            },
            Observation {
                variable: "variance".to_string(),
                value: 2.0,
                uncertainty: Some(0.1),
            },
        ];

        let request = BNFRequest {
            domain: "test".to_string(),
            priors,
            observations,
            num_samples: Some(100),
        };

        let response = engine.sample(request).await;
        assert!(response.is_ok());

        let resp = response.unwrap();
        assert!(!resp.posterior.is_empty());
        assert!(!resp.credible_intervals.is_empty());
        assert!(!resp.samples.is_empty());
    }
}
