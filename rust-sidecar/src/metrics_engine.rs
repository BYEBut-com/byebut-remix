//! Metrics Engine - Sistema de Medición Universal
//!
//! Motor central para recolectar, almacenar y consultar métricas
//! de todos los componentes de ByeBut en tiempo real.

use anyhow::{bail, ensure, Result};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

const MAX_STORED_METRICS: usize = 10_000;

/// Métrica emitida por un componente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Metric {
    pub source: String,           // planning_agent, subagent, sidecar, gpu, cpu, etc.
    pub metric_name: String,     // latency_ms, accuracy_score, tokens_used, etc.
    pub value: f64,              // valor numérico
    pub timestamp: DateTime<Utc>,
    pub labels: HashMap<String, String>, // contexto (precision_mode, goal_type, etc.)
}

/// Consulta de métrica
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricQuery {
    pub source: Option<String>,
    pub metric_name: Option<String>,
    pub aggregation: Option<String>, // avg, p95, sum, count
    pub window_seconds: Option<u64>,
}

/// Valor de métrica resultante
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricValue {
    pub value: Option<f64>,
    pub count: u64,
    pub timestamp: DateTime<Utc>,
}

/// Store de time series en memoria (simulado)
struct TimeSeriesStore {
    metrics: Arc<RwLock<Vec<Metric>>>,
}

impl TimeSeriesStore {
    fn new() -> Self {
        Self {
            metrics: Arc::new(RwLock::new(Vec::new())),
        }
    }

    async fn insert(&self, metric: Metric) {
        let mut metrics = self.metrics.write().await;
        metrics.push(metric);

        let excess = metrics.len().saturating_sub(MAX_STORED_METRICS);
        if excess > 0 {
            metrics.drain(..excess);
        }
    }

    async fn query(&self, query: &MetricQuery) -> Result<MetricValue> {
        let metrics = self.metrics.read().await;

        let cutoff = match query.window_seconds {
            Some(window_seconds) => {
                let seconds = i64::try_from(window_seconds)?;
                Some(
                    Utc::now()
                        .checked_sub_signed(chrono::Duration::seconds(seconds))
                        .ok_or_else(|| anyhow::anyhow!("Metric query window is out of range"))?,
                )
            }
            None => None,
        };

        let filtered: Vec<_> = metrics
            .iter()
            .filter(|m| {
                query.source.as_ref().is_none_or(|source| &m.source == source)
                    && query
                        .metric_name
                        .as_ref()
                        .is_none_or(|name| &m.metric_name == name)
                    && cutoff.is_none_or(|cutoff| m.timestamp >= cutoff)
            })
            .collect();

        if filtered.is_empty() {
            return Ok(MetricValue {
                value: None,
                count: 0,
                timestamp: Utc::now(),
            });
        }

        let values: Vec<f64> = filtered.iter().map(|m| m.value).collect();
        let count = values.len() as u64;

        let value = match query.aggregation.as_deref() {
            Some("avg") => values.iter().sum::<f64>() / values.len() as f64,
            Some("sum") => values.iter().sum(),
            Some("count") => count as f64,
            Some("min") => values.iter().copied().fold(f64::INFINITY, f64::min),
            Some("max") => values.iter().copied().fold(f64::NEG_INFINITY, f64::max),
            Some("p95") => percentile(&values, 0.95),
            Some("p99") => percentile(&values, 0.99),
            None => values.iter().sum::<f64>() / values.len() as f64,
            Some(aggregation) => bail!("Unsupported metric aggregation: {aggregation}"),
        };

        ensure!(value.is_finite(), "Metric aggregation overflowed");

        Ok(MetricValue {
            value: Some(value),
            count,
            timestamp: Utc::now(),
        })
    }
}

fn percentile(values: &[f64], percentile: f64) -> f64 {
    let mut sorted = values.to_vec();
    sorted.sort_by(f64::total_cmp);
    let index = ((sorted.len() as f64 * percentile) as usize).min(sorted.len() - 1);
    sorted[index]
}

pub fn calculate_throughput(requests: u64, duration_ms: u64) -> Option<f64> {
    (duration_ms > 0).then(|| requests as f64 / (duration_ms as f64 / 1000.0))
}

pub fn calculate_utilization(active_ms: u64, total_ms: u64) -> Option<f64> {
    (total_ms > 0).then(|| active_ms as f64 / total_ms as f64 * 100.0)
}

pub fn calculate_accuracy(correct: u64, total: u64) -> Option<f64> {
    (total > 0).then(|| correct as f64 / total as f64 * 100.0)
}

pub fn calculate_p95(latencies: &[u64]) -> Option<u64> {
    if latencies.is_empty() {
        return None;
    }

    let mut sorted = latencies.to_vec();
    sorted.sort_unstable();
    let index = ((sorted.len() as f64 * 0.95) as usize).min(sorted.len() - 1);
    Some(sorted[index])
}

/// Metrics Engine principal
pub struct MetricsEngine {
    store: TimeSeriesStore,
}

impl MetricsEngine {
    pub fn new() -> Self {
        Self {
            store: TimeSeriesStore::new(),
        }
    }

    /// Emitir una métrica
    pub async fn emit(&self, metric: Metric) -> Result<()> {
        ensure!(!metric.source.trim().is_empty(), "Metric source cannot be empty");
        ensure!(
            !metric.metric_name.trim().is_empty(),
            "Metric name cannot be empty"
        );
        ensure!(metric.value.is_finite(), "Metric value must be finite");
        self.store.insert(metric).await;
        Ok(())
    }

    /// Consultar métricas
    pub async fn query(&self, query: MetricQuery) -> Result<MetricValue> {
        self.store.query(&query).await
    }
}

impl Default for MetricsEngine {
    fn default() -> Self {
        Self::new()
    }
}

/// Singleton global de Metrics Engine
static METRICS_ENGINE: std::sync::OnceLock<MetricsEngine> = std::sync::OnceLock::new();

pub fn metrics_engine() -> &'static MetricsEngine {
    METRICS_ENGINE.get_or_init(|| MetricsEngine::new())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn metric(value: f64) -> Metric {
        Metric {
            source: "test".to_string(),
            metric_name: "latency_ms".to_string(),
            value,
            timestamp: Utc::now(),
            labels: HashMap::new(),
        }
    }

    fn query(aggregation: Option<&str>) -> MetricQuery {
        MetricQuery {
            source: Some("test".to_string()),
            metric_name: Some("latency_ms".to_string()),
            aggregation: aggregation.map(str::to_string),
            window_seconds: Some(60),
        }
    }

    #[tokio::test]
    async fn empty_query_does_not_report_a_fake_zero() {
        let result = MetricsEngine::new().query(query(None)).await.unwrap();

        assert_eq!(result.value, None);
        assert_eq!(result.count, 0);
    }

    #[tokio::test]
    async fn query_aggregates_only_emitted_samples() {
        let engine = MetricsEngine::new();
        for value in [10.0, 20.0, 30.0] {
            engine.emit(metric(value)).await.unwrap();
        }

        let average = engine.query(query(Some("avg"))).await.unwrap();
        let p95 = engine.query(query(Some("p95"))).await.unwrap();

        assert_eq!(average.value, Some(20.0));
        assert_eq!(average.count, 3);
        assert_eq!(p95.value, Some(30.0));
    }

    #[tokio::test]
    async fn emit_rejects_non_finite_values() {
        let engine = MetricsEngine::new();

        assert!(engine.emit(metric(f64::NAN)).await.is_err());
        assert_eq!(engine.query(query(None)).await.unwrap().count, 0);
    }

    #[test]
    fn universal_equations_handle_zero_denominators_as_unmeasured() {
        assert_eq!(calculate_throughput(4, 0), None);
        assert_eq!(calculate_throughput(4, 2_000), Some(2.0));
        assert_eq!(calculate_utilization(25, 100), Some(25.0));
        assert_eq!(calculate_accuracy(9, 10), Some(90.0));
        assert_eq!(calculate_p95(&[]), None);
        assert_eq!(calculate_p95(&[10, 20, 30]), Some(30));
    }
}
