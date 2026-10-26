use anyhow::{bail, Result};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::io::Write;
use std::path::Path;

const FEATURE_COUNT: usize = 3;
const MAX_TRAINING_SAMPLES: usize = 16_384;
const PREDICTOR_STATE_VERSION: u32 = 1;
const AUTOMATIC_TRAINING_SAMPLE_INTERVAL: usize = 32;
const AUTOMATIC_TRAINING_WINDOW: usize = 256;
const PREDICTION_HORIZON_SECONDS: u64 = 60;

/// Normalized features derived from observed access patterns.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct AccessFeatures {
    pub frequency: f64,
    pub recency: f64,
    pub interval_regularity: f64,
}

impl AccessFeatures {
    fn values(self) -> [f64; FEATURE_COUNT] {
        [self.frequency, self.recency, self.interval_regularity]
    }

    fn validate(self) -> Result<()> {
        if self
            .values()
            .iter()
            .any(|value| !value.is_finite() || !(0.0..=1.0).contains(value))
        {
            bail!("Predictive LRU features must be finite values in the range 0..=1");
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct TrainingSample {
    pub features: AccessFeatures,
    pub accessed_within_horizon: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct TrainingReport {
    pub samples: usize,
    pub mean_squared_error: f64,
    pub training_steps: usize,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
struct LinearRegression {
    weights: [f64; FEATURE_COUNT],
    bias: f64,
    trained_samples: usize,
}

impl Default for LinearRegression {
    fn default() -> Self {
        Self {
            weights: [0.0; FEATURE_COUNT],
            bias: 0.0,
            trained_samples: 0,
        }
    }
}

impl LinearRegression {
    fn predict(&self, features: AccessFeatures) -> f64 {
        let score = self
            .weights
            .iter()
            .zip(features.values())
            .fold(self.bias, |sum, (weight, value)| sum + weight * value);
        score.clamp(0.0, 1.0)
    }

    fn train(&mut self, samples: &[TrainingSample]) -> Result<TrainingReport> {
        if samples.is_empty() {
            bail!("Predictive LRU training requires at least one labeled sample");
        }
        for sample in samples {
            sample.features.validate()?;
        }

        self.weights = [0.0; FEATURE_COUNT];
        self.bias = 0.5;
        let learning_rate = 0.1;
        let training_steps = 1_000;

        for _ in 0..training_steps {
            let mut gradients = [0.0; FEATURE_COUNT];
            let mut bias_gradient = 0.0;
            for sample in samples {
                let label = f64::from(sample.accessed_within_horizon);
                let error = self.predict_unclamped(sample.features) - label;
                for (gradient, feature) in gradients.iter_mut().zip(sample.features.values()) {
                    *gradient += 2.0 * error * feature / samples.len() as f64;
                }
                bias_gradient += 2.0 * error / samples.len() as f64;
            }
            for (weight, gradient) in self.weights.iter_mut().zip(gradients) {
                *weight -= learning_rate * gradient;
            }
            self.bias -= learning_rate * bias_gradient;
        }

        self.trained_samples = samples.len();
        let mean_squared_error = samples
            .iter()
            .map(|sample| {
                let label = f64::from(sample.accessed_within_horizon);
                (self.predict(sample.features) - label).powi(2)
            })
            .sum::<f64>()
            / samples.len() as f64;

        Ok(TrainingReport {
            samples: samples.len(),
            mean_squared_error,
            training_steps,
        })
    }

    fn predict_unclamped(&self, features: AccessFeatures) -> f64 {
        self.weights
            .iter()
            .zip(features.values())
            .fold(self.bias, |sum, (weight, value)| sum + weight * value)
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
struct AccessRecord {
    accesses: u64,
    last_access_seconds: u64,
    mean_interval_seconds: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
struct PendingObservation {
    features: AccessFeatures,
    deadline_seconds: u64,
}

impl AccessRecord {
    fn observe(&mut self, at_seconds: u64) {
        let interval = at_seconds.saturating_sub(self.last_access_seconds) as f64;
        if interval > 0.0 {
            let interval_count = self.accesses.saturating_sub(1) as f64;
            self.mean_interval_seconds +=
                (interval - self.mean_interval_seconds) / (interval_count + 1.0);
        }
        self.accesses = self.accesses.saturating_add(1);
        self.last_access_seconds = at_seconds;
    }

    fn features(self, now_seconds: u64) -> AccessFeatures {
        let age_seconds = now_seconds.saturating_sub(self.last_access_seconds) as f64;
        AccessFeatures {
            frequency: ((self.accesses as f64).ln_1p()
                / (1.0 + (MAX_TRAINING_SAMPLES as f64).ln()))
            .clamp(0.0, 1.0),
            recency: 1.0 / (1.0 + age_seconds / 60.0),
            interval_regularity: if self.accesses < 2 {
                0.0
            } else {
                1.0 / (1.0 + self.mean_interval_seconds / 60.0)
            },
        }
    }
}

#[derive(Serialize, Deserialize)]
struct PersistedPredictor {
    version: u32,
    accesses: HashMap<String, AccessRecord>,
    samples: Vec<TrainingSample>,
    #[serde(default)]
    pending: HashMap<String, PendingObservation>,
    model: LinearRegression,
    #[serde(default)]
    labels_since_training: usize,
}

/// Bounded access predictor using deterministic linear-regression training.
pub struct PredictiveLRU {
    capacity: usize,
    accesses: HashMap<String, AccessRecord>,
    samples: Vec<TrainingSample>,
    pending: HashMap<String, PendingObservation>,
    pending_deadlines: BTreeSet<(u64, String)>,
    model: LinearRegression,
    labels_since_training: usize,
}

impl PredictiveLRU {
    pub fn new(capacity: usize) -> Result<Self> {
        if capacity == 0 {
            bail!("Predictive LRU capacity must be greater than zero");
        }
        Ok(Self {
            capacity,
            accesses: HashMap::new(),
            samples: Vec::new(),
            pending: HashMap::new(),
            pending_deadlines: BTreeSet::new(),
            model: LinearRegression::default(),
            labels_since_training: 0,
        })
    }

    pub fn load(path: impl AsRef<Path>, capacity: usize) -> Result<Self> {
        let path = path.as_ref();
        if !path.exists() {
            return Self::new(capacity);
        }
        let bytes = fs::read(path)?;
        let persisted: PersistedPredictor = serde_json::from_slice(&bytes)?;
        if persisted.version != PREDICTOR_STATE_VERSION {
            bail!(
                "Unsupported Predictive LRU state version {}",
                persisted.version
            );
        }
        if capacity == 0 || persisted.accesses.len() > capacity {
            bail!("Persisted Predictive LRU access patterns exceed configured capacity");
        }
        if persisted.samples.len() > MAX_TRAINING_SAMPLES {
            bail!("Persisted Predictive LRU samples exceed the supported limit");
        }
        if persisted.pending.len() > capacity {
            bail!("Persisted Predictive LRU pending observations exceed configured capacity");
        }
        if persisted.labels_since_training >= AUTOMATIC_TRAINING_SAMPLE_INTERVAL {
            bail!("Persisted Predictive LRU pending label count is invalid");
        }
        for record in persisted.accesses.values() {
            if record.accesses == 0
                || !record.mean_interval_seconds.is_finite()
                || record.mean_interval_seconds < 0.0
            {
                bail!("Persisted Predictive LRU access record is invalid");
            }
        }
        for sample in &persisted.samples {
            sample.features.validate()?;
        }
        for (key, observation) in &persisted.pending {
            if key.is_empty() {
                bail!("Persisted Predictive LRU pending key is invalid");
            }
            observation.features.validate()?;
        }
        if persisted
            .model
            .weights
            .iter()
            .any(|weight| !weight.is_finite())
            || !persisted.model.bias.is_finite()
            || persisted.model.trained_samples > MAX_TRAINING_SAMPLES
        {
            bail!("Persisted Predictive LRU model is invalid");
        }

        let pending_deadlines = persisted
            .pending
            .iter()
            .map(|(key, observation)| (observation.deadline_seconds, key.clone()))
            .collect();

        Ok(Self {
            capacity,
            accesses: persisted.accesses,
            samples: persisted.samples,
            pending: persisted.pending,
            pending_deadlines,
            model: persisted.model,
            labels_since_training: persisted.labels_since_training,
        })
    }

    pub fn persist(&self, path: impl AsRef<Path>) -> Result<()> {
        let path = path.as_ref();
        let parent = path
            .parent()
            .ok_or_else(|| anyhow::anyhow!("Predictive LRU state path must have a parent"))?;
        fs::create_dir_all(parent)?;
        let persisted = PersistedPredictor {
            version: PREDICTOR_STATE_VERSION,
            accesses: self.accesses.clone(),
            samples: self.samples.clone(),
            pending: self.pending.clone(),
            model: self.model,
            labels_since_training: self.labels_since_training,
        };
        let bytes = serde_json::to_vec(&persisted)?;
        let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
        temporary.write_all(&bytes)?;
        temporary.as_file().sync_all()?;
        temporary.persist(path).map_err(|error| error.error)?;
        Ok(())
    }

    /// Records an access and returns the lowest-priority key if capacity was exceeded.
    pub fn observe(&mut self, key: impl Into<String>, at_seconds: u64) -> Option<String> {
        let key = key.into();
        match self.accesses.get_mut(&key) {
            Some(record) => record.observe(at_seconds),
            None => {
                self.accesses.insert(
                    key,
                    AccessRecord {
                        accesses: 1,
                        last_access_seconds: at_seconds,
                        mean_interval_seconds: 0.0,
                    },
                );
            }
        }
        if self.accesses.len() <= self.capacity {
            return None;
        }

        let victim = self
            .accesses
            .iter()
            .min_by(|(left_key, left), (right_key, right)| {
                let left_score = self.priority(**left, at_seconds);
                let right_score = self.priority(**right, at_seconds);
                left_score
                    .total_cmp(&right_score)
                    .then_with(|| left.last_access_seconds.cmp(&right.last_access_seconds))
                    .then_with(|| left_key.cmp(right_key))
            })
            .map(|(key, _)| key.clone())?;
        self.accesses.remove(&victim);
        Some(victim)
    }

    /// Labels observed access patterns from real subsequent accesses and trains in bounded batches.
    pub fn observe_with_trace(
        &mut self,
        key: impl Into<String>,
        at_seconds: u64,
    ) -> Result<Option<String>> {
        let key = key.into();
        self.expire_pending(at_seconds);

        if let Some(previous) = self.remove_pending(&key) {
            self.record_automatic_outcome(previous.features, true);
        }

        let evicted = self.observe(key.clone(), at_seconds);
        if let Some(evicted_key) = &evicted {
            self.remove_pending(evicted_key);
        }

        let features = self
            .features(&key, at_seconds)
            .ok_or_else(|| anyhow::anyhow!("Observed access pattern was not retained"))?;
        self.pending.insert(
            key.clone(),
            PendingObservation {
                features,
                deadline_seconds: at_seconds.saturating_add(PREDICTION_HORIZON_SECONDS),
            },
        );
        let deadline = at_seconds.saturating_add(PREDICTION_HORIZON_SECONDS);
        self.pending_deadlines.insert((deadline, key));

        if self.should_train_automatically() {
            self.train_automatically()?;
        }

        Ok(evicted)
    }

    pub fn features(&self, key: &str, now_seconds: u64) -> Option<AccessFeatures> {
        self.accesses
            .get(key)
            .map(|record| record.features(now_seconds))
    }

    pub fn predict(&self, key: &str, now_seconds: u64) -> Option<f64> {
        self.features(key, now_seconds).map(|features| {
            if self.model.trained_samples == 0 {
                0.2 * features.frequency + 0.8 * features.recency
            } else {
                self.model.predict(features)
            }
        })
    }

    pub fn predicted_candidates(
        &self,
        now_seconds: u64,
        threshold: f64,
        limit: usize,
    ) -> Vec<String> {
        if limit == 0 || !threshold.is_finite() {
            return Vec::new();
        }
        let mut candidates = self
            .accesses
            .iter()
            .filter_map(|(key, record)| {
                let score = self.priority(*record, now_seconds);
                (score >= threshold).then(|| (key.clone(), score))
            })
            .collect::<Vec<_>>();
        candidates.sort_by(|(left_key, left_score), (right_key, right_score)| {
            right_score
                .total_cmp(left_score)
                .then_with(|| left_key.cmp(right_key))
        });
        candidates
            .into_iter()
            .take(limit)
            .map(|(key, _)| key)
            .collect()
    }

    /// Adds an outcome label for the observed features at the specified time.
    pub fn record_outcome(
        &mut self,
        key: &str,
        now_seconds: u64,
        accessed_within_horizon: bool,
    ) -> Result<()> {
        let features = self
            .features(key, now_seconds)
            .ok_or_else(|| anyhow::anyhow!("Cannot train on an unknown cache key"))?;
        if self.samples.len() == MAX_TRAINING_SAMPLES {
            self.samples.remove(0);
        }
        self.samples.push(TrainingSample {
            features,
            accessed_within_horizon,
        });
        self.labels_since_training = self.labels_since_training.saturating_add(1);
        Ok(())
    }

    /// Trains on labels collected with `record_outcome`.
    pub fn train(&mut self) -> Result<TrainingReport> {
        let report = self.model.train(&self.samples)?;
        self.labels_since_training = 0;
        Ok(report)
    }

    pub fn should_train_automatically(&self) -> bool {
        self.labels_since_training >= AUTOMATIC_TRAINING_SAMPLE_INTERVAL
    }

    pub fn sample_count(&self) -> usize {
        self.samples.len()
    }

    pub fn forget(&mut self, key: &str) {
        self.accesses.remove(key);
        self.remove_pending(key);
    }

    pub fn reset(&mut self) {
        self.accesses.clear();
        self.samples.clear();
        self.pending.clear();
        self.pending_deadlines.clear();
        self.model = LinearRegression::default();
        self.labels_since_training = 0;
    }

    pub fn len(&self) -> usize {
        self.accesses.len()
    }

    pub fn is_empty(&self) -> bool {
        self.accesses.is_empty()
    }

    fn priority(&self, record: AccessRecord, now_seconds: u64) -> f64 {
        let features = record.features(now_seconds);
        if self.model.trained_samples == 0 {
            0.2 * features.frequency + 0.8 * features.recency
        } else {
            self.model.predict(features)
        }
    }

    fn expire_pending(&mut self, now_seconds: u64) {
        loop {
            let Some((deadline, key)) = self.pending_deadlines.iter().next().cloned() else {
                return;
            };
            if deadline >= now_seconds {
                return;
            }

            self.pending_deadlines.remove(&(deadline, key.clone()));
            if let Some(observation) = self.pending.remove(&key) {
                self.record_automatic_outcome(observation.features, false);
            }
        }
    }

    fn remove_pending(&mut self, key: &str) -> Option<PendingObservation> {
        let observation = self.pending.remove(key)?;
        self.pending_deadlines
            .remove(&(observation.deadline_seconds, key.to_owned()));
        Some(observation)
    }

    fn record_automatic_outcome(&mut self, features: AccessFeatures, accessed: bool) {
        if self.samples.len() == MAX_TRAINING_SAMPLES {
            self.samples.remove(0);
        }
        self.samples.push(TrainingSample {
            features,
            accessed_within_horizon: accessed,
        });
        self.labels_since_training = self.labels_since_training.saturating_add(1);
    }

    fn train_automatically(&mut self) -> Result<()> {
        let start = self.samples.len().saturating_sub(AUTOMATIC_TRAINING_WINDOW);
        self.model.train(&self.samples[start..])?;
        self.labels_since_training = 0;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_bounded_access_features() {
        let mut predictor = PredictiveLRU::new(8).unwrap();
        predictor.observe("frequent", 10);
        predictor.observe("frequent", 20);
        predictor.observe("frequent", 30);
        let features = predictor.features("frequent", 30).unwrap();

        assert!((0.0..=1.0).contains(&features.frequency));
        assert_eq!(features.recency, 1.0);
        assert!(features.interval_regularity > 0.0);
    }

    #[test]
    fn labels_reuse_and_expiration_from_observed_access_traces() {
        let mut predictor = PredictiveLRU::new(8).unwrap();

        predictor.observe_with_trace("reused", 10).unwrap();
        predictor.observe_with_trace("reused", 69).unwrap();
        predictor.observe_with_trace("cold", 70).unwrap();
        predictor.observe_with_trace("clock", 131).unwrap();

        assert_eq!(predictor.samples.len(), 3);
        assert!(predictor.samples[0].accessed_within_horizon);
        assert!(predictor.samples[1..]
            .iter()
            .all(|sample| !sample.accessed_within_horizon));
    }

    #[test]
    fn trains_automatically_after_a_bounded_batch_of_trace_labels() {
        let mut predictor = PredictiveLRU::new(32).unwrap();

        for index in 0..16 {
            let start = index * (PREDICTION_HORIZON_SECONDS + 2);
            let key = format!("observed-{index}");
            predictor.observe_with_trace(key.clone(), start).unwrap();
            predictor.observe_with_trace(key, start + 1).unwrap();
        }
        predictor
            .observe_with_trace(
                "expire-pending-observations",
                16 * (PREDICTION_HORIZON_SECONDS + 2),
            )
            .unwrap();

        assert_eq!(predictor.sample_count(), AUTOMATIC_TRAINING_SAMPLE_INTERVAL);
        assert_eq!(
            predictor.model.trained_samples,
            AUTOMATIC_TRAINING_SAMPLE_INTERVAL
        );
        assert!(!predictor.should_train_automatically());
    }

    #[test]
    fn bounds_automatic_training_cost_to_the_most_recent_samples() {
        let mut predictor = PredictiveLRU::new(1).unwrap();
        for at_seconds in 0..=AUTOMATIC_TRAINING_WINDOW + 32 {
            predictor
                .observe_with_trace("reused", at_seconds as u64)
                .unwrap();
        }

        assert_eq!(predictor.model.trained_samples, AUTOMATIC_TRAINING_WINDOW);
        assert_eq!(predictor.sample_count(), AUTOMATIC_TRAINING_WINDOW + 32);
    }

    #[test]
    fn persists_pending_trace_observations_for_later_labeling() {
        let directory = tempfile::tempdir().unwrap();
        let state_path = directory.path().join("predictor.json");
        let mut predictor = PredictiveLRU::new(4).unwrap();
        predictor.observe_with_trace("reused", 10).unwrap();
        predictor.persist(&state_path).unwrap();

        let mut loaded = PredictiveLRU::load(&state_path, 4).unwrap();
        loaded.observe_with_trace("reused", 20).unwrap();

        assert_eq!(loaded.sample_count(), 1);
        assert!(loaded.samples[0].accessed_within_horizon);
    }

    #[test]
    fn loads_predictor_state_written_before_trace_observations_were_added() {
        let directory = tempfile::tempdir().unwrap();
        let state_path = directory.path().join("predictor.json");
        let predictor = PredictiveLRU::new(4).unwrap();
        predictor.persist(&state_path).unwrap();

        let mut state: serde_json::Value =
            serde_json::from_slice(&fs::read(&state_path).unwrap()).unwrap();
        state.as_object_mut().unwrap().remove("pending");
        fs::write(&state_path, serde_json::to_vec(&state).unwrap()).unwrap();

        let loaded = PredictiveLRU::load(&state_path, 4).unwrap();

        assert!(loaded.pending.is_empty());
        assert!(loaded.pending_deadlines.is_empty());
    }

    #[test]
    fn evicts_the_lowest_priority_access_pattern() {
        let mut predictor = PredictiveLRU::new(2).unwrap();
        predictor.observe("old", 1);
        predictor.observe("recent", 100);
        assert_eq!(predictor.observe("new", 101).as_deref(), Some("old"));
        assert_eq!(predictor.len(), 2);
    }

    #[test]
    fn drops_pending_observations_when_their_access_pattern_is_evicted() {
        let mut predictor = PredictiveLRU::new(2).unwrap();
        predictor.observe_with_trace("old", 1).unwrap();
        predictor.observe_with_trace("recent", 20).unwrap();

        assert_eq!(
            predictor.observe_with_trace("new", 21).unwrap().as_deref(),
            Some("old")
        );
        predictor.observe_with_trace("tick", 100).unwrap();

        assert_eq!(predictor.sample_count(), 2);
        assert!(predictor
            .samples
            .iter()
            .all(|sample| !sample.accessed_within_horizon));
    }

    #[test]
    fn trains_and_predicts_from_labeled_samples() {
        let mut predictor = PredictiveLRU::new(4).unwrap();
        predictor.observe("frequent", 10);
        predictor.observe("frequent", 20);
        predictor.observe("rare", 10);
        predictor.record_outcome("frequent", 20, true).unwrap();
        predictor.record_outcome("rare", 100, false).unwrap();

        let report = predictor.train().unwrap();
        assert_eq!(report.samples, 2);
        assert_eq!(report.training_steps, 1_000);
        assert!(
            predictor.predict("frequent", 20).unwrap() > predictor.predict("rare", 100).unwrap()
        );
    }

    #[test]
    fn rejects_empty_capacity_and_unlabeled_training() {
        assert!(PredictiveLRU::new(0).is_err());
        let mut predictor = PredictiveLRU::new(1).unwrap();
        assert!(predictor.train().is_err());
    }

    #[test]
    fn persists_access_patterns_samples_and_the_trained_model() {
        let directory = tempfile::tempdir().unwrap();
        let state_path = directory.path().join("predictor.json");
        let mut predictor = PredictiveLRU::new(4).unwrap();
        predictor.observe("frequent", 10);
        predictor.observe("frequent", 20);
        predictor.observe("rare", 10);
        predictor.record_outcome("frequent", 20, true).unwrap();
        predictor.record_outcome("rare", 100, false).unwrap();
        predictor.train().unwrap();
        predictor.persist(&state_path).unwrap();

        let loaded = PredictiveLRU::load(&state_path, 4).unwrap();

        assert_eq!(loaded.len(), 2);
        assert_eq!(loaded.sample_count(), 2);
        assert!(
            (loaded.predict("frequent", 20).unwrap() - predictor.predict("frequent", 20).unwrap())
                .abs()
                < 1e-12
        );
        assert!(
            (loaded.predict("rare", 100).unwrap() - predictor.predict("rare", 100).unwrap()).abs()
                < 1e-12
        );
    }

    #[test]
    fn rejects_invalid_or_oversized_persisted_state() {
        let directory = tempfile::tempdir().unwrap();
        let state_path = directory.path().join("predictor.json");
        let mut predictor = PredictiveLRU::new(2).unwrap();
        predictor.observe("first", 1);
        predictor.observe("second", 2);
        predictor.observe("third", 3);
        predictor.persist(&state_path).unwrap();

        assert!(PredictiveLRU::load(&state_path, 1).is_err());
        assert!(PredictiveLRU::load(&state_path, 0).is_err());
    }

    #[test]
    fn requests_automatic_training_after_a_bounded_label_batch() {
        let mut predictor = PredictiveLRU::new(2).unwrap();
        predictor.observe("observed", 1);

        for _ in 0..AUTOMATIC_TRAINING_SAMPLE_INTERVAL - 1 {
            predictor.record_outcome("observed", 1, true).unwrap();
        }
        assert!(!predictor.should_train_automatically());

        predictor.record_outcome("observed", 1, true).unwrap();
        assert!(predictor.should_train_automatically());

        let report = predictor.train().unwrap();
        assert_eq!(report.samples, AUTOMATIC_TRAINING_SAMPLE_INTERVAL);
        assert!(!predictor.should_train_automatically());
    }

    #[test]
    fn returns_only_high_scoring_prefetch_candidates_in_priority_order() {
        let mut predictor = PredictiveLRU::new(4).unwrap();
        predictor.observe("low-priority", 1);
        predictor.observe("high-priority", 10);

        let candidates = predictor.predicted_candidates(10, 0.8, 1);

        assert_eq!(candidates.len(), 1);
        assert_eq!(candidates[0], "high-priority");
        assert!(predictor.predicted_candidates(10, f64::NAN, 10).is_empty());
    }
}
