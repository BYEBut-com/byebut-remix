//! Carbon Footprint Module for Autonomous Sidecar
//!
//! Calcula y rastrea el impacto de carbon de cada agente:
//! - Métricas de energía por ejecución
//! - Emisiones de CO2 equivalentes
//! - Carbon offset tracking
//! - Power management y sleep modes

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;

/// Métricas de carbon por agente
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CarbonMetrics {
    pub agent_name: String,
    pub total_executions: u64,
    pub total_energy_joules: u64,
    pub total_co2_grams: f64,
    pub avg_energy_per_execution: f64,
    pub carbon_intensity_gco2_per_kwh: f64,
}

/// Motor de cálculo de carbon footprint
pub struct CarbonEngine {
    agent_metrics: Arc<std::sync::Mutex<HashMap<String, CarbonMetrics>>>,
    carbon_intensity_gco2_per_kwh: f64, // gCO2/kWh
    power_mode: PowerMode,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PowerMode {
    Normal,
    LowPower,
    Performance,
}

impl CarbonEngine {
    pub fn new() -> Self {
        Self {
            agent_metrics: Arc::new(std::sync::Mutex::new(HashMap::new())),
            carbon_intensity_gco2_per_kwh: 420.0,
            power_mode: PowerMode::Normal,
        }
    }

    pub fn set_power_mode(&mut self, mode: PowerMode) {
        self.power_mode = mode;
    }

    pub fn get_power_mode(&self) -> PowerMode {
        self.power_mode.clone()
    }

    /// Registrar ejecución de agente con consumo de energía
    pub fn record_execution(&self, agent_name: &str, execution_time_ms: u64) {
        let mut metrics = match self.agent_metrics.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("CarbonEngine agent_metrics Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        
        let entry = metrics.entry(agent_name.to_string()).or_insert_with(|| CarbonMetrics {
            agent_name: agent_name.to_string(),
            total_executions: 0,
            total_energy_joules: 0,
            total_co2_grams: 0.0,
            avg_energy_per_execution: 0.0,
            carbon_intensity_gco2_per_kwh: self.carbon_intensity_gco2_per_kwh,
        });

        // Estimar consumo de energía (CPU)
        // Asumiendo 100W por core, tiempo en segundos
        let power_watts = 100.0; // 100W por core
        let time_seconds = execution_time_ms as f64 / 1000.0;
        let energy_joules = power_watts * time_seconds; // Joules = Watts * seconds
        
        entry.total_executions += 1;
        entry.total_energy_joules += energy_joules as u64;
        
        // Calcular CO2: gCO2 = (kWh * intensity) / 1000
        let energy_kwh = energy_joules / 3_600_000.0; // Joules a kWh
        let co2_grams = energy_kwh * self.carbon_intensity_gco2_per_kwh;
        entry.total_co2_grams += co2_grams;
        
        entry.avg_energy_per_execution = if entry.total_executions > 0 {
            entry.total_energy_joules as f64 / entry.total_executions as f64
        } else {
            0.0
        };
    }

    /// Obtener métricas de un agente
    pub fn get_agent_metrics(&self, agent_name: &str) -> Option<CarbonMetrics> {
        let metrics = match self.agent_metrics.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("CarbonEngine agent_metrics Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        metrics.get(agent_name).cloned()
    }

    /// Obtener métricas de todos los agentes
    pub fn get_all_metrics(&self) -> Vec<CarbonMetrics> {
        let metrics = match self.agent_metrics.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("CarbonEngine agent_metrics Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        metrics.values().cloned().collect()
    }

    /// Calcular carbon footprint total
    pub fn get_total_footprint(&self) -> (u64, f64) {
        let metrics = match self.agent_metrics.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                tracing::warn!("CarbonEngine agent_metrics Mutex poisoned; recovering lock");
                poisoned.into_inner()
            }
        };
        let total_energy: u64 = metrics.values().map(|m| m.total_energy_joules).sum();
        let total_co2: f64 = metrics.values().map(|m| m.total_co2_grams).sum();
        (total_energy, total_co2)
    }
}

impl Default for CarbonEngine {
    fn default() -> Self {
        Self::new()
    }
}
