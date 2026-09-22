use actix_web::{web, HttpResponse, Responder};
use serde::{Deserialize, Serialize};

use crate::modules::decision_fabric::{DecisionFabric, DecisionFabricInput};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionFabricRequest {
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

pub async fn decision_fabric_handler(
    req: web::Json<DecisionFabricRequest>,
) -> impl Responder {
    let engine = DecisionFabric::new();

    let input = DecisionFabricInput {
        user_id: req.user_id.clone(),
        device_id: req.device_id.clone(),
        screen_time_minutes_today: req.screen_time_minutes_today,
        fatigue_score: req.fatigue_score,
        risk_score: req.risk_score,
        habit_streak_days: req.habit_streak_days,
        co2_saved_grams: req.co2_saved_grams,
        app_category: req.app_category.clone(),
        current_hour: req.current_hour,
        security_risk: req.security_risk,
        content_risk: req.content_risk,
        compliance_risk: req.compliance_risk,
        last_intervention_minutes_ago: req.last_intervention_minutes_ago,
        is_parent_override_active: req.is_parent_override_active,
    };

    HttpResponse::Ok().json(engine.assess(&input))
}

pub fn decision_fabric_routes() -> actix_web::Scope {
    web::scope("/decision-fabric")
        .route("", web::post().to(decision_fabric_handler))
}
