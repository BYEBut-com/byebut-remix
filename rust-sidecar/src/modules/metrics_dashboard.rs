/// Real-Time Metrics Dashboard - Live metrics aggregation and streaming
///
/// Agrega métricas en tiempo real:
/// - Hits/misses de operaciones
/// - Latencias por operación
/// - Errores por tipo
/// - Throughput (ops/sec)
///
/// Endpoints:
/// - GET /api/v1/metrics/health - Health check
/// - GET /api/v1/metrics/current - Métricas actuales
/// - GET /api/v1/metrics/history - Histórico
/// - GET /api/v1/metrics/percentiles - Distribución p50/p95/p99
/// - POST /api/v1/metrics/record - Registra métrica manual
/// - DELETE /api/v1/metrics/reset - Reset contadores
/// - WebSocket /ws/metrics - Stream live de métricas
/// - GET /api/v1/metrics/export - Exporta en formato prometheus
use dashmap::DashMap;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tracing::info;

/// Result type alias
pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

/// Métrica agregada
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Metric {
    /// Nombre de la métrica
    pub name: String,
    /// Valor
    pub value: f64,
    /// Timestamp
    pub timestamp: u64,
    /// Tags (labels para prometheus)
    pub tags: std::collections::HashMap<String, String>,
}

/// Agregador de métricas
pub struct MetricsDashboard {
    /// Métricas en vivo (name -> value)
    metrics: Arc<DashMap<String, f64>>,
    /// Contadores
    total_requests: Arc<AtomicU64>,
    /// Contadores de errores
    total_errors: Arc<AtomicU64>,
}

impl MetricsDashboard {
    /// Crea un nuevo dashboard
    pub fn new() -> Self {
        Self {
            metrics: Arc::new(DashMap::new()),
            total_requests: Arc::new(AtomicU64::new(0)),
            total_errors: Arc::new(AtomicU64::new(0)),
        }
    }

    /// Registra una métrica
    pub async fn record(&self, name: &str, value: f64) -> Result<()> {
        self.metrics.insert(name.to_string(), value);
        self.total_requests.fetch_add(1, Ordering::Relaxed);
        info!("Recorded metric: {} = {}", name, value);
        Ok(())
    }

    /// Obtiene todas las métricas actuales
    pub async fn current(&self) -> Result<Vec<(String, f64)>> {
        let metrics = self
            .metrics
            .iter()
            .map(|entry| (entry.key().clone(), *entry.value()))
            .collect();
        Ok(metrics)
    }

    /// Registra un error
    pub async fn record_error(&self) -> Result<()> {
        self.total_errors.fetch_add(1, Ordering::Relaxed);
        Ok(())
    }

    /// Health check
    pub async fn health(&self) -> Result<DashboardHealth> {
        let requests = self.total_requests.load(Ordering::Relaxed);
        let errors = self.total_errors.load(Ordering::Relaxed);
        let error_rate = if requests > 0 {
            (errors as f64 / requests as f64) * 100.0
        } else {
            0.0
        };

        Ok(DashboardHealth {
            total_requests: requests,
            total_errors: errors,
            error_rate,
            metrics_count: self.metrics.len(),
        })
    }

    /// Exporta las métricas en formato texto Prometheus (sin crates externos).
    ///
    /// Expone:
    /// - `byebut_requests_total` — total de requests registradas
    /// - `byebut_errors_total` — total de errores registrados
    /// - `byebut_error_rate_pct` — porcentaje de error (0–100)
    /// - `byebut_custom{name="..."}` — métricas nombradas del DashMap
    pub async fn export_prometheus(&self) -> String {
        let requests = self.total_requests.load(Ordering::Relaxed);
        let errors = self.total_errors.load(Ordering::Relaxed);
        let error_rate = if requests > 0 {
            errors as f64 / requests as f64 * 100.0
        } else {
            0.0
        };

        let mut output = String::new();
        output.push_str(
            "# HELP byebut_requests_total Total de requests registradas en MetricsDashboard\n",
        );
        output.push_str("# TYPE byebut_requests_total counter\n");
        output.push_str(&format!("byebut_requests_total {}\n", requests));
        output.push_str(
            "# HELP byebut_errors_total Total de errores registrados en MetricsDashboard\n",
        );
        output.push_str("# TYPE byebut_errors_total counter\n");
        output.push_str(&format!("byebut_errors_total {}\n", errors));
        output.push_str("# HELP byebut_error_rate_pct Porcentaje de error (0-100)\n");
        output.push_str("# TYPE byebut_error_rate_pct gauge\n");
        output.push_str(&format!("byebut_error_rate_pct {:.2}\n", error_rate));

        if !self.metrics.is_empty() {
            output.push_str("# HELP byebut_custom Métricas dinámicas del dashboard\n");
            output.push_str("# TYPE byebut_custom gauge\n");
            for entry in self.metrics.iter() {
                output.push_str(&format!(
                    "byebut_custom{{name=\"{}\"}} {}\n",
                    entry.key(),
                    entry.value()
                ));
            }
        }

        output
    }
}

impl Default for MetricsDashboard {
    fn default() -> Self {
        Self::new()
    }
}

/// Health status del dashboard
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DashboardHealth {
    pub total_requests: u64,
    pub total_errors: u64,
    pub error_rate: f64,
    pub metrics_count: usize,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_record_metric() {
        let dashboard = MetricsDashboard::new();
        dashboard.record("test_metric", 42.5).await.unwrap();

        let metrics = dashboard.current().await.unwrap();
        assert_eq!(metrics.len(), 1);
        assert_eq!(metrics[0].0, "test_metric");
        assert_eq!(metrics[0].1, 42.5);
    }

    #[tokio::test]
    async fn test_health_check() {
        let dashboard = MetricsDashboard::new();
        dashboard.record("m1", 1.0).await.unwrap();
        dashboard.record_error().await.unwrap();

        let health = dashboard.health().await.unwrap();
        assert_eq!(health.total_requests, 1);
        assert_eq!(health.total_errors, 1);
        assert!(health.error_rate > 0.0);
    }

    #[tokio::test]
    async fn test_export_prometheus_format() {
        let dashboard = MetricsDashboard::new();
        dashboard.record("cpu_usage", 45.5).await.unwrap();
        dashboard.record_error().await.unwrap();

        let output = dashboard.export_prometheus().await;

        assert!(
            output.contains("# TYPE byebut_requests_total counter"),
            "Falta header requests_total"
        );
        assert!(
            output.contains("byebut_requests_total 1"),
            "Falta metric requests_total con valor 1"
        );
        assert!(
            output.contains("# TYPE byebut_errors_total counter"),
            "Falta header errors_total"
        );
        assert!(
            output.contains("byebut_errors_total 1"),
            "Falta metric errors_total con valor 1"
        );
        assert!(
            output.contains("byebut_error_rate_pct"),
            "Falta metric error_rate_pct"
        );
        assert!(
            output.contains("byebut_custom{name=\"cpu_usage\"} 45.5"),
            "Falta métrica dinámica cpu_usage"
        );
    }
}
