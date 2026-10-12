use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    Safe,
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum InterventionType {
    Observe,
    Nudge,
    Pause,
    Block,
    Escalate,
    Reward,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SelfNeedSignal {
    pub domain: String,
    pub score: f64,
    pub reason: String,
    pub priority: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionFabricInput {
    pub user_id: String,
    pub device_id: String,
    pub screen_time_minutes_today: u32,
    pub fatigue_score: f64,
    pub risk_score: f64,
    pub habit_streak_days: u32,
    pub co2_saved_grams: f64,
    pub app_category: String,
    pub current_hour: u8,
    pub security_risk: f64,
    pub content_risk: f64,
    pub compliance_risk: f64,
    pub last_intervention_minutes_ago: Option<u32>,
    pub is_parent_override_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionFabricAssessment {
    pub user_id: String,
    pub device_id: String,
    pub predicted_needs: Vec<SelfNeedSignal>,
    pub recommended_intervention: InterventionType,
    pub confidence: f64,
    pub risk_level: RiskLevel,
    pub reasoning: Vec<String>,
    pub requires_approval: bool,
    pub action_id: String,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Default)]
pub struct DecisionFabric;

impl DecisionFabric {
    pub fn new() -> Self {
        Self
    }

    pub fn assess(&self, input: &DecisionFabricInput) -> DecisionFabricAssessment {
        let screen_load = (input.screen_time_minutes_today as f64 / 240.0).clamp(0.0, 1.0);
        let fatigue = input.fatigue_score.clamp(0.0, 1.0);
        let risk = input.risk_score.clamp(0.0, 1.0);
        let security = input.security_risk.clamp(0.0, 1.0);
        let content = input.content_risk.clamp(0.0, 1.0);
        let compliance = input.compliance_risk.clamp(0.0, 1.0);
        let aggregated_risk =
            (risk * 0.4 + security * 0.35 + content * 0.15 + compliance * 0.1).clamp(0.0, 1.0);

        let mut predicted_needs = Vec::new();
        let mut reasoning = Vec::new();

        if fatigue > 0.72 {
            predicted_needs.push(SelfNeedSignal {
                domain: "wellbeing".to_string(),
                score: fatigue,
                reason: "Se detecta fatiga acumulada y riesgo de agotamiento digital".to_string(),
                priority: 1,
            });
            reasoning.push(
                "La fatiga supera el umbral operativo; requiere ajuste de carga.".to_string(),
            );
        }

        if screen_load > 0.75 {
            predicted_needs.push(SelfNeedSignal {
                domain: "screen_time".to_string(),
                score: screen_load,
                reason: "El tiempo de pantalla actual supera el patrón saludable".to_string(),
                priority: 2,
            });
            reasoning
                .push("El uso del dispositivo está por encima del rango recomendado.".to_string());
        }

        if security > 0.75 || content > 0.8 {
            predicted_needs.push(SelfNeedSignal {
                domain: "safety".to_string(),
                score: (security.max(content) * 1.0).clamp(0.0, 1.0),
                reason: "Hay un riesgo material de contenido o exposición insegura".to_string(),
                priority: 1,
            });
            reasoning.push("Se requiere interrumpir la actividad para reducir riesgo de seguridad o contenido.".to_string());
        }

        if input.habit_streak_days > 0 && input.habit_streak_days < 5 && aggregated_risk < 0.45 {
            predicted_needs.push(SelfNeedSignal {
                domain: "habit_reinforcement".to_string(),
                score: (5.0 - input.habit_streak_days as f64) / 5.0,
                reason: "Existe una oportunidad de reforzar buenos hábitos con menor fricción"
                    .to_string(),
                priority: 3,
            });
            reasoning.push(
                "La sesión es estable y el sistema puede reforzar el hábito sin bloquear."
                    .to_string(),
            );
        }

        let recommended_intervention =
            if aggregated_risk >= 0.82 || content >= 0.85 || security >= 0.82 {
                InterventionType::Block
            } else if aggregated_risk >= 0.65 || input.is_parent_override_active {
                InterventionType::Escalate
            } else if fatigue >= 0.7 || screen_load >= 0.8 {
                InterventionType::Pause
            } else if input.habit_streak_days > 0 && aggregated_risk < 0.45 {
                InterventionType::Reward
            } else if aggregated_risk >= 0.45 {
                InterventionType::Nudge
            } else {
                InterventionType::Observe
            };

        let risk_level = match aggregated_risk {
            value if value >= 0.82 => RiskLevel::Critical,
            value if value >= 0.65 => RiskLevel::High,
            value if value >= 0.4 => RiskLevel::Medium,
            value if value >= 0.2 => RiskLevel::Low,
            _ => RiskLevel::Safe,
        };

        let confidence = match recommended_intervention {
            InterventionType::Block => 0.96,
            InterventionType::Escalate => 0.9,
            InterventionType::Pause => 0.85,
            InterventionType::Reward => 0.8,
            InterventionType::Nudge => 0.74,
            InterventionType::Observe => 0.62,
        };

        let requires_approval = matches!(
            recommended_intervention,
            InterventionType::Block | InterventionType::Escalate
        );
        let action_id = match recommended_intervention {
            InterventionType::Block => "safety_block".to_string(),
            InterventionType::Escalate => "parent_review".to_string(),
            InterventionType::Pause => "gentle_pause".to_string(),
            InterventionType::Reward => "habit_reward".to_string(),
            InterventionType::Nudge => "gentle_nudge".to_string(),
            InterventionType::Observe => "monitor_only".to_string(),
        };

        DecisionFabricAssessment {
            user_id: input.user_id.clone(),
            device_id: input.device_id.clone(),
            predicted_needs,
            recommended_intervention,
            confidence,
            risk_level,
            reasoning,
            requires_approval,
            action_id,
            timestamp: Utc::now(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_when_security_and_content_risk_are_high() {
        let engine = DecisionFabric::new();
        let result = engine.assess(&DecisionFabricInput {
            user_id: "u-1".to_string(),
            device_id: "d-1".to_string(),
            screen_time_minutes_today: 210,
            fatigue_score: 0.6,
            risk_score: 0.4,
            habit_streak_days: 2,
            co2_saved_grams: 80.0,
            app_category: "social".to_string(),
            current_hour: 22,
            security_risk: 0.9,
            content_risk: 0.92,
            compliance_risk: 0.4,
            last_intervention_minutes_ago: Some(30),
            is_parent_override_active: false,
        });

        assert_eq!(result.recommended_intervention, InterventionType::Block);
        assert!(result.requires_approval);
        assert!(result.confidence > 0.9);
    }

    #[test]
    fn nudges_when_fatigue_is_high_but_risk_is_not_critical() {
        let engine = DecisionFabric::new();
        let result = engine.assess(&DecisionFabricInput {
            user_id: "u-2".to_string(),
            device_id: "d-2".to_string(),
            screen_time_minutes_today: 210,
            fatigue_score: 0.8,
            risk_score: 0.3,
            habit_streak_days: 4,
            co2_saved_grams: 120.0,
            app_category: "gaming".to_string(),
            current_hour: 20,
            security_risk: 0.2,
            content_risk: 0.3,
            compliance_risk: 0.2,
            last_intervention_minutes_ago: Some(15),
            is_parent_override_active: false,
        });

        assert_eq!(result.recommended_intervention, InterventionType::Pause);
    }

    #[test]
    fn rewards_when_the_user_is_stable_and_habit_reinforcement_has_value() {
        let engine = DecisionFabric::new();
        let result = engine.assess(&DecisionFabricInput {
            user_id: "u-3".to_string(),
            device_id: "d-3".to_string(),
            screen_time_minutes_today: 60,
            fatigue_score: 0.25,
            risk_score: 0.15,
            habit_streak_days: 3,
            co2_saved_grams: 30.0,
            app_category: "learning".to_string(),
            current_hour: 18,
            security_risk: 0.1,
            content_risk: 0.12,
            compliance_risk: 0.1,
            last_intervention_minutes_ago: Some(180),
            is_parent_override_active: false,
        });

        assert_eq!(result.recommended_intervention, InterventionType::Reward);
    }
}
