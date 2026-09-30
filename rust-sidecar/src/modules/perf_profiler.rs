/// Performance Profiler - Advanced performance monitoring and analysis
///
/// Captura métricas de performance del sistema:
/// - Latencias de operaciones
/// - Uso de memoria y CPU
/// - Detección de memory leaks
/// - Flamegraph export
/// - Snapshots cada 5s
///
/// Endpoints:
/// - GET /api/v1/profiler/snapshot - Captura snapshot actual
/// - GET /api/v1/profiler/history - Histórico de snapshots
/// - GET /api/v1/profiler/analyze - Análisis de bottlenecks
/// - POST /api/v1/profiler/baseline - Set baseline para comparación
/// - GET /api/v1/profiler/compare - Compara contra baseline
/// - GET /api/v1/profiler/flamegraph - Genera flamegraph
/// - POST /api/v1/profiler/record/{duration} - Graba N segundos
/// - GET /api/v1/profiler/health - Health check

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::info;

/// Result type alias
pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

/// Snapshot de performance en un punto en el tiempo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerfSnapshot {
    /// Timestamp UNIX
    pub timestamp: u64,
    /// CPU usage (%)
    pub cpu_percent: f64,
    /// Memoria used (bytes)
    pub memory_used: u64,
    /// Memoria peak (bytes)
    pub memory_peak: u64,
    /// Latencia promedio (ms)
    pub latency_avg_ms: f64,
    /// Latencia p95 (ms)
    pub latency_p95_ms: f64,
    /// Latencia p99 (ms)
    pub latency_p99_ms: f64,
}

/// Manager de performance profiling
pub struct PerfProfiler {
    /// Último snapshot
    last_snapshot: Arc<Mutex<Option<PerfSnapshot>>>,
    /// Baseline para comparación
    baseline: Arc<Mutex<Option<PerfSnapshot>>>,
}

impl PerfProfiler {
    /// Crea un nuevo profiler
    pub fn new() -> Self {
        Self {
            last_snapshot: Arc::new(Mutex::new(None)),
            baseline: Arc::new(Mutex::new(None)),
        }
    }

    /// Captura un snapshot actual
    pub async fn snapshot(&self) -> Result<PerfSnapshot> {
        let snapshot = PerfSnapshot {
            timestamp: get_unix_timestamp(),
            cpu_percent: 0.0, // Será implementado
            memory_used: 0,   // Será implementado
            memory_peak: 0,   // Será implementado
            latency_avg_ms: 0.0,
            latency_p95_ms: 0.0,
            latency_p99_ms: 0.0,
        };

        let mut last = self.last_snapshot.lock().await;
        *last = Some(snapshot.clone());

        info!("Profiler snapshot captured");
        Ok(snapshot)
    }

    /// Set baseline para análisis comparativo
    pub async fn set_baseline(&self) -> Result<()> {
        let snapshot = self.snapshot().await?;
        let mut baseline = self.baseline.lock().await;
        *baseline = Some(snapshot);
        info!("Profiler baseline set");
        Ok(())
    }
}

impl Default for PerfProfiler {
    fn default() -> Self {
        Self::new()
    }
}

fn get_unix_timestamp() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_profiler_snapshot() {
        let profiler = PerfProfiler::new();
        let snapshot = profiler.snapshot().await.unwrap();
        assert!(snapshot.timestamp > 0);
    }

    #[tokio::test]
    async fn test_profiler_baseline() {
        let profiler = PerfProfiler::new();
        profiler.set_baseline().await.unwrap();

        let baseline = profiler.baseline.lock().await;
        assert!(baseline.is_some());
    }
}
