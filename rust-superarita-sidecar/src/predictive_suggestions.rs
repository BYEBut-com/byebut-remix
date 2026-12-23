//! Sistema de sugerencias predictivas para SuperARITA.
//!
//! Combina métricas del robot (física QDD) con métricas del stack ByeBut
//! para generar sugerencias contextuales sobre qué mejorar o qué viene.

use crate::physics::{ComputedTelemetry, RobotConfig, SimulationAction};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Suggestion {
    pub id: String,
    pub title: String,
    pub description: String,
    pub priority: String,
    pub category: String,
    pub metrics_basis: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuggestionResponse {
    pub suggestions: Vec<Suggestion>,
    pub generated_at: String,
    pub context: SuggestionContext,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SuggestionContext {
    pub action: String,
    pub health_gate: String,
    pub system_load_pct: f32,
    pub battery_charge_pct: f32,
    pub max_joint_temp_c: f32,
}

pub fn generate_suggestions(
    config: &RobotConfig,
    telemetry: &ComputedTelemetry,
    action: SimulationAction,
) -> SuggestionResponse {
    let mut suggestions = Vec::new();

    // 1. Health-Gate degraded
    if telemetry.bye_but.health_gate == "DEGRADED" {
        suggestions.push(Suggestion {
            id: "health-gate-degraded".to_string(),
            title: "Resolver fallas activas del Health-Gate".to_string(),
            description: format!(
                "El Health-Gate está en estado DEGRADED con {} falla(s) activa(s). Revisar telemetría y reparar antes de continuar operaciones críticas.",
                telemetry.bye_but.active_faults.len()
            ),
            priority: "critical".to_string(),
            category: "safety".to_string(),
            metrics_basis: vec!["health_gate".to_string(), "active_faults".to_string()],
        });
    }

    // 2. Alta temperatura en articulaciones
    if telemetry.max_joint_temp_c > 65.0 {
        suggestions.push(Suggestion {
            id: "thermal-warning".to_string(),
            title: "Temperatura de articulaciones elevada".to_string(),
            description: format!(
                "La temperatura máxima de articulaciones es {:.1}°C. Considerar activar modo eco o reducir carga para evitar sobrecalentamiento.",
                telemetry.max_joint_temp_c
            ),
            priority: "high".to_string(),
            category: "thermal".to_string(),
            metrics_basis: vec!["max_joint_temp_c".to_string()],
        });
    }

    // 3. Batería baja
    if config.battery_charge_pct < 20.0 {
        suggestions.push(Suggestion {
            id: "battery-low".to_string(),
            title: "Batería con carga baja".to_string(),
            description: format!(
                "La batería está al {:.0}% de carga. Planificar recarga o activar modo de ahorro de energía.",
                config.battery_charge_pct
            ),
            priority: "high".to_string(),
            category: "energy".to_string(),
            metrics_basis: vec!["battery_charge_pct".to_string()],
        });
    }

    // 4. Autonomía crítica
    if telemetry.autonomy_min < 15.0 {
        suggestions.push(Suggestion {
            id: "autonomy-critical".to_string(),
            title: "Autonomía crítica de batería".to_string(),
            description: format!(
                "Con el consumo actual ({:.0}W), la autonomía estimada es de {:.1} minutos. Considerar optimizar consumo o recargar.",
                telemetry.instant_power_w, telemetry.autonomy_min
            ),
            priority: "critical".to_string(),
            category: "energy".to_string(),
            metrics_basis: vec!["autonomy_min".to_string(), "instant_power_w".to_string()],
        });
    }

    // 5. Alta carga del sistema
    if telemetry.system_load_pct > 85.0 {
        suggestions.push(Suggestion {
            id: "high-system-load".to_string(),
            title: "Carga del sistema elevada".to_string(),
            description: format!(
                "La carga del sistema está al {:.0}%. Evaluar reducir intensidad de la acción actual o activar modo de recuperación.",
                telemetry.system_load_pct
            ),
            priority: "medium".to_string(),
            category: "performance".to_string(),
            metrics_basis: vec!["system_load_pct".to_string()],
        });
    }

    // 6. Sugerencia basada en acción actual
    match action {
        SimulationAction::Jump => {
            if let Some(brier_score) = telemetry
                .bye_but
                .oracle
                .brier_score
                .filter(|score| *score > 0.1)
            {
                suggestions.push(Suggestion {
                    id: "oracle-jump-risk".to_string(),
                    title: "Riesgo elevado en salto según Oráculo".to_string(),
                    description: format!(
                        "El Oráculo reporta Brier score de {:.3} durante salto. Considerar verificar margen de torque antes de saltos repetidos.",
                        brier_score
                    ),
                    priority: "medium".to_string(),
                    category: "prediction".to_string(),
                    metrics_basis: vec!["oracle.brier_score".to_string()],
                });
            }
        }
        SimulationAction::Dance => {
            suggestions.push(Suggestion {
                id: "dance-optimization".to_string(),
                title: "Optimización de baile".to_string(),
                description: "El baile consume aproximadamente 2.65x la potencia base. Considerar reducir BPM para extender autonomía.".to_string(),
                priority: "low".to_string(),
                category: "optimization".to_string(),
                metrics_basis: vec!["instant_power_w".to_string()],
            });
        }
        SimulationAction::Climb => {
            if telemetry.bye_but.health_gate == "HEALTHY" {
                suggestions.push(Suggestion {
                    id: "climb-safety-check".to_string(),
                    title: "Verificación de seguridad en escalada".to_string(),
                    description: "Antes de escalada prolongada, verificar factor de seguridad de agarre y torque de rodillas.".to_string(),
                    priority: "medium".to_string(),
                    category: "safety".to_string(),
                    metrics_basis: vec!["health_gate".to_string()],
                });
            }
        }
        _ => {}
    }

    // 7. Stack ByeBut - latencia
    if let Some(sweep_ms) = telemetry
        .bye_but
        .sidecar_sweep_ms
        .filter(|sweep_ms| *sweep_ms > 20.0)
    {
        let p50 = telemetry
            .bye_but
            .sidecar_p50_ms
            .map(|p50_ms| format!("{p50_ms:.1}ms"))
            .unwrap_or_else(|| "sin muestra".to_string());
        suggestions.push(Suggestion {
            id: "sidecar-latency".to_string(),
            title: "Latencia de sidecars elevada".to_string(),
            description: format!(
                "El sweep de sidecars está tardando {sweep_ms:.1}ms (p50: {p50}). Revisar carga de los sidecars Rust."
            ),
            priority: "medium".to_string(),
            category: "infrastructure".to_string(),
            metrics_basis: vec!["sidecar_sweep_ms".to_string(), "sidecar_p50_ms".to_string()],
        });
    }

    // 8. Eco mode suggestion
    if !config.eco_mode && telemetry.instant_power_w > 200.0 {
        suggestions.push(Suggestion {
            id: "eco-mode-suggest".to_string(),
            title: "Considerar activar modo eco".to_string(),
            description: format!(
                "El consumo actual ({:.0}W) podría reducirse ~26% con modo eco activado, extendiendo autonomía.",
                telemetry.instant_power_w
            ),
            priority: "low".to_string(),
            category: "optimization".to_string(),
            metrics_basis: vec!["instant_power_w".to_string(), "eco_mode".to_string()],
        });
    }

    SuggestionResponse {
        suggestions,
        generated_at: chrono::Utc::now().to_rfc3339(),
        context: SuggestionContext {
            action: action.to_string(),
            health_gate: telemetry.bye_but.health_gate.clone(),
            system_load_pct: telemetry.system_load_pct,
            battery_charge_pct: config.battery_charge_pct,
            max_joint_temp_c: telemetry.max_joint_temp_c,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_calibration_data_does_not_create_oracle_risk_suggestion() {
        let config = RobotConfig::default();
        let telemetry = crate::physics::compute_telemetry(&config, SimulationAction::Jump, &[]);

        let response = generate_suggestions(&config, &telemetry, SimulationAction::Jump);

        assert!(
            response
                .suggestions
                .iter()
                .all(|suggestion| suggestion.id != "oracle-jump-risk")
        );
    }
}
