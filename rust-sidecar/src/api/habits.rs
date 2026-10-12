//! Habits API endpoints

use crate::modules::wellness_engine::{Habit, HabitCompletion, StreakInfo, WellnessEngine};
use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Deserialize)]
pub struct CreateHabitRequest {
    user_id: String,
    name: String,
    category: String,
    xp_reward: u32,
    target_frequency: u32,
}

#[derive(Deserialize)]
pub struct CompleteHabitRequest {
    habit_id: String,
    user_id: String,
}

#[derive(Serialize)]
struct HabitResponse {
    id: String,
    status: String,
    data: Habit,
}

#[derive(Serialize)]
struct StreakResponse {
    user_id: String,
    data: StreakInfo,
}

pub async fn create_habit(
    engine: web::Data<Arc<WellnessEngine>>,
    req: web::Json<CreateHabitRequest>,
) -> impl Responder {
    let habit = Habit {
        id: uuid::Uuid::new_v4().to_string(),
        user_id: req.user_id.clone(),
        name: req.name.clone(),
        category: req.category.clone(),
        xp_reward: req.xp_reward,
        target_frequency: req.target_frequency as u8,
        created_at: Utc::now(),
    };

    // Note: WellnessEngine is not wrapped in Arc Mutex in this simplified version
    // In production, use proper synchronization
    let engine_clone = (*engine).clone();

    match engine_clone.add_habit(habit.clone()) {
        Ok(_) => HttpResponse::Ok().json(HabitResponse {
            id: habit.id.clone(),
            status: "created".to_string(),
            data: habit,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn complete_habit(
    engine: web::Data<Arc<WellnessEngine>>,
    req: web::Json<CompleteHabitRequest>,
) -> impl Responder {
    let completion = HabitCompletion {
        id: uuid::Uuid::new_v4().to_string(),
        habit_id: req.habit_id.clone(),
        user_id: req.user_id.clone(),
        completed_at: Utc::now(),
        xp_earned: 0, // Will be calculated
        streak_increment: true,
    };

    let engine_clone = (*engine).clone();

    match engine_clone.complete_habit(completion.clone()) {
        Ok(xp) => {
            let mut response = completion;
            response.xp_earned = xp;
            HttpResponse::Ok().json(response)
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn get_streak(
    engine: web::Data<Arc<WellnessEngine>>,
    path: web::Path<String>,
) -> impl Responder {
    let habit_id = path.into_inner();
    // TODO [2026-10-10][devin]: Get user_id from auth context
    let user_id = "test_user".to_string();

    let engine_clone = (*engine).clone();

    match engine_clone.get_habit_streak(&habit_id) {
        Ok(streak) => HttpResponse::Ok().json(StreakResponse {
            user_id,
            data: streak,
        }),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub fn habit_routes() -> actix_web::Scope {
    web::scope("/habits")
        .route("", web::post().to(create_habit))
        .route("/complete", web::post().to(complete_habit))
        .route("/{habit_id}/streak", web::get().to(get_streak))
}
