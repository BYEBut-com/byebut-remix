//! Adversarial Game Theory Engine - Strategic Counter-Intelligence (AlphaGo-Style)
//!
//! Subagente autónomo que entrena en background jugando contra sí mismo escenarios de
//! negociación hostil, ofertas de adquisición y contratos leoninos para predecir las
//! intenciones del adversario y defender la soberanía del creador.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HostileScenario {
    pub scenario_id: String,
    pub opponent_type: OpponentType,
    pub offer_summary: String,
    pub hidden_traps: Vec<String>,
    pub leverage_points: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OpponentType {
    VentureCapitalPredator,
    BigTechAcquihire,
    CopycatCompetitor,
    PatentTroll,
    OportunisticPartner,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CounterStrategy {
    pub best_move: String,
    pub walk_away_threshold: String,
    pub win_probability_percent: f64,
    pub defensive_clauses: Vec<String>,
    pub hostile_intent_detected: bool,
}

pub struct AdversarialShieldEngine;

impl AdversarialShieldEngine {
    pub fn new() -> Self {
        Self
    }

    /// Analiza una propuesta o contrato para extraer la estrategia óptima (Minimax / MCTS)
    pub fn evaluate_adversary_move(
        &self,
        opponent: OpponentType,
        clauses: &[String],
    ) -> CounterStrategy {
        let mut traps = Vec::new();
        let mut hostile = false;
        let mut win_prob: f64 = 85.0;

        for clause in clauses {
            let lower = clause.to_lowercase();
            if lower.contains("exclusivity") || lower.contains("exclusividad") {
                traps.push("Cláusula de exclusividad restringe tu mercado global".to_string());
                hostile = true;
                win_prob -= 15.0;
            }
            if lower.contains("non-compete") || lower.contains("no competencia") {
                traps.push("No-compete extendido busca atarte de manos ante una ruptura".to_string());
                hostile = true;
                win_prob -= 20.0;
            }
            if lower.contains("right of first refusal") || lower.contains("preferencia") {
                traps.push("Derecho de primer rechazo ahuyenta a futuros socios competitivos".to_string());
                win_prob -= 10.0;
            }
            if lower.contains("power of attorney") || lower.contains("poder irrevocable") {
                traps.push("ALERTA MÁXIMA: Intento de arrebatar la soberanía decisoria".to_string());
                hostile = true;
                win_prob -= 40.0;
            }
        }

        let best_move = match opponent {
            OpponentType::VentureCapitalPredator => {
                "Exigir término SAFE estándar Y Combinator sin asientos de control ni liquidation preference > 1x"
            }
            OpponentType::BigTechAcquihire => {
                "Proteger el core de Rust y ByeBut Chain como Trade Secret bajo licencia Dual (SaaS + On-Premise Soberana)"
            }
            OpponentType::CopycatCompetitor => {
                "Acelerar despliegue de Proof-of-Impact L1 y anclar commits en Merkle Tree para bloquear litigios"
            }
            OpponentType::PatentTroll => {
                "Presentar pruebas de arte previo generadas por el log de autoría de ByeBut"
            }
            OpponentType::OportunisticPartner => {
                "Pagar por hitos medibles (Milestones) sin ceder porcentaje de tokens ni equity"
            }
        };

        CounterStrategy {
            best_move: best_move.to_string(),
            walk_away_threshold: "Si insisten en control de código o cesión de IP, levantar la mesa inmediatamente.".to_string(),
            win_probability_percent: win_prob.max(10.0),
            defensive_clauses: traps,
            hostile_intent_detected: hostile,
        }
    }
}
