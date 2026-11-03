//! Telemetry Module - SPARK Integration
//!
//! Este módulo proporciona telemetría de memoria en tiempo real usando SPARK
//! para detectar memory leaks y predecir OOM (Out of Memory).

use rust_shared_modules::spark::{SparkEngine, SparkReport};
use std::sync::{Arc, Mutex};
use sysinfo::System;
use tracing::{debug, warn};

/// Estado de telemetría global
pub struct TelemetryState {
    spark: SparkEngine,
    system: System,
    resident_samples: Vec<f64>,
}

impl TelemetryState {
    pub fn new() -> Self {
        let mut system = System::new_all();
        system.refresh_memory();

        Self {
            spark: SparkEngine::new("rust-sidecar-core"),
            system,
            resident_samples: Vec::with_capacity(100),
        }
    }

    /// Registrar muestra de memoria actual
    pub fn record_memory_sample(&mut self) {
        self.system.refresh_memory();
        let resident_bytes = self.system.used_memory();
        let virtual_bytes = self.system.total_memory();

        let _sample = self.spark.record_memory(resident_bytes, virtual_bytes);
        self.resident_samples.push(resident_bytes as f64);

        if self.resident_samples.len() > 100 {
            self.resident_samples.remove(0);
        }

        debug!(
            resident_mb = resident_bytes / 1024 / 1024,
            total_mb = virtual_bytes / 1024 / 1024,
            "Memory sample recorded"
        );
    }

    /// Evaluar riesgo de memory leak y OOM
    pub fn evaluate_risks(&self) -> (f64, f64) {
        let current_used = self.system.used_memory();
        let total_limit = self.system.total_memory();

        let (leak, oom) = self.spark.evaluate_system(current_used, total_limit);

        let leak_score = if leak.is_leaking {
            leak.growth_rate_mb_per_min
        } else {
            0.0
        };

        let oom_score = match oom.risk_level {
            rust_shared_modules::spark::OomRiskLevel::Critical => 100.0,
            rust_shared_modules::spark::OomRiskLevel::High => 75.0,
            rust_shared_modules::spark::OomRiskLevel::Moderate => 50.0,
            rust_shared_modules::spark::OomRiskLevel::Safe => 0.0,
        };

        (leak_score, oom_score)
    }

    /// Generar reporte completo de SPARK
    pub fn generate_report(&self) -> SparkReport {
        let current_used = self.system.used_memory();
        let total_limit = self.system.total_memory();

        let (leak, oom) = self.spark.evaluate_system(current_used, total_limit);

        SparkReport {
            engine_version: "1.0.0-spark-alpha".to_string(),
            timestamp: chrono::Utc::now(),
            leak_assessment: leak,
            oom_prediction: oom,
            pattern_findings: Vec::new(),
            circuit_status: self.spark.circuit_status(),
        }
    }

    /// Obtener memoria usada en MB
    pub fn get_memory_mb(&self) -> f64 {
        self.system.used_memory() as f64 / 1024.0 / 1024.0
    }

    /// Obtener promedio de muestras recientes
    pub fn get_average_memory_mb(&self) -> f64 {
        if self.resident_samples.is_empty() {
            return 0.0;
        }
        let sum: f64 = self.resident_samples.iter().sum();
        sum / self.resident_samples.len() as f64 / 1024.0 / 1024.0
    }
}

impl Default for TelemetryState {
    fn default() -> Self {
        Self::new()
    }
}

/// Wrapper thread-safe para telemetría
pub type SharedTelemetry = Arc<Mutex<TelemetryState>>;

/// Inicializar telemetría compartida
pub fn init_telemetry() -> SharedTelemetry {
    Arc::new(Mutex::new(TelemetryState::new()))
}

/// Tarea de fondo para recolectar muestras de memoria periódicamente
pub async fn start_memory_sampler(telemetry: SharedTelemetry, interval_secs: u64) {
    let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(interval_secs));

    loop {
        interval.tick().await;

        if let Ok(mut state) = telemetry.lock() {
            state.record_memory_sample();

            let (leak_score, oom_score) = state.evaluate_risks();

            if leak_score > 5.0 {
                warn!(
                    leak_score = leak_score,
                    "SPARK: Memory leak detected - growth rate exceeds threshold"
                );
            }

            if oom_score > 50.0 {
                warn!(
                    oom_score = oom_score,
                    "SPARK: High OOM risk detected - consider preventive action"
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn telemetry_state_initializes_correctly() {
        let state = TelemetryState::new();
        assert_eq!(state.resident_samples.len(), 0);
        assert!(state.get_memory_mb() >= 0.0);
    }

    #[test]
    fn memory_samples_tracked() {
        let mut state = TelemetryState::new();
        state.record_memory_sample();
        assert_eq!(state.resident_samples.len(), 1);
    }

    #[test]
    fn samples_limited_to_100() {
        let mut state = TelemetryState::new();
        for _ in 0..150 {
            state.record_memory_sample();
        }
        assert_eq!(state.resident_samples.len(), 100);
    }

    #[test]
    fn average_memory_calculated() {
        let mut state = TelemetryState::new();
        state.resident_samples.push(100.0 * 1024.0 * 1024.0); // 100 MB in bytes
        state.resident_samples.push(200.0 * 1024.0 * 1024.0); // 200 MB in bytes
        let avg = state.get_average_memory_mb();
        assert!((avg - 150.0).abs() < 1.0); // ~150 MB
    }
}
