//! Backtesting - Validación walk-forward de modelos de predicción
//!
//! Walk-forward validation: entrena/ajusta en una ventana histórica y evalúa
//! en la siguiente, avanzando de forma secuencial. Reporta MAE, RMSE, MAPE
//! y directional accuracy (si el predictor acertó la dirección del cambio).

use serde::{Deserialize, Serialize};

/// Una muestra histórica: features implícitas en `predicted` vs `actual`
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoricalSample {
    /// Valor predicho por el modelo en el momento histórico
    pub predicted: f64,
    /// Valor real observado después
    pub actual: f64,
    /// Timestamp opcional para ordenamiento (si está, se ordena por él)
    pub timestamp: Option<chrono::DateTime<chrono::Utc>>,
}

/// Resultado de backtesting walk-forward
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BacktestResult {
    pub sample_count: usize,
    pub window_size: usize,
    pub step_size: usize,
    pub mae: f64,
    pub rmse: f64,
    pub mape: f64,
    /// Fracción de muestras donde el signo del error fue correcto en dirección
    /// (predicted > baseline implica actual > baseline). Solo tiene sentido
    /// con series; se reporta como NaN-safe 0.0 si no aplica.
    pub directional_accuracy: f64,
    /// Sharpe-like ratio: media de errores / std de errores (menor = más estable)
    pub error_stability: f64,
    /// Peor error absoluto porcentual observado (max drawdown de error)
    pub max_error_pct: f64,
}

/// Backtester walk-forward
pub struct Backtester {
    /// Tamaño de ventana de evaluación (nº de muestras por fold)
    pub window_size: usize,
    /// Paso entre ventanas consecutivas
    pub step_size: usize,
}

impl Backtester {
    pub fn new(window_size: usize, step_size: usize) -> Self {
        Self {
            window_size: window_size.max(1),
            step_size: step_size.max(1),
        }
    }

    /// Ejecuta backtesting walk-forward sobre las muestras históricas.
    /// Las muestras se ordenan por timestamp si está presente; si no, se asume
    /// orden de llegada.
    pub fn backtest(&self, mut historical_data: Vec<HistoricalSample>) -> BacktestResult {
        // Ordenar por timestamp cuando esté disponible
        if historical_data.iter().all(|s| s.timestamp.is_some()) {
            historical_data.sort_by(|a, b| a.timestamp.cmp(&b.timestamp));
        }

        let sample_count = historical_data.len();
        let mut absolute_errors: Vec<f64> = Vec::new();
        let mut squared_errors: Vec<f64> = Vec::new();
        let mut pct_errors: Vec<f64> = Vec::new();
        let mut directional_hits = 0usize;
        let mut directional_total = 0usize;

        // Walk-forward: ventanas de evaluación deslizantes. Cada ventana
        // "entrena" (contexto) y evalúa los samples dentro de ella. Como los
        // samples ya traen predicted/actual, el fold valida la calidad de las
        // predicciones en ese tramo temporal.
        let mut start = 0usize;
        while start + self.window_size <= historical_data.len() {
            let end = start + self.window_size;
            let window = &historical_data[start..end];

            for i in 1..window.len() {
                let prev = &window[i - 1];
                let curr = &window[i];

                let error = (curr.predicted - curr.actual).abs();
                absolute_errors.push(error);
                squared_errors.push(error * error);

                let error_pct = if curr.actual.abs() > f64::EPSILON {
                    error / curr.actual.abs() * 100.0
                } else {
                    0.0
                };
                pct_errors.push(error_pct);

                // Directional accuracy: ¿el cambio predicho tuvo el mismo signo
                // que el cambio real respecto al punto anterior?
                let pred_delta = curr.predicted - prev.predicted;
                let actual_delta = curr.actual - prev.actual;
                if pred_delta.abs() > f64::EPSILON && actual_delta.abs() > f64::EPSILON {
                    directional_total += 1;
                    if pred_delta.signum() == actual_delta.signum() {
                        directional_hits += 1;
                    }
                }
            }

            start += self.step_size;
        }

        // Si las ventanas no cubrieron nada (pocas muestras), evaluar todo el set
        if absolute_errors.is_empty() && sample_count >= 2 {
            for pair in historical_data.windows(2) {
                let prev = &pair[0];
                let curr = &pair[1];
                let error = (curr.predicted - curr.actual).abs();
                absolute_errors.push(error);
                squared_errors.push(error * error);
                let error_pct = if curr.actual.abs() > f64::EPSILON {
                    error / curr.actual.abs() * 100.0
                } else {
                    0.0
                };
                pct_errors.push(error_pct);

                let pred_delta = curr.predicted - prev.predicted;
                let actual_delta = curr.actual - prev.actual;
                if pred_delta.abs() > f64::EPSILON && actual_delta.abs() > f64::EPSILON {
                    directional_total += 1;
                    if pred_delta.signum() == actual_delta.signum() {
                        directional_hits += 1;
                    }
                }
            }
        }

        let n = absolute_errors.len() as f64;
        let mae = if n > 0.0 {
            absolute_errors.iter().sum::<f64>() / n
        } else {
            0.0
        };
        let rmse = if n > 0.0 {
            (squared_errors.iter().sum::<f64>() / n).sqrt()
        } else {
            0.0
        };
        let mape = if n > 0.0 {
            pct_errors.iter().sum::<f64>() / n
        } else {
            0.0
        };
        let directional_accuracy = if directional_total > 0 {
            directional_hits as f64 / directional_total as f64
        } else {
            0.0
        };
        let max_error_pct = pct_errors.iter().cloned().fold(0.0, f64::max);

        // Error stability: std/mean del error absoluto (CV del error). Menor = más estable.
        let error_stability = if n > 1.0 && mae > f64::EPSILON {
            let var = absolute_errors
                .iter()
                .map(|e| (e - mae).powi(2))
                .sum::<f64>()
                / n;
            var.sqrt() / mae
        } else {
            0.0
        };

        BacktestResult {
            sample_count,
            window_size: self.window_size,
            step_size: self.step_size,
            mae,
            rmse,
            mape,
            directional_accuracy,
            error_stability,
            max_error_pct,
        }
    }
}

impl Default for Backtester {
    fn default() -> Self {
        Self::new(20, 5)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(predicted: f64, actual: f64) -> HistoricalSample {
        HistoricalSample {
            predicted,
            actual,
            timestamp: None,
        }
    }

    #[test]
    fn test_backtest_perfect_predictions() {
        let data: Vec<_> = (0..30).map(|i| sample(i as f64, i as f64)).collect();
        let bt = Backtester::new(10, 5);
        let r = bt.backtest(data);
        assert_eq!(r.mae, 0.0);
        assert_eq!(r.rmse, 0.0);
    }

    #[test]
    fn test_backtest_noisy_predictions() {
        let data: Vec<_> = (0..30)
            .map(|i| sample(i as f64 + 5.0, i as f64))
            .collect();
        let bt = Backtester::new(10, 5);
        let r = bt.backtest(data);
        assert!(r.mae > 0.0);
        assert!(r.max_error_pct > 0.0);
    }

    #[test]
    fn test_backtest_directional_accuracy() {
        // Predicciones que siguen la dirección correcta → directional_accuracy alta
        let data: Vec<_> = (0..30)
            .map(|i| {
                let v = i as f64;
                sample(v + 1.0, v) // delta positivo en ambos
            })
            .collect();
        let bt = Backtester::new(10, 5);
        let r = bt.backtest(data);
        assert!(r.directional_accuracy > 0.9);
    }

    #[test]
    fn test_backtest_empty() {
        let bt = Backtester::new(10, 5);
        let r = bt.backtest(vec![]);
        assert_eq!(r.sample_count, 0);
        assert_eq!(r.mae, 0.0);
    }
}
