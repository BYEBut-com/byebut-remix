//! Scientific Calculator - Rust-native calculator for Autonomous Development Agent
//!
//! This module implements a complete scientific calculator in Rust for internal use:
//! - 5 calculation modes: Standard, Scientific, Programmer, Date, Graphing
//! - 13 unit converters: currency, volume, length, weight, temperature, etc.
//! - GPU/CPU/RAM algorithms for performance optimization
//! - REST API endpoints for agent integration
//!
//! This is NOT a migration of CalcPro - it's a Rust-native implementation from scratch
//! designed specifically for the Autonomous Development Agent's internal use.

pub mod converters;
pub mod date;
pub mod graphing;
pub mod performance;
pub mod programmer;
pub mod scientific;
pub mod standard;
pub mod types;

// Re-export main types
pub use types::{
    CalculationMode, CalculatorInput, CalculatorOutput, ConversionInput, ConversionOutput,
    ConverterType, PerformanceMetrics,
};

// Re-export sub-module types
pub use date::{DateCalculationType, DateDifference};
pub use graphing::{GraphConfig, PlotMetadata, PlotResult};
pub use performance::{
    BenchmarkResult, CpuOptimizer, GpuAccelerator, MemoryTracker, PerformanceProfiler,
};
pub use programmer::NumberBase;

/// Main scientific calculator struct
#[derive(Clone)]
pub struct ScientificCalculator {
    // Calculator state
    memory: f64,
    history: Vec<CalculatorOutput>,
    angle_mode: AngleMode,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AngleMode {
    Degrees,
    Radians,
}

impl ScientificCalculator {
    /// Create a new scientific calculator instance
    pub fn new() -> Self {
        Self {
            memory: 0.0,
            history: Vec::new(),
            angle_mode: AngleMode::Degrees,
        }
    }

    /// Set angle mode (degrees or radians)
    pub fn set_angle_mode(&mut self, mode: AngleMode) {
        self.angle_mode = mode;
    }

    /// Get current angle mode
    pub fn get_angle_mode(&self) -> AngleMode {
        self.angle_mode
    }

    /// Clear memory
    pub fn clear_memory(&mut self) {
        self.memory = 0.0;
    }

    /// Recall memory
    pub fn recall_memory(&self) -> f64 {
        self.memory
    }

    /// Add to memory
    pub fn add_to_memory(&mut self, value: f64) {
        self.memory += value;
    }

    /// Subtract from memory
    pub fn subtract_from_memory(&mut self, value: f64) {
        self.memory -= value;
    }

    /// Get calculation history
    pub fn get_history(&self) -> &[CalculatorOutput] {
        &self.history
    }

    /// Clear history
    pub fn clear_history(&mut self) {
        self.history.clear();
    }

    /// Perform standard calculation
    pub fn calculate_standard(
        &mut self,
        input: &CalculatorInput,
    ) -> Result<CalculatorOutput, String> {
        let result = standard::calculate_standard(input).map_err(|e| e.to_string())?;
        self.history.push(result.clone());
        Ok(result)
    }

    /// Perform scientific calculation
    pub fn calculate_scientific(
        &mut self,
        input: &CalculatorInput,
    ) -> Result<CalculatorOutput, String> {
        let result =
            scientific::calculate_scientific(input, self.angle_mode).map_err(|e| e.to_string())?;
        self.history.push(result.clone());
        Ok(result)
    }

    /// Perform programmer calculation
    pub fn calculate_programmer(
        &mut self,
        input: &CalculatorInput,
    ) -> Result<CalculatorOutput, String> {
        let result = programmer::calculate_programmer(input).map_err(|e| e.to_string())?;
        self.history.push(result.clone());
        Ok(result)
    }

    /// Perform date calculation
    pub fn calculate_date(&mut self, input: &CalculatorInput) -> Result<CalculatorOutput, String> {
        let result = date::calculate_date(input).map_err(|e| e.to_string())?;
        self.history.push(result.clone());
        Ok(result)
    }

    /// Perform graphing calculation
    pub fn calculate_graph(&mut self, input: &CalculatorInput) -> Result<CalculatorOutput, String> {
        let result = graphing::calculate_graph(input).map_err(|e| e.to_string())?;
        self.history.push(result.clone());
        Ok(result)
    }

    /// Perform unit conversion
    pub fn convert(&self, input: &ConversionInput) -> Result<ConversionOutput, String> {
        converters::convert(input)
    }
}

impl Default for ScientificCalculator {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calculator_creation() {
        let calc = ScientificCalculator::new();
        assert_eq!(calc.recall_memory(), 0.0);
        assert_eq!(calc.get_angle_mode(), AngleMode::Degrees);
        assert!(calc.get_history().is_empty());
    }

    #[test]
    fn test_memory_operations() {
        let mut calc = ScientificCalculator::new();

        calc.add_to_memory(100.0);
        assert_eq!(calc.recall_memory(), 100.0);

        calc.subtract_from_memory(50.0);
        assert_eq!(calc.recall_memory(), 50.0);

        calc.clear_memory();
        assert_eq!(calc.recall_memory(), 0.0);
    }

    #[test]
    fn test_angle_mode() {
        let mut calc = ScientificCalculator::new();

        assert_eq!(calc.get_angle_mode(), AngleMode::Degrees);

        calc.set_angle_mode(AngleMode::Radians);
        assert_eq!(calc.get_angle_mode(), AngleMode::Radians);
    }

    #[test]
    fn test_history() {
        let mut calc = ScientificCalculator::new();

        // History starts empty
        assert!(calc.get_history().is_empty());

        // Clear empty history (should not panic)
        calc.clear_history();
        assert!(calc.get_history().is_empty());
    }
}
