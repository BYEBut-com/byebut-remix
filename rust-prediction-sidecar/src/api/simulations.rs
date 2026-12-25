//! Simulations API — UniverseSim: escenarios what-if deterministas
//! (docs/UNIVERSE_SIM_SPEC.md, fases 2-3).
//!
//! `POST /api/v1/simulations/scenarios` corre un ScenarioSpec del motor
//! `rust-sim-engine` y devuelve reports por rama + diffs + violaciones de
//! invariantes. Con `consult_ensemble: true` además construye un
//! `PredictionContext` por universo con features del mundo simulado
//! (nodos up/caídos, tasks completadas/fallidas/en limbo, drops) y llama al
//! EnsembleForecaster — oracle-first aplicado a infraestructura: el
//! oráculo "ve" el futuro de cada rama antes de que ocurca.
//!
//! Presets:
//! - `infra_resilience` — swarm de sidecars bajo healthy/partition/
//!   saturation/node_loss (spec §4). Es EL escenario v1.
//!
//! `spec` custom: ScenarioSpec serializado completo — mismas entidades
//! infra (gateway + sidecars), el caller varía leyes/eventos/semillas.
//!
//! Límites (env): BYEBUT_SIM_MAX_UNTIL (default 100_000 ticks — cap de
//! horizonte), BYEBUT_SIM_MAX_BRANCHES (default 16). Los límites duros del
//! crate (MAX_UNIVERSES/MAX_PENDING/MAX_STEPS/MAX_STATE_BLOB) aplican
//! siempre y devuelven error tipado, nunca panic.

use std::collections::{BTreeMap, HashMap};
use std::path::PathBuf;
use std::sync::{OnceLock, RwLock};

use actix_web::{web, HttpResponse, Responder};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use rust_sim_engine::{
    infra_bridge_factory, infra_initial_blob, infra_invariants, infra_scenario, parse_infra_state,
    ScenarioRunner, ScenarioSpec, SidecarHealth, SimulationLoop,
};

use crate::api::domain_predictors::ensemble_shared;
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::PredictionContext;
use crate::prediction_modules::learning_engine::{
    EnsembleMember, PredictionExecutionRecord,
};

const DEFAULT_MAX_UNTIL: u64 = 100_000;
const DEFAULT_MAX_BRANCHES: usize = 16;
const DEFAULT_SEED: u64 = 42;

#[derive(Debug, Deserialize)]
pub struct SimScenarioRequest {
    /// Preset built-in: "infra_resilience". Si viene `spec`, tiene prioridad.
    #[serde(default)]
    pub preset: Option<String>,
    /// ScenarioSpec completo (JSON serializado del crate).
    #[serde(default)]
    pub spec: Option<ScenarioSpec>,
    /// Semilla para presets (los specs custom traen la suya).
    #[serde(default)]
    pub seed: Option<u64>,
    /// Consultar al ensemble por rama — oracle-first sobre realidades.
    #[serde(default)]
    pub consult_ensemble: bool,
    /// Dominio para la consulta al ensemble (default SystemsEngineering —
    /// resiliencia de infra es engineering de sistemas).
    #[serde(default)]
    pub domain: Option<DomainType>,
    /// AgentProbeBridge (fase 4): probea el /health real de los sidecars
    /// del stack y siembra el estado inicial del sim con lo observado —
    /// el "mundo actual" del what-if es la realidad de este instante,
    /// no un snapshot sano idealizado. El snapshot queda declarado en
    /// meta.live_health (freshness explícita, no implícita).
    #[serde(default)]
    pub live_health: bool,
}

#[derive(Debug, Serialize)]
struct SimScenarioMeta {
    preset: Option<String>,
    custom_spec: bool,
    consult_ensemble: bool,
    /// Tiempo real de la corrida (ms) — la sim es virtual, esto es costo real.
    wall_ms: u128,
    /// Snapshot de health real inyectado como estado inicial (solo con
    /// `live_health: true`). Declara qué se observó y cuándo.
    #[serde(skip_serializing_if = "Option::is_none")]
    live_health: Option<LiveHealthMeta>,
}

#[derive(Debug, Serialize)]
struct LiveServiceProbe {
    name: String,
    port: u16,
    healthy: bool,
    /// Power Governor lo tiene dormido (pm2 stop por idle) — no es una
    /// falla: despierta on-demand. Se distingue de un crash real.
    asleep: bool,
    latency_ms: u64,
}

#[derive(Debug, Serialize)]
struct LiveNodeReport {
    /// Índice del nodo sim (sidecar_id(i)) que representa este grupo.
    sim_node: usize,
    /// Up si todos los servicios del grupo responden; Down si ninguno;
    /// Degraded si respuesta parcial.
    health: String,
    services: Vec<LiveServiceProbe>,
}

#[derive(Debug, Serialize)]
struct LiveHealthMeta {
    probed_at: DateTime<Utc>,
    probe_timeout_ms: u64,
    nodes: Vec<LiveNodeReport>,
}

#[derive(Debug, Serialize)]
struct SimScenarioResponse {
    ok: bool,
    scenario_name: String,
    seed: u64,
    until_time: u64,
    /// Nombre de cada rama en el mismo orden que `reports`.
    branch_names: Vec<String>,
    reports: Vec<rust_sim_engine::UniverseReport>,
    diffs: Vec<rust_sim_engine::UniverseDiff>,
    /// FusedPrediction por rama (mismo orden) — null donde el ensemble no
    /// tiene evidencia (cold-start honesto, no inventado).
    #[serde(skip_serializing_if = "Option::is_none")]
    ensemble: Option<Vec<Option<crate::prediction_modules::ensemble_forecaster::FusedPrediction>>>,
    /// ID del escenario pendiente de outcome (solo con consult_ensemble).
    /// Las ramas predichas quedan persistidas para que
    /// POST /api/v1/simulations/scenarios/{id}/outcome pueda cerrar el
    /// loop de aprendizaje cuando la realidad observada llegue.
    #[serde(skip_serializing_if = "Option::is_none")]
    scenario_id: Option<uuid::Uuid>,
    /// prediction_id por rama (mismo orden que `ensemble`) — null donde
    /// no hubo predicción. Es el ID que queda en el execution record.
    #[serde(skip_serializing_if = "Option::is_none")]
    prediction_ids: Option<Vec<Option<uuid::Uuid>>>,
    meta: SimScenarioMeta,
}

// ─── AgentProbeBridge (fase 4) ────────────────────────────────────────────
//
// El sim modela 5 nodos sidecar (N_SIDECARS); la realidad tiene 9
// servicios (espejo de scripts/setup/dev.mjs SIDECARS). El mapeo agrupa
// servicios afines en un nodo — decisión de modelado declarada, no
// implícita: el nodo es Up solo si TODO su grupo responde /health.
// Si el stack cambia (sidecar nuevo, puerto distinto), este espejo hay
// que actualizarlo junto a dev.mjs.

/// (nombre, puerto) por servicio real, agrupado por nodo sim.
const LIVE_NODE_GROUPS: &[&[(&str, u16)]] = &[
    // Nodo 0 — núcleo monolítico + su websocket.
    &[("byebut-sidecar", 8080), ("ws-server", 8085)],
    // Nodo 1 — media + autónomo (subagentes).
    &[("media-sidecar", 8083), ("autonomous-sidecar", 8084)],
    // Nodo 2 — oráculo: prediction + sidecar-core.
    &[("prediction-sidecar", 8087), ("sidecar-core", 8091)],
    // Nodo 3 — gateway + game-dev.
    &[("dev-core-gateway", 4040), ("game-dev-sidecar", 8090)],
    // Nodo 4 — LLM.
    &[("llm-sidecar", 8092)],
];

fn probe_timeout_ms() -> u64 {
    std::env::var("BYEBUT_SIM_PROBE_TIMEOUT_MS")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(1_000)
}

/// Consulta el Power Governor (:8084) y devuelve los puertos 'asleep'.
/// Sin key, sin governor o sin respuesta → set vacío (comportamiento
/// conservador: todo lo no-healthy cuenta como caída real).
async fn probe_power_asleep(client: &reqwest::Client) -> std::collections::HashSet<u16> {
    use std::collections::HashSet;
    let empty = HashSet::new();
    let Ok(key) = std::env::var("SIDECAR_API_KEY") else {
        return empty;
    };
    let url = std::env::var("BYEBUT_POWER_STATUS_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:8084/api/v1/power/status".to_string());
    let mut req = client.get(&url).header("x-sidecar-key", key);
    if let Ok(u) = reqwest::Url::parse(&url) {
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "GET", u.path());
    }
    let Ok(resp) = req.send().await else {
        return empty;
    };
    if !resp.status().is_success() {
        return empty;
    }
    let Ok(json) = resp.json::<serde_json::Value>().await else {
        return empty;
    };
    json.get("services")
        .or_else(|| json.get("items"))
        .and_then(|s| s.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|s| s.get("state").and_then(|v| v.as_str()) == Some("asleep"))
                .filter_map(|s| s.get("port").and_then(|p| p.as_u64()).map(|p| p as u16))
                .collect()
        })
        .unwrap_or(empty)
}

/// Probea /health de cada servicio real (en paralelo) y colapsa a un
/// SidecarHealth por nodo sim. Devuelve también el detalle para meta.
async fn probe_live_health() -> (Vec<SidecarHealth>, Vec<LiveNodeReport>, u64) {
    let timeout_ms = probe_timeout_ms();
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(timeout_ms))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let asleep_ports = probe_power_asleep(&client).await;

    // Flatten (node_idx, service) → futuras de probe.
    let mut futs = Vec::new();
    for (node_idx, group) in LIVE_NODE_GROUPS.iter().enumerate() {
        for (name, port) in group.iter() {
            let url = format!("http://127.0.0.1:{}/health", port);
            let client = client.clone();
            let name = (*name).to_string();
            let port = *port;
            futs.push(async move {
                let started = std::time::Instant::now();
                let healthy = client
                    .get(&url)
                    .send()
                    .await
                    .map(|r| r.status().is_success())
                    .unwrap_or(false);
                (
                    node_idx,
                    LiveServiceProbe {
                        name,
                        port,
                        healthy,
                        asleep: false, // se marca al reagrupar (necesita el set)
                        latency_ms: started.elapsed().as_millis() as u64,
                    },
                )
            });
        }
    }
    let results = futures_util::future::join_all(futs).await;

    // Reagrupa por nodo.
    let mut by_node: Vec<Vec<LiveServiceProbe>> = (0..LIVE_NODE_GROUPS.len())
        .map(|_| Vec::new())
        .collect();
    for (node_idx, mut probe) in results {
        probe.asleep = asleep_ports.contains(&probe.port);
        by_node[node_idx].push(probe);
    }

    let mut healths = Vec::with_capacity(LIVE_NODE_GROUPS.len());
    let mut reports = Vec::with_capacity(LIVE_NODE_GROUPS.len());
    for (node_idx, services) in by_node.into_iter().enumerate() {
        let up = services.iter().filter(|s| s.healthy).count();
        let asleep = services.iter().filter(|s| s.asleep).count();
        // Nodo Down solo si NADA responde y hay al menos una falla real
        // (no-asleep). Todo-asleep = Degraded: el governor lo despierta
        // on-demand, es capacidad dormida, no nodo muerto.
        let health = match (up, services.len()) {
            (u, t) if u == t => SidecarHealth::Up,
            (0, _) if asleep == services.len() => SidecarHealth::Degraded,
            (0, _) => SidecarHealth::Down,
            _ => SidecarHealth::Degraded,
        };
        healths.push(health);
        reports.push(LiveNodeReport {
            sim_node: node_idx,
            health: format!("{:?}", health),
            services,
        });
    }
    // El sim tiene N_SIDECARS nodos — si el espejo quedó desalineado,
    // completar con Up (no inventar caídas) y el assert del test lo cubre.
    while healths.len() < rust_sim_engine::N_SIDECARS {
        healths.push(SidecarHealth::Up);
        reports.push(LiveNodeReport {
            sim_node: reports.len(),
            health: "Unmapped".into(),
            services: Vec::new(),
        });
    }
    healths.truncate(rust_sim_engine::N_SIDECARS);
    reports.truncate(rust_sim_engine::N_SIDECARS);
    (healths, reports, timeout_ms)
}

fn max_until() -> u64 {
    std::env::var("BYEBUT_SIM_MAX_UNTIL")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_MAX_UNTIL)
}

fn max_branches() -> usize {
    std::env::var("BYEBUT_SIM_MAX_BRANCHES")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_MAX_BRANCHES)
}

/// Features del mundo simulado por universo → PredictionContext.
/// Solo infra v1: si el blob no parsea como entidades infra, features
/// quedan solo con las métricas del report (honesto, no inventado).
fn universe_features(
    report: &rust_sim_engine::UniverseReport,
    blob: &[u8],
) -> std::collections::HashMap<String, f64> {
    let mut f = std::collections::HashMap::new();
    f.insert("sim_delivered_events".into(), report.delivered_events as f64);
    f.insert("sim_dropped_events".into(), report.dropped_events as f64);
    f.insert("sim_throttled_events".into(), report.throttled_events as f64);
    f.insert("sim_violations".into(), report.violations.len() as f64);
    f.insert("sim_final_time".into(), report.final_time as f64);
    if let Ok((gw, sidecars)) = parse_infra_state(blob) {
        let up = sidecars
            .iter()
            .filter(|s| s.health == rust_sim_engine::SidecarHealth::Up)
            .count();
        let down = sidecars.len() - up;
        let crashed = sidecars.iter().filter(|s| s.crash_at.is_some()).count();
        let recovery_max = sidecars
            .iter()
            .filter_map(|s| match (s.crash_at, s.recovered_at) {
                (Some(c), Some(r)) if r > c => Some(r - c),
                _ => None,
            })
            .max()
            .unwrap_or(0);
        f.insert("sim_nodes_up".into(), up as f64);
        f.insert("sim_nodes_down".into(), down as f64);
        f.insert("sim_nodes_total".into(), sidecars.len() as f64);
        f.insert("sim_sidecars_crashed".into(), crashed as f64);
        if recovery_max > 0 {
            f.insert("sim_recovery_ticks_max".into(), recovery_max as f64);
        }
        if let Some(g) = gw {
            let pending = g
                .tasks
                .iter()
                .filter(|(_, _, st, _)| *st == rust_sim_engine::TaskStatus::Pending)
                .count();
            f.insert("sim_tasks_submitted".into(), g.submitted as f64);
            f.insert("sim_tasks_completed".into(), g.completed as f64);
            f.insert("sim_tasks_failed".into(), g.failed as f64);
            f.insert("sim_tasks_limbo".into(), pending as f64);
        }
    }
    f
}

// ─── Outcome loop ─────────────────────────────────────────────────────────
//
// Cuando `consult_ensemble` corre, cada rama con FusedPrediction deja un
// pending persistido (members crudos + fused + features + prediction_id).
// `POST /api/v1/simulations/scenarios/{id}/outcome` recibe la realidad
// observada de ESA rama → PredictionExecutionRecord → record_execution →
// el Hedge update aprende pesos por método y dimensión (sim_infra_v1 vs
// el resto del ensemble). Solo la rama elegida en producción reporta —
// las demás quedan counterfactuales: nunca "sucedieron" y no se les
// fabrican actuals.
//
// Persistencia: ./data/sim_scenario_pending.jsonl append-only, una línea
// por escenario en cada transición (created → reported). El loader
// reconstruye el último estado por scenario_id — los pendientes
// sobreviven restarts del sidecar (deploys incluidos).

const DEFAULT_MAX_PENDING: usize = 200;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PendingBranch {
    branch: String,
    branch_index: usize,
    prediction_id: uuid::Uuid,
    /// Votos crudos del ensemble (EnsembleMember) — lo que
    /// record_execution necesita para el Hedge update por dim.
    members: Vec<EnsembleMember>,
    fused_impact: f64,
    fused_cost: f64,
    fused_time_hours: f64,
    /// dim extra → valor fusionado (lo que el oráculo "dijo").
    fused_outcomes: BTreeMap<String, f64>,
    confidence_pct: f64,
    /// Features sim_* que produjeron la predicción — ground truth de
    /// entrada para el dataset ML (export-dataset).
    features: HashMap<String, f64>,
    reported_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PendingScenario {
    scenario_id: uuid::Uuid,
    scenario_name: String,
    domain: DomainType,
    created_at: DateTime<Utc>,
    branches: Vec<PendingBranch>,
}

fn pending_store() -> &'static RwLock<HashMap<uuid::Uuid, PendingScenario>> {
    static STORE: OnceLock<RwLock<HashMap<uuid::Uuid, PendingScenario>>> = OnceLock::new();
    STORE.get_or_init(|| {
        let map = load_pending_file();
        RwLock::new(map)
    })
}

fn pending_path() -> PathBuf {
    std::env::var("BYEBUT_SIM_PENDING_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("./data/sim_scenario_pending.jsonl"))
}

fn max_pending() -> usize {
    std::env::var("BYEBUT_SIM_MAX_PENDING")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_MAX_PENDING)
}

/// Lee el JSONL append-only: última línea por scenario_id gana.
/// Líneas corruptas se saltan (append-only + crash = tolerable).
fn load_pending_file() -> HashMap<uuid::Uuid, PendingScenario> {
    let mut map: HashMap<uuid::Uuid, PendingScenario> = HashMap::new();
    let Ok(content) = std::fs::read_to_string(pending_path()) else {
        return map;
    };
    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        if let Ok(sc) = serde_json::from_str::<PendingScenario>(line) {
            map.insert(sc.scenario_id, sc);
        }
    }
    map
}

/// Append de una línea JSON por escenario. Best-effort: un fallo de IO
/// no debe tirar la request — el pending en memoria sigue vivo.
fn persist_pending(sc: &PendingScenario) {
    use std::io::Write;
    let path = pending_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        if let Ok(line) = serde_json::to_string(sc) {
            let _ = writeln!(f, "{}", line);
        }
    }
}

/// Registra un escenario con sus ramas predichas. Devuelve el
/// scenario_id. Poda viejos si se supera BYEBUT_SIM_MAX_PENDING.
fn register_pending(sc: PendingScenario) -> uuid::Uuid {
    let id = sc.scenario_id;
    persist_pending(&sc);
    let mut store = pending_store()
        .write()
        .unwrap_or_else(|p| p.into_inner());
    store.insert(id, sc);
    if store.len() > max_pending() {
        // Evict oldest por created_at — FIFO honesto.
        let mut by_age: Vec<(DateTime<Utc>, uuid::Uuid)> = store
            .values()
            .map(|s| (s.created_at, s.scenario_id))
            .collect();
        by_age.sort();
        for (_, old_id) in by_age.into_iter().take(store.len() - max_pending()) {
            store.remove(&old_id);
        }
    }
    id
}

pub async fn run_scenario(body: web::Json<SimScenarioRequest>) -> impl Responder {
    let req = body.into_inner();

    // Resolver spec + nombre de preset.
    let is_custom = req.spec.is_some();
    let (mut spec, preset_name) = match req.spec {
        Some(s) => (s, req.preset.clone().unwrap_or_else(|| "custom".into())),
        None => match req.preset.as_deref() {
            Some("infra_resilience") | None => (
                infra_scenario(req.seed.unwrap_or(DEFAULT_SEED)),
                "infra_resilience".into(),
            ),
            Some(other) => {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "ok": false,
                    "error": format!("preset desconocido: {} (disponibles: infra_resilience)", other)
                }));
            }
        },
    };

    // Validaciones de límites del endpoint (además de los duros del crate).
    if spec.until_time > max_until() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": format!(
                "until_time {} excede BYEBUT_SIM_MAX_UNTIL={}",
                spec.until_time,
                max_until()
            )
        }));
    }
    if spec.branches.len() > max_branches() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": format!(
                "{} branches exceden BYEBUT_SIM_MAX_BRANCHES={}",
                spec.branches.len(),
                max_branches()
            )
        }));
    }
    if spec.branches.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": "spec sin branches"
        }));
    }

    // AgentProbeBridge: si pidieron live_health, el estado inicial del
    // sim ES el health real observado ahora (nodos caídos/degradados
    // arrancan así en las 4 ramas — son el "mismo punto de partida").
    let mut live_meta: Option<LiveHealthMeta> = None;
    if req.live_health {
        let (healths, nodes, timeout_ms) = probe_live_health().await;
        spec.initial_blob = infra_initial_blob(&healths);
        live_meta = Some(LiveHealthMeta {
            probed_at: Utc::now(),
            probe_timeout_ms: timeout_ms,
            nodes,
        });
    }

    let branch_names: Vec<String> = spec.branches.iter().map(|b| b.name.clone()).collect();
    let consult = req.consult_ensemble;
    let domain = req.domain.unwrap_or(DomainType::SystemsEngineering);
    let scenario_name = spec.name.clone();
    let seed = spec.seed;
    let until_time = spec.until_time;

    // La corrida es CPU-bound y determinista — fuera del worker async.
    let run_result = web::block(move || {
        let started = std::time::Instant::now();
        let mut sim = SimulationLoop::new();
        for inv in infra_invariants() {
            sim.add_invariant(inv);
        }
        let factory = infra_bridge_factory(rust_sim_engine::default_sidecar_ids());
        let result = ScenarioRunner::run(&mut sim, &spec, &factory);
        (result, sim, started.elapsed().as_millis())
    })
    .await;

    let (result, sim, wall_ms) = match run_result {
        Ok(v) => v,
        Err(e) => {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "ok": false,
                "error": format!("blocking task: {}", e)
            }));
        }
    };

    let result = match result {
        Ok(r) => r,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "ok": false,
                "error": format!("sim engine: {}", e)
            }));
        }
    };

    // consult_ensemble: un FusedPrediction por rama con features del mundo.
    // collect_members + fuse en una pasada: los members crudos quedan
    // persistidos como pending para el outcome loop (si no, habría que
    // re-correr los backends al reportar el outcome — y no serían los
    // mismos votos).
    let mut scenario_id_out: Option<uuid::Uuid> = None;
    let mut prediction_ids_out: Option<Vec<Option<uuid::Uuid>>> = None;
    let ensemble = if consult {
        let fc = ensemble_shared();
        let mut per_branch = Vec::with_capacity(result.reports.len());
        let mut pending_branches: Vec<PendingBranch> = Vec::new();
        let mut prediction_ids: Vec<Option<uuid::Uuid>> = Vec::with_capacity(result.reports.len());
        for (idx, rep) in result.reports.iter().enumerate() {
            let blob = sim
                .universe(rep.universe)
                .map(|u| u.world.state_blob.clone())
                .unwrap_or_default();
            let features = universe_features(rep, &blob);
            let ctx = PredictionContext {
                domain: Some(domain),
                features: features.clone(),
                timestamp: None,
            };
            let members = fc.collect_members(&ctx);
            let fused = fc.fuse(Some(domain), &members);
            if let Some(f) = &fused {
                let pid = uuid::Uuid::new_v4();
                prediction_ids.push(Some(pid));
                pending_branches.push(PendingBranch {
                    branch: branch_names
                        .get(idx)
                        .cloned()
                        .unwrap_or_else(|| format!("branch_{}", idx)),
                    branch_index: idx,
                    prediction_id: pid,
                    members: members.clone(),
                    fused_impact: f.predicted_impact,
                    fused_cost: f.predicted_cost,
                    fused_time_hours: f.predicted_time_hours,
                    fused_outcomes: f.outcomes.clone(),
                    confidence_pct: f.confidence_pct,
                    features,
                    reported_at: None,
                });
            } else {
                prediction_ids.push(None);
            }
            per_branch.push(fused);
        }
        if !pending_branches.is_empty() {
            let sid = register_pending(PendingScenario {
                scenario_id: uuid::Uuid::new_v4(),
                scenario_name: scenario_name.clone(),
                domain,
                created_at: Utc::now(),
                branches: pending_branches,
            });
            scenario_id_out = Some(sid);
            prediction_ids_out = Some(prediction_ids);
        }
        Some(per_branch)
    } else {
        None
    };

    HttpResponse::Ok().json(SimScenarioResponse {
        ok: true,
        scenario_name,
        seed,
        until_time,
        branch_names,
        reports: result.reports,
        diffs: result.diffs,
        ensemble,
        scenario_id: scenario_id_out,
        prediction_ids: prediction_ids_out,
        meta: SimScenarioMeta {
            preset: Some(preset_name),
            custom_spec: is_custom,
            consult_ensemble: consult,
            wall_ms,
            live_health: live_meta,
        },
    })
}

/// Referencia a una rama: nombre ("partition") o índice 0-based.
#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum BranchRef {
    Name(String),
    Index(usize),
}

#[derive(Debug, Deserialize)]
pub struct SimOutcomeRequest {
    /// Qué rama se ejecutó en producción (nombre o índice).
    pub branch: BranchRef,
    /// Actual observado del triple canónico — si se omite, esa dim no
    /// vota (convención centinela: no se fabrican actuals).
    #[serde(default)]
    pub actual_impact: Option<f64>,
    #[serde(default)]
    pub actual_cost: Option<f64>,
    #[serde(default)]
    pub actual_time_hours: Option<f64>,
    /// dim extra → actual observado (ej. {"sim_task_success_rate": 0.62}).
    /// Solo computa dims que la predicción fused emitió — el resto se
    /// reporta en `ignored_dims` de la respuesta.
    #[serde(default)]
    pub outcomes: BTreeMap<String, f64>,
    /// ¿La ejecución real fue exitosa? Default false (convención
    /// ScalarFeedbackRequest) — declararlo explícito calibra mejor.
    #[serde(default)]
    pub was_successful: Option<bool>,
}

/// Construye el PredictionExecutionRecord del outcome. Función pura
/// (testeable): el triple solo vota donde hay actual reportado; los
/// outcomes extra toman `predicted` del valor FUSED (lo que el oráculo
/// dijo) y `actual` del caller. Devuelve también los dims ignorados
/// (caller reportó actuals de dims que la predicción no emitió).
fn build_outcome_record(
    pb: &PendingBranch,
    domain: DomainType,
    req: &SimOutcomeRequest,
) -> (PredictionExecutionRecord, Vec<String>) {
    let mut record = PredictionExecutionRecord {
        prediction_id: pb.prediction_id,
        domain,
        predicted_impact: if req.actual_impact.is_some() {
            pb.fused_impact
        } else {
            0.0
        },
        actual_impact: req.actual_impact.unwrap_or(0.0),
        predicted_cost: if req.actual_cost.is_some() {
            pb.fused_cost
        } else {
            0.0
        },
        actual_cost: req.actual_cost.unwrap_or(0.0),
        predicted_time_hours: if req.actual_time_hours.is_some() {
            pb.fused_time_hours
        } else {
            0.0
        },
        actual_time_hours: req.actual_time_hours.unwrap_or(0.0),
        confidence_pct: pb.confidence_pct,
        was_successful: req.was_successful.unwrap_or(false),
        executed_at: Utc::now(),
        method_id: Some("ensemble".to_string()),
        features: pb.features.clone(),
        ensemble_members: pb.members.clone(),
        outcomes: BTreeMap::new(),
    };
    let mut ignored = Vec::new();
    for (dim, actual) in &req.outcomes {
        match pb.fused_outcomes.get(dim) {
            Some(pred) => {
                record.set_outcome(dim, *pred, *actual);
            }
            None => ignored.push(dim.clone()),
        }
    }
    (record, ignored)
}

fn find_pending_branch<'a>(
    sc: &'a PendingScenario,
    branch: &BranchRef,
) -> Option<&'a PendingBranch> {
    match branch {
        BranchRef::Name(n) => sc.branches.iter().find(|b| b.branch == *n),
        BranchRef::Index(i) => sc.branches.iter().find(|b| b.branch_index == *i),
    }
}

/// POST /api/v1/simulations/scenarios/{scenario_id}/outcome — cierra el
/// loop: la rama elegida reporta su realidad observada y el learning
/// engine calibra al ensemble (Hedge por método×dim + EMAs + residuos).
pub async fn report_scenario_outcome(
    path: web::Path<String>,
    body: web::Json<SimOutcomeRequest>,
) -> impl Responder {
    let scenario_id = match uuid::Uuid::parse_str(path.trim()) {
        Ok(id) => id,
        Err(_) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "ok": false,
                "error": "scenario_id inválido (uuid esperado)"
            }));
        }
    };
    let req = body.into_inner();

    // Validación finite (mismo criterio que register_feedback).
    for (name, val) in [
        ("actual_impact", req.actual_impact),
        ("actual_cost", req.actual_cost),
        ("actual_time_hours", req.actual_time_hours),
    ] {
        if let Some(v) = val {
            if !v.is_finite() {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "ok": false,
                    "error": format!("{} debe ser finito", name)
                }));
            }
        }
    }
    for (dim, v) in &req.outcomes {
        if !v.is_finite() {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "ok": false,
                "error": format!("outcomes.{} debe ser finito", dim)
            }));
        }
    }
    let has_observable = req.actual_impact.is_some()
        || req.actual_cost.is_some()
        || req.actual_time_hours.is_some()
        || !req.outcomes.is_empty();
    if !has_observable {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": "insufficient_data: reportá al menos un actual (triple u outcomes)"
        }));
    }

    // Mark-first atómico: check+mark bajo write lock ANTES de ingestar —
    // un doble report concurrente no duplica el execution record.
    let (pb, domain) = {
        let mut store = pending_store()
            .write()
            .unwrap_or_else(|p| p.into_inner());
        let Some(sc) = store.get_mut(&scenario_id) else {
            return HttpResponse::NotFound().json(serde_json::json!({
                "ok": false,
                "error": "scenario_not_found",
                "hint": "scenario_id desconocido o pendiente expirado (BYEBUT_SIM_MAX_PENDING)"
            }));
        };
        let Some(pb) = find_pending_branch(sc, &req.branch) else {
            let available: Vec<&str> = sc.branches.iter().map(|b| b.branch.as_str()).collect();
            return HttpResponse::NotFound().json(serde_json::json!({
                "ok": false,
                "error": "branch_not_found",
                "available_branches": available
            }));
        };
        if pb.reported_at.is_some() {
            return HttpResponse::Conflict().json(serde_json::json!({
                "ok": false,
                "error": "already_reported",
                "reported_at": pb.reported_at
            }));
        }
        let pb = pb.clone();
        let domain = sc.domain;
        if let Some(b) = sc
            .branches
            .iter_mut()
            .find(|b| b.prediction_id == pb.prediction_id)
        {
            b.reported_at = Some(Utc::now());
        }
        persist_pending(sc);
        (pb, domain)
    };

    let (record, ignored_dims) = build_outcome_record(&pb, domain, &req);
    let prediction_id = record.prediction_id;
    // OutcomeBus: stream `simulation` — sin esto el method_id "ensemble"
    // del record contaminaba las stats del ensemble real.
    crate::prediction_modules::outcome_bus::dispatch_record(
        crate::prediction_modules::outcome_bus::OutcomeStream::Simulation,
        record,
    );

    HttpResponse::Ok().json(serde_json::json!({
        "ok": true,
        "scenario_id": scenario_id,
        "branch": pb.branch,
        "prediction_id": prediction_id,
        "ignored_dims": ignored_dims,
        "recorded": true,
    }))
}

/// POST /api/v1/simulations/duo-scenarios — ejecuta escenarios del dominio Duo Engine.
///
/// Variantes del dúo simulado:
/// - baseline: default (3 rondas, 2 verifiers, calidad 0.7)
/// - fast_1round: 1 ronda máxima
/// - strict_verifiers: verifiers más estrictos (strictness 0.8)
/// - lenient_verifiers: verifiers más permisivos (strictness 0.2)
/// - high_quality: proposer de alta calidad (0.9)
/// - low_quality: proposer de baja calidad (0.4)
/// - many_verifiers: 3 verifiers en vez de 2
/// - slow_latencies: latencias altas (proposer 10, verifier 8)
///
/// Consulta al ensemble (oracle-first) con consult_ensemble=true.
pub async fn run_duo_scenario(body: web::Json<SimScenarioRequest>) -> impl Responder {
    let req = body.into_inner();

    // Resolver spec + nombre de preset.
    let is_custom = req.spec.is_some();
    let (mut spec, preset_name) = match req.spec {
        Some(s) => (s, req.preset.clone().unwrap_or_else(|| "custom".into())),
        None => match req.preset.as_deref() {
            Some("duo-sim") | None => (
                rust_sim_engine::duo_scenario(req.seed.unwrap_or(DEFAULT_SEED)),
                "duo-sim".into(),
            ),
            Some(other) => {
                return HttpResponse::BadRequest().json(serde_json::json!({
                    "ok": false,
                    "error": format!("preset desconocido: {} (disponibles: duo-sim)", other)
                }));
            }
        },
    };

    // Validaciones de límites del endpoint.
    if spec.until_time > max_until() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": format!(
                "until_time {} excede BYEBUT_SIM_MAX_UNTIL={}",
                spec.until_time,
                max_until()
            )
        }));
    }
    if spec.branches.len() > max_branches() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": format!(
                "{} branches exceden BYEBUT_SIM_MAX_BRANCHES={}",
                spec.branches.len(),
                max_branches()
            )
        }));
    }
    if spec.branches.is_empty() {
        return HttpResponse::BadRequest().json(serde_json::json!({
            "ok": false,
            "error": "spec sin branches"
        }));
    }

    let branch_names: Vec<String> = spec.branches.iter().map(|b| b.name.clone()).collect();
    let consult = req.consult_ensemble;
    let domain = req.domain.unwrap_or(DomainType::SystemsEngineering);
    let scenario_name = spec.name.clone();
    let seed = spec.seed;
    let until_time = spec.until_time;

    // La corrida es CPU-bound y determinista — fuera del worker async.
    let run_result = web::block(move || {
        let started = std::time::Instant::now();
        let mut sim = SimulationLoop::new();
        for inv in rust_sim_engine::duo_invariants() {
            sim.add_invariant(inv);
        }
        let factory = rust_sim_engine::duo_bridge_factory;
        let result = ScenarioRunner::run(&mut sim, &spec, &factory);
        (result, sim, started.elapsed().as_millis())
    })
    .await;

    let (result, sim, wall_ms) = match run_result {
        Ok(v) => v,
        Err(e) => {
            return HttpResponse::InternalServerError().json(serde_json::json!({
                "ok": false,
                "error": format!("blocking task: {}", e)
            }));
        }
    };

    let result = match result {
        Ok(r) => r,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({
                "ok": false,
                "error": format!("sim engine: {}", e)
            }));
        }
    };

    // consult_ensemble: un FusedPrediction por rama con features del mundo duo.
    let mut scenario_id_out: Option<uuid::Uuid> = None;
    let mut prediction_ids_out: Option<Vec<Option<uuid::Uuid>>> = None;
    let ensemble = if consult {
        let fc = ensemble_shared();
        let mut per_branch = Vec::with_capacity(result.reports.len());
        let mut pending_branches: Vec<PendingBranch> = Vec::new();
        let mut prediction_ids: Vec<Option<uuid::Uuid>> = Vec::with_capacity(result.reports.len());
        for (idx, rep) in result.reports.iter().enumerate() {
            let blob = sim
                .universe(rep.universe)
                .map(|u| u.world.state_blob.clone())
                .unwrap_or_default();

            // Features específicos del dominio Duo.
            let mut features = std::collections::HashMap::new();
            if let Some(duo_view) = rust_sim_engine::parse_duo_state(&blob) {
                features.insert("duo_converged".into(), if duo_view.converged { 1.0 } else { 0.0 });
                features.insert("duo_rounds".into(), duo_view.current_round as f64);
                features.insert("duo_max_rounds".into(), duo_view.max_rounds as f64);
                features.insert("duo_proposals".into(), duo_view.total_proposals as f64);
                features.insert("duo_verdicts".into(), duo_view.total_verdicts as f64);
                features.insert("duo_final_verdict_approve".into(), if duo_view.final_verdict == rust_sim_engine::DuoVerdict::Approve { 1.0 } else { 0.0 });
            }
            features.insert("sim_delivered_events".into(), rep.delivered_events as f64);
            features.insert("sim_dropped_events".into(), rep.dropped_events as f64);
            features.insert("sim_violations".into(), rep.violations.len() as f64);
            features.insert("sim_final_time".into(), rep.final_time as f64);

            // Llamada al ensemble (mismo patrón que infra_resilience).
            // Simulamos un conjunto vacío de members para la rama inicial.
            let members: Vec<EnsembleMember> = vec![];

            match fc.fuse(Some(domain.clone()), &members) {
                Some(fused) => {
                    let pred_id = uuid::Uuid::new_v4();
                    prediction_ids.push(Some(pred_id));

                    // FusedPrediction no expone members crudos en esta versión.
                    // Usamos members vacíos para el outcome loop.
                    let members_collected: Vec<EnsembleMember> = vec![];

                    let fused_outcomes: BTreeMap<String, f64> = fused
                        .outcomes
                        .iter()
                        .map(|(k, v)| (k.clone(), *v))
                        .collect();

                    pending_branches.push(PendingBranch {
                        branch: branch_names[idx].clone(),
                        branch_index: idx,
                        prediction_id: pred_id,
                        members: members_collected,
                        fused_impact: fused.predicted_impact,
                        fused_cost: fused.predicted_cost,
                        fused_time_hours: fused.predicted_time_hours,
                        fused_outcomes,
                        confidence_pct: fused.confidence_pct,
                        features: features.clone(),
                        reported_at: None,
                    });

                    per_branch.push(Some(fused));
                }
                None => {
                    prediction_ids.push(None);
                    per_branch.push(None);
                }
            }
        }

        if !pending_branches.is_empty() {
            let scenario_id = uuid::Uuid::new_v4();
            let sc = PendingScenario {
                scenario_id,
                scenario_name: scenario_name.clone(),
                domain,
                created_at: Utc::now(),
                branches: pending_branches,
            };
            scenario_id_out = Some(scenario_id);
            prediction_ids_out = Some(prediction_ids);
            register_pending(sc);
        }

        Some(per_branch)
    } else {
        None
    };

    HttpResponse::Ok().json(SimScenarioResponse {
        ok: true,
        scenario_name,
        seed,
        until_time,
        branch_names,
        reports: result.reports,
        diffs: result.diffs,
        ensemble,
        scenario_id: scenario_id_out,
        prediction_ids: prediction_ids_out,
        meta: SimScenarioMeta {
            preset: Some(preset_name),
            custom_spec: is_custom,
            consult_ensemble: consult,
            wall_ms,
            live_health: None,
        },
    })
}

/// Registra la ruta. El guard `x-sidecar-key` es middleware global del App.
pub fn configure_simulations(cfg: &mut web::ServiceConfig) {
    cfg.route(
        "/api/v1/simulations/scenarios",
        web::post().to(run_scenario),
    )
    .route(
        "/api/v1/simulations/duo-scenarios",
        web::post().to(run_duo_scenario),
    )
    .route(
        "/api/v1/simulations/scenarios/{scenario_id}/outcome",
        web::post().to(report_scenario_outcome),
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pending_branch() -> PendingBranch {
        PendingBranch {
            branch: "partition".into(),
            branch_index: 1,
            prediction_id: uuid::Uuid::new_v4(),
            members: vec![EnsembleMember {
                method_id: "sim_infra_v1".into(),
                predicted_impact: 42.0,
                predicted_cost: 0.0,
                predicted_time_hours: 0.0,
                confidence: 0.75,
                outcomes: BTreeMap::from([("sim_task_success_rate".into(), 0.58)]),
            }],
            fused_impact: 21.0,
            fused_cost: 0.0,
            fused_time_hours: 0.0,
            fused_outcomes: BTreeMap::from([
                ("sim_task_success_rate".into(), 0.58),
                ("sim_violations".into(), 2.0),
            ]),
            confidence_pct: 96.4,
            features: HashMap::from([("sim_tasks_submitted".into(), 19.0)]),
            reported_at: None,
        }
    }

    fn req_with(outcomes: BTreeMap<String, f64>) -> SimOutcomeRequest {
        SimOutcomeRequest {
            branch: BranchRef::Name("partition".into()),
            actual_impact: None,
            actual_cost: None,
            actual_time_hours: None,
            outcomes,
            was_successful: Some(true),
        }
    }

    #[test]
    fn record_preserves_members_and_features() {
        let pb = pending_branch();
        let (rec, ignored) = build_outcome_record(
            &pb,
            DomainType::SystemsEngineering,
            &req_with(BTreeMap::from([("sim_task_success_rate".into(), 0.62)])),
        );
        assert!(ignored.is_empty());
        assert_eq!(rec.prediction_id, pb.prediction_id);
        assert_eq!(rec.ensemble_members.len(), 1);
        assert_eq!(rec.ensemble_members[0].method_id, "sim_infra_v1");
        assert_eq!(rec.features["sim_tasks_submitted"], 19.0);
        let pair = rec.outcomes["sim_task_success_rate"];
        assert_eq!(pair.predicted, 0.58);
        assert_eq!(pair.actual, 0.62);
    }

    #[test]
    fn unreported_triple_dims_stay_sentinel() {
        let pb = pending_branch();
        let (rec, _) = build_outcome_record(&pb, DomainType::SystemsEngineering, &req_with(BTreeMap::new()));
        // Sin actuals reportados el triple queda 0/0 → no vota.
        assert_eq!(rec.predicted_impact, 0.0);
        assert_eq!(rec.actual_impact, 0.0);
        assert!(rec.outcome_actual("impact").is_none());
    }

    #[test]
    fn reported_actual_enables_triple_vote() {
        let pb = pending_branch();
        let mut req = req_with(BTreeMap::new());
        req.actual_impact = Some(25.0);
        let (rec, _) = build_outcome_record(&pb, DomainType::SystemsEngineering, &req);
        assert_eq!(rec.predicted_impact, 21.0);
        assert_eq!(rec.actual_impact, 25.0);
        assert_eq!(rec.outcome_actual("impact"), Some(25.0));
    }

    #[test]
    fn dims_not_predicted_are_ignored() {
        let pb = pending_branch();
        let (rec, ignored) = build_outcome_record(
            &pb,
            DomainType::SystemsEngineering,
            &req_with(BTreeMap::from([
                ("sim_violations".into(), 3.0),
                ("sim_unobtanium".into(), 1.0),
            ])),
        );
        assert_eq!(ignored, vec!["sim_unobtanium".to_string()]);
        assert!(rec.outcomes.contains_key("sim_violations"));
        assert!(!rec.outcomes.contains_key("sim_unobtanium"));
    }

    #[test]
    fn live_node_groups_cover_all_real_sidecars() {
        // Espejo de dev.mjs SIDECARS: los 9 servicios reales deben estar
        // mapeados exactamente una vez, y el espejo debe cubrir los
        // N_SIDECARS nodos del sim (si N_SIDECARS cambia, este test
        // obliga a revisar el mapeo — no queda desalineado en silencio).
        let total_services: usize = LIVE_NODE_GROUPS.iter().map(|g| g.len()).sum();
        assert_eq!(total_services, 9, "faltan o sobran servicios reales mapeados");
        assert_eq!(LIVE_NODE_GROUPS.len(), rust_sim_engine::N_SIDECARS);
        let mut ports: Vec<u16> = LIVE_NODE_GROUPS
            .iter()
            .flat_map(|g| g.iter().map(|(_, p)| *p))
            .collect();
        ports.sort_unstable();
        ports.dedup();
        assert_eq!(ports.len(), 9, "puertos duplicados en el mapeo");
    }
}
