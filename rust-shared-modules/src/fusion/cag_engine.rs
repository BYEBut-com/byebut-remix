//! CAG Engine - Carbon-Aware Generation
//!
//! Generación de contenido optimizada para mínima huella de carbono.
//! Integra DPG Engine con CO2 Tracker para optimización automática.
//!
//! Architecture:
//! - DPG parameters optimization under CO2 constraints
//! - Real-time carbon measurement
//! - Carbon budgets and reporting
//!
//! Fase 2.1: Tier 1 Fusion
//! Dependencies: shared DPG Engine (Fase 1.1), CO2 Tracker (existente)

use super::dpg_engine::{DPGEngine, DPGResult};
use serde::{Deserialize, Serialize};
use std::time::Instant;

/// Carbon report para una generación
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonReport {
    /// CO2 en gramos
    pub co2_grams: f32,

    /// Iteraciones para lograr el objetivo
    pub iterations: u32,

    /// Energía consumida en joules
    pub energy_joules: f64,

    /// GPU hours (estimado)
    pub gpu_hours: f32,

    /// Equivalente en km recorridos (context)
    pub equivalent_km_driven: f32,

    /// Timestamp
    pub timestamp: String,
}

impl CarbonReport {
    /// Crear report desde medición
    pub fn new(co2_grams: f32, iterations: u32, energy_joules: f64) -> Self {
        // Estimaciones aproximadas
        let gpu_hours = energy_joules / 3_600_000.0; // 1 Wh = 3600 joules
        let equivalent_km_driven = co2_grams / 120.0; // ~120g CO2/km para auto promedio

        Self {
            co2_grams,
            iterations,
            energy_joules,
            gpu_hours: gpu_hours as f32,
            equivalent_km_driven,
            timestamp: chrono::Utc::now().to_rfc3339(),
        }
    }
}

/// Carbon budget configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonBudget {
    /// Max CO2 por generación (gramos)
    pub max_co2_per_generation: f32,

    /// Budget diario total (gramos)
    pub daily_budget: f32,

    /// CO2 usado hoy
    pub used_today: f32,

    /// Fecha del budget actual
    pub budget_date: String,
}

impl CarbonBudget {
    /// Crear budget default
    pub fn default() -> Self {
        Self {
            max_co2_per_generation: 10.0, // 10g max
            daily_budget: 1000.0,         // 1kg per day
            used_today: 0.0,
            budget_date: chrono::Utc::now().format("%Y-%m-%d").to_string(),
        }
    }

    /// Check if generation is within budget
    pub fn can_generate(&self, estimated_co2: f32) -> bool {
        estimated_co2 <= self.max_co2_per_generation
            && (self.used_today + estimated_co2) <= self.daily_budget
    }

    /// Consumir del budget
    pub fn consume(&mut self, co2_grams: f32) {
        self.used_today += co2_grams;
    }

    /// Reset budget si cambió el día
    pub fn check_and_reset(&mut self) {
        let today = chrono::Utc::now().format("%Y-%m-%d").to_string();
        if today != self.budget_date {
            self.used_today = 0.0;
            self.budget_date = today;
        }
    }
}

/// CAG Engine - Carbon-Aware Generation
pub struct CAGEngine {
    /// DPG Engine interno
    dpg: DPGEngine,

    /// Carbon budget
    pub budget: CarbonBudget,

    /// Historial de carbon reports
    pub reports: Vec<CarbonReport>,

    /// Factor de conversión energía → CO2 (g CO2 / joule)
    /// Depende del grid regional (default: grid promedio global)
    pub energy_to_co2_factor: f32,
}

impl CAGEngine {
    /// Crear nuevo engine
    pub fn new(param_size: usize, learning_rate: f32) -> Self {
        Self {
            dpg: DPGEngine::new(param_size, learning_rate),
            budget: CarbonBudget::default(),
            reports: Vec::new(),
            energy_to_co2_factor: 0.0005, // ~0.5g CO2/kJ (grid promedio)
        }
    }

    /// Generar con constraint de carbono
    pub fn generate_with_carbon_constraint(
        &mut self,
        prompt: &str,
        max_co2: f32,
        max_iterations: usize,
    ) -> Result<(DPGResult, CarbonReport), String> {
        // Check budget
        self.budget.check_and_reset();
        if !self.budget.can_generate(max_co2) {
            return Err(format!(
                "Budget exceeded: {} / {} g CO2 used today",
                self.budget.used_today, self.budget.daily_budget
            ));
        }

        let mut best_result: Option<DPGResult> = None;
        let mut best_co2 = f32::INFINITY;

        for iteration in 0..max_iterations {
            // Generate and measure
            let (result, co2) = self.generate_and_measure(prompt);

            // Check if meets constraint
            if co2 <= max_co2 {
                let report = CarbonReport::new(co2, iteration as u32 + 1, co2 as f64 * 2000.0);
                self.budget.consume(co2);
                self.reports.push(report.clone());
                return Ok((result, report));
            }

            // Track best so far
            if co2 < best_co2 {
                best_co2 = co2;
                best_result = Some(result);
            }

            // Optimize for lower carbon
            self.optimize_for_low_carbon();
        }

        // Return best found (may not meet constraint)
        if let Some(result) = best_result {
            let report =
                CarbonReport::new(best_co2, max_iterations as u32, best_co2 as f64 * 2000.0);
            self.budget.consume(best_co2);
            self.reports.push(report.clone());
            Ok((result, report))
        } else {
            Err("Failed to generate within iterations".to_string())
        }
    }

    /// Generar y medir CO2
    fn generate_and_measure(&self, prompt: &str) -> (DPGResult, f32) {
        let start = Instant::now();

        // Simulate energy measurement (in real implementation: use perf counters)
        let result = self.dpg.generate(prompt);

        let elapsed = start.elapsed();

        // Estimate energy: assume ~100W GPU, proportional to time
        let energy_joules = 100.0 * elapsed.as_secs_f64(); // 100W = 100 J/s

        // Convert to CO2
        let co2_grams = energy_joules as f32 * self.energy_to_co2_factor;

        (result, co2_grams)
    }

    /// Optimizar parámetros para bajo CO2
    fn optimize_for_low_carbon(&mut self) {
        // Reduce complexity = less computation = less CO2
        self.dpg.parameters.reduce_complexity();
    }

    /// Get carbon report by ID
    pub fn get_report(&self, index: usize) -> Option<&CarbonReport> {
        self.reports.get(index)
    }

    /// Get total CO2 usado
    pub fn get_total_co2(&self) -> f32 {
        self.reports.iter().map(|r| r.co2_grams).sum()
    }

    /// Get average CO2 por generación
    pub fn get_average_co2(&self) -> f32 {
        if self.reports.is_empty() {
            0.0
        } else {
            self.get_total_co2() / self.reports.len() as f32
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_carbon_report_creation() {
        let report = CarbonReport::new(5.0, 10, 10000.0);
        assert_eq!(report.co2_grams, 5.0);
        assert_eq!(report.iterations, 10);
        assert!(report.equivalent_km_driven > 0.0);
    }

    #[test]
    fn test_carbon_budget() {
        let mut budget = CarbonBudget::default();

        assert!(budget.can_generate(5.0));

        budget.consume(5.0);
        assert_eq!(budget.used_today, 5.0);

        // Should still be within daily budget
        assert!(budget.can_generate(10.0));
    }

    #[test]
    fn test_budget_exceeded() {
        let mut budget = CarbonBudget::default();
        budget.used_today = 995.0; // Near daily limit

        // 10g more would exceed
        assert!(!budget.can_generate(10.0));
    }

    #[test]
    fn test_cag_engine_creation() {
        let engine = CAGEngine::new(10, 0.01);
        assert_eq!(engine.dpg.parameters.params.len(), 10);
        assert_eq!(engine.reports.len(), 0);
    }

    #[test]
    fn test_carbon_aware_generation() {
        let mut engine = CAGEngine::new(10, 0.01);

        // Try to generate with 10g max CO2
        let result = engine.generate_with_carbon_constraint("test", 10.0, 5);

        // Should succeed (with simulated low CO2)
        assert!(result.is_ok());

        let (_dpg_result, carbon_report) = result.unwrap();
        assert!(carbon_report.co2_grams <= 10.0);
        assert_eq!(engine.reports.len(), 1);
    }

    #[test]
    fn test_carbon_optimization() {
        let mut engine = CAGEngine::new(10, 0.01);

        // Generate multiple times
        for _ in 0..3 {
            let _ = engine.generate_with_carbon_constraint("test", 10.0, 5);
        }

        assert_eq!(engine.reports.len(), 3);
        assert!(engine.get_total_co2() > 0.0);
        assert!(engine.get_average_co2() > 0.0);
    }

    #[test]
    fn test_carbon_metrics() {
        let mut engine = CAGEngine::new(10, 0.01);

        let _ = engine.generate_with_carbon_constraint("test", 10.0, 5);

        let total = engine.get_total_co2();
        let avg = engine.get_average_co2();

        assert_eq!(total, avg); // One generation
        assert!(total > 0.0);
    }
}
