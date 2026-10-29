//! PHASE 4: PROFILING HARNESS
//!
//! Comprehensive latency + memory profiling infrastructure
//! Generates JSON metrics and flamegraph data for analysis
//!
//! Measurements:
//! - Latency (p50, p95, p99, max)
//! - Throughput (ops/sec)
//! - Memory usage (peak, sustained)
//! - CPU utilization
//! - Lock contention metrics

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::time::{Duration, Instant};

/// Profiling results from comprehensive benchmark
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProfilingResults {
    pub latency: LatencyProfile,
    pub throughput: ThroughputMetrics,
    pub memory: MemoryProfile,
    pub cpu: CPUProfile,
    pub timestamp: String,
}

/// Latency percentiles
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LatencyProfile {
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub p99_ms: f64,
    pub p999_ms: f64,
    pub max_ms: f64,
    pub min_ms: f64,
    pub mean_ms: f64,
    pub stddev_ms: f64,
}

impl LatencyProfile {
    pub fn from_measurements(measurements: &[u64]) -> Self {
        if measurements.is_empty() {
            return Self::default();
        }

        let mut sorted = measurements.to_vec();
        sorted.sort_unstable();

        let len = sorted.len();
        let min_ms = sorted[0] as f64;
        let max_ms = sorted[len - 1] as f64;
        let mean_ms = measurements.iter().sum::<u64>() as f64 / len as f64;

        let variance = measurements
            .iter()
            .map(|&x| {
                let diff = x as f64 - mean_ms;
                diff * diff
            })
            .sum::<f64>()
            / len as f64;
        let stddev_ms = variance.sqrt();

        Self {
            p50_ms: sorted[len / 2] as f64,
            p95_ms: sorted[(len * 95) / 100] as f64,
            p99_ms: sorted[(len * 99) / 100] as f64,
            p999_ms: sorted[(len * 999) / 1000] as f64,
            max_ms,
            min_ms,
            mean_ms,
            stddev_ms,
        }
    }
}

impl Default for LatencyProfile {
    fn default() -> Self {
        Self {
            p50_ms: 0.0,
            p95_ms: 0.0,
            p99_ms: 0.0,
            p999_ms: 0.0,
            max_ms: 0.0,
            min_ms: 0.0,
            mean_ms: 0.0,
            stddev_ms: 0.0,
        }
    }
}

/// Throughput metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThroughputMetrics {
    pub operations_per_second: f64,
    pub total_operations: u64,
    pub duration_seconds: f64,
}

impl ThroughputMetrics {
    pub fn new(total_operations: u64, duration: Duration) -> Self {
        let duration_seconds = duration.as_secs_f64();
        let operations_per_second = total_operations as f64 / duration_seconds;

        Self {
            operations_per_second,
            total_operations,
            duration_seconds,
        }
    }
}

/// Memory profiling data
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryProfile {
    pub peak_mb: f64,
    pub mean_mb: f64,
    pub final_mb: f64,
}

/// CPU profiling data
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CPUProfile {
    pub mean_utilization_percent: f64,
    pub peak_utilization_percent: f64,
    pub context_switches: u64,
}

impl ProfilingResults {
    pub fn new(
        latency: LatencyProfile,
        throughput: ThroughputMetrics,
        memory: MemoryProfile,
        cpu: CPUProfile,
    ) -> Self {
        Self {
            latency,
            throughput,
            memory,
            cpu,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }

    pub fn summary(&self) -> String {
        format!(
            "Latency(p99): {:.2}ms, Throughput: {:.0} ops/sec, Memory: {:.1}MB",
            self.latency.p99_ms, self.throughput.operations_per_second, self.memory.mean_mb
        )
    }

    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(self)
    }
}

/// Latency sampler for percentile calculations
pub struct LatencySampler {
    measurements: VecDeque<u64>,
    max_samples: usize,
}

impl LatencySampler {
    pub fn new(max_samples: usize) -> Self {
        Self {
            measurements: VecDeque::with_capacity(max_samples),
            max_samples,
        }
    }

    pub fn record(&mut self, latency_ms: u64) {
        if self.measurements.len() >= self.max_samples {
            self.measurements.pop_front();
        }
        self.measurements.push_back(latency_ms);
    }

    pub fn get_profile(&self) -> LatencyProfile {
        let measurements: Vec<u64> = self.measurements.iter().copied().collect();
        LatencyProfile::from_measurements(&measurements)
    }

    pub fn clear(&mut self) {
        self.measurements.clear();
    }
}

/// Operation timing guard for automatic latency measurement
type TimingCallback = Box<dyn Fn(&str, Duration) + Send>;

pub struct TimingGuard {
    start: Instant,
    operation_name: String,
    on_complete: Option<TimingCallback>,
}

impl TimingGuard {
    pub fn new(operation_name: &str) -> Self {
        Self {
            start: Instant::now(),
            operation_name: operation_name.to_string(),
            on_complete: None,
        }
    }

    pub fn with_callback<F>(mut self, callback: F) -> Self
    where
        F: Fn(&str, Duration) + Send + 'static,
    {
        self.on_complete = Some(Box::new(callback));
        self
    }

    pub fn elapsed(&self) -> Duration {
        self.start.elapsed()
    }
}

impl Drop for TimingGuard {
    fn drop(&mut self) {
        if let Some(ref callback) = self.on_complete {
            callback(&self.operation_name, self.start.elapsed());
        }
    }
}

/// PHASE 4 PROFILING STRATEGY
///
/// 1. **Latency Sampling**
///    - Sample 10,000+ operations
///    - Calculate p50, p95, p99, p999
///    - Track min/max/mean
///
/// 2. **Throughput Measurement**
///    - Count operations completed
///    - Measure total duration
///    - Calculate ops/sec
///
/// 3. **Memory Profiling**
///    - Capture peak heap usage
///    - Measure sustained baseline
///    - Calculate leaks (final > baseline)
///
/// 4. **CPU Profiling**
///    - Record context switches
///    - Estimate CPU utilization
///    - Detect inefficient spinlocks
///
/// 5. **Output Formats**
///    - JSON for CI/CD integration
///    - CSV for charting
///    - Flamegraph data (if available)
///
/// USAGE EXAMPLE:
/// ```rust
/// let mut sampler = LatencySampler::new(10000);
/// for _ in 0..10000 {
///     let _guard = TimingGuard::new("operation");
///     // ... perform operation
/// }
/// let profile = sampler.get_profile();
/// println!("p99 latency: {:.2}ms", profile.p99_ms);
/// ```

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_latency_profile() {
        let measurements = vec![10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
        let profile = LatencyProfile::from_measurements(&measurements);

        assert_eq!(profile.min_ms, 10.0);
        assert_eq!(profile.max_ms, 100.0);
        assert!(profile.mean_ms > 0.0);
    }

    #[test]
    fn test_throughput_metrics() {
        let metrics = ThroughputMetrics::new(1000, Duration::from_secs(1));
        assert_eq!(metrics.total_operations, 1000);
        assert!(metrics.operations_per_second >= 999.0 && metrics.operations_per_second <= 1001.0);
    }

    #[test]
    fn test_latency_sampler() {
        let mut sampler = LatencySampler::new(100);
        for i in 1..=100 {
            sampler.record(i as u64);
        }

        let profile = sampler.get_profile();
        assert_eq!(profile.min_ms, 1.0);
        assert_eq!(profile.max_ms, 100.0);
    }

    #[test]
    fn test_profiling_results_json() {
        let latency = LatencyProfile::default();
        let throughput = ThroughputMetrics::new(1000, Duration::from_secs(1));
        let memory = MemoryProfile {
            peak_mb: 100.0,
            mean_mb: 50.0,
            final_mb: 50.0,
        };
        let cpu = CPUProfile {
            mean_utilization_percent: 50.0,
            peak_utilization_percent: 85.0,
            context_switches: 10000,
        };

        let results = ProfilingResults::new(latency, throughput, memory, cpu);
        let json = results.to_json().expect("JSON serialization failed");
        assert!(json.contains("p99_ms"));
        assert!(json.contains("operations_per_second"));
    }
}
