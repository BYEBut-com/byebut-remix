//! Date Calculator Mode - Date and time calculations
//!
//! Implements:
//! - Date differences
//! - Date arithmetic
//! - Time zone conversions
//! - Timestamp parsing

use super::types::{CalculatorInput, CalculatorOutput};
use chrono::{DateTime, Duration, Utc};
use std::time::Instant;

/// Date calculation type
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DateCalculationType {
    Difference,
    Add,
    Subtract,
}

/// Detailed date difference result
#[derive(Debug, Clone)]
pub struct DateDifference {
    pub days: i64,
    pub hours: i64,
    pub minutes: i64,
    pub seconds: i64,
}

/// Calculate date expression
pub fn calculate_date(input: &CalculatorInput) -> Result<CalculatorOutput, String> {
    let start = Instant::now();

    // Validate input
    if input.expression.trim().is_empty() {
        return Err("Expression cannot be empty".to_string());
    }

    // Parse and evaluate date expression
    let result = evaluate_date_expression(&input.expression)?;

    // Create output
    let output = CalculatorOutput::new(
        result,
        input.expression.clone(),
        start.elapsed().as_millis() as u64,
    );

    Ok(output)
}

/// Evaluate date expression
fn evaluate_date_expression(expr: &str) -> Result<f64, String> {
    let parser = DateParser::new();

    // Try to parse as date difference
    if let Some(diff) = parser.parse_date_difference(expr) {
        return Ok(diff.days as f64);
    }

    // Try to parse as date arithmetic
    if let Some(result) = parser.parse_date_arithmetic(expr) {
        return Ok(result);
    }

    // Try to parse as timestamp
    if let Ok(timestamp) = expr.parse::<i64>() {
        let dt = parser.parse_timestamp(timestamp);
        return Ok(dt.timestamp() as f64);
    }

    Err(format!("Invalid date expression: {}", expr))
}

/// Date parser helper
struct DateParser;

impl DateParser {
    fn new() -> Self {
        Self
    }

    /// Parse date string to DateTime
    fn parse_date(&self, s: &str) -> Option<DateTime<Utc>> {
        // Try ISO 8601 format
        if let Ok(dt) = DateTime::parse_from_rfc3339(s) {
            return Some(DateTime::from(dt));
        }

        // Try simple date format YYYY-MM-DD
        if let Ok(dt) = chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d") {
            let naive_dt = dt.and_hms_opt(0, 0, 0)?;
            return Some(DateTime::from_naive_utc_and_offset(naive_dt, Utc));
        }

        None
    }

    /// Parse date difference expression
    fn parse_date_difference(&self, expr: &str) -> Option<DateDifference> {
        // Simple format: "YYYY-MM-DD to YYYY-MM-DD"
        let parts: Vec<&str> = expr.split(" to ").collect();
        if parts.len() == 2 {
            if let (Some(start), Some(end)) = (self.parse_date(parts[0]), self.parse_date(parts[1]))
            {
                let duration = end.signed_duration_since(start);
                return Some(DateDifference {
                    days: duration.num_days(),
                    hours: duration.num_hours(),
                    minutes: duration.num_minutes(),
                    seconds: duration.num_seconds(),
                });
            }
        }
        None
    }

    /// Parse date arithmetic expression
    fn parse_date_arithmetic(&self, expr: &str) -> Option<f64> {
        // Simple format: "YYYY-MM-DD + 7 days"
        let parts: Vec<&str> = expr.split_whitespace().collect();
        if parts.len() >= 3 {
            if let Some(date) = self.parse_date(parts[0]) {
                let operator = parts[1];
                let amount: i64 = parts[2].parse().ok()?;
                let unit = parts.get(3).unwrap_or(&"days");

                let duration = self.parse_duration(amount, operator, unit)?;
                let result = date + duration;
                return Some(result.timestamp() as f64);
            }
        }
        None
    }

    /// Parse duration
    fn parse_duration(&self, amount: i64, operator: &str, unit: &str) -> Option<Duration> {
        let base = match unit {
            "days" | "day" => Duration::days(amount),
            "hours" | "hour" => Duration::hours(amount),
            "minutes" | "minute" => Duration::minutes(amount),
            "seconds" | "second" => Duration::seconds(amount),
            "weeks" | "week" => Duration::weeks(amount),
            "months" | "month" => Duration::days(amount * 30), // Approximation
            "years" | "year" => Duration::days(amount * 365),  // Approximation
            _ => return None,
        };

        match operator {
            "+" => Some(base),
            "-" => Some(-base),
            _ => None,
        }
    }

    /// Parse Unix timestamp to DateTime
    pub fn parse_timestamp(&self, timestamp: i64) -> DateTime<Utc> {
        DateTime::from_timestamp(timestamp, 0).unwrap_or_else(Utc::now)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_date_difference() {
        let parser = DateParser::new();
        let diff = parser
            .parse_date_difference("2024-01-01 to 2024-01-08")
            .unwrap();
        assert_eq!(diff.days, 7);
    }

    #[test]
    fn test_timestamp() {
        let parser = DateParser::new();
        let dt = parser.parse_timestamp(1704067200); // 2024-01-01 00:00:00 UTC
        assert_eq!(dt.timestamp(), 1704067200);
    }
}
