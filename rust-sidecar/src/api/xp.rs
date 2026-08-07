//! XP Calculator API endpoints

use actix_web::{web, HttpResponse, Responder};
use crate::modules::xp_calculator::{XpCalculator, XpCalculationParams, RewardValidation};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct CalculateXpRequest {
    base_xp: u32,
    multiplier: f64,
    streak_bonus: u32,
    difficulty_modifier: f64,
    time_of_day_modifier: f64,
    current_total_xp: u32,
}

#[derive(Deserialize)]
pub struct ValidateRewardRequest {
    user_id: String,
    reward_id: String,
    user_xp: u32,
}

#[derive(Serialize)]
struct RewardValidationResponse {
    user_id: String,
    reward_id: String,
    data: RewardValidation,
}

pub async fn calculate_xp(
    calculator: web::Data<XpCalculator>,
    req: web::Json<CalculateXpRequest>,
) -> impl Responder {
    let params = XpCalculationParams {
        base_xp: req.base_xp,
        multiplier: req.multiplier,
        streak_bonus: req.streak_bonus,
        difficulty_modifier: req.difficulty_modifier,
        time_of_day_modifier: req.time_of_day_modifier,
    };

    match calculator.calculate_xp(&params, req.current_total_xp) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn validate_reward(
    calculator: web::Data<XpCalculator>,
    req: web::Json<ValidateRewardRequest>,
) -> impl Responder {
    match calculator.validate_reward(&req.user_id, &req.reward_id, req.user_xp) {
        Ok(validation) => HttpResponse::Ok().json(RewardValidationResponse {
            user_id: req.user_id.clone(),
            reward_id: req.reward_id.clone(),
            data: validation,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn detect_cheating(
    calculator: web::Data<XpCalculator>,
    path: web::Path<String>,
) -> impl Responder {
    let user_id = path.into_inner();
    match calculator.detect_cheating(&user_id) {
        Ok(issues) => HttpResponse::Ok().json(serde_json::json!({
            "user_id": user_id,
            "detected_issues": issues
        })),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub fn xp_routes() -> actix_web::Scope {
    web::scope("/xp")
        .route("/calculate", web::post().to(calculate_xp))
        .route("/validate-reward", web::post().to(validate_reward))
        .route("/{user_id}/detect-cheating", web::get().to(detect_cheating))
}
