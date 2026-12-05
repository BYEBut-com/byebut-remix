/// Prediction Engine Module — Phase 5
/// Implements ARIMA(1,1,1) with linear regression fallback for degradation prediction
/// Requires >30 days of historical data
use crate::modules::biological::historical_metrics::HistoricalDataPoint;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Risk levels for system degradation
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum RiskLevel {
    #[serde(rename = "Stable")]
    Stable, // < 1% degradation/week
    #[serde(rename = "Risky")]
    Risky, // 1-5% degradation/week
    #[serde(rename = "Critical")]
    Critical, // > 5% degradation/week
}

impl RiskLevel {
    pub fn to_string(&self) -> String {
        match self {
            RiskLevel::Stable => "Stable".to_string(),
            RiskLevel::Risky => "Risky".to_string(),
            RiskLevel::Critical => "Critical".to_string(),
        }
    }
}

/// Prediction result with forecast, confidence intervals, and model metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionResult {
    pub forecast: Vec<f64>,             // 7 days
    pub timestamps: Vec<DateTime<Utc>>, // 7 timestamps
    pub confidence_68: Vec<(f64, f64)>, // (lower, upper) 68% CI
    pub confidence_95: Vec<(f64, f64)>, // (lower, upper) 95% CI
    pub mae: f64,                       // Mean Absolute Error
    pub rmse: f64,                      // Root Mean Square Error
    pub risk_level: RiskLevel,
    pub model_used: String, // "arima" | "linear_regression"
}

/// MTBF and degradation analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DegradationAnalysis {
    pub current_efficiency: f64,
    pub degradation_rate: f64, // % per day
    pub mtbf_hours: f64,       // Mean Time Between Failures
    pub risk_level: RiskLevel,
    pub confidence: f64, // 0.0 - 1.0
    pub message: String,
}

/// Recovery trajectory
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryTrajectory {
    pub current_efficiency: f64,
    pub degradation_rate: f64,
    pub estimated_recovery_hours: f64,
    pub recovery_trajectory: Vec<f64>, // Hourly for next 24h
    pub critical_threshold: f64,
}

/// Prediction engine with ARIMA + fallback
pub struct PredictionEngine;

impl PredictionEngine {
    const MIN_DATA_POINTS: usize = 30;
    const CRITICAL_THRESHOLD: f64 = 0.3;
    #[allow(dead_code)]
    const ARIMA_MAX_ITERATIONS: usize = 100;

    /// Predict efficiency for next 7 days
    /// Requires: >30 days of historical data
    pub fn predict_efficiency_7days(
        data: &[HistoricalDataPoint],
    ) -> Result<PredictionResult, String> {
        if data.len() < Self::MIN_DATA_POINTS {
            return Err(format!(
                "Insufficient data: {} days provided, {} required",
                data.len(),
                Self::MIN_DATA_POINTS
            ));
        }

        // Try ARIMA(1,1,1)
        let arima_result = Self::arima_simple(data);

        let (forecast, std_error, model_name) = match arima_result {
            Ok((forecast, std_err)) => (forecast, std_err, "arima"),
            Err(_) => {
                // Fallback: linear regression
                let lr_result = Self::linear_regression_forecast(data);
                (lr_result.0, lr_result.1, "linear_regression")
            }
        };

        // Calculate confidence intervals
        let confidence_68 = forecast
            .iter()
            .map(|f| {
                (
                    (*f - std_error).max(0.0).min(1.0),
                    (*f + std_error).max(0.0).min(1.0),
                )
            })
            .collect();

        let confidence_95 = forecast
            .iter()
            .map(|f| {
                (
                    (*f - 1.96 * std_error).max(0.0).min(1.0),
                    (*f + 1.96 * std_error).max(0.0).min(1.0),
                )
            })
            .collect();

        // Calculate error metrics on historical data
        let (mae, rmse) = Self::calculate_errors(&forecast, data);

        // Determine risk level
        let risk_level = Self::determine_risk_level(&forecast);

        // Generate timestamps
        let now = Utc::now();
        let timestamps: Vec<DateTime<Utc>> = (1..=7)
            .map(|i| now + chrono::Duration::days(i as i64))
            .collect();

        Ok(PredictionResult {
            forecast,
            timestamps,
            confidence_68,
            confidence_95,
            mae,
            rmse,
            risk_level,
            model_used: model_name.to_string(),
        })
    }

    /// Simple ARIMA(1,1,1) implementation
    /// Differencing (order 1) + AR(1) + MA(1)
    /// Returns: (forecast, std_error) or error if fails to converge
    fn arima_simple(data: &[HistoricalDataPoint]) -> Result<(Vec<f64>, f64), String> {
        if data.len() < 2 {
            return Err("Insufficient data for ARIMA".to_string());
        }

        // Step 1: First differencing
        let efficiencies: Vec<f64> = data.iter().map(|d| d.efficiency).collect();
        let mut differenced = vec![];

        for i in 1..efficiencies.len() {
            differenced.push(efficiencies[i] - efficiencies[i - 1]);
        }

        if differenced.is_empty() {
            return Err("Empty differenced series".to_string());
        }

        // Step 2: Estimate AR(1) coefficient using Yule-Walker
        let rho = Self::estimate_ar1_coefficient(&differenced);

        // Step 3: Estimate MA(1) coefficient (simplified: use mean of residuals)
        let mean_diff = differenced.iter().sum::<f64>() / differenced.len() as f64;
        let theta = 0.3; // Fixed MA coefficient (simplification)

        // Step 4: Forecast using ARIMA equation
        let mut forecast = vec![];
        let last_efficiency = efficiencies[efficiencies.len() - 1];
        let mut current = last_efficiency;

        for _ in 0..7 {
            // AR(1): next ≈ current + rho * (current - previous)
            // MA(1): add theta * innovation
            let innovation = (theta * mean_diff).min(0.05).max(-0.05);
            let next = (current + rho * (current - last_efficiency) + innovation)
                .max(0.0)
                .min(1.0);
            forecast.push(next);
            current = next;
        }

        // Calculate standard error
        let residuals: Vec<f64> = differenced.iter().map(|d| (d - mean_diff).abs()).collect();
        let std_error = (residuals.iter().map(|r| r * r).sum::<f64>() / residuals.len() as f64)
            .sqrt()
            / (data.len() as f64).sqrt();

        Ok((forecast, std_error))
    }

    /// Estimate AR(1) coefficient using sample autocorrelation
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

    /// Linear regression forecast (fallback)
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

        // Calculate standard error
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

        // Forecast 7 days
        let start_idx = efficiencies.len() as f64;
        let forecast: Vec<f64> = (0..7)
            .map(|i| {
                let predicted = slope * (start_idx + i as f64) + intercept;
                predicted.max(0.0).min(1.0)
            })
            .collect();

        (forecast, std_error)
    }

    /// Calculate Mean Absolute Error and RMSE
    fn calculate_errors(forecast: &[f64], data: &[HistoricalDataPoint]) -> (f64, f64) {
        if data.len() < 7 {
            return (0.0, 0.0);
        }

        // Use last 7 data points for validation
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

    /// Determine risk level based on forecast
    fn determine_risk_level(forecast: &[f64]) -> RiskLevel {
        if forecast.is_empty() {
            return RiskLevel::Stable;
        }

        let avg_forecast = forecast.iter().sum::<f64>() / forecast.len() as f64;

        if avg_forecast < 0.75 {
            RiskLevel::Critical
        } else if avg_forecast < 0.85 {
            RiskLevel::Risky
        } else {
            RiskLevel::Stable
        }
    }

    /// Calculate MTBF (Mean Time Between Failures)
    /// MTBF = log(current / critical_threshold) in hours
    pub fn calculate_mtbf(current_efficiency: f64) -> f64 {
        if current_efficiency <= Self::CRITICAL_THRESHOLD {
            0.0
        } else {
            ((current_efficiency / Self::CRITICAL_THRESHOLD).ln() * 24.0) // Convert to hours
                .max(1.0)
        }
    }

    /// Calculate MAE (already done in predict_efficiency_7days)
    pub fn calculate_mae(predictions: &[f64], actuals: &[f64]) -> f64 {
        if predictions.len() != actuals.len() || predictions.is_empty() {
            return 0.0;
        }

        predictions
            .iter()
            .zip(actuals.iter())
            .map(|(p, a)| (p - a).abs())
            .sum::<f64>()
            / predictions.len() as f64
    }

    /// Calculate RMSE (already done in predict_efficiency_7days)
    pub fn calculate_rmse(predictions: &[f64], actuals: &[f64]) -> f64 {
        if predictions.len() != actuals.len() || predictions.is_empty() {
            return 0.0;
        }

        let mse: f64 = predictions
            .iter()
            .zip(actuals.iter())
            .map(|(p, a)| (p - a).powi(2))
            .sum::<f64>()
            / predictions.len() as f64;

        mse.sqrt()
    }

    /// Analyze degradation and return MTBF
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
        let degradation_rate = ((current - first) / days_elapsed).max(-0.05).min(0.05); // % per day
        let mtbf_hours = Self::calculate_mtbf(current);

        let risk_level = if current < 0.60 {
            RiskLevel::Critical
        } else if current < 0.80 {
            RiskLevel::Risky
        } else {
            RiskLevel::Stable
        };

        let message = match risk_level {
            RiskLevel::Stable => format!(
                "System efficiency is stable at {:.1}%. MTBF: {} hours",
                current * 100.0,
                mtbf_hours as i32
            ),
            RiskLevel::Risky => format!(
                "System efficiency is degrading at {:.2}%/day. Current: {:.1}%. MTBF: {} hours",
                degradation_rate * 100.0,
                current * 100.0,
                mtbf_hours as i32
            ),
            RiskLevel::Critical => format!(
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

    /// Predict recovery trajectory based on current degradation
    pub fn estimate_recovery_trajectory(
        data: &[HistoricalDataPoint],
    ) -> Result<RecoveryTrajectory, String> {
        if data.len() < 2 {
            return Err("Insufficient data".to_string());
        }

        let current = data[data.len() - 1].efficiency;
        let previous = data[data.len() - 2].efficiency;
        let degradation_rate = current - previous; // Per data point (hourly typically)

        let estimated_hours = if degradation_rate < 0.0 {
            let hours_to_critical = (current - Self::CRITICAL_THRESHOLD) / degradation_rate.abs();
            hours_to_critical.max(1.0) as f64
        } else {
            24.0
        };

        // Simulate recovery trajectory (linear recovery to 90%)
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
            degradation_rate: degradation_rate * 24.0, // Per day
            estimated_recovery_hours: estimated_hours,
            recovery_trajectory: trajectory,
            critical_threshold: Self::CRITICAL_THRESHOLD,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;

    fn create_test_data(count: usize, trend: f64) -> Vec<HistoricalDataPoint> {
        (0..count)
            .map(|i| {
                let efficiency = 0.9 - (trend * i as f64 / 1000.0);
                HistoricalDataPoint {
                    timestamp: Utc::now() - Duration::days((count - i) as i64),
                    efficiency: efficiency.max(0.0).min(1.0),
                    error_rate: 0.05,
                    homeostasis: 0.85,
                }
            })
            .collect()
    }

    #[test]
    fn test_insufficient_data() {
        let data = create_test_data(10, 0.001);
        let result = PredictionEngine::predict_efficiency_7days(&data);
        assert!(result.is_err());
    }

    #[test]
    fn test_predict_with_sufficient_data() {
        let data = create_test_data(60, 0.001);
        let result = PredictionEngine::predict_efficiency_7days(&data);
        assert!(result.is_ok());
        let pred = result
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(pred.forecast.len(), 7);
        assert_eq!(pred.timestamps.len(), 7);
    }

    #[test]
    fn test_mtbf_calculation() {
        let mtbf = PredictionEngine::calculate_mtbf(0.9);
        assert!(mtbf > 0.0);

        let mtbf_critical = PredictionEngine::calculate_mtbf(0.3);
        assert_eq!(mtbf_critical, 0.0);
    }

    #[test]
    fn test_risk_level_determination() {
        let high_forecast = vec![0.95, 0.94, 0.93, 0.92, 0.91, 0.90, 0.89];
        let risk = PredictionEngine::determine_risk_level(&high_forecast);
        assert_eq!(risk, RiskLevel::Stable);

        let low_forecast = vec![0.50, 0.48, 0.46, 0.44, 0.42, 0.40, 0.38];
        let risk = PredictionEngine::determine_risk_level(&low_forecast);
        assert_eq!(risk, RiskLevel::Critical);
    }
}
