//! A/B Testing Engine
//!
//! Centralized A/B testing coordination across all frontends
//! Rust decides which UX variant to show
//! Results aggregated and stored in Rust
//! Single source of truth for all experiments

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use thiserror::Error;
use uuid::Uuid;

#[derive(Error, Debug)]
pub enum ABTestingError {
    #[error("Experiment not found: {0}")]
    ExperimentNotFound(String),

    #[error("User already assigned to this experiment")]
    AlreadyAssigned,

    #[error("Invalid experiment configuration: {0}")]
    InvalidConfiguration(String),

    #[error("Experiment is not active")]
    NotActive,
}

pub type ABTestingResult<T> = Result<T, ABTestingError>;

/// Experiment status
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ExperimentStatus {
    Draft,
    Running,
    Paused,
    Completed,
    Archived,
}

/// Experiment variant
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExperimentVariant {
    pub id: String,
    pub name: String,
    pub description: String,
    pub traffic_percentage: u32, // 0-100
    pub config: serde_json::Value,
}

/// A/B Experiment configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Experiment {
    pub id: String,
    pub name: String,
    pub description: String,
    pub status: ExperimentStatus,
    pub variants: Vec<ExperimentVariant>,
    pub target_audience: TargetAudience,
    pub start_date: DateTime<Utc>,
    pub end_date: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TargetAudience {
    pub user_type: Option<String>, // "family", "school", "enterprise"
    pub country: Option<Vec<String>>,
    pub min_age: Option<u8>,
    pub max_age: Option<u8>,
    pub custom_criteria: Option<serde_json::Value>,
}

/// User assignment to experiment variant
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserAssignment {
    pub user_id: Uuid,
    pub experiment_id: String,
    pub variant_id: String,
    pub assigned_at: DateTime<Utc>,
    pub exposed_at: Option<DateTime<Utc>>,
    pub converted: bool,
    pub converted_at: Option<DateTime<Utc>>,
}

/// Experiment metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExperimentMetrics {
    pub experiment_id: String,
    pub total_assignments: u64,
    pub total_exposures: u64,
    pub total_conversions: u64,
    pub variant_metrics: HashMap<String, VariantMetrics>,
    pub calculated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VariantMetrics {
    pub variant_id: String,
    pub assignments: u64,
    pub exposures: u64,
    pub conversions: u64,
    pub conversion_rate: f64,
    pub statistical_significance: Option<f64>,
}

/// A/B Testing Engine
pub struct ABTestingEngine {
    experiments: Arc<RwLock<HashMap<String, Experiment>>>,
    user_assignments: Arc<RwLock<HashMap<Uuid, Vec<UserAssignment>>>>,
    user_variants: Arc<RwLock<HashMap<Uuid, HashMap<String, String>>>>, // user_id -> experiment_id -> variant_id
}

impl ABTestingEngine {
    pub fn new() -> Self {
        Self {
            experiments: Arc::new(RwLock::new(HashMap::new())),
            user_assignments: Arc::new(RwLock::new(HashMap::new())),
            user_variants: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Create a new experiment
    pub fn create_experiment(&self, experiment: Experiment) -> ABTestingResult<()> {
        // Validate total traffic percentage equals 100
        let total_traffic: u32 = experiment
            .variants
            .iter()
            .map(|v| v.traffic_percentage)
            .sum();

        if total_traffic != 100 {
            return Err(ABTestingError::InvalidConfiguration(format!(
                "Total traffic percentage must be 100, got {}",
                total_traffic
            )));
        }

        let mut experiments = self
            .experiments
            .write()
            .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

        experiments.insert(experiment.id.clone(), experiment);
        Ok(())
    }

    /// Get an experiment
    pub fn get_experiment(&self, experiment_id: &str) -> ABTestingResult<Experiment> {
        let experiments = self
            .experiments
            .read()
            .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

        experiments
            .get(experiment_id)
            .cloned()
            .ok_or_else(|| ABTestingError::ExperimentNotFound(experiment_id.to_string()))
    }

    /// Assign user to an experiment variant
    pub fn assign_user(
        &self,
        user_id: Uuid,
        experiment_id: &str,
        user_attributes: Option<serde_json::Value>,
    ) -> ABTestingResult<String> {
        let experiment = self.get_experiment(experiment_id)?;

        if experiment.status != ExperimentStatus::Running {
            return Err(ABTestingError::NotActive);
        }

        // Check if user already assigned
        {
            let user_variants = self
                .user_variants
                .read()
                .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

            if let Some(experiments) = user_variants.get(&user_id) {
                if experiments.contains_key(experiment_id) {
                    return Err(ABTestingError::AlreadyAssigned);
                }
            }
        }

        // Check if user matches target audience
        if !self.matches_audience(&experiment.target_audience, user_attributes) {
            // User doesn't match audience, assign to control
            let control_variant = experiment.variants.first().ok_or_else(|| {
                ABTestingError::InvalidConfiguration("No variants defined".to_string())
            })?;

            self.record_assignment(user_id, experiment_id, &control_variant.id)?;
            return Ok(control_variant.id.clone());
        }

        // Assign variant based on traffic percentage — deterministic per
        // (user_id, experiment_id) so the same user always lands in the same
        // variant and exposures are reproducible.
        let variant_id = self.select_variant(user_id, experiment_id, &experiment.variants)?;
        self.record_assignment(user_id, experiment_id, &variant_id)?;

        Ok(variant_id)
    }

    /// Record user assignment
    fn record_assignment(
        &self,
        user_id: Uuid,
        experiment_id: &str,
        variant_id: &str,
    ) -> ABTestingResult<()> {
        let assignment = UserAssignment {
            user_id,
            experiment_id: experiment_id.to_string(),
            variant_id: variant_id.to_string(),
            assigned_at: Utc::now(),
            exposed_at: None,
            converted: false,
            converted_at: None,
        };

        // Store assignment
        {
            let mut user_assignments = self
                .user_assignments
                .write()
                .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;
            user_assignments
                .entry(user_id)
                .or_insert_with(Vec::new)
                .push(assignment);
        }

        // Store variant mapping
        {
            let mut user_variants = self
                .user_variants
                .write()
                .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;
            user_variants
                .entry(user_id)
                .or_insert_with(HashMap::new)
                .insert(experiment_id.to_string(), variant_id.to_string());
        }

        Ok(())
    }

    /// Get user's variant for an experiment
    pub fn get_user_variant(
        &self,
        user_id: Uuid,
        experiment_id: &str,
    ) -> ABTestingResult<Option<String>> {
        let user_variants = self
            .user_variants
            .read()
            .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

        Ok(user_variants
            .get(&user_id)
            .and_then(|experiments| experiments.get(experiment_id))
            .cloned())
    }

    /// Record user exposure to variant
    pub fn record_exposure(&self, user_id: Uuid, experiment_id: &str) -> ABTestingResult<()> {
        let mut user_assignments = self
            .user_assignments
            .write()
            .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

        if let Some(assignments) = user_assignments.get_mut(&user_id) {
            for assignment in assignments {
                if assignment.experiment_id == experiment_id && assignment.exposed_at.is_none() {
                    assignment.exposed_at = Some(Utc::now());
                }
            }
        }

        Ok(())
    }

    /// Record user conversion
    pub fn record_conversion(&self, user_id: Uuid, experiment_id: &str) -> ABTestingResult<()> {
        let mut user_assignments = self
            .user_assignments
            .write()
            .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

        if let Some(assignments) = user_assignments.get_mut(&user_id) {
            for assignment in assignments {
                if assignment.experiment_id == experiment_id && !assignment.converted {
                    assignment.converted = true;
                    assignment.converted_at = Some(Utc::now());
                }
            }
        }

        Ok(())
    }

    /// Calculate experiment metrics
    pub fn calculate_metrics(&self, experiment_id: &str) -> ABTestingResult<ExperimentMetrics> {
        let experiment = self.get_experiment(experiment_id)?;
        let user_assignments = self
            .user_assignments
            .read()
            .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

        let total_assignments: u64 = user_assignments
            .values()
            .flat_map(|assignments| assignments.iter())
            .filter(|a| a.experiment_id == experiment_id)
            .count() as u64;

        let total_exposures: u64 = user_assignments
            .values()
            .flat_map(|assignments| assignments.iter())
            .filter(|a| a.experiment_id == experiment_id && a.exposed_at.is_some())
            .count() as u64;

        let total_conversions: u64 = user_assignments
            .values()
            .flat_map(|assignments| assignments.iter())
            .filter(|a| a.experiment_id == experiment_id && a.converted)
            .count() as u64;

        let mut variant_metrics = HashMap::new();

        for variant in &experiment.variants {
            let variant_assignments: u64 = user_assignments
                .values()
                .flat_map(|assignments| assignments.iter())
                .filter(|a| a.experiment_id == experiment_id && a.variant_id == variant.id)
                .count() as u64;

            let variant_exposures: u64 = user_assignments
                .values()
                .flat_map(|assignments| assignments.iter())
                .filter(|a| {
                    a.experiment_id == experiment_id
                        && a.variant_id == variant.id
                        && a.exposed_at.is_some()
                })
                .count() as u64;

            let variant_conversions: u64 = user_assignments
                .values()
                .flat_map(|assignments| assignments.iter())
                .filter(|a| {
                    a.experiment_id == experiment_id && a.variant_id == variant.id && a.converted
                })
                .count() as u64;

            let conversion_rate = if variant_exposures > 0 {
                (variant_conversions as f64 / variant_exposures as f64) * 100.0
            } else {
                0.0
            };

            variant_metrics.insert(
                variant.id.clone(),
                VariantMetrics {
                    variant_id: variant.id.clone(),
                    assignments: variant_assignments,
                    exposures: variant_exposures,
                    conversions: variant_conversions,
                    conversion_rate,
                    statistical_significance: None, // Would calculate Z-test here
                },
            );
        }

        Ok(ExperimentMetrics {
            experiment_id: experiment_id.to_string(),
            total_assignments,
            total_exposures,
            total_conversions,
            variant_metrics,
            calculated_at: Utc::now(),
        })
    }

    /// Select variant deterministically from a stable hash of
    /// (user_id, experiment_id) mapped onto the cumulative traffic
    /// percentages (0-100). Replaces `rand::random::<u32>()`, which was
    /// doubly broken: non-deterministic per call AND effectively always
    /// returned the first variant (a u32 random ~never falls below a
    /// cumulative sum of ≤100).
    fn select_variant(
        &self,
        user_id: Uuid,
        experiment_id: &str,
        variants: &[ExperimentVariant],
    ) -> ABTestingResult<String> {
        // FNV-1a 64-bit over user_id bytes + experiment_id
        let mut hash: u64 = 0xcbf29ce484222325;
        for byte in user_id.as_bytes().iter().chain(experiment_id.as_bytes()) {
            hash ^= u64::from(*byte);
            hash = hash.wrapping_mul(0x100000001b3);
        }
        let bucket = (hash % 100) as u32;

        let mut cumulative = 0;
        for variant in variants {
            cumulative += variant.traffic_percentage;
            if bucket < cumulative {
                return Ok(variant.id.clone());
            }
        }

        // Fallback to first variant
        Ok(variants
            .first()
            .ok_or_else(|| ABTestingError::InvalidConfiguration("No variants defined".to_string()))?
            .id
            .clone())
    }

    /// Check if user matches target audience
    fn matches_audience(
        &self,
        audience: &TargetAudience,
        user_attributes: Option<serde_json::Value>,
    ) -> bool {
        // If no attributes provided, assume match
        let attrs = match user_attributes {
            Some(a) => a,
            None => return true,
        };

        // Check user type
        if let Some(ref user_type) = audience.user_type {
            if let Some(attr_type) = attrs.get("user_type").and_then(|v| v.as_str()) {
                if attr_type != user_type {
                    return false;
                }
            }
        }

        // Check country
        if let Some(ref countries) = audience.country {
            if let Some(attr_country) = attrs.get("country").and_then(|v| v.as_str()) {
                if !countries.contains(&attr_country.to_string()) {
                    return false;
                }
            }
        }

        // Check age range
        if let (Some(min_age), Some(max_age)) = (audience.min_age, audience.max_age) {
            if let Some(attr_age) = attrs.get("age").and_then(|v| v.as_u64()) {
                if attr_age < min_age as u64 || attr_age > max_age as u64 {
                    return false;
                }
            }
        }

        true
    }

    /// List all experiments
    pub fn list_experiments(&self) -> Vec<Experiment> {
        let experiments = self.experiments.read().unwrap_or_else(|e| e.into_inner());
        experiments.values().cloned().collect()
    }

    /// Update experiment status
    pub fn update_experiment_status(
        &self,
        experiment_id: &str,
        status: ExperimentStatus,
    ) -> ABTestingResult<()> {
        let mut experiments = self
            .experiments
            .write()
            .map_err(|e| ABTestingError::InvalidConfiguration(format!("Lock error: {}", e)))?;

        if let Some(experiment) = experiments.get_mut(experiment_id) {
            experiment.status = status;
            experiment.updated_at = Utc::now();
            Ok(())
        } else {
            Err(ABTestingError::ExperimentNotFound(
                experiment_id.to_string(),
            ))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_experiment_creation() {
        let engine = ABTestingEngine::new();

        let experiment = Experiment {
            id: "test_experiment".to_string(),
            name: "Test Experiment".to_string(),
            description: "Test".to_string(),
            status: ExperimentStatus::Draft,
            variants: vec![
                ExperimentVariant {
                    id: "control".to_string(),
                    name: "Control".to_string(),
                    description: "Control group".to_string(),
                    traffic_percentage: 50,
                    config: serde_json::json!({}),
                },
                ExperimentVariant {
                    id: "variant_a".to_string(),
                    name: "Variant A".to_string(),
                    description: "Test variant".to_string(),
                    traffic_percentage: 50,
                    config: serde_json::json!({}),
                },
            ],
            target_audience: TargetAudience {
                user_type: None,
                country: None,
                min_age: None,
                max_age: None,
                custom_criteria: None,
            },
            start_date: Utc::now(),
            end_date: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        assert!(engine.create_experiment(experiment).is_ok());
    }

    #[test]
    fn test_invalid_traffic_percentage() {
        let engine = ABTestingEngine::new();

        let experiment = Experiment {
            id: "test_experiment".to_string(),
            name: "Test Experiment".to_string(),
            description: "Test".to_string(),
            status: ExperimentStatus::Draft,
            variants: vec![ExperimentVariant {
                id: "control".to_string(),
                name: "Control".to_string(),
                description: "Control group".to_string(),
                traffic_percentage: 30, // Total won't be 100
                config: serde_json::json!({}),
            }],
            target_audience: TargetAudience {
                user_type: None,
                country: None,
                min_age: None,
                max_age: None,
                custom_criteria: None,
            },
            start_date: Utc::now(),
            end_date: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        assert!(engine.create_experiment(experiment).is_err());
    }

    fn running_experiment(id: &str) -> Experiment {
        Experiment {
            id: id.to_string(),
            name: "Determinism Test".to_string(),
            description: "Test".to_string(),
            status: ExperimentStatus::Running,
            variants: vec![
                ExperimentVariant {
                    id: "control".to_string(),
                    name: "Control".to_string(),
                    description: "Control group".to_string(),
                    traffic_percentage: 50,
                    config: serde_json::json!({}),
                },
                ExperimentVariant {
                    id: "variant_a".to_string(),
                    name: "Variant A".to_string(),
                    description: "Test variant".to_string(),
                    traffic_percentage: 50,
                    config: serde_json::json!({}),
                },
            ],
            target_audience: TargetAudience {
                user_type: None,
                country: None,
                min_age: None,
                max_age: None,
                custom_criteria: None,
            },
            start_date: Utc::now(),
            end_date: None,
            created_at: Utc::now(),
            updated_at: Utc::now(),
        }
    }

    #[test]
    fn test_variant_assignment_is_deterministic_per_user() {
        let engine = ABTestingEngine::new();
        engine
            .create_experiment(running_experiment("exp_det"))
            .unwrap();

        let user = Uuid::new_v4();
        // First assignment persists; second call hits AlreadyAssigned, so
        // verify determinism through the pure selector instead.
        let first = engine
            .select_variant(
                user,
                "exp_det",
                &engine.get_experiment("exp_det").unwrap().variants,
            )
            .unwrap();
        let second = engine
            .select_variant(
                user,
                "exp_det",
                &engine.get_experiment("exp_det").unwrap().variants,
            )
            .unwrap();
        assert_eq!(first, second);
        assert!(matches!(first.as_str(), "control" | "variant_a"));

        // Different users must not all collapse into one variant.
        let mut seen = std::collections::HashSet::new();
        for _ in 0..200 {
            let u = Uuid::new_v4();
            let v = engine
                .select_variant(
                    u,
                    "exp_det",
                    &engine.get_experiment("exp_det").unwrap().variants,
                )
                .unwrap();
            seen.insert(v);
        }
        assert_eq!(seen.len(), 2, "50/50 split should reach both variants");
    }
}
