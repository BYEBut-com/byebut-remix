//! Financial Sovereignty Engine - Autonomous Cap Table & Tokenomics Simulator
//!
//! Subagente autónomo financiero que calcula métricas de inversión, runway,
//! valor del token $BYE y simula escenarios de Monte Carlo contra dilución de capital.
//! Aplicado para soberanía del creador de ByeBut.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Datos de una propuesta de inversión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvestmentProposal {
    pub proposal_id: String,
    pub investor_name: String,
    pub offered_amount_usd: f64,
    pub requested_equity_percent: f64,
    pub liquidation_preference_multiple: f64, // e.g. 1.0x, 2.0x
    pub participating_preferred: bool,
    pub anti_dilution_type: AntiDilutionType,
    pub board_seats_requested: u32,
    pub ip_assignment_clause: bool, // Cláusula peligrosa de cesión de IP
    pub right_of_first_refusal: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AntiDilutionType {
    None,
    WeightedAverageBroad,
    WeightedAverageNarrow,
    FullRatchet, // Muy agresiva para el creador
}

/// Estado actual del Cap Table
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CapTable {
    pub founder_shares: u64,
    pub employee_pool_shares: u64,
    pub investor_shares: u64,
    pub total_shares: u64,
    pub treasury_bye_tokens: f64,
    pub circulating_bye_tokens: f64,
}

impl Default for CapTable {
    fn default() -> Self {
        let founder = 8_500_000;
        let pool = 1_500_000;
        let total = founder + pool;
        Self {
            founder_shares: founder,
            employee_pool_shares: pool,
            investor_shares: 0,
            total_shares: total,
            treasury_bye_tokens: 500_000_000.0,
            circulating_bye_tokens: 10_000_000.0,
        }
    }
}

/// Resultado de la simulación de inversión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InvestmentAnalysisResult {
    pub proposal_id: String,
    pub post_money_valuation_usd: f64,
    pub founder_dilution_percent: f64,
    pub founder_post_equity_percent: f64,
    pub financial_health_score: f64, // 0.0 - 100.0
    pub predator_risk_score: f64,    // 0.0 - 100.0 (alto = oferta abusiva)
    pub critical_red_flags: Vec<String>,
    pub counter_proposal_terms: HashMap<String, String>,
    pub simulated_at: DateTime<Utc>,
}

pub struct FinancialSovereigntyEngine {
    pub cap_table: CapTable,
}

impl FinancialSovereigntyEngine {
    pub fn new(cap_table: CapTable) -> Self {
        Self { cap_table }
    }

    /// Analiza una propuesta de inversión y detecta trampas de dilución o pérdida de IP
    pub fn evaluate_proposal(&self, proposal: &InvestmentProposal) -> InvestmentAnalysisResult {
        let mut red_flags = Vec::new();
        let mut predator_risk: f64 = 0.0;

        // 1. Post-money valuation
        let implied_post_money = if proposal.requested_equity_percent > 0.0 {
            proposal.offered_amount_usd / (proposal.requested_equity_percent / 100.0)
        } else {
            0.0
        };

        // 2. Evaluar dilución
        let founder_current_pct =
            (self.cap_table.founder_shares as f64 / self.cap_table.total_shares as f64) * 100.0;
        let founder_post_pct =
            founder_current_pct * (1.0 - (proposal.requested_equity_percent / 100.0));
        let dilution = founder_current_pct - founder_post_pct;

        if proposal.requested_equity_percent > 25.0 {
            red_flags.push("Pérdida excesiva de equity en etapa temprana (>25%)".to_string());
            predator_risk += 30.0;
        }

        // 3. Evaluar cláusulas tóxicas
        if proposal.ip_assignment_clause {
            red_flags.push("ALERTA CRÍTICA: Cláusula de cesión de IP transfiere derechos de ByeBut al inversor".to_string());
            predator_risk += 50.0;
        }

        if proposal.liquidation_preference_multiple > 1.0 {
            red_flags.push(format!(
                "Preferencia de liquidación tóxica ({}x). En caso de salida, el inversor cobra antes que el fundador",
                proposal.liquidation_preference_multiple
            ));
            predator_risk += 25.0;
        }

        if proposal.participating_preferred {
            red_flags.push(
                "Participating Preferred activo: Cobro doble ('Double Dip') en la liquidación"
                    .to_string(),
            );
            predator_risk += 20.0;
        }

        if proposal.anti_dilution_type == AntiDilutionType::FullRatchet {
            red_flags.push(
                "Anti-dilución Full-Ratchet: Devastador para el fundador ante cualquier down-round"
                    .to_string(),
            );
            predator_risk += 35.0;
        }

        if proposal.board_seats_requested > 1 {
            red_flags.push("Solicitud de múltiples asientos en directorio: Riesgo de pérdida de control operativo".to_string());
            predator_risk += 15.0;
        }

        let predator_score = predator_risk.min(100.0);
        let health_score = (100.0 - predator_score).max(0.0);

        // Generar contra-oferta sugerida
        let mut counter = HashMap::new();
        counter.insert(
            "recommended_equity".to_string(),
            format!("{:.1}%", proposal.requested_equity_percent.min(12.0)),
        );
        counter.insert(
            "liquidation_preference".to_string(),
            "1.0x Non-Participating".to_string(),
        );
        counter.insert(
            "anti_dilution".to_string(),
            "Broad-Based Weighted Average".to_string(),
        );
        counter.insert(
            "ip_protection".to_string(),
            "IP permanece 100% en la entidad soberana ByeBut".to_string(),
        );

        InvestmentAnalysisResult {
            proposal_id: proposal.proposal_id.clone(),
            post_money_valuation_usd: implied_post_money,
            founder_dilution_percent: dilution,
            founder_post_equity_percent: founder_post_pct,
            financial_health_score: health_score,
            predator_risk_score: predator_score,
            critical_red_flags: red_flags,
            counter_proposal_terms: counter,
            simulated_at: Utc::now(),
        }
    }

    /// Calcula el valor intrínseco de soporte del token $BYE basado en hardware inactivo y ESG
    pub fn calculate_bye_floor_price(&self, verified_co2_kg: f64, active_devices: u64) -> f64 {
        // Fórmula soberana: Respaldo ecológico + capacidad computacional de nodos
        let carbon_credit_price_per_kg = 0.05; // Base $50/tonelada
        let device_hardware_utility_value = 0.02; // Valor de servicio diario

        let backing_value = (verified_co2_kg * carbon_credit_price_per_kg)
            + (active_devices as f64 * device_hardware_utility_value);

        let floor = if self.cap_table.circulating_bye_tokens > 0.0 {
            (backing_value / self.cap_table.circulating_bye_tokens).max(0.001)
        } else {
            0.001
        };

        floor
    }
}
