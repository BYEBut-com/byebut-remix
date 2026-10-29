/// Historical Metrics Module
/// Provides 90-day historical tracking, trending analysis, anomaly detection, and CSV export
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};

/// A single data point from historical metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoricalDataPoint {
    pub timestamp: DateTime<Utc>,
    pub efficiency: f64,
    pub error_rate: f64,
    pub homeostasis: f64,
}

/// An anomaly detected via z-score analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Anomaly {
    pub timestamp: DateTime<Utc>,
    pub metric: String,
    pub value: f64,
    pub z_score: f64,
    pub severity: String, // "low" | "medium" | "high"
}

/// Trending metrics with linear regression and forecast
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrendingMetrics {
    pub slope: f64,
    pub r_squared: f64,
    pub forecast_7days: Vec<f64>,
    pub anomalies: Vec<Anomaly>,
    pub trend_direction: String, // "improving" | "stable" | "degrading"
}

/// Historical metrics analyzer
pub struct HistoricalMetricsAnalyzer;

impl HistoricalMetricsAnalyzer {
    /// Calculate linear regression on historical data
    /// Returns: (slope, intercept, r_squared)
    pub fn linear_regression(
        data: &[HistoricalDataPoint],
        metric: fn(&HistoricalDataPoint) -> f64,
    ) -> (f64, f64, f64) {
        if data.len() < 2 {
            return (0.0, 0.0, 0.0);
        }

        let n = data.len() as f64;
        let indices: Vec<f64> = (0..data.len()).map(|i| i as f64).collect();
        let values: Vec<f64> = data.iter().map(metric).collect();

        let sum_x: f64 = indices.iter().sum();
        let sum_y: f64 = values.iter().sum();
        let sum_xx: f64 = indices.iter().map(|x| x * x).sum();
        let sum_xy: f64 = indices.iter().zip(values.iter()).map(|(x, y)| x * y).sum();

        let slope = (n * sum_xy - sum_x * sum_y) / (n * sum_xx - sum_x * sum_x);
        let intercept = (sum_y - slope * sum_x) / n;

        // Calculate R²
        let mean_y = sum_y / n;
        let ss_tot: f64 = values.iter().map(|y| (y - mean_y).powi(2)).sum();
        let ss_res: f64 = indices
            .iter()
            .zip(values.iter())
            .map(|(x, y)| {
                let predicted = slope * x + intercept;
                (y - predicted).powi(2)
            })
            .sum();

        let r_squared = if ss_tot > 0.0 {
            1.0 - (ss_res / ss_tot)
        } else {
            0.0
        };

        (slope, intercept, r_squared)
    }

    /// Detect anomalies using z-score method (threshold = 3.0)
    pub fn detect_anomalies(data: &[HistoricalDataPoint]) -> Vec<Anomaly> {
        if data.len() < 5 {
            return vec![];
        }

        let mut anomalies = vec![];
        let threshold = 3.0;

        // Analyze efficiency
        let efficiencies: Vec<f64> = data.iter().map(|d| d.efficiency).collect();
        let mean_eff = efficiencies.iter().sum::<f64>() / efficiencies.len() as f64;
        let var_eff: f64 = efficiencies
            .iter()
            .map(|e| (e - mean_eff).powi(2))
            .sum::<f64>()
            / efficiencies.len() as f64;
        let std_eff = var_eff.sqrt();

        for (_i, point) in data.iter().enumerate() {
            let z_score = if std_eff > 0.0 {
                (point.efficiency - mean_eff) / std_eff
            } else {
                0.0
            };

            if z_score.abs() > threshold {
                let severity = if z_score.abs() > 4.0 {
                    "high".to_string()
                } else if z_score.abs() > 3.5 {
                    "medium".to_string()
                } else {
                    "low".to_string()
                };

                anomalies.push(Anomaly {
                    timestamp: point.timestamp,
                    metric: "efficiency".to_string(),
                    value: point.efficiency,
                    z_score: z_score.abs(),
                    severity,
                });
            }
        }

        // Analyze error_rate
        let error_rates: Vec<f64> = data.iter().map(|d| d.error_rate).collect();
        let mean_err = error_rates.iter().sum::<f64>() / error_rates.len() as f64;
        let var_err: f64 = error_rates
            .iter()
            .map(|e| (e - mean_err).powi(2))
            .sum::<f64>()
            / error_rates.len() as f64;
        let std_err = var_err.sqrt();

        for (_i, point) in data.iter().enumerate() {
            let z_score = if std_err > 0.0 {
                (point.error_rate - mean_err) / std_err
            } else {
                0.0
            };

            if z_score.abs() > threshold {
                let severity = if z_score.abs() > 4.0 {
                    "high".to_string()
                } else if z_score.abs() > 3.5 {
                    "medium".to_string()
                } else {
                    "low".to_string()
                };

                anomalies.push(Anomaly {
                    timestamp: point.timestamp,
                    metric: "error_rate".to_string(),
                    value: point.error_rate,
                    z_score: z_score.abs(),
                    severity,
                });
            }
        }

        anomalies.sort_by(|a, b| {
            b.z_score
                .partial_cmp(&a.z_score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        anomalies
    }

    /// Forecast 7 days using linear regression
    pub fn forecast_7_days(data: &[HistoricalDataPoint]) -> Vec<f64> {
        if data.len() < 2 {
            return vec![];
        }

        let (slope, intercept, _) = Self::linear_regression(data, |d| d.efficiency);

        let start_idx = data.len() as f64;
        (0..7)
            .map(|i| {
                let predicted = slope * (start_idx + i as f64) + intercept;
                predicted.max(0.0).min(1.0) // Clamp to [0, 1]
            })
            .collect()
    }

    /// Analyze trending metrics
    pub fn analyze_trending(data: &[HistoricalDataPoint]) -> TrendingMetrics {
        let (slope, _, r_squared) = Self::linear_regression(data, |d| d.efficiency);
        let forecast_7days = Self::forecast_7_days(data);
        let anomalies = Self::detect_anomalies(data);

        // Determine trend direction
        let trend_direction = if slope > 0.001 {
            "improving".to_string()
        } else if slope < -0.001 {
            "degrading".to_string()
        } else {
            "stable".to_string()
        };

        TrendingMetrics {
            slope,
            r_squared,
            forecast_7days,
            anomalies,
            trend_direction,
        }
    }

    /// Generate CSV string from historical data
    pub fn export_to_csv(data: &[HistoricalDataPoint]) -> String {
        let mut csv = String::from("timestamp,efficiency,error_rate,homeostasis\n");

        for point in data {
            csv.push_str(&format!(
                "{},{},{},{}\n",
                point.timestamp.to_rfc3339(),
                point.efficiency,
                point.error_rate,
                point.homeostasis
            ));
        }

        csv
    }

    /// Generate JSON string from historical data
    pub fn export_to_json(data: &[HistoricalDataPoint]) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(data)
    }

    /// Aggregate data by time interval (hour, day, etc.)
    /// Returns: aggregated data points at specified interval
    pub fn aggregate_by_interval(
        data: &[HistoricalDataPoint],
        interval_hours: i64,
    ) -> Vec<HistoricalDataPoint> {
        if data.is_empty() {
            return vec![];
        }

        let mut buckets: std::collections::BTreeMap<DateTime<Utc>, Vec<HistoricalDataPoint>> =
            std::collections::BTreeMap::new();

        // Group by interval
        for point in data {
            let _interval = Duration::hours(interval_hours);
            let bucket_time = point.timestamp
                - Duration::seconds(point.timestamp.timestamp() % (interval_hours * 3600));
            buckets
                .entry(bucket_time)
                .or_insert_with(Vec::new)
                .push(point.clone());
        }

        // Average each bucket
        buckets
            .into_iter()
            .map(|(time, points)| {
                let n = points.len() as f64;
                let efficiency = points.iter().map(|p| p.efficiency).sum::<f64>() / n;
                let error_rate = points.iter().map(|p| p.error_rate).sum::<f64>() / n;
                let homeostasis = points.iter().map(|p| p.homeostasis).sum::<f64>() / n;

                HistoricalDataPoint {
                    timestamp: time,
                    efficiency,
                    error_rate,
                    homeostasis,
                }
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_linear_regression() {
        let data = vec![
            HistoricalDataPoint {
                timestamp: Utc::now(),
                efficiency: 0.5,
                error_rate: 0.1,
                homeostasis: 0.8,
            },
            HistoricalDataPoint {
                timestamp: Utc::now() + Duration::hours(1),
                efficiency: 0.6,
                error_rate: 0.09,
                homeostasis: 0.82,
            },
            HistoricalDataPoint {
                timestamp: Utc::now() + Duration::hours(2),
                efficiency: 0.7,
                error_rate: 0.08,
                homeostasis: 0.84,
            },
        ];

        let (slope, _, r_squared) =
            HistoricalMetricsAnalyzer::linear_regression(&data, |d| d.efficiency);

        assert!(slope > 0.0, "Slope should be positive for increasing data");
        assert!(r_squared > 0.9, "R² should be high for linear data");
    }

    #[test]
    fn test_forecast_7_days() {
        let data = vec![
            HistoricalDataPoint {
                timestamp: Utc::now(),
                efficiency: 0.8,
                error_rate: 0.05,
                homeostasis: 0.9,
            },
            HistoricalDataPoint {
                timestamp: Utc::now() + Duration::hours(1),
                efficiency: 0.81,
                error_rate: 0.04,
                homeostasis: 0.91,
            },
        ];

        let forecast = HistoricalMetricsAnalyzer::forecast_7_days(&data);
        assert_eq!(forecast.len(), 7, "Should forecast 7 days");
        for value in &forecast {
            assert!(
                *value >= 0.0 && *value <= 1.0,
                "Forecast values should be clamped [0, 1]"
            );
        }
    }

    #[test]
    fn test_csv_export() {
        let data = vec![HistoricalDataPoint {
            timestamp: Utc::now(),
            efficiency: 0.9,
            error_rate: 0.05,
            homeostasis: 0.95,
        }];

        let csv = HistoricalMetricsAnalyzer::export_to_csv(&data);
        assert!(csv.contains("timestamp,efficiency,error_rate,homeostasis"));
        assert!(csv.contains("0.9"));
        assert!(csv.contains("0.05"));
    }
}
