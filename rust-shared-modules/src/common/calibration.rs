//! Calibration suite — predicción → outcome → métricas de calidad.
//!
//! Cuatro primitivas std-only y deterministas que forman la base de
//! cualquier calibration (calibración) tracking:
//! - [`PredictionLedger`]: registro secuencial (p, observed).
//! - [`BrierIncremental`]: Brier score O(1) por punto, sin guardar historial.
//! - [`CalibrationBuckets`]: curva de calibración por buckets de p
//!   (mean predicted vs mean observed).
//! - [`BrierDriftDetector`]: drift de calidad — compara Brier de ventana
//!   reciente vs histórica; alerta si empeora más que `threshold`.
//!
//! Complementa (no reemplaza) a `calibration_monitor` del
//! rust-autonomous-sidecar, que hoy consume métricas ya calculadas por el
//! prediction sidecar: estas primitivas son para computarlas inline.
//!
//! Origen: familia J2 del batch de snippets verificados (2026-11-28).

/// (predicted_prob, observed) secuencial; base de cualquier métrica posterior.
#[derive(Clone, Copy, Debug)]
pub struct Prediction {
    pub p: f64,
    pub observed: bool,
}

#[derive(Default)]
pub struct PredictionLedger {
    entries: Vec<Prediction>,
}

impl PredictionLedger {
    pub fn new() -> Self {
        Self::default()
    }
    pub fn record(&mut self, p: f64, observed: bool) {
        assert!((0.0..=1.0).contains(&p));
        self.entries.push(Prediction { p, observed });
    }
    pub fn entries(&self) -> &[Prediction] {
        &self.entries
    }
    pub fn len(&self) -> usize {
        self.entries.len()
    }
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
}

/// Brier score incremental: acumula (p - y)² sin guardar todo; O(1) por punto.
#[derive(Default)]
pub struct BrierIncremental {
    sum_sq: f64,
    n: u64,
}

impl BrierIncremental {
    pub fn new() -> Self {
        Self::default()
    }
    pub fn update(&mut self, p: f64, observed: bool) {
        let y = if observed { 1.0 } else { 0.0 };
        self.sum_sq += (p - y).powi(2);
        self.n += 1;
    }
    /// None si no hay datos; 0.0 = perfecto, 1.0 = peor caso.
    pub fn score(&self) -> Option<f64> {
        if self.n == 0 {
            None
        } else {
            Some(self.sum_sq / self.n as f64)
        }
    }
    pub fn count(&self) -> u64 {
        self.n
    }
}

/// CalibrationBuckets: agrupa por rango de p; por bucket reporta
/// (mean_p, mean_y, count) — la curva de calibración.
pub struct CalibrationBuckets {
    n_buckets: usize,
    sum_p: Vec<f64>,
    sum_y: Vec<f64>,
    count: Vec<u32>,
}

impl CalibrationBuckets {
    pub fn new(n_buckets: usize) -> Self {
        assert!(n_buckets > 0);
        Self {
            n_buckets,
            sum_p: vec![0.0; n_buckets],
            sum_y: vec![0.0; n_buckets],
            count: vec![0; n_buckets],
        }
    }
    fn bucket(&self, p: f64) -> usize {
        ((p * self.n_buckets as f64) as usize).min(self.n_buckets - 1)
    }
    pub fn record(&mut self, p: f64, observed: bool) {
        let b = self.bucket(p);
        self.sum_p[b] += p;
        self.sum_y[b] += if observed { 1.0 } else { 0.0 };
        self.count[b] += 1;
    }
    /// Por bucket: (mean_p, mean_y, count) sólo donde count > 0.
    pub fn curve(&self) -> Vec<(f64, f64, u32)> {
        (0..self.n_buckets)
            .filter_map(|b| {
                if self.count[b] == 0 {
                    None
                } else {
                    Some((
                        self.sum_p[b] / self.count[b] as f64,
                        self.sum_y[b] / self.count[b] as f64,
                        self.count[b],
                    ))
                }
            })
            .collect()
    }
}

/// BrierDriftDetector: compara Brier en ventana reciente vs histórica;
/// `drift()` = recent - historical (positivo = empeoró); `is_drifting()`
/// si supera `threshold`.
pub struct BrierDriftDetector {
    window: usize,
    recent: std::collections::VecDeque<(f64, bool)>,
    historical_sum: f64,
    historical_n: u64,
    threshold: f64,
}

impl BrierDriftDetector {
    pub fn new(window: usize, threshold: f64) -> Self {
        assert!(window > 0);
        Self {
            window,
            recent: std::collections::VecDeque::new(),
            historical_sum: 0.0,
            historical_n: 0,
            threshold,
        }
    }
    pub fn record(&mut self, p: f64, observed: bool) {
        if self.recent.len() == self.window {
            if let Some((op, oy)) = self.recent.pop_front() {
                let oy_f = if oy { 1.0 } else { 0.0 };
                self.historical_sum += (op - oy_f).powi(2);
                self.historical_n += 1;
            }
        }
        self.recent.push_back((p, observed));
    }
    /// Some(recent_brier - historical_brier); None hasta tener ambas ventanas.
    pub fn drift(&self) -> Option<f64> {
        if self.recent.is_empty() || self.historical_n == 0 {
            return None;
        }
        let recent_brier: f64 = self
            .recent
            .iter()
            .map(|(p, o)| {
                let y = if *o { 1.0 } else { 0.0 };
                (p - y).powi(2)
            })
            .sum::<f64>()
            / self.recent.len() as f64;
        let hist_brier = self.historical_sum / self.historical_n as f64;
        Some(recent_brier - hist_brier)
    }
    pub fn is_drifting(&self) -> bool {
        self.drift().map(|d| d > self.threshold).unwrap_or(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn records_sequentially() {
        let mut l = PredictionLedger::new();
        l.record(0.7, true);
        l.record(0.2, false);
        assert_eq!(l.len(), 2);
        assert!(l.entries()[0].observed);
        assert!(l.is_empty() == false);
    }

    #[test]
    fn rejects_out_of_range() {
        let r = std::panic::catch_unwind(|| {
            PredictionLedger::new().record(1.5, true);
        });
        assert!(r.is_err());
    }

    #[test]
    fn brier_perfect_and_worst() {
        let mut b = BrierIncremental::new();
        b.update(1.0, true);
        b.update(0.0, false);
        assert_eq!(b.score(), Some(0.0));
        let mut w = BrierIncremental::new();
        w.update(0.0, true);
        w.update(1.0, false);
        assert_eq!(w.score(), Some(1.0));
        assert_eq!(BrierIncremental::new().score(), None);
    }

    #[test]
    fn calibration_curve_detects_miscalibration() {
        let mut c = CalibrationBuckets::new(10);
        for i in 0..100 {
            c.record(0.5, i % 2 == 0);
        }
        let curve = c.curve();
        assert_eq!(curve.len(), 1);
        let (mp, my, _) = curve[0];
        assert!((mp - 0.5).abs() < 1e-9 && (my - 0.5).abs() < 1e-9);

        let mut over = CalibrationBuckets::new(10);
        for _ in 0..100 {
            over.record(0.9, false);
        }
        let (mp, my, _) = over.curve()[0];
        assert!(mp > 0.85 && my < 0.05);
    }

    #[test]
    fn drift_detects_degradation() {
        let mut d = BrierDriftDetector::new(10, 0.1);
        for _ in 0..20 {
            d.record(1.0, true);
        }
        for _ in 0..10 {
            d.record(1.0, false);
        }
        assert!(d.is_drifting());

        let mut stable = BrierDriftDetector::new(10, 0.1);
        for _ in 0..30 {
            stable.record(0.5, true);
        }
        assert!(!stable.is_drifting());
    }
}
