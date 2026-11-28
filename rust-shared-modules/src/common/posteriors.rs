//! Posteriors bayesianos online — actualización conjugada cerrada,
//! std-only, estado O(1), tiempo lógico inyectado (no hay clocks).
//!
//! - [`BetaBernoulli`]: posterior Beta(α+S, β+F) para tasas binarias;
//!   `mean()` = tasa esperada, `var()` = incertidumbre residual.
//! - [`NormalNormal`]: prior/posterior Normal con varianza de observación
//!   conocida; conjugado exacto, precision-weighted update.
//!
//! Uso natural: prediction sidecar / calibration suite — tasas de éxito
//! por dominio, shrinkage de estimadores ruidosos, anomaly scoring
//! bayesiano. Origen: familia J4 del batch de snippets verificados.

/// Beta-Bernoulli: posterior Beta(α + S, β + F).
#[derive(Clone, Copy, Debug)]
pub struct BetaBernoulli {
    pub alpha: f64,
    pub beta: f64,
}

impl BetaBernoulli {
    pub fn new(alpha: f64, beta: f64) -> Self {
        assert!(alpha > 0.0 && beta > 0.0);
        Self { alpha, beta }
    }
    pub fn observe(&mut self, success: bool) {
        if success {
            self.alpha += 1.0;
        } else {
            self.beta += 1.0;
        }
    }
    /// Tasa esperada = media del posterior.
    pub fn mean(&self) -> f64 {
        self.alpha / (self.alpha + self.beta)
    }
    /// Varianza del posterior Beta.
    pub fn var(&self) -> f64 {
        let a = self.alpha;
        let b = self.beta;
        (a * b) / ((a + b).powi(2) * (a + b + 1.0))
    }
}

/// Normal-Normal con varianza de observación conocida (conjugado exacto).
#[derive(Clone, Copy, Debug)]
pub struct NormalNormal {
    pub mu: f64,
    pub var: f64,
    pub obs_var: f64,
}

impl NormalNormal {
    /// `var` = varianza del prior, `obs_var` = varianza del ruido de medida.
    pub fn new(mu: f64, var: f64, obs_var: f64) -> Self {
        assert!(var > 0.0 && obs_var > 0.0);
        Self { mu, var, obs_var }
    }
    pub fn observe(&mut self, x: f64) {
        let prior_prec = 1.0 / self.var;
        let obs_prec = 1.0 / self.obs_var;
        let post_prec = prior_prec + obs_prec;
        self.mu = (prior_prec * self.mu + obs_prec * x) / post_prec;
        self.var = 1.0 / post_prec;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn beta_bernoulli_converges_to_empirical_rate() {
        let mut b = BetaBernoulli::new(1.0, 1.0);
        for i in 0..1000 {
            b.observe(i % 10 < 3); // 30% true
        }
        assert!((b.mean() - 0.3).abs() < 0.03);
    }

    #[test]
    fn beta_bernoulli_uncertainty_shrinks() {
        let mut b = BetaBernoulli::new(1.0, 1.0);
        let v0 = b.var();
        for _ in 0..100 {
            b.observe(true);
        }
        assert!(b.var() < v0);
    }

    #[test]
    fn normal_normal_pulls_toward_observations() {
        let mut n = NormalNormal::new(0.0, 100.0, 1.0);
        for _ in 0..100 {
            n.observe(5.0);
        }
        assert!((n.mu - 5.0).abs() < 0.1);
    }

    #[test]
    fn normal_normal_variance_reduces() {
        let mut n = NormalNormal::new(0.0, 10.0, 1.0);
        let v0 = n.var;
        n.observe(3.0);
        assert!(n.var < v0);
    }

    #[test]
    fn deterministic_same_seed_inputs() {
        // mismo stream de observaciones → mismo posterior (determinismo total)
        let mut a = BetaBernoulli::new(1.0, 1.0);
        let mut b = BetaBernoulli::new(1.0, 1.0);
        for i in 0..50 {
            a.observe(i % 3 == 0);
            b.observe(i % 3 == 0);
        }
        assert_eq!(a.mean(), b.mean());
        assert_eq!(a.var(), b.var());
    }
}
