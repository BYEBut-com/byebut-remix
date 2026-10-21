//! 📊 Hybrid RAG Metrics - Sistema ULTRA-PREMIUM de Métricas y Analytics
//!
//! Sistema de métricas avanzado con:
//! - Tracking en tiempo real de todas las operaciones
//! - Análisis de costos y eficiencia
//! - Detección de anomalías y patrones
//! - Reporting automatizado
//! - Visualización de datos
//! - Learning automático del sistema

use crate::modules::unified_knowledge_engine::{AccuracyMetrics, RAGMetrics};
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};

/// 📊 Collector de métricas ULTRA-PREMIUM
pub struct MetricsCollector {
    metrics: RAGMetrics,
    history: VecDeque<MetricsSnapshot>,
    max_history_size: usize,
    anomaly_detector: AnomalyDetector,
    performance_tracker: PerformanceTracker,
}

/// 📸 Snapshot de métricas en un punto del tiempo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricsSnapshot {
    pub timestamp: DateTime<Utc>,
    pub metrics: RAGMetrics,
    pub system_state: SystemState,
}

/// 🖥️ Estado del sistema en el momento del snapshot
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemState {
    pub active_users: u32,
    pub memory_usage_mb: f64,
    pub cpu_usage_percent: f64,
    pub circuit_breaker_open: bool,
    pub llm_calls_in_progress: u32,
}

/// 🔍 Detector de anomalías
#[derive(Debug, Clone)]
pub struct AnomalyDetector {
    baseline_metrics: Option<RAGMetrics>,
    anomaly_thresholds: AnomalyThresholds,
    recent_anomalies: VecDeque<AnomalyAlert>,
}

/// 🎯 Thresholds para detección de anomalías
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyThresholds {
    pub latency_spike_threshold: f64, // Factor sobre baseline
    pub cost_spike_threshold: f64,    // Factor sobre baseline
    pub error_rate_threshold: f64,    // Porcentaje de errores
    pub path_drift_threshold: f64,    // Cambio en distribución de paths
}

impl Default for AnomalyThresholds {
    fn default() -> Self {
        Self {
            latency_spike_threshold: 2.0, // 2x el baseline
            cost_spike_threshold: 3.0,    // 3x el baseline
            error_rate_threshold: 0.05,   // 5% de errores
            path_drift_threshold: 0.3,    // 30% de cambio
        }
    }
}

/// 🚨 Alerta de anomalía
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnomalyAlert {
    pub timestamp: DateTime<Utc>,
    pub anomaly_type: AnomalyType,
    pub severity: AnomalySeverity,
    pub description: String,
    pub metrics: RAGMetrics,
    pub suggested_action: String,
}

/// 📋 Tipo de anomalía
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AnomalyType {
    LatencySpike,
    CostSpike,
    ErrorRateIncrease,
    PathDistributionDrift,
    AccuracyDrop,
    CircuitBreakerActivation,
}

/// ⚠️ Severidad de anomalía
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum AnomalySeverity {
    Low,
    Medium,
    High,
    Critical,
}

/// 🏃 Tracker de rendimiento
#[derive(Debug, Clone)]
pub struct PerformanceTracker {
    request_latencies: VecDeque<f64>,
    max_samples: usize,
    percentiles: PercentileMetrics,
}

/// 📈 Métricas de percentiles
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PercentileMetrics {
    pub p50: f64,
    pub p90: f64,
    pub p95: f64,
    pub p99: f64,
    pub p999: f64,
}

impl Default for MetricsCollector {
    fn default() -> Self {
        Self {
            metrics: RAGMetrics::default(),
            history: VecDeque::with_capacity(1000),
            max_history_size: 1000,
            anomaly_detector: AnomalyDetector::new(),
            performance_tracker: PerformanceTracker::new(1000),
        }
    }
}

impl MetricsCollector {
    /// 🚀 Crear nuevo collector de métricas
    pub fn new(max_history_size: usize) -> Self {
        Self {
            metrics: RAGMetrics::default(),
            history: VecDeque::with_capacity(max_history_size),
            max_history_size,
            anomaly_detector: AnomalyDetector::new(),
            performance_tracker: PerformanceTracker::new(1000),
        }
    }

    /// 📊 Actualizar métricas con nuevo procesamiento
    pub fn update_metrics(&mut self, new_metrics: RAGMetrics, system_state: SystemState) {
        self.metrics = new_metrics.clone();

        // Tomar snapshot
        let snapshot = MetricsSnapshot {
            timestamp: Utc::now(),
            metrics: new_metrics,
            system_state,
        };

        self.history.push_back(snapshot);

        // Mantener tamaño máximo
        if self.history.len() > self.max_history_size {
            self.history.pop_front();
        }

        // Detectar anomalías
        self.detect_anomalies();

        // Actualizar tracker de rendimiento
        if self.metrics.total_processed > 0 {
            let avg_latency =
                self.metrics.total_latency_us as f64 / self.metrics.total_processed as f64;
            self.performance_tracker.add_sample(avg_latency);
        }
    }

    /// 🔍 Detectar anomalías
    fn detect_anomalies(&mut self) {
        if let Some(anomalies) = self.anomaly_detector.detect(&self.metrics) {
            for anomaly in anomalies {
                tracing::warn!("🚨 Anomaly detected: {:?}", anomaly);
                self.anomaly_detector.recent_anomalies.push_back(anomaly);
            }
        }
    }

    /// 📊 Obtener métricas actuales
    pub fn get_current_metrics(&self) -> &RAGMetrics {
        &self.metrics
    }

    /// 📈 Obtener historial de snapshots
    pub fn get_history(&self) -> Vec<MetricsSnapshot> {
        self.history.iter().cloned().collect()
    }

    /// 📉 Obtener tendencias
    pub fn get_trends(&self, window_minutes: i64) -> MetricsTrends {
        let cutoff = Utc::now() - Duration::minutes(window_minutes);
        let recent_snapshots: Vec<_> = self
            .history
            .iter()
            .filter(|s| s.timestamp > cutoff)
            .collect();

        if recent_snapshots.is_empty() {
            return MetricsTrends::default();
        }

        let first = &recent_snapshots[0].metrics;
        let last = &recent_snapshots.last().unwrap().metrics;

        MetricsTrends {
            total_processed_change: last.total_processed as i64 - first.total_processed as i64,
            avg_latency_change: Self::calculate_avg_latency_change(first, last),
            cost_change: last.total_cost_usd - first.total_cost_usd,
            savings_change: last.total_savings_usd - first.total_savings_usd,
            path_distribution_change: Self::calculate_path_drift(
                &first.path_distribution,
                &last.path_distribution,
            ),
            accuracy_change: Self::calculate_accuracy_change(
                &first.accuracy_metrics,
                &last.accuracy_metrics,
            ),
            trend_direction: Self::determine_trend_direction(first, last),
        }
    }

    /// 🎯 Obtener reporte de rendimiento
    pub fn get_performance_report(&self) -> PerformanceReport {
        let percentiles = self.performance_tracker.calculate_percentiles();

        PerformanceReport {
            current_metrics: self.metrics.clone(),
            percentiles,
            anomalies: self
                .anomaly_detector
                .recent_anomalies
                .iter()
                .cloned()
                .collect(),
            system_health: self.calculate_system_health(),
            recommendations: self.generate_recommendations(),
        }
    }

    /// 📊 Calcular reporte de costos
    pub fn get_cost_report(&self) -> CostReport {
        let efficiency = &self.metrics.cost_efficiency;

        CostReport {
            total_cost_usd: self.metrics.total_cost_usd,
            total_savings_usd: self.metrics.total_savings_usd,
            net_cost_usd: self.metrics.total_cost_usd - self.metrics.total_savings_usd,
            avg_cost_per_request: efficiency.avg_cost_per_request,
            avg_savings_per_request: efficiency.avg_savings_per_request,
            roi_multiplier: efficiency.roi_multiplier as f64,
            cost_by_path: self.calculate_cost_by_path(),
            projected_monthly_cost: self.project_monthly_costs(),
        }
    }

    /// 🎯 Calcular salud del sistema
    fn calculate_system_health(&self) -> SystemHealth {
        let mut health_score = 100.0;

        // Penalizar por anomalías recientes
        let recent_anomalies = self.anomaly_detector.recent_anomalies.len();
        health_score -= (recent_anomalies as f64) * 5.0;

        // Penalizar por alta latencia
        if self.metrics.latency_distribution.p95_us > 100_000 {
            // >100ms
            health_score -= 10.0;
        }

        // Penalizar por bajo ROI
        if self.metrics.cost_efficiency.roi_multiplier < 1.0 {
            health_score -= 15.0;
        }

        // Penalizar por circuit breaker abierto
        if self.metrics.llm_fallbacks > self.metrics.total_processed / 10 {
            health_score -= 20.0;
        }

        health_score = health_score.clamp(0.0, 100.0);

        let status = if health_score >= 80.0 {
            HealthStatus::Excellent
        } else if health_score >= 60.0 {
            HealthStatus::Good
        } else if health_score >= 40.0 {
            HealthStatus::Fair
        } else {
            HealthStatus::Poor
        };

        SystemHealth {
            score: health_score,
            status,
            factors: self.determine_health_factors(),
        }
    }

    /// 💡 Generar recomendaciones
    fn generate_recommendations(&self) -> Vec<String> {
        let mut recommendations = Vec::new();

        // Basado en anomalías
        for anomaly in &self.anomaly_detector.recent_anomalies {
            recommendations.push(anomaly.suggested_action.clone());
        }

        // Basado en performance
        if self.metrics.latency_distribution.p95_us > 50_000 {
            recommendations
                .push("Consider optimizing context retrieval for better latency".to_string());
        }

        // Basado en costos
        if self.metrics.cost_efficiency.roi_multiplier < 2.0 {
            recommendations
                .push("Review LLM fallback thresholds to improve cost efficiency".to_string());
        }

        // Basado en paths
        let llm_percentage = self.metrics.cost_efficiency.cost_percentage_llm;
        if llm_percentage > 30.0 {
            recommendations
                .push("High LLM usage detected - consider enhancing local processing".to_string());
        }

        recommendations
    }

    /// 📊 Calcular cambio promedio de latencia
    fn calculate_avg_latency_change(first: &RAGMetrics, last: &RAGMetrics) -> f64 {
        let first_avg = if first.total_processed > 0 {
            first.total_latency_us as f64 / first.total_processed as f64
        } else {
            0.0
        };

        let last_avg = if last.total_processed > 0 {
            last.total_latency_us as f64 / last.total_processed as f64
        } else {
            0.0
        };

        last_avg - first_avg
    }

    /// 🔄 Calcular drift en distribución de paths
    fn calculate_path_drift(first: &HashMap<String, u64>, last: &HashMap<String, u64>) -> f64 {
        let total_drift = first
            .iter()
            .map(|(path, first_count)| {
                let last_count = last.get(path).unwrap_or(&0);
                let first_total = first.values().sum::<u64>() as f64;
                let last_total = last.values().sum::<u64>() as f64;

                if first_total > 0.0 && last_total > 0.0 {
                    let first_pct = *first_count as f64 / first_total;
                    let last_pct = *last_count as f64 / last_total;
                    (last_pct - first_pct).abs()
                } else {
                    0.0
                }
            })
            .sum::<f64>();

        total_drift
    }

    /// 🎯 Calcular cambio en accuracy
    fn calculate_accuracy_change(first: &AccuracyMetrics, last: &AccuracyMetrics) -> f64 {
        (last.f1_score - first.f1_score) as f64
    }

    /// 📈 Determinar dirección de tendencia
    fn determine_trend_direction(first: &RAGMetrics, last: &RAGMetrics) -> TrendDirection {
        let latency_change = Self::calculate_avg_latency_change(first, last);
        let cost_change = last.total_cost_usd - first.total_cost_usd;
        let accuracy_change =
            Self::calculate_accuracy_change(&first.accuracy_metrics, &last.accuracy_metrics);

        if latency_change < 0.0 && cost_change < 0.0 && accuracy_change > 0.0 {
            TrendDirection::Improving
        } else if latency_change > 0.0 && cost_change > 0.0 && accuracy_change < 0.0 {
            TrendDirection::Degrading
        } else {
            TrendDirection::Stable
        }
    }

    /// 💰 Calcular costo por path
    fn calculate_cost_by_path(&self) -> HashMap<String, f64> {
        let mut cost_by_path = HashMap::new();

        // Estimar costos basados en distribución de paths
        let total_requests = self.metrics.total_processed as f64;
        if total_requests > 0.0 {
            for (path, count) in &self.metrics.path_distribution {
                let percentage = *count as f64 / total_requests;
                let cost = match path.as_str() {
                    "LocalOnly" => 0.0001,
                    "LocalWithContext" => 0.00015,
                    "LocalWithLLM" => 0.002,
                    "LLMOnly" => 0.0025,
                    _ => 0.0001,
                };
                cost_by_path.insert(path.clone(), cost * percentage);
            }
        }

        cost_by_path
    }

    /// 📅 Proyectar costos mensuales
    fn project_monthly_costs(&self) -> MonthlyProjection {
        let current_daily_cost = self.metrics.total_cost_usd;
        let current_daily_savings = self.metrics.total_savings_usd;

        MonthlyProjection {
            projected_cost: current_daily_cost * 30.0,
            projected_savings: current_daily_savings * 30.0,
            projected_net: (current_daily_cost - current_daily_savings) * 30.0,
            confidence: self.calculate_projection_confidence(),
        }
    }

    /// 🎯 Calcular confianza en proyección
    fn calculate_projection_confidence(&self) -> f64 {
        let data_points = self.history.len();
        let base_confidence = if data_points > 100 {
            0.9
        } else if data_points > 50 {
            0.7
        } else {
            0.5
        };

        // Reducir confianza si hay anomalías recientes
        let anomaly_penalty = self.anomaly_detector.recent_anomalies.len() as f64 * 0.1;

        (base_confidence - anomaly_penalty).clamp(0.0, 1.0)
    }

    /// 🔍 Determinar factores de salud
    fn determine_health_factors(&self) -> Vec<HealthFactor> {
        let mut factors = Vec::new();

        // Latencia
        let avg_latency = if self.metrics.total_processed > 0 {
            self.metrics.total_latency_us as f64 / self.metrics.total_processed as f64
        } else {
            0.0
        };
        factors.push(HealthFactor {
            name: "Average Latency".to_string(),
            value: format!("{}μs", avg_latency as u64),
            status: if avg_latency < 1000.0 {
                HealthStatus::Excellent
            } else if avg_latency < 10000.0 {
                HealthStatus::Good
            } else {
                HealthStatus::Fair
            },
        });

        // Cost efficiency
        factors.push(HealthFactor {
            name: "Cost Efficiency".to_string(),
            value: format!("ROI: {:.1}x", self.metrics.cost_efficiency.roi_multiplier),
            status: if self.metrics.cost_efficiency.roi_multiplier > 2.0 {
                HealthStatus::Excellent
            } else if self.metrics.cost_efficiency.roi_multiplier > 1.0 {
                HealthStatus::Good
            } else {
                HealthStatus::Fair
            },
        });

        // Path distribution
        let local_percentage = self.metrics.cost_efficiency.cost_percentage_local;
        factors.push(HealthFactor {
            name: "Local Processing".to_string(),
            value: format!("{:.1}%", local_percentage),
            status: if local_percentage > 80.0 {
                HealthStatus::Excellent
            } else if local_percentage > 60.0 {
                HealthStatus::Good
            } else {
                HealthStatus::Fair
            },
        });

        factors
    }
}

impl Default for AnomalyDetector {
    fn default() -> Self {
        Self::new()
    }
}

impl AnomalyDetector {
    /// 🔍 Crear nuevo detector de anomalías
    pub fn new() -> Self {
        Self {
            baseline_metrics: None,
            anomaly_thresholds: AnomalyThresholds::default(),
            recent_anomalies: VecDeque::with_capacity(100),
        }
    }

    /// 📊 Establecer baseline de métricas
    pub fn set_baseline(&mut self, metrics: RAGMetrics) {
        self.baseline_metrics = Some(metrics);
    }

    /// 🔍 Detectar anomalías
    pub fn detect(&mut self, current: &RAGMetrics) -> Option<Vec<AnomalyAlert>> {
        let baseline = match &self.baseline_metrics {
            Some(b) => b,
            None => return None, // Sin baseline, no se pueden detectar anomalías
        };

        let mut anomalies = Vec::new();

        // Detectar spike de latencia
        let current_avg_latency = if current.total_processed > 0 {
            current.total_latency_us as f64 / current.total_processed as f64
        } else {
            0.0
        };

        let baseline_avg_latency = if baseline.total_processed > 0 {
            baseline.total_latency_us as f64 / baseline.total_processed as f64
        } else {
            0.0
        };

        if baseline_avg_latency > 0.0
            && current_avg_latency
                > baseline_avg_latency * self.anomaly_thresholds.latency_spike_threshold
        {
            anomalies.push(AnomalyAlert {
                timestamp: Utc::now(),
                anomaly_type: AnomalyType::LatencySpike,
                severity: AnomalySeverity::High,
                description: format!(
                    "Latency spike detected: current {:.0}μs vs baseline {:.0}μs",
                    current_avg_latency, baseline_avg_latency
                ),
                metrics: current.clone(),
                suggested_action:
                    "Investigate context retrieval performance and LLM response times".to_string(),
            });
        }

        // Detectar spike de costo
        if baseline.total_cost_usd > 0.0
            && current.total_cost_usd
                > baseline.total_cost_usd * self.anomaly_thresholds.cost_spike_threshold
        {
            anomalies.push(AnomalyAlert {
                timestamp: Utc::now(),
                anomaly_type: AnomalyType::CostSpike,
                severity: AnomalySeverity::Medium,
                description: format!(
                    "Cost spike detected: current ${:.4} vs baseline ${:.4}",
                    current.total_cost_usd, baseline.total_cost_usd
                ),
                metrics: current.clone(),
                suggested_action: "Review LLM fallback thresholds and usage patterns".to_string(),
            });
        }

        // Detectar drift en distribución de paths
        let path_drift =
            Self::calculate_path_drift(&baseline.path_distribution, &current.path_distribution);
        if path_drift > self.anomaly_thresholds.path_drift_threshold {
            anomalies.push(AnomalyAlert {
                timestamp: Utc::now(),
                anomaly_type: AnomalyType::PathDistributionDrift,
                severity: AnomalySeverity::Low,
                description: format!(
                    "Path distribution drift detected: {:.1}%",
                    path_drift * 100.0
                ),
                metrics: current.clone(),
                suggested_action: "Review decision routing logic and threshold configurations"
                    .to_string(),
            });
        }

        Some(anomalies)
    }

    /// 🔄 Calcular drift en distribución de paths
    fn calculate_path_drift(first: &HashMap<String, u64>, last: &HashMap<String, u64>) -> f64 {
        let total_drift = first
            .iter()
            .map(|(path, first_count)| {
                let last_count = last.get(path).unwrap_or(&0);
                let first_total = first.values().sum::<u64>() as f64;
                let last_total = last.values().sum::<u64>() as f64;

                if first_total > 0.0 && last_total > 0.0 {
                    let first_pct = *first_count as f64 / first_total;
                    let last_pct = *last_count as f64 / last_total;
                    (last_pct - first_pct).abs()
                } else {
                    0.0
                }
            })
            .sum::<f64>();

        total_drift
    }
}

impl PerformanceTracker {
    /// 🏃 Crear nuevo tracker de rendimiento
    pub fn new(max_samples: usize) -> Self {
        Self {
            request_latencies: VecDeque::with_capacity(max_samples),
            max_samples,
            percentiles: PercentileMetrics {
                p50: 0.0,
                p90: 0.0,
                p95: 0.0,
                p99: 0.0,
                p999: 0.0,
            },
        }
    }

    /// 📊 Agregar muestra de latencia
    pub fn add_sample(&mut self, latency: f64) {
        self.request_latencies.push_back(latency);

        if self.request_latencies.len() > self.max_samples {
            self.request_latencies.pop_front();
        }

        self.percentiles = self.calculate_percentiles();
    }

    /// 📈 Calcular percentiles
    pub fn calculate_percentiles(&self) -> PercentileMetrics {
        if self.request_latencies.is_empty() {
            return self.percentiles.clone();
        }

        let mut sorted: Vec<f64> = self.request_latencies.iter().cloned().collect();
        sorted.sort_by(|a, b| a.partial_cmp(b).unwrap());

        let len = sorted.len();

        PercentileMetrics {
            p50: sorted[len * 50 / 100],
            p90: sorted[len * 90 / 100],
            p95: sorted[len * 95 / 100],
            p99: sorted[len * 99 / 100],
            p999: sorted[len * 999 / 1000],
        }
    }
}

/// 📈 Tendencias de métricas
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MetricsTrends {
    pub total_processed_change: i64,
    pub avg_latency_change: f64,
    pub cost_change: f64,
    pub savings_change: f64,
    pub path_distribution_change: f64,
    pub accuracy_change: f64,
    pub trend_direction: TrendDirection,
}

impl Default for MetricsTrends {
    fn default() -> Self {
        Self {
            total_processed_change: 0,
            avg_latency_change: 0.0,
            cost_change: 0.0,
            savings_change: 0.0,
            path_distribution_change: 0.0,
            accuracy_change: 0.0,
            trend_direction: TrendDirection::Stable,
        }
    }
}

/// 📊 Dirección de tendencia
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TrendDirection {
    Improving,
    Stable,
    Degrading,
}

/// 📋 Reporte de rendimiento
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceReport {
    pub current_metrics: RAGMetrics,
    pub percentiles: PercentileMetrics,
    pub anomalies: Vec<AnomalyAlert>,
    pub system_health: SystemHealth,
    pub recommendations: Vec<String>,
}

/// 🏥 Salud del sistema
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemHealth {
    pub score: f64,
    pub status: HealthStatus,
    pub factors: Vec<HealthFactor>,
}

/// 📊 Estado de salud
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum HealthStatus {
    Excellent,
    Good,
    Fair,
    Poor,
}

/// 🎯 Factor de salud
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthFactor {
    pub name: String,
    pub value: String,
    pub status: HealthStatus,
}

/// 💰 Reporte de costos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CostReport {
    pub total_cost_usd: f64,
    pub total_savings_usd: f64,
    pub net_cost_usd: f64,
    pub avg_cost_per_request: f64,
    pub avg_savings_per_request: f64,
    pub roi_multiplier: f64,
    pub cost_by_path: HashMap<String, f64>,
    pub projected_monthly_cost: MonthlyProjection,
}

/// 📅 Proyección mensual
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonthlyProjection {
    pub projected_cost: f64,
    pub projected_savings: f64,
    pub projected_net: f64,
    pub confidence: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_metrics_collector_creation() {
        let collector = MetricsCollector::new(100);
        assert_eq!(collector.max_history_size, 100);
    }

    #[test]
    fn test_anomaly_detector() {
        let mut detector = AnomalyDetector::new();

        let baseline = RAGMetrics {
            total_processed: 1000,
            total_latency_us: 100_000,
            total_cost_usd: 1.0,
            ..Default::default()
        };

        detector.set_baseline(baseline);

        let current = RAGMetrics {
            total_processed: 1000,
            total_latency_us: 300_000, // 3x spike
            total_cost_usd: 4.0,       // 4x spike
            ..Default::default()
        };

        let anomalies = detector.detect(&current);
        assert!(anomalies.is_some());
        assert!(anomalies.unwrap().len() > 0);
    }

    #[test]
    fn test_performance_tracker() {
        let mut tracker = PerformanceTracker::new(10);

        for i in 0..10 {
            tracker.add_sample(i as f64 * 100.0);
        }

        let percentiles = tracker.calculate_percentiles();
        assert!(percentiles.p50 > 0.0);
        assert!(percentiles.p95 > percentiles.p50);
    }
}
