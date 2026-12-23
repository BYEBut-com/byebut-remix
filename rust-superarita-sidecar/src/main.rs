mod animations;
mod arita_character;
mod byebut_metrics;
mod design;
mod environment;
mod materials;
mod physics;
mod predictive_suggestions;
mod scene;

use actix_web::{web, App as ActixApp, HttpResponse, HttpServer, Responder};
use bevy::prelude::*;
use design::{DesignSpec, EnvironmentEvaluation, Gait, OptimizeRequest};
use environment::{terrain_spec, EnvironmentSpec, TerrainId};
use physics::{
    compute_climb_metrics, compute_jump_test, compute_telemetry, RobotConfig, SimulationAction,
};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};

const DEFAULT_PORT: u16 = 8096;

fn sidecar_port() -> u16 {
    std::env::var("SUPERARITA_SIDECAR_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_PORT)
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct SceneState {
    appearance: String,
    action: String,
    height_m: f32,
    degraded: bool,
}

impl Default for SceneState {
    fn default() -> Self {
        Self {
            appearance: "human".to_string(),
            action: "idle".to_string(),
            height_m: 1.74,
            degraded: false,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct TelemetryRequest {
    config: Option<RobotConfig>,
    action: Option<SimulationAction>,
    faults: Option<Vec<String>>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum MeasurementSource {
    Simulated,
    EstimatedFromConfiguration,
    MeasuredLive,
    Unavailable,
    NotConnected,
}

#[derive(Serialize)]
struct TelemetrySources {
    robot_telemetry: MeasurementSource,
    stack_health: MeasurementSource,
    calibration_oracle: MeasurementSource,
    physical_sensors: MeasurementSource,
}

#[derive(Serialize)]
struct PhysicsSources {
    robot_physics: MeasurementSource,
    physical_sensors: MeasurementSource,
}

#[derive(Serialize)]
struct DesignSources {
    robot_physics: MeasurementSource,
    camera_coverage: MeasurementSource,
    physical_sensors: MeasurementSource,
}

fn telemetry_sources(oracle_available: bool) -> TelemetrySources {
    TelemetrySources {
        robot_telemetry: MeasurementSource::Simulated,
        stack_health: MeasurementSource::MeasuredLive,
        calibration_oracle: if oracle_available {
            MeasurementSource::MeasuredLive
        } else {
            MeasurementSource::Unavailable
        },
        physical_sensors: MeasurementSource::NotConnected,
    }
}

fn physics_sources() -> PhysicsSources {
    PhysicsSources {
        robot_physics: MeasurementSource::Simulated,
        physical_sensors: MeasurementSource::NotConnected,
    }
}

fn design_sources() -> DesignSources {
    DesignSources {
        robot_physics: MeasurementSource::Simulated,
        camera_coverage: MeasurementSource::EstimatedFromConfiguration,
        physical_sensors: MeasurementSource::NotConnected,
    }
}

struct AppState {
    // Arc compartido con el mundo Bevy (resource SceneBridge) — POST /api/scene
    // escribe acá y el sistema sync_scene_bridge lo vuelca a la escena 3D.
    scene_state: Arc<Mutex<SceneState>>,
}

async fn health() -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "healthy",
        "service": "rust-superarita-sidecar",
        "version": "0.1.0"
    }))
}

async fn update_scene(
    state: web::Data<AppState>,
    payload: web::Json<SceneState>,
) -> impl Responder {
    let mut scene = state.scene_state.lock().unwrap();
    *scene = payload.into_inner();
    HttpResponse::Ok().json(serde_json::json!({
        "status": "updated",
        "scene": *scene
    }))
}

async fn get_scene(state: web::Data<AppState>) -> impl Responder {
    let scene = state.scene_state.lock().unwrap();
    HttpResponse::Ok().json(serde_json::json!({
        "scene": *scene
    }))
}

/// Física simulada más métricas en vivo del stack ByeBut (sweep :8080-:8094,
/// Oráculo :8087). Sidecars caídos se reportan como faults → health_gate.
async fn telemetry_with_stack(
    config: &RobotConfig,
    action: SimulationAction,
    faults: &[String],
) -> physics::ComputedTelemetry {
    let mut telemetry = compute_telemetry(config, action, faults);
    let snap = byebut_metrics::collect().await;

    for port in &snap.down_sidecars {
        telemetry
            .bye_but
            .active_faults
            .push(format!("sidecar_down:{port}"));
    }
    telemetry.bye_but.sidecar_p50_ms = snap.p50_ms;
    telemetry.bye_but.sidecar_sweep_ms = Some(snap.sweep_ms);
    telemetry.bye_but.sidecar_sweep_passed = Some(snap.passed);
    telemetry.bye_but.sidecar_sweep_total = Some(snap.total);
    telemetry.bye_but.sidecar_skew_ms = snap.skew_ms;
    telemetry.bye_but.health_gate = physics::evaluate_health_gate(&telemetry.bye_but.active_faults);
    if let Some(oracle) = snap.oracle {
        telemetry.bye_but.oracle = oracle;
    }
    telemetry
}

async fn get_telemetry(payload: web::Json<TelemetryRequest>) -> impl Responder {
    let config = payload.config.clone().unwrap_or_default();
    let action = payload.action.unwrap_or(SimulationAction::Idle);
    let faults = payload.faults.clone().unwrap_or_default();

    let telemetry = telemetry_with_stack(&config, action, &faults).await;
    let measurement_sources = telemetry_sources(telemetry.bye_but.oracle.brier_score.is_some());
    HttpResponse::Ok().json(serde_json::json!({
        "telemetry": telemetry,
        "measurement_sources": measurement_sources,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn get_jump_test(payload: web::Json<Option<RobotConfig>>) -> impl Responder {
    let config = payload.into_inner().unwrap_or_default();
    let result = compute_jump_test(&config);
    HttpResponse::Ok().json(serde_json::json!({
        "jump_test": result,
        "measurement_sources": physics_sources(),
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn get_climb_metrics(payload: web::Json<Option<RobotConfig>>) -> impl Responder {
    let config = payload.into_inner().unwrap_or_default();
    let (grip_force_n, safety_factor) = compute_climb_metrics(&config);
    HttpResponse::Ok().json(serde_json::json!({
        "grip_force_n": grip_force_n,
        "safety_factor": safety_factor,
        "measurement_sources": physics_sources(),
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn get_suggestions(payload: web::Json<TelemetryRequest>) -> impl Responder {
    let config = payload.config.clone().unwrap_or_default();
    let action = payload.action.unwrap_or(SimulationAction::Idle);
    let faults = payload.faults.clone().unwrap_or_default();

    let telemetry = telemetry_with_stack(&config, action, &faults).await;
    let suggestions = predictive_suggestions::generate_suggestions(&config, &telemetry, action);
    let measurement_sources = telemetry_sources(telemetry.bye_but.oracle.brier_score.is_some());

    HttpResponse::Ok().json(serde_json::json!({
        "suggestions": suggestions,
        "measurement_sources": measurement_sources,
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

#[derive(Debug, Deserialize)]
struct EnvironmentEvalRequest {
    design: Option<DesignSpec>,
    environment: EnvironmentSpec,
    gait: Option<Gait>,
    design_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct DesignBatchRequest {
    designs: Vec<DesignSpec>,
    environment: EnvironmentSpec,
    gait: Option<Gait>,
}

async fn get_terrain_catalog() -> impl Responder {
    let terrains: Vec<_> = TerrainId::ALL
        .iter()
        .map(|t| {
            let s = terrain_spec(*t);
            serde_json::json!({
                "id": s.id,
                "label": s.label,
                "friction": s.friction,
                "sinkage_resistance": s.sinkage_resistance,
                "grip": s.grip,
                "stability_factor": s.stability_factor,
                "speed_factor": s.speed_factor,
                "is_water": s.is_water,
                "notes": s.notes,
            })
        })
        .collect();
    HttpResponse::Ok().json(serde_json::json!({
        "terrains": terrains,
        "gravity_presets": environment::GRAVITY_PRESETS,
    }))
}

async fn post_environment_evaluate(payload: web::Json<EnvironmentEvalRequest>) -> impl Responder {
    let design = payload.design.clone().unwrap_or_default();
    let gait = payload.gait.unwrap_or(Gait::Walk);
    let eval: EnvironmentEvaluation =
        design::evaluate_design(&design, &payload.environment, gait, payload.design_name.clone());
    HttpResponse::Ok().json(serde_json::json!({
        "evaluation": eval,
        "measurement_sources": design_sources(),
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn post_design_evaluate_batch(payload: web::Json<DesignBatchRequest>) -> impl Responder {
    let gait = payload.gait.unwrap_or(Gait::Walk);
    let results: Vec<EnvironmentEvaluation> = payload
        .designs
        .iter()
        .enumerate()
        .map(|(i, d)| {
            design::evaluate_design(d, &payload.environment, gait, Some(format!("design-{i}")))
        })
        .collect();
    HttpResponse::Ok().json(serde_json::json!({
        "evaluations": results,
        "measurement_sources": design_sources(),
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

async fn post_design_optimize(payload: web::Json<OptimizeRequest>) -> impl Responder {
    let response = design::optimize(&payload);
    HttpResponse::Ok().json(serde_json::json!({
        "optimization": response,
        "measurement_sources": design_sources(),
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn telemetry_provenance_distinguishes_live_oracle_from_missing_data() {
        assert_eq!(
            telemetry_sources(true).calibration_oracle,
            MeasurementSource::MeasuredLive
        );
        assert_eq!(
            telemetry_sources(false).calibration_oracle,
            MeasurementSource::Unavailable
        );
        assert_eq!(
            telemetry_sources(false).robot_telemetry,
            MeasurementSource::Simulated
        );

        let serialized = serde_json::to_value(telemetry_sources(false)).unwrap();
        assert_eq!(serialized["robot_telemetry"], "simulated");
        assert_eq!(serialized["calibration_oracle"], "unavailable");
    }

    #[test]
    fn design_provenance_marks_camera_coverage_as_configuration_based() {
        let sources = design_sources();

        assert_eq!(
            sources.camera_coverage,
            MeasurementSource::EstimatedFromConfiguration
        );
        assert_eq!(sources.physical_sensors, MeasurementSource::NotConnected);

        let serialized = serde_json::to_value(sources).unwrap();
        assert_eq!(
            serialized["camera_coverage"],
            "estimated_from_configuration"
        );
        assert_eq!(serialized["physical_sensors"], "not_connected");
    }
}

fn http_server(app_state: web::Data<AppState>) {
    let sys = actix_web::rt::System::new();
    sys.block_on(async move {
        let port = sidecar_port();
        // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
        // auto-remediate lo libere en vez de crashear (el thread no puede return Err).
        {
            let mut bind_attempts = 0u32;
            loop {
                match std::net::TcpListener::bind(("127.0.0.1", port)) {
                    Ok(listener) => {
                        drop(listener);
                        break;
                    }
                    Err(e)
                        if e.kind() == std::io::ErrorKind::AddrInUse && bind_attempts < 45 =>
                    {
                        bind_attempts += 1;
                        tracing::warn!(attempt = bind_attempts, "puerto ocupado (posible huérfano) — reintento en 2s (máx 90s)");
                        tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                    }
                    Err(e) => panic!("bind SuperARITA HTTP port: {e}"),
                }
            }
        }

        let server = HttpServer::new(move || {
            ActixApp::new()
                .app_data(app_state.clone())
                .route("/health", web::get().to(health))
                .route("/api/scene", web::get().to(get_scene))
                .route("/api/scene", web::post().to(update_scene))
                .route("/api/telemetry", web::post().to(get_telemetry))
                .route("/api/jump-test", web::post().to(get_jump_test))
                .route("/api/climb-metrics", web::post().to(get_climb_metrics))
                .route("/api/suggestions", web::post().to(get_suggestions))
                .route("/api/terrain-catalog", web::get().to(get_terrain_catalog))
                .route("/api/environment/evaluate", web::post().to(post_environment_evaluate))
                .route("/api/design/evaluate-batch", web::post().to(post_design_evaluate_batch))
                .route("/api/design/optimize", web::post().to(post_design_optimize))
        })
        .bind(("127.0.0.1", port))
        .expect("bind SuperARITA HTTP port");

        tracing::info!("SuperARITA HTTP server on http://127.0.0.1:{}", port);
        let _ = server.run().await;
    });
}

fn bevy_main(scene_shared: Arc<Mutex<SceneState>>) {
    let mut app = bevy::prelude::App::new();
    let plugins = DefaultPlugins
        .build()
        .disable::<bevy::log::LogPlugin>()
        .finish(&mut app);
    app.insert_resource(scene::SceneBridge(scene_shared));
    app.add_plugins(plugins)
        .add_plugins(scene::ScenePlugin)
        .run();
}

fn window_enabled() -> bool {
    // Headless por defecto: el sidecar corre como servicio PM2 y la ventana
    // Bevy/winit no debe abrirse en el escritorio del usuario. Para dev local
    // con gemelo 3D: SUPERARITA_WINDOW=1.
    std::env::var("SUPERARITA_WINDOW")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false)
}

fn main() {
    tracing_subscriber::fmt::init();

    let scene_shared = Arc::new(Mutex::new(SceneState::default()));
    let app_state = web::Data::new(AppState {
        scene_state: scene_shared.clone(),
    });

    if window_enabled() {
        // winit/Bevy exige el main thread en Windows; Actix va en un thread propio.
        std::thread::spawn(move || http_server(app_state));
        bevy_main(scene_shared);
    } else {
        tracing::info!("SuperARITA headless: solo API HTTP (sin ventana Bevy)");
        http_server(app_state);
    }
}
