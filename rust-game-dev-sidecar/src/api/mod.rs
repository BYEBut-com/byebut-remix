//! API module - HTTP endpoints for Game Dev SDK

pub mod unity;
pub mod unreal;
pub mod godot;
pub mod assets;
pub mod casino;
pub mod casino_store;
pub mod intelligence;
pub mod history;
pub mod referrals;

use actix_web::web;

pub fn configure_routes(cfg: &mut web::ServiceConfig) {
    cfg
        // Casino games — ANTES del scope /api/v1/game-dev genérico:
        // actix entra al primer scope cuyo prefijo matchea.
        .service(
            web::scope("/api/v1/game-dev/casino")
                .route("/games", web::get().to(casino::list_games))
                .route("/games/generate", web::post().to(casino::generate_game))
                .route("/games/{id}", web::get().to(casino::get_game))
                .route("/games/{id}/play", web::post().to(casino::play_game))
                .route("/games/{id}/verify", web::post().to(casino::verify_round))
                .route("/games/{id}/cert", web::get().to(casino::game_cert))
                .route("/stats", web::get().to(casino::casino_stats))
                .route("/self-play", web::post().to(casino::self_play))
                .route("/self-play/learn", web::post().to(casino::self_play_learn))
                .route("/self-play/policy", web::get().to(casino::self_play_policy))
                // Export B2B: paquete descargable del juego (mismo set de
                // archivos que scripts/export_casino_package.mjs, inline).
                .route("/export/{game}", web::get().to(casino::export_game))
        )
        // Kinship — red de referidos multi-marca (links cruzados entre
        // identidades ByeBut). `/r/{code}` es redirect público (exento
        // del guard en main.rs); el resto requiere x-sidecar-key.
        .service(
            web::scope("/api/v1/referrals")
                .configure(referrals::configure_referral_routes)
        )
        // Unity-specific endpoints
        .service(
            web::scope("/api/v1/unity")
                .configure(unity::configure_unity_routes)
        )
        // Unreal-specific endpoints
        .service(
            web::scope("/api/v1/unreal")
                .configure(unreal::configure_unreal_routes)
        )
        // Godot-specific endpoints
        .service(
            web::scope("/api/v1/godot")
                .configure(godot::configure_godot_routes)
        )
        // General asset endpoints
        .service(
            web::scope("/api/v1/assets")
                .configure(assets::configure_assets_routes)
        )
        // Game-dev history + palette consistency
        // (design/translate/consistency base siguen en main.rs)
        .service(
            web::scope("/api/v1/game-dev")
                .configure(history::configure_history_routes)
                .route(
                    "/consistency/palette",
                    web::post().to(intelligence::check_palette_consistency),
                )
        );
}
