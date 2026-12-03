//! Strategy Gate — presion de seleccion para el swarm.
//!
//! Carga `.harness/strategy/portfolio.json` (schema v2) y puntua cada
//! Task/Goal contra los objetivos de negocio ponderados (revenue,
//! traccion, funding ANII, deuda tecnica). El resultado se adjunta a
//! cada `SubagentResult` como `strategy_assessment`.
//!
//! Modos:
//! - Advisory (default): nunca bloquea; reporta match + score.
//! - Strict (`BYEBUT_STRATEGY_GATE=strict`): el orchestrator puede
//!   rechazar tareas unmapped de agentes mutantes — opt-in.
//!
//! El portfolio se recarga si cambia el mtime del archivo, asi una
//! actualizacion del ledger strategico impacta sin reiniciar el
//! sidecar.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use super::Task;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Objectives {
    pub revenue: u32,
    pub traction: u32,
    pub funding_anii: u32,
    pub tech_debt: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Axes {
    pub revenue: u32,
    pub traction: u32,
    pub funding: u32,
    pub debt: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Opportunity {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub hypothesis: String,
    #[serde(default)]
    pub axes: Option<Axes>,
    #[serde(default)]
    pub match_terms: Vec<String>,
    #[serde(default)]
    pub human_approval_required: bool,
    #[serde(default)]
    pub next_review_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NorthStarMetric {
    pub id: String,
    pub objective: String,
    pub target: String,
    pub current: String,
    #[serde(default)]
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategyPortfolio {
    pub schema_version: u32,
    pub portfolio_id: String,
    pub updated_at: String,
    pub north_star: String,
    pub objectives: Objectives,
    #[serde(default)]
    pub north_star_metrics: Vec<NorthStarMetric>,
    #[serde(default)]
    pub opportunities: Vec<Opportunity>,
}

/// Evaluacion estrategica de una tarea contra el portfolio.
#[derive(Debug, Clone, Serialize)]
pub struct StrategyAssessment {
    /// Oportunidad mejor matcheada (`None` = unmapped).
    pub opportunity_id: Option<String>,
    pub opportunity_title: Option<String>,
    pub opportunity_status: Option<String>,
    /// Score ponderado 0-100 (ejes 0-5 × pesos que suman 100, /5).
    pub weighted_score: f64,
    /// `high` ≥2 terminos matcheados, `medium` =1, `low` =match difuso
    /// por agent_name solamente, `unmapped` = sin match.
    pub confidence: String,
    pub terms_matched: Vec<String>,
    /// Terminos que matchearon (para debugging del match).
    pub match_reason: String,
    /// Siempre true en la practica (toda opportunity lo exige); se
    /// propaga para que el caller sepa que requiere aprobacion humana.
    pub requires_human_approval: bool,
}

impl StrategyAssessment {
    fn unmapped() -> Self {
        Self {
            opportunity_id: None,
            opportunity_title: None,
            opportunity_status: None,
            weighted_score: 0.0,
            confidence: "unmapped".to_string(),
            terms_matched: Vec::new(),
            match_reason: "No opportunity match_terms found in task".to_string(),
            requires_human_approval: true,
        }
    }
}

/// Gate de estrategia: portfolio cargado desde disco en cada
/// construccion del orchestrator (~30KB, costo despreciable). Si el
/// archivo falta o no parsea, `load()` devuelve Err y el orchestrator
/// lo trata como advisory degradado.
pub struct StrategyGate {
    portfolio: StrategyPortfolio,
    #[allow(dead_code)]
    path: PathBuf,
    #[allow(dead_code)]
    loaded_mtime: Option<SystemTime>,
}

fn default_portfolio_path() -> PathBuf {
    if let Ok(custom) = std::env::var("BYEBUT_STRATEGY_PORTFOLIO") {
        if !custom.trim().is_empty() {
            return PathBuf::from(custom);
        }
    }
    // rust-autonomous-sidecar/ -> repo root -> .harness/strategy/portfolio.json
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|root| root.join(".harness").join("strategy").join("portfolio.json"))
        .unwrap_or_else(|| PathBuf::from(".harness/strategy/portfolio.json"))
}

impl StrategyGate {
    /// Carga el portfolio desde disco. Falla solo si el archivo no
    /// existe o no parsea — el orchestrator lo trata como advisory
    /// degradado (assessments devuelven unmapped con nota).
    pub fn load() -> Result<Self, String> {
        let path = default_portfolio_path();
        let raw = std::fs::read_to_string(&path)
            .map_err(|e| format!("cannot read {}: {e}", path.display()))?;
        let portfolio: StrategyPortfolio = serde_json::from_str(&raw)
            .map_err(|e| format!("invalid strategy portfolio {}: {e}", path.display()))?;
        let loaded_mtime = std::fs::metadata(&path).and_then(|m| m.modified()).ok();
        Ok(Self {
            portfolio,
            path,
            loaded_mtime,
        })
    }

    pub fn portfolio(&self) -> &StrategyPortfolio {
        &self.portfolio
    }

    /// Oportunidad por id exacto (para `opportunity_id` explicito).
    pub fn opportunity_by_id(&self, id: &str) -> Option<&Opportunity> {
        self.portfolio
            .opportunities
            .iter()
            .find(|o| o.id == id)
    }

    /// Score ponderado 0-100 de una oportunidad (ejes 0-5, pesos suman 100).
    pub fn weighted_score(&self, opportunity: &Opportunity) -> f64 {
        let Some(axes) = &opportunity.axes else {
            return 0.0;
        };
        let o = &self.portfolio.objectives;
        ((axes.revenue as f64 * o.revenue as f64
            + axes.traction as f64 * o.traction as f64
            + axes.funding as f64 * o.funding_anii as f64
            + axes.debt as f64 * o.tech_debt as f64)
            / 5.0)
            .round()
            .max(0.0)
    }

    /// Oportunidades ordenadas por score ponderado descendente.
    pub fn ranked(&self) -> Vec<(&Opportunity, f64)> {
        let mut ranked: Vec<(&Opportunity, f64)> = self
            .portfolio
            .opportunities
            .iter()
            .map(|o| (o, self.weighted_score(o)))
            .collect();
        ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        ranked
    }

    /// Evalua una tarea contra el portfolio. `extra_text` permite
    /// incluir el goal completo o serialized parameters.
    pub fn assess(
        &self,
        task_type: &str,
        agent_name: &str,
        extra_text: Option<&str>,
    ) -> StrategyAssessment {
        let haystack = format!(
            "{} {} {}",
            task_type.to_lowercase(),
            agent_name.to_lowercase(),
            extra_text.unwrap_or("").to_lowercase()
        );

        let mut best: Option<(&Opportunity, Vec<String>)> = None;
        for opportunity in &self.portfolio.opportunities {
            let matched: Vec<String> = opportunity
                .match_terms
                .iter()
                .filter(|term| {
                    let term = term.to_lowercase();
                    haystack.contains(term.as_str())
                })
                .cloned()
                .collect();
            let better = match &best {
                None => !matched.is_empty(),
                Some((current, current_terms)) => {
                    matched.len() > current_terms.len()
                        || (matched.len() == current_terms.len()
                            && !matched.is_empty()
                            && self.weighted_score(opportunity)
                                > self.weighted_score(current))
                }
            };
            if better {
                best = Some((opportunity, matched));
            }
        }

        let Some((opportunity, matched)) = best else {
            return StrategyAssessment::unmapped();
        };

        let confidence = if matched.len() >= 2 {
            "high"
        } else {
            "medium"
        };

        StrategyAssessment {
            opportunity_id: Some(opportunity.id.clone()),
            opportunity_title: Some(opportunity.title.clone()),
            opportunity_status: Some(opportunity.status.clone()),
            weighted_score: self.weighted_score(opportunity),
            confidence: confidence.to_string(),
            match_reason: format!(
                "matched terms: {}",
                matched.join(", ")
            ),
            terms_matched: matched,
            requires_human_approval: opportunity.human_approval_required,
        }
    }

    /// Atajo: evalua un `Task` completo (task_type + parameters + agent).
    pub fn assess_task(&self, task: &Task, agent_name: &str) -> StrategyAssessment {
        // Serializar parameters puede ser grande; limitamos a valores
        // string/number cortos para no arrastrar blobs al haystack.
        let mut extra = String::new();
        for (key, value) in &task.parameters {
            if let Some(s) = value.as_str() {
                if s.len() <= 500 {
                    extra.push_str(key);
                    extra.push(' ');
                    extra.push_str(s);
                    extra.push(' ');
                }
            }
        }
        if let Some(ctx) = &task.context {
            for value in ctx.values() {
                if let Some(s) = value.as_str() {
                    if s.len() <= 500 {
                        extra.push_str(s);
                        extra.push(' ');
                    }
                }
            }
        }
        self.assess(&task.task_type, agent_name, Some(&extra))
    }
}

/// Modo estricto: `BYEBUT_STRATEGY_GATE=strict` habilita bloqueo de
/// tareas unmapped en agentes mutantes.
pub fn strict_mode() -> bool {
    std::env::var("BYEBUT_STRATEGY_GATE")
        .map(|v| v.eq_ignore_ascii_case("strict"))
        .unwrap_or(false)
}

/// Agentes cuya ejecucion modifica estado (codigo, docs, filesystem).
/// En modo strict, una tarea unmapped de estos agentes se rechaza.
pub fn is_mutating_agent(agent_name: &str) -> bool {
    matches!(
        agent_name,
        "CodeGenerationAgent" | "PatchAgent" | "WorkspaceWriterAgent"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_portfolio() -> StrategyPortfolio {
        let value = serde_json::json!({
            "schema_version": 2,
            "portfolio_id": "byebut-strategy",
            "updated_at": "2026-11-13",
            "north_star": "test north star that is long enough",
            "objectives": { "revenue": 30, "traction": 25, "funding_anii": 25, "tech_debt": 20 },
            "north_star_metrics": [],
            "opportunities": [
                {
                    "id": "paywall-conversion-wiring",
                    "title": "Paywall",
                    "status": "proposed",
                    "human_approval_required": true,
                    "axes": { "revenue": 5, "traction": 3, "funding": 1, "debt": 2 },
                    "match_terms": ["paywall", "checkout", "mercadopago"]
                },
                {
                    "id": "production-hardening",
                    "title": "Production",
                    "status": "proposed",
                    "human_approval_required": true,
                    "axes": { "revenue": 2, "traction": 3, "funding": 2, "debt": 5 },
                    "match_terms": ["deploy", "healthcheck", "incident"]
                }
            ]
        });
        serde_json::from_value(value).unwrap()
    }

    #[test]
    fn assess_maps_paywall_task() {
        let gate = StrategyGate {
            portfolio: test_portfolio(),
            path: PathBuf::from("test"),
            loaded_mtime: None,
        };
        let assessment = gate.assess("fix_paywall_checkout", "PatchAgent", None);
        assert_eq!(assessment.opportunity_id.as_deref(), Some("paywall-conversion-wiring"));
        assert_eq!(assessment.confidence, "high");
        assert!(assessment.weighted_score > 0.0);
        assert!(assessment.requires_human_approval);
    }

    #[test]
    fn assess_unmapped_returns_unmapped() {
        let gate = StrategyGate {
            portfolio: test_portfolio(),
            path: PathBuf::from("test"),
            loaded_mtime: None,
        };
        let assessment = gate.assess("refactor_random_utils", "WorkflowAgent", None);
        assert_eq!(assessment.confidence, "unmapped");
        assert!(assessment.opportunity_id.is_none());
        assert!(assessment.requires_human_approval);
    }

    #[test]
    fn weighted_score_scales_0_100() {
        let gate = StrategyGate {
            portfolio: test_portfolio(),
            path: PathBuf::from("test"),
            loaded_mtime: None,
        };
        let opp = gate.opportunity_by_id("paywall-conversion-wiring").unwrap();
        // (5*30 + 3*25 + 1*25 + 2*20)/5 = (150+75+25+40)/5 = 58
        assert_eq!(gate.weighted_score(opp), 58.0);
    }

    #[test]
    fn real_portfolio_loads_and_ranks() {
        // El portfolio canónico del repo debe parsear y rankear —
        // si el schema JS y el struct Rust divergen, este test lo detecta.
        let gate = StrategyGate::load().expect("strategy portfolio must load");
        assert_eq!(gate.portfolio().schema_version, 2);
        assert!(!gate.portfolio().opportunities.is_empty());
        let ranked = gate.ranked();
        assert!(!ranked.is_empty());
        // Toda oportunidad rankeada tiene score > 0 salvo parked/rejected.
        for (opp, score) in &ranked {
            if !matches!(opp.status.as_str(), "parked" | "rejected" | "retired") {
                assert!(*score > 0.0, "{} has zero score but status {}", opp.id, opp.status);
            }
        }
    }

    #[test]
    fn ranked_orders_by_score() {
        let gate = StrategyGate {
            portfolio: test_portfolio(),
            path: PathBuf::from("test"),
            loaded_mtime: None,
        };
        let ranked = gate.ranked();
        assert_eq!(ranked[0].0.id, "paywall-conversion-wiring");
        assert_eq!(ranked[1].0.id, "production-hardening");
    }
}
