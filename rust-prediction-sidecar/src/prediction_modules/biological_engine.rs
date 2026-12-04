//! Biological Prediction Engine — migrado desde
//! `rust-sidecar/src/modules/unified_prediction_engine.rs` (líneas ~2283-2665).
//!
//! ARIMA simple + fallback a regresión lineal para predecir eficiencia
//! biológica a 7 días, análisis de degradación (MTBF) y trayectoria de
//! recuperación. Sin dependencias externas — determinístico.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::prediction_modules::validation::{
    ConfidenceInterval, DataSource, ErrorMargin, Methodology, PredictionDomain,
    PredictionValidator, ValidationResult,
};

/// Risk levels for system degradation (Biological)
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum BiologicalRiskLevel {
    #[serde(rename = "Stable")]
    Stable,
    #[serde(rename = "Risky")]
    Risky,
    #[serde(rename = "Critical")]
    Critical,
}

impl BiologicalRiskLevel {
    pub fn to_string(&self) -> String {
        match self {
            BiologicalRiskLevel::Stable => "Stable".to_string(),
            BiologicalRiskLevel::Risky => "Risky".to_string(),
            BiologicalRiskLevel::Critical => "Critical".to_string(),
        }
    }
}

/// Historical data point for biological predictions
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoricalDataPoint {
    pub timestamp: DateTime<Utc>,
    pub efficiency: f64,
    pub error_rate: f64,
    pub homeostasis: f64,
}

/// Prediction result with forecast, confidence intervals, and model metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BiologicalPredictionResult {
    pub forecast: Vec<f64>,
    pub timestamps: Vec<DateTime<Utc>>,
    pub confidence_68: Vec<(f64, f64)>,
    pub confidence_95: Vec<(f64, f64)>,
    pub mae: f64,
    pub rmse: f64,
    pub risk_level: BiologicalRiskLevel,
    pub model_used: String,
    pub validation_result: ValidationResult,
}

/// MTBF and degradation analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DegradationAnalysis {
    pub current_efficiency: f64,
    pub degradation_rate: f64,
    pub mtbf_hours: f64,
    pub risk_level: BiologicalRiskLevel,
    pub confidence: f64,
    pub message: String,
}

/// Recovery trajectory
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryTrajectory {
    pub current_efficiency: f64,
    pub degradation_rate: f64,
    pub estimated_recovery_hours: f64,
    pub recovery_trajectory: Vec<f64>,
    pub critical_threshold: f64,
}

/// Biological Prediction Engine with ARIMA + fallback
pub struct BiologicalPredictionEngine;

impl BiologicalPredictionEngine {
    const MIN_DATA_POINTS: usize = 30;
    const CRITICAL_THRESHOLD: f64 = 0.3;

    pub fn predict_efficiency_7days(
        data: &[HistoricalDataPoint],
    ) -> Result<BiologicalPredictionResult, String> {
        if data.len() < Self::MIN_DATA_POINTS {
            return Err(format!(
                "Insufficient data: {} days provided, {} required",
                data.len(),
                Self::MIN_DATA_POINTS
            ));
        }

        let arima_result = Self::arima_simple(data);
        let (forecast, std_error, model_name) = match arima_result {
            Ok((forecast, std_err)) => (forecast, std_err, "arima"),
            Err(_) => {
                let lr_result = Self::linear_regression_forecast(data);
                (lr_result.0, lr_result.1, "linear_regression")
            }
        };

        let confidence_68 = forecast
            .iter()
            .map(|f| {
                (
                    (*f - std_error).max(0.0).min(1.0),
                    (*f + std_error).max(0.0).min(1.0),
                )
            })
            .collect();

        let confidence_95: Vec<(f64, f64)> = forecast
            .iter()
            .map(|f| {
                (
                    (*f - 1.96 * std_error).max(0.0).min(1.0),
                    (*f + 1.96 * std_error).max(0.0).min(1.0),
                )
            })
            .collect();

        let (mae, rmse) = Self::calculate_errors(&forecast, data);
        let risk_level = Self::determine_risk_level(&forecast);

        let now = Utc::now();
        let timestamps: Vec<DateTime<Utc>> = (1..=7)
            .map(|i| now + chrono::Duration::days(i as i64))
            .collect();

        // Validation layer (política NO ESPECULACIÓN): el forecast declara
        // sus fuentes, metodología, intervalo de confianza y margen de error
        // reales antes de exponerse.
        let validator = PredictionValidator::for_domain(PredictionDomain::Biological);
        let data_sources = vec![DataSource {
            name: "Historical efficiency observations".to_string(),
            url: "internal:biological_engine::predict_efficiency_7days".to_string(),
            retrieval_date: Utc::now(),
            data_points: vec![
                format!("sample_size: {}", data.len()),
                format!("min_data_points: {}", Self::MIN_DATA_POINTS),
                format!("model_used: {}", model_name),
            ],
            is_validated: data.len() >= Self::MIN_DATA_POINTS,
        }];
        let mut input_parameters = std::collections::HashMap::new();
        input_parameters.insert("sample_size".to_string(), serde_json::json!(data.len()));
        input_parameters.insert("forecast_horizon_days".to_string(), serde_json::json!(7));
        input_parameters.insert("model_used".to_string(), serde_json::json!(model_name));
        let methodology = Methodology {
            formula: format!("{}_forecast + error_metrics", model_name),
            formula_reference: "arima_simple / linear_regression_forecast".to_string(),
            input_parameters,
            is_proven: model_name == "arima",
        };
        let (ci_lower, ci_upper) = confidence_95
            .first()
            .map(|(l, u)| (*l, *u))
            .unwrap_or((0.0, 1.0));
        let confidence_interval = ConfidenceInterval {
            value: 0.95,
            interval: (ci_lower, ci_upper),
            sample_size: data.len() as u64,
            method: "normal_approx_1.96_sigma".to_string(),
        };
        let error_margin = ErrorMargin {
            absolute: rmse,
            relative: if mae > 0.0 { rmse / mae } else { 0.0 },
            unit: "efficiency_ratio".to_string(),
        };
        let validation_result = validator.validate_prediction(
            data_sources,
            methodology,
            confidence_interval,
            error_margin,
            vec![
                "Forecast assumes stationarity of efficiency series".to_string(),
                "Recovery dynamics not modeled in 7-day horizon".to_string(),
            ],
        );

        Ok(BiologicalPredictionResult {
            forecast,
            timestamps,
            confidence_68,
            confidence_95,
            mae,
            rmse,
            risk_level,
            model_used: model_name.to_string(),
            validation_result,
        })
    }

    fn arima_simple(data: &[HistoricalDataPoint]) -> Result<(Vec<f64>, f64), String> {
        if data.len() < 2 {
            return Err("Insufficient data for ARIMA".to_string());
        }

        let efficiencies: Vec<f64> = data.iter().map(|d| d.efficiency).collect();
        let mut differenced = vec![];

        for i in 1..efficiencies.len() {
            differenced.push(efficiencies[i] - efficiencies[i - 1]);
        }

        if differenced.is_empty() {
            return Err("Empty differenced series".to_string());
        }

        let rho = Self::estimate_ar1_coefficient(&differenced);
        let mean_diff = differenced.iter().sum::<f64>() / differenced.len() as f64;
        let theta = 0.3;

        let mut forecast = vec![];
        let last_efficiency = efficiencies[efficiencies.len() - 1];
        let mut current = last_efficiency;

        for _ in 0..7 {
            let innovation = (theta * mean_diff).min(0.05).max(-0.05);
            let next = (current + rho * (current - last_efficiency) + innovation)
                .max(0.0)
                .min(1.0);
            forecast.push(next);
            current = next;
        }

        let residuals: Vec<f64> = differenced.iter().map(|d| (d - mean_diff).abs()).collect();
        let std_error = (residuals.iter().map(|r| r * r).sum::<f64>() / residuals.len() as f64)
            .sqrt()
            / (data.len() as f64).sqrt();

        Ok((forecast, std_error))
    }

    fn estimate_ar1_coefficient(data: &[f64]) -> f64 {
        if data.len() < 2 {
            return 0.0;
        }

        let mean = data.iter().sum::<f64>() / data.len() as f64;
        let mut c0 = 0.0;
        let mut c1 = 0.0;

        for i in 0..data.len() {
            c0 += (data[i] - mean).powi(2);
        }

        for i in 1..data.len() {
            c1 += (data[i] - mean) * (data[i - 1] - mean);
        }

        if c0 > 0.0 {
            c1 / c0
        } else {
            0.0
        }
    }

    fn linear_regression_forecast(data: &[HistoricalDataPoint]) -> (Vec<f64>, f64) {
        let efficiencies: Vec<f64> = data.iter().map(|d| d.efficiency).collect();
        let n = efficiencies.len() as f64;
        let indices: Vec<f64> = (0..efficiencies.len()).map(|i| i as f64).collect();

        let sum_x: f64 = indices.iter().sum();
        let sum_y: f64 = efficiencies.iter().sum();
        let sum_xx: f64 = indices.iter().map(|x| x * x).sum();
        let sum_xy: f64 = indices
            .iter()
            .zip(efficiencies.iter())
            .map(|(x, y)| x * y)
            .sum();

        let slope = if n * sum_xx - sum_x * sum_x != 0.0 {
            (n * sum_xy - sum_x * sum_y) / (n * sum_xx - sum_x * sum_x)
        } else {
            0.0
        };

        let intercept = (sum_y - slope * sum_x) / n;

        let _mean_y = sum_y / n;
        let ss_res: f64 = indices
            .iter()
            .zip(efficiencies.iter())
            .map(|(x, y)| {
                let predicted = slope * x + intercept;
                (y - predicted).powi(2)
            })
            .sum();

        let std_error = (ss_res / ((n - 2.0).max(1.0))).sqrt();

        let start_idx = efficiencies.len() as f64;
        let forecast: Vec<f64> = (0..7)
            .map(|i| {
                let predicted = slope * (start_idx + i as f64) + intercept;
                predicted.max(0.0).min(1.0)
            })
            .collect();

        (forecast, std_error)
    }

    fn calculate_errors(forecast: &[f64], data: &[HistoricalDataPoint]) -> (f64, f64) {
        if data.len() < 7 {
            return (0.0, 0.0);
        }

        let validation_start = data.len() - 7;
        let mut mae_sum = 0.0;
        let mut rmse_sum = 0.0;

        for i in 0..7 {
            let actual = data[validation_start + i].efficiency;
            let predicted = forecast[i];
            mae_sum += (actual - predicted).abs();
            rmse_sum += (actual - predicted).powi(2);
        }

        let mae = mae_sum / 7.0;
        let rmse = (rmse_sum / 7.0).sqrt();

        (mae, rmse)
    }

    fn determine_risk_level(forecast: &[f64]) -> BiologicalRiskLevel {
        if forecast.is_empty() {
            return BiologicalRiskLevel::Stable;
        }

        let avg_forecast = forecast.iter().sum::<f64>() / forecast.len() as f64;

        if avg_forecast < 0.75 {
            BiologicalRiskLevel::Critical
        } else if avg_forecast < 0.85 {
            BiologicalRiskLevel::Risky
        } else {
            BiologicalRiskLevel::Stable
        }
    }

    pub fn calculate_mtbf(current_efficiency: f64) -> f64 {
        if current_efficiency <= Self::CRITICAL_THRESHOLD {
            0.0
        } else {
            ((current_efficiency / Self::CRITICAL_THRESHOLD).ln() * 24.0).max(1.0)
        }
    }

    pub fn analyze_degradation(
        data: &[HistoricalDataPoint],
    ) -> Result<DegradationAnalysis, String> {
        if data.len() < Self::MIN_DATA_POINTS {
            return Err(format!(
                "Insufficient data: {} days provided, {} required",
                data.len(),
                Self::MIN_DATA_POINTS
            ));
        }

        let current = data[data.len() - 1].efficiency;
        let first = data[0].efficiency;
        let days_elapsed = data.len() as f64;
        let degradation_rate = ((current - first) / days_elapsed).max(-0.05).min(0.05);
        let mtbf_hours = Self::calculate_mtbf(current);

        let risk_level = if current < 0.60 {
            BiologicalRiskLevel::Critical
        } else if current < 0.80 {
            BiologicalRiskLevel::Risky
        } else {
            BiologicalRiskLevel::Stable
        };

        let message = match risk_level {
            BiologicalRiskLevel::Stable => format!(
                "System efficiency is stable at {:.1}%. MTBF: {} hours",
                current * 100.0,
                mtbf_hours as i32
            ),
            BiologicalRiskLevel::Risky => format!(
                "System efficiency is degrading at {:.2}%/day. Current: {:.1}%. MTBF: {} hours",
                degradation_rate * 100.0,
                current * 100.0,
                mtbf_hours as i32
            ),
            BiologicalRiskLevel::Critical => format!(
                "CRITICAL: System efficiency at {:.1}%. MTBF: {} hours. Immediate action required",
                current * 100.0,
                mtbf_hours as i32
            ),
        };

        Ok(DegradationAnalysis {
            current_efficiency: current,
            degradation_rate,
            mtbf_hours,
            risk_level,
            confidence: 0.85,
            message,
        })
    }

    pub fn estimate_recovery_trajectory(
        data: &[HistoricalDataPoint],
    ) -> Result<RecoveryTrajectory, String> {
        if data.len() < 2 {
            return Err("Insufficient data".to_string());
        }

        let current = data[data.len() - 1].efficiency;
        let previous = data[data.len() - 2].efficiency;
        let degradation_rate = current - previous;

        let estimated_hours = if degradation_rate < 0.0 {
            let hours_to_critical = (current - Self::CRITICAL_THRESHOLD) / degradation_rate.abs();
            hours_to_critical.max(1.0)
        } else {
            24.0
        };

        let mut trajectory = vec![];
        let target = 0.9;
        let hours = 24;
        let recovery_per_hour = (target - current).max(0.0) / hours as f64;

        for hour in 0..hours {
            let projected = (current + recovery_per_hour * hour as f64).min(target);
            trajectory.push(projected);
        }

        Ok(RecoveryTrajectory {
            current_efficiency: current,
            degradation_rate: degradation_rate * 24.0,
            estimated_recovery_hours: estimated_hours,
            recovery_trajectory: trajectory,
            critical_threshold: Self::CRITICAL_THRESHOLD,
        })
    }
}
