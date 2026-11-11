//! Shared types for scientific calculator

use serde::{Deserialize, Serialize};

/// Calculation modes
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CalculationMode {
    Standard,
    Scientific,
    Programmer,
    Date,
    Graphing,
}

/// Generic calculator input
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CalculatorInput {
    pub mode: CalculationMode,
    pub expression: String,
    pub angle_mode: Option<String>, // "degrees" or "radians"
}

/// Generic calculator output
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CalculatorOutput {
    pub result: f64,
    pub expression: String,
    pub formatted_result: String,
    pub calculation_time_ms: u64,
}

/// Converter types
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ConverterType {
    Currency,
    Volume,
    Length,
    Weight,
    Temperature,
    Energy,
    Area,
    Speed,
    Time,
    Power,
    Data,
    Pressure,
    Angle,
}

/// Unit conversion input
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversionInput {
    pub converter_type: ConverterType,
    pub value: f64,
    pub from_unit: String,
    pub to_unit: String,
}

/// Unit conversion output
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConversionOutput {
    pub result: f64,
    pub formatted_result: String,
    pub from_unit: String,
    pub to_unit: String,
    pub conversion_rate: f64,
}

/// Performance metrics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetrics {
    pub cpu_time_ms: u64,
    pub gpu_time_ms: Option<u64>,
    pub memory_used_bytes: usize,
    pub peak_memory_bytes: usize,
    pub operation_count: usize,
}

impl CalculatorOutput {
    /// Create a new calculator output
    pub fn new(result: f64, expression: String, calculation_time_ms: u64) -> Self {
        let formatted_result = Self::format_number(result);
        Self {
            result,
            expression,
            formatted_result,
            calculation_time_ms,
        }
    }

    /// Format a number for display
    fn format_number(num: f64) -> String {
        if num.is_infinite() {
            if num.is_sign_positive() {
                "∞".to_string()
            } else {
                "-∞".to_string()
            }
        } else if num.is_nan() {
            "Error".to_string()
        } else if num.abs() < 0.0001 && num != 0.0 {
            format!("{:.6e}", num)
        } else if num.abs() >= 1_000_000.0 {
            format!("{:.2e}", num)
        } else if num.fract() == 0.0 {
            format!("{:.0}", num)
        } else {
            format!("{:.6}", num)
                .trim_end_matches('0')
                .trim_end_matches('.')
                .to_string()
        }
    }
}

impl ConversionOutput {
    /// Create a new conversion output
    pub fn new(result: f64, from_unit: String, to_unit: String, conversion_rate: f64) -> Self {
        let formatted_result = CalculatorOutput::format_number(result);
        Self {
            result,
            formatted_result,
            from_unit,
            to_unit,
            conversion_rate,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calculation_output_formatting() {
        let output = CalculatorOutput::new(123.456789, "1 + 2".to_string(), 1);
        assert_eq!(output.formatted_result, "123.456789");

        let output2 = CalculatorOutput::new(0.00001, "small".to_string(), 1);
        assert!(output2.formatted_result.contains("e"));

        let output3 = CalculatorOutput::new(1_000_000.0, "large".to_string(), 1);
        assert!(output3.formatted_result.contains("e"));

        let output4 = CalculatorOutput::new(f64::INFINITY, "inf".to_string(), 1);
        assert_eq!(output4.formatted_result, "∞");

        let output5 = CalculatorOutput::new(f64::NAN, "nan".to_string(), 1);
        assert_eq!(output5.formatted_result, "Error");
    }

    #[test]
    fn test_conversion_output() {
        let output = ConversionOutput::new(1000.0, "m".to_string(), "km".to_string(), 0.001);
        assert_eq!(output.result, 1000.0);
        assert_eq!(output.from_unit, "m");
        assert_eq!(output.to_unit, "km");
        assert_eq!(output.conversion_rate, 0.001);
    }
}
