//! Biomimesis Simulator API
//!
//! REST endpoints for cellular structure generation and persistence:
//!
//! - POST /api/v1/biomimesis/simulate     → run simulation, persist to generated_apps
//! - POST /api/v1/biomimesis/generate-app → run simulation + full GeneratedApp record
//! - GET  /api/v1/biomimesis/results/:id  → retrieve persisted result
//! - GET  /api/v1/biomimesis/health       → liveness probe

use actix_web::{web, HttpResponse};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use uuid::Uuid;

use crate::modules::batch_persistence::BatchPersistence;
use crate::modules::biological::biomimesis_simulator::{
    BiomimesisSimulator, BiomimeticSimulationResult, BiomimeticStructureType, SimulationConfig,
};
use crate::modules::database_service::{DatabaseService, GeneratedAppRecord};

// ============================================================================
// REQUEST / RESPONSE SHAPES
// ============================================================================

/// Accepted structure type names (case-insensitive mapping)
fn parse_structure_type(s: &str) -> Option<BiomimeticStructureType> {
    match s.to_lowercase().as_str() {
        "gyroid" | "gyroid_tpms" => Some(BiomimeticStructureType::GyroidTpms),
        "diamond" | "diamond_tpms" => Some(BiomimeticStructureType::DiamondTpms),
        "honeycomb" | "hexagonal_honeycomb" => Some(BiomimeticStructureType::HexagonalHoneycomb),
        "voronoi" | "trabecular" | "trabecular_voronoi" => {
            Some(BiomimeticStructureType::TrabecularVoronoi)
        }
        "turing" | "reaction_diffusion" | "turing_reaction_diffusion" => {
            Some(BiomimeticStructureType::TuringReactionDiffusion)
        }
        _ => None,
    }
}

#[derive(Debug, Deserialize)]
pub struct SimulateRequest {
    #[serde(default = "default_structure_type")]
    pub structure_type: String,
    #[serde(default = "default_grid")]
    pub grid_width: usize,
    #[serde(default = "default_grid")]
    pub grid_height: usize,
    #[serde(default = "default_cell_density")]
    pub cell_density: f64,
    #[serde(default = "default_wall_thickness")]
    pub wall_thickness: f64,
    #[serde(default = "default_turing_feed")]
    pub turing_feed_rate: f64,
    #[serde(default = "default_turing_kill")]
    pub turing_kill_rate: f64,
    #[serde(default = "default_iterations")]
    pub iterations: usize,
    #[serde(default)]
    pub persist: bool,
    #[serde(default)]
    pub user_id: String,
}

fn default_structure_type() -> String {
    "gyroid".to_string()
}
fn default_grid() -> usize {
    64
}
fn default_cell_density() -> f64 {
    0.35
}
fn default_wall_thickness() -> f64 {
    1.2
}
fn default_turing_feed() -> f64 {
    0.055
}
fn default_turing_kill() -> f64 {
    0.062
}
fn default_iterations() -> usize {
    150
}

#[derive(Debug, Deserialize)]
pub struct GenerateAppRequest {
    pub app_name: String,
    #[serde(default = "default_structure_type")]
    pub structure_type: String,
    #[serde(default = "default_grid")]
    pub grid_width: usize,
    #[serde(default = "default_grid")]
    pub grid_height: usize,
    #[serde(default = "default_cell_density")]
    pub cell_density: f64,
    #[serde(default = "default_wall_thickness")]
    pub wall_thickness: f64,
    #[serde(default = "default_turing_feed")]
    pub turing_feed_rate: f64,
    #[serde(default = "default_turing_kill")]
    pub turing_kill_rate: f64,
    #[serde(default = "default_iterations")]
    pub iterations: usize,
    #[serde(default)]
    pub user_id: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Serialize)]
pub struct MetricsDto {
    pub porosity: f64,
    pub relative_density: f64,
    pub relative_elastic_modulus: f64,
    pub energy_absorption_index: f64,
    pub surface_to_volume_ratio: f64,
    pub efficiency_score: f64,
}

#[derive(Debug, Serialize)]
pub struct SimulateResponse {
    pub simulation_id: String,
    pub structure_type: String,
    pub width: usize,
    pub height: usize,
    pub metrics: MetricsDto,
    pub persisted: bool,
    pub generated_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub binary_lattice_preview: Option<Vec<Vec<u8>>>,
}

// ============================================================================
// SHARED APPLICATION STATE
// ============================================================================

pub struct BiomimesisAppState {
    pub batch_persistence: Arc<BatchPersistence>,
    pub db_service: Arc<DatabaseService>,
}

// ============================================================================
// HANDLERS
// ============================================================================

pub async fn simulate_handler(
    body: web::Json<SimulateRequest>,
    state: web::Data<Arc<BiomimesisAppState>>,
) -> HttpResponse {
    let req = body.into_inner();

    let structure_type = match parse_structure_type(&req.structure_type) {
        Some(t) => t,
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid structure_type",
                "valid_values": ["gyroid", "diamond", "honeycomb", "voronoi", "turing"]
            }));
        }
    };

    if req.grid_width == 0 || req.grid_height == 0 || req.grid_width > 512 || req.grid_height > 512
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "grid dimensions must be between 1 and 512"
        }));
    }

    let config = SimulationConfig {
        grid_width: req.grid_width,
        grid_height: req.grid_height,
        cell_density: req.cell_density.clamp(0.01, 0.99),
        wall_thickness: req.wall_thickness.clamp(0.1, 10.0),
        structure_type,
        turing_feed_rate: req.turing_feed_rate,
        turing_kill_rate: req.turing_kill_rate,
        iterations: req.iterations.min(2000),
    };

    tracing::info!(
        "[Biomimesis] Running {:?} simulation ({}x{})",
        config.structure_type,
        config.grid_width,
        config.grid_height
    );

    let result: BiomimeticSimulationResult =
        match tokio::task::spawn_blocking(move || BiomimesisSimulator::simulate(&config)).await {
            Ok(r) => r,
            Err(e) => {
                tracing::error!("[Biomimesis] spawn_blocking panicked: {:?}", e);
                return HttpResponse::InternalServerError().json(serde_json::json!({
                    "error": "simulation panicked", "details": format!("{:?}", e)
                }));
            }
        };

    let simulation_id = Uuid::new_v4().to_string();
    let mut persisted = false;

    if req.persist {
        let user_id = if req.user_id.is_empty() {
            "00000000-0000-0000-0000-000000000000".to_string()
        } else {
            req.user_id.clone()
        };

        let app_record = build_app_record(
            simulation_id.clone(),
            user_id,
            format!("biomimesis-{}", &req.structure_type),
            format!(
                "Biomimetic {:?} simulation ({}x{})",
                result.structure_type, result.width, result.height
            ),
            &result,
        );

        match state.batch_persistence.queue_app(app_record).await {
            Ok(_) => {
                if let Err(e) = state.batch_persistence.flush_batch().await {
                    tracing::warn!("[Biomimesis] Flush failed: {}", e);
                } else {
                    persisted = true;
                }
            }
            Err(e) => tracing::warn!("[Biomimesis] Queue failed: {}", e),
        }
    }

    let response = SimulateResponse {
        simulation_id,
        structure_type: format!("{:?}", result.structure_type),
        width: result.width,
        height: result.height,
        metrics: MetricsDto {
            porosity: result.metrics.porosity,
            relative_density: result.metrics.relative_density,
            relative_elastic_modulus: result.metrics.relative_elastic_modulus,
            energy_absorption_index: result.metrics.energy_absorption_index,
            surface_to_volume_ratio: result.metrics.surface_to_volume_ratio,
            efficiency_score: result.metrics.efficiency_score,
        },
        persisted,
        generated_at: result.generated_at.clone(),
        binary_lattice_preview: Some(
            result
                .binary_lattice
                .into_iter()
                .take(16)
                .map(|row| row.into_iter().take(16).collect())
                .collect(),
        ),
    };

    HttpResponse::Ok().json(response)
}

pub async fn generate_app_handler(
    body: web::Json<GenerateAppRequest>,
    state: web::Data<Arc<BiomimesisAppState>>,
) -> HttpResponse {
    let req = body.into_inner();

    if req.app_name.trim().is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "app_name must not be empty"
        }));
    }

    let structure_type = match parse_structure_type(&req.structure_type) {
        Some(t) => t,
        None => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "error": "invalid structure_type",
                "valid_values": ["gyroid", "diamond", "honeycomb", "voronoi", "turing"]
            }));
        }
    };

    if req.grid_width == 0 || req.grid_height == 0 || req.grid_width > 512 || req.grid_height > 512
    {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "error": "grid dimensions must be between 1 and 512"
        }));
    }

    let config = SimulationConfig {
        grid_width: req.grid_width,
        grid_height: req.grid_height,
        cell_density: req.cell_density.clamp(0.01, 0.99),
        wall_thickness: req.wall_thickness.clamp(0.1, 10.0),
        structure_type,
        turing_feed_rate: req.turing_feed_rate,
        turing_kill_rate: req.turing_kill_rate,
        iterations: req.iterations.min(2000),
    };

    tracing::info!(
        "[Biomimesis] Generating app '{}' with {:?}",
        req.app_name,
        config.structure_type
    );

    let result: BiomimeticSimulationResult =
        match tokio::task::spawn_blocking(move || BiomimesisSimulator::simulate(&config)).await {
            Ok(r) => r,
            Err(e) => {
                return HttpResponse::InternalServerError().json(serde_json::json!({
                    "error": "simulation panicked", "details": format!("{:?}", e)
                }));
            }
        };

    let app_id = Uuid::new_v4().to_string();
    let user_id = if req.user_id.is_empty() {
        "00000000-0000-0000-0000-000000000000".to_string()
    } else {
        req.user_id.clone()
    };

    let description = if req.description.is_empty() {
        format!(
            "Biomimetic {} app — {:?} structure ({}x{}) — efficiency {:.1}%",
            req.app_name,
            result.structure_type,
            result.width,
            result.height,
            result.metrics.efficiency_score
        )
    } else {
        req.description.clone()
    };

    let app_record = build_app_record(
        app_id.clone(),
        user_id.clone(),
        req.app_name.clone(),
        description.clone(),
        &result,
    );

    let persisted = match state.db_service.save_generated_app(&app_record).await {
        Ok(saved_id) => {
            tracing::info!(
                "[Biomimesis] App {} persisted (saved_id={})",
                app_id,
                saved_id
            );
            true
        }
        Err(e) => {
            tracing::error!("[Biomimesis] Persistence failed for {}: {}", app_id, e);
            false
        }
    };

    HttpResponse::Ok().json(serde_json::json!({
        "id": app_id,
        "app_name": req.app_name,
        "description": description,
        "template": "biomimesis",
        "structure_type": format!("{:?}", result.structure_type),
        "status": if persisted { "generated" } else { "error" },
        "persisted": persisted,
        "metrics": {
            "porosity": result.metrics.porosity,
            "relative_density": result.metrics.relative_density,
            "relative_elastic_modulus": result.metrics.relative_elastic_modulus,
            "energy_absorption_index": result.metrics.energy_absorption_index,
            "surface_to_volume_ratio": result.metrics.surface_to_volume_ratio,
            "efficiency_score": result.metrics.efficiency_score,
        },
        "generated_at": result.generated_at,
        "download_url": format!("/api/v1/biomimesis/results/{}", app_id),
    }))
}

pub async fn get_result_handler(
    path: web::Path<String>,
    state: web::Data<Arc<BiomimesisAppState>>,
) -> HttpResponse {
    let id = path.into_inner();
    match state.db_service.get_generated_app(&id).await {
        Ok(Some(app)) => HttpResponse::Ok().json(app),
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "simulation result not found", "id": id
        })),
        Err(e) => {
            tracing::error!("[Biomimesis] DB fetch error for {}: {}", id, e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": "failed to fetch result", "details": format!("{}", e)
            }))
        }
    }
}

pub async fn health_handler() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "status": "ok",
        "module": "biomimesis_simulator",
        "supported_structures": ["gyroid", "diamond", "honeycomb", "voronoi", "turing"],
        "max_grid": 512,
        "persistence": "batch_persistence -> generated_apps"
    }))
}

// ============================================================================
// ROUTE REGISTRATION
// ============================================================================

pub fn configure_biomimesis_routes(cfg: &mut web::ServiceConfig) {
    cfg.route("/simulate", web::post().to(simulate_handler))
        .route("/generate-app", web::post().to(generate_app_handler))
        .route("/results/{id}", web::get().to(get_result_handler))
        .route("/health", web::get().to(health_handler));
}

// ============================================================================
// HELPERS
// ============================================================================

fn build_app_record(
    id: String,
    user_id: String,
    app_name: String,
    description: String,
    result: &BiomimeticSimulationResult,
) -> GeneratedAppRecord {
    let generated_files = serde_json::json!({
        "biomimesis_result.json": serde_json::to_string_pretty(result).unwrap_or_default(),
        "README.md": format!(
            "# {}\n\nGenerated by ByeBut Biomimesis Simulator\n\n## Structure\n{:?}\n\n## Metrics\n- Porosity: {:.3}\n- Elastic Modulus (relative): {:.3}\n- Efficiency Score: {:.1}%\n\nGenerated at: {}\n",
            app_name, result.structure_type, result.metrics.porosity,
            result.metrics.relative_elastic_modulus, result.metrics.efficiency_score, result.generated_at
        ),
    });

    let manifest = serde_json::json!({
        "name": app_name,
        "template": "biomimesis",
        "version": "0.1.0",
        "structure_type": format!("{:?}", result.structure_type),
        "grid": { "width": result.width, "height": result.height },
        "metrics": {
            "porosity": result.metrics.porosity,
            "relative_density": result.metrics.relative_density,
            "relative_elastic_modulus": result.metrics.relative_elastic_modulus,
            "energy_absorption_index": result.metrics.energy_absorption_index,
            "surface_to_volume_ratio": result.metrics.surface_to_volume_ratio,
            "efficiency_score": result.metrics.efficiency_score,
        },
        "generated_timestamp": result.generated_at,
        "file_count": 2,
    });

    GeneratedAppRecord {
        id,
        user_id,
        app_name,
        template: "biomimesis".to_string(),
        description: Some(description),
        status: "generated".to_string(),
        error_message: None,
        generated_files,
        manifest,
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::biological::biomimesis_simulator::{
        BiomimesisSimulator, BiomimeticStructureType, SimulationConfig,
    };

    #[test]
    fn test_parse_structure_type_all_variants() {
        assert_eq!(
            parse_structure_type("gyroid"),
            Some(BiomimeticStructureType::GyroidTpms)
        );
        assert_eq!(
            parse_structure_type("diamond_tpms"),
            Some(BiomimeticStructureType::DiamondTpms)
        );
        assert_eq!(
            parse_structure_type("honeycomb"),
            Some(BiomimeticStructureType::HexagonalHoneycomb)
        );
        assert_eq!(
            parse_structure_type("voronoi"),
            Some(BiomimeticStructureType::TrabecularVoronoi)
        );
        assert_eq!(
            parse_structure_type("turing"),
            Some(BiomimeticStructureType::TuringReactionDiffusion)
        );
        assert_eq!(parse_structure_type("unknown"), None);
        assert_eq!(
            parse_structure_type("GYROID"),
            Some(BiomimeticStructureType::GyroidTpms)
        );
    }

    #[test]
    fn test_build_app_record_shape() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::GyroidTpms,
            grid_width: 16,
            grid_height: 16,
            wall_thickness: 1.0,
            ..Default::default()
        };
        let result = BiomimesisSimulator::simulate(&config);
        let record = build_app_record(
            "test-id-001".to_string(),
            "user-001".to_string(),
            "TestApp".to_string(),
            "Unit test record".to_string(),
            &result,
        );
        assert_eq!(record.id, "test-id-001");
        assert_eq!(record.template, "biomimesis");
        assert_eq!(record.status, "generated");
        assert!(record.error_message.is_none());
        let manifest_str = record.manifest.to_string();
        assert!(manifest_str.contains("biomimesis"));
        assert!(record.generated_files["README.md"].is_string());
    }

    #[test]
    fn test_simulation_metrics_bounds_gyroid() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::GyroidTpms,
            grid_width: 32,
            grid_height: 32,
            ..Default::default()
        };
        let r = BiomimesisSimulator::simulate(&config);
        assert!(r.metrics.porosity >= 0.0 && r.metrics.porosity <= 1.0);
        assert!(r.metrics.relative_density >= 0.0 && r.metrics.relative_density <= 1.0);
        assert!(r.metrics.efficiency_score >= 0.0 && r.metrics.efficiency_score <= 100.0);
        assert!(r.metrics.energy_absorption_index >= 0.0);
    }

    #[test]
    fn test_turing_simulation_produces_patterns() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::TuringReactionDiffusion,
            grid_width: 32,
            grid_height: 32,
            iterations: 200,
            ..Default::default()
        };
        let r = BiomimesisSimulator::simulate(&config);
        let solid_count: u32 = r.binary_lattice.iter().flatten().map(|&v| v as u32).sum();
        assert!(solid_count > 0, "Turing should produce solid cells");
        assert!(
            solid_count < (32 * 32) as u32,
            "Turing should produce void cells"
        );
    }

    #[test]
    fn test_voronoi_simulation_shape() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::TrabecularVoronoi,
            grid_width: 32,
            grid_height: 32,
            cell_density: 0.3,
            ..Default::default()
        };
        let r = BiomimesisSimulator::simulate(&config);
        assert_eq!(r.width, 32);
        assert_eq!(r.height, 32);
        assert_eq!(r.binary_lattice.len(), 32);
    }

    #[test]
    fn test_honeycomb_structure_type_tag() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::HexagonalHoneycomb,
            grid_width: 32,
            grid_height: 32,
            wall_thickness: 1.5,
            ..Default::default()
        };
        let r = BiomimesisSimulator::simulate(&config);
        assert_eq!(
            r.structure_type,
            BiomimeticStructureType::HexagonalHoneycomb
        );
    }

    #[test]
    fn test_record_serializes() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::DiamondTpms,
            grid_width: 16,
            grid_height: 16,
            ..Default::default()
        };
        let result = BiomimesisSimulator::simulate(&config);
        let record = build_app_record(
            uuid::Uuid::new_v4().to_string(),
            uuid::Uuid::new_v4().to_string(),
            "DiamondApp".to_string(),
            "Serialization test".to_string(),
            &result,
        );
        let json = serde_json::to_string(&record);
        assert!(json.is_ok(), "Record must serialize without error");
    }
}
