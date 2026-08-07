//! Habits API endpoints

use actix_web::{web, HttpResponse, Responder};
use crate::modules::habit_tracker::{HabitTracker, Habit, HabitCompletion, StreakInfo};
use chrono::Utc;
use serde::{Deserialize, Serialize};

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
    _tracker: web::Data<HabitTracker>,
    req: web::Json<CreateHabitRequest>,
) -> impl Responder {
    let habit = Habit {
        id: uuid::Uuid::new_v4().to_string(),
        user_id: req.user_id.clone(),
        name: req.name.clone(),
        category: req.category.clone(),
        xp_reward: req.xp_reward,
        target_frequency: req.target_frequency,
        created_at: Utc::now(),
    };

    HttpResponse::Ok().json(HabitResponse {
        id: habit.id.clone(),
        status: "created".to_string(),
        data: habit,
    })
}

pub async fn complete_habit(
    tracker: web::Data<HabitTracker>,
    req: web::Json<CompleteHabitRequest>,
) -> impl Responder {
    let habit = Habit {
        id: req.habit_id.clone(),
        user_id: req.user_id.clone(),
        name: "Test Habit".to_string(),
        category: "test".to_string(),
        xp_reward: 30,
        target_frequency: 7,
        created_at: Utc::now(),
    };

    match tracker.validate_completion(&habit, Utc::now()) {
        Ok(is_valid) => {
            if is_valid {
                let completion = HabitCompletion {
                    id: uuid::Uuid::new_v4().to_string(),
                    habit_id: req.habit_id.clone(),
                    user_id: req.user_id.clone(),
                    completed_at: Utc::now(),
                    verified: true,
                    xp_earned: 30,
                };
                HttpResponse::Ok().json(completion)
            } else {
                HttpResponse::BadRequest().json(serde_json::json!({
                    "error": "Habit completion validation failed"
                }))
            }
        }
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({
            "error": e.to_string()
        })),
    }
}

pub async fn get_streak(
    tracker: web::Data<HabitTracker>,
    path: web::Path<String>,
) -> impl Responder {
    let habit_id = path.into_inner();
    // TODO: Get user_id from auth context
    let user_id = "test_user".to_string();

    match tracker.calculate_streak(&habit_id, &user_id) {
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
