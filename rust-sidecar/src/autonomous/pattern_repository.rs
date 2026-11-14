//! Pattern Repository - Almacena y evoluciona patrones de éxito
//!
//! Este módulo forma parte del Loop 2 (Success Pattern Mining).
//! Se encarga de guardar patrones que han funcionado consistentemente
//! y deprecarlos automáticamente si dejan de funcionar.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuccessPattern {
    pub pattern_id: String,
    pub domain: String,
    pub context: String,
    pub successful_solution: String,
    pub success_count: u32,
    pub failure_count: u32,
    pub last_applied: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub is_deprecated: bool,
}

impl SuccessPattern {
    pub fn new(domain: String, context: String, solution: String) -> Self {
        Self {
            pattern_id: uuid::Uuid::new_v4().to_string(),
            domain,
            context,
            successful_solution: solution,
            success_count: 1,
            failure_count: 0,
            last_applied: Utc::now(),
            created_at: Utc::now(),
            is_deprecated: false,
        }
    }

    pub fn record_application(&mut self, success: bool) {
        if success {
            self.success_count += 1;
        } else {
            self.failure_count += 1;
        }
        self.last_applied = Utc::now();

        // Auto-deprecación si la tasa de éxito cae por debajo del 70% después de 5 intentos
        let total = self.success_count + self.failure_count;
        if total >= 5 {
            let success_rate = self.success_count as f64 / total as f64;
            if success_rate < 0.7 {
                self.is_deprecated = true;
                tracing::warn!(
                    "[PatternRepository] Pattern {} deprecated (success rate: {:.1}%)",
                    self.pattern_id,
                    success_rate * 100.0
                );
            }
        }
    }
}

pub struct PatternRepository {
    patterns: Arc<RwLock<HashMap<String, SuccessPattern>>>,
}

impl PatternRepository {
    pub fn new() -> Self {
        Self {
            patterns: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub fn record_success(&self, domain: &str, context: &str, solution: &str) {
        let mut patterns = self.patterns.write().unwrap_or_else(|e| e.into_inner());

        // Buscar patrón existente
        let existing = patterns.values_mut().find(|p| {
            p.domain == domain && p.context == context && p.successful_solution == solution
        });

        if let Some(pattern) = existing {
            pattern.record_application(true);
        } else {
            let new_pattern = SuccessPattern::new(
                domain.to_string(),
                context.to_string(),
                solution.to_string(),
            );
            patterns.insert(new_pattern.pattern_id.clone(), new_pattern);
        }
    }

    pub fn record_failure(&self, pattern_id: &str) {
        if let Ok(mut patterns) = self.patterns.write() {
            if let Some(pattern) = patterns.get_mut(pattern_id) {
                pattern.record_application(false);
            }
        }
    }

    pub fn get_active_patterns(&self, domain: &str) -> Vec<SuccessPattern> {
        self.patterns
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .values()
            .filter(|p| p.domain == domain && !p.is_deprecated)
            .cloned()
            .collect()
    }
}

impl Default for PatternRepository {
    fn default() -> Self {
        Self::new()
    }
}
