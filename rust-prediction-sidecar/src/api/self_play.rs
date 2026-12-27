//! Self-play medido v2 — el "AlphaZero" del prediction sidecar (:8087).
//!
//! A diferencia del self-play legacy (:8080, TimingPredictor aislado y
//! mayoría de tareas sintéticas con ruido ±20%), este módulo corre **probes
//! reales y medidos** contra el propio sistema y sus dependencias:
//!
//!   - `http_health_{port}`  — GET /health cronometrado (sidecars vivos)
//!   - `tcp_connect_{port}`  — conexión TCP cronometrada (redis, postgres)
//!   - `git_head`            — `git rev-parse HEAD` cronometrado
//!   - `file_read`           — metadata de Cargo.toml cronometrada
//!
//! Loop por probe:
//!   1. `TimingPredictor::predict_step_duration` → duración estimada
//!      (None si <3 muestras — cold-start honesto, no se fabrica).
//!   2. Se ejecuta el probe real → `actual_ms` + éxito/fallo medido.
//!   3. `record_step_timing` alimenta las stats del predictor.
//!   4. Si hubo predicción → `PredictionExecutionRecord` (method_id
//!      `selfplay_measured`) → learning engine → ensemble Hedge + ML +
//!      JSONL + battery (`source: selfplay:measured` → legitimidad
//!      `measured`, NO synthetic — la duración es real, no simulada).
//!
//! Config (env):
//!   - `BYEBUT_SELFPLAY_V2` — "off"/"0"/"false" desactiva todo (default on).
//!   - `BYEBUT_SELFPLAY_V2_INTERVAL_SECS` — intervalo del scheduler
//!     (default 300).
//!   - `BYEBUT_SELFPLAY_HTTP_PORTS` — CSV de puertos para health checks
//!     (default "8087,8080,8083,8084").
//!   - `BYEBUT_SELFPLAY_TCP_PORTS` — CSV de puertos TCP (default
//!     "6380,54322" — redis y postgres locales de Supabase).
//!   - `BYEBUT_SELFPLAY_PROBE_TIMEOUT_MS` — timeout por probe HTTP/TCP
//!     (default 1500).

use std::path::PathBuf;
use std::time::{Duration, Instant};

use chrono::Utc;
use serde_json::json;
use tracing::{info, warn};
use uuid::Uuid;

use crate::api::domain_predictors::{ensemble_shared, learning_engine_shared, timing_shared};
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::ensemble_forecaster::PredictionContext;
use crate::prediction_modules::outcome_bus::{dispatch_outcome, OutcomeEnvelope, OutcomeStream};
use rust_shared_modules::learning::{BatteryEntry, BatteryRecorder};

// ============================================================================
// PROBES
// ============================================================================

#[derive(Debug, Clone)]
enum ProbeKind {
    HttpHealth {
        port: u16,
    },
    TcpConnect {
        port: u16,
    },
    GitHead,
    FileRead,
    /// GET a un endpoint del propio sidecar — trabajo real de API
    /// (metrics, battery, oracles), no un simple /health.
    ApiGet {
        path: String,
    },
    /// POST JSON a un endpoint del propio sidecar — ejercita el pipeline
    /// de predicción real (ensemble, unified orchestrator).
    /// `path` puede ser URL absoluta (http://...) para pegarle a OTROS
    /// sidecars del mesh — self-play cross-sidecar.
    ApiPost {
        path: String,
        body: serde_json::Value,
    },
    /// POST /ensemble/predict rotando por TODOS los DomainType — cada
    /// ciclo predice sobre un dominio distinto (70 en total) → el
    /// ensemble aprende sobre todo el espacio de predicción, no solo
    /// Technology. El dominio usado vuelve en ProbeOutcome para que el
    /// execution record lo registre correctamente.
    EnsembleDomainPredict,
    /// POST con payload rotativo — self-play que EJECUTA trabajo real
    /// (no solo lee estado): un subagente trabaja de verdad, se juega
    /// una partida real del casino, se hace una inferencia LLM real.
    /// `options` = (url, body) pairs; rota por cycle_count().
    RotatingApiPost {
        options: Vec<(String, serde_json::Value)>,
    },
}

/// Resultado de un probe: además de ok/ms/detail, puede declarar el
/// DomainType real sobre el que trabajó (para el execution record) y
/// `signals` — campos estructurados extraídos de la respuesta real
/// (agente que corrió, modelo LLM, resultado del juego). Alimentan el
/// leaderboard del workforce en /status.
struct ProbeOutcome {
    ok: bool,
    actual_ms: u64,
    detail: String,
    domain: Option<DomainType>,
    signals: Option<serde_json::Value>,
}

impl ProbeOutcome {
    fn new(ok: bool, actual_ms: u64, detail: String) -> Self {
        Self {
            ok,
            actual_ms,
            detail,
            domain: None,
            signals: None,
        }
    }
    fn with_signals(mut self, signals: serde_json::Value) -> Self {
        self.signals = Some(signals);
        self
    }
}

/// Los 70 DomainType en orden estable — rotación parejo del ensemble
/// predict. Nombres = variantes serde (PascalCase).
const DOMAIN_ROTATION: &[DomainType] = &[
    DomainType::Health,
    DomainType::Finance,
    DomainType::Education,
    DomainType::Relationships,
    DomainType::WorkCareer,
    DomainType::Housing,
    DomainType::Transportation,
    DomainType::Nutrition,
    DomainType::Entertainment,
    DomainType::Spirituality,
    DomainType::PoliticsCivics,
    DomainType::Environment,
    DomainType::Sustainability,
    DomainType::Technology,
    DomainType::Safety,
    DomainType::Legal,
    DomainType::ArtsCulture,
    DomainType::Sports,
    DomainType::Travel,
    DomainType::Shopping,
    DomainType::ESGCompliance,
    DomainType::Sociology,
    DomainType::Psychology,
    DomainType::Psychoanalysis,
    DomainType::Neuroscience,
    DomainType::Philosophy,
    DomainType::Ethics,
    DomainType::Epistemology,
    DomainType::Logic,
    DomainType::Moral,
    DomainType::Anthropology,
    DomainType::Economics,
    DomainType::PoliticalScience,
    DomainType::History,
    DomainType::Architecture,
    DomainType::Design,
    DomainType::Linguistics,
    DomainType::Semantics,
    DomainType::Geometry,
    DomainType::CognitiveScience,
    DomainType::CivilEngineering,
    DomainType::MechanicalEngineering,
    DomainType::ElectricalEngineering,
    DomainType::ElectronicEngineering,
    DomainType::ChemicalEngineering,
    DomainType::MaterialsEngineering,
    DomainType::AerospaceEngineering,
    DomainType::NavalEngineering,
    DomainType::BiomedicalEngineering,
    DomainType::NuclearEngineering,
    DomainType::SoftwareEngineering,
    DomainType::SystemsEngineering,
    DomainType::IndustrialEngineering,
    DomainType::EnvironmentalEngineering,
    DomainType::PetroleumGasEngineering,
    DomainType::Mathematics,
    DomainType::Physics,
    DomainType::Chemistry,
    DomainType::Biology,
    DomainType::Geography,
    DomainType::Astronomy,
    DomainType::AncientTechnology,
    DomainType::CurrentTechnology,
    DomainType::EnergySystems,
    DomainType::ReverseEngineering,
    DomainType::VirtualAugmentedReality,
    DomainType::Robotics,
    DomainType::CrossDisciplinaryInnovation,
    DomainType::CryptoHealth,
    DomainType::Monetization,
];

/// Índice de rotación de dominios — avanza uno por cada probe
/// EnsembleDomainPredict ejecutado. Atomic porque el scheduler y los
/// triggers manuales pueden solaparse.
fn domain_rotation_index() -> u64 {
    static IDX: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    IDX.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
}

fn rotated_domain() -> DomainType {
    let i = domain_rotation_index() as usize;
    DOMAIN_ROTATION[i % DOMAIN_ROTATION.len()]
}

#[derive(Debug, Clone)]
struct Probe {
    name: String,
    kind: ProbeKind,
}

/// Cada cuántos ciclos corre un probe (1 = todos). Para endpoints
/// pesados en bytes/procesamiento — gap-analysis devuelve ~1.1MB y
/// contracts ~38KB; martillarlos cada 60s contribuyó a colgar el
/// governor de :8084 (todos los proxies del IDE se ponían lentos).
fn probe_cycle_mod(name: &str) -> u32 {
    match name {
        "api_training_gap_analysis" | "api_subagents_contracts" => 10,
        // battery/sense lee llm_sidecar.db + BatteryStats → cada 5 ciclos.
        "api_battery_sense" => 5,
        // Inferencia LLM real cada 3 ciclos (~9min) — provider gratuito
        // pero no gratis en latencia; el resto de exec_* corre siempre.
        "exec_llm_infer" => 3,
        _ => 1,
    }
}

/// Contador de ciclos para el modulador de probes pesados y la
/// rotación de payloads. `next_cycle()` incrementa (run_cycle lo llama
/// una vez por ciclo); `current_cycle()` solo lee.
static CYCLE_COUNTER: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
fn next_cycle() -> u64 {
    CYCLE_COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1
}
fn current_cycle() -> u64 {
    CYCLE_COUNTER.load(std::sync::atomic::Ordering::Relaxed)
}

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn parse_ports(env_name: &str, default: &str) -> Vec<u16> {
    std::env::var(env_name)
        .unwrap_or_else(|_| default.to_string())
        .split(',')
        .filter_map(|s| s.trim().parse::<u16>().ok())
        .collect()
}

fn probe_timeout_ms() -> u64 {
    std::env::var("BYEBUT_SELFPLAY_PROBE_TIMEOUT_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(1500)
}

/// Timeout más holgado para probes que ejecutan trabajo real de API
/// (ensemble predict, unified orchestrator, research WAN live) — un
/// ping no necesita 30s, una predicción completa o una investigación
/// web multi-fuente sí. Default 30s: como los probes corren en
/// paralelo, el timeout solo define cuánto tarda el ciclo cuando algo
/// se cuelga de verdad.
fn api_probe_timeout_ms() -> u64 {
    std::env::var("BYEBUT_SELFPLAY_API_TIMEOUT_MS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(30000)
}

/// Base URL del propio sidecar para los probes ApiGet/ApiPost.
fn api_base() -> String {
    std::env::var("BYEBUT_SELFPLAY_API_BASE")
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string())
        .trim_end_matches('/')
        .to_string()
}

/// x-sidecar-key del propio proceso (lo exige el guard de :8087 en rutas
/// no-health/no-battery). Si el env no está, el probe pega sin auth → 401
/// medido, que también es un dato válido.
fn sidecar_key_header() -> Option<(String, String)> {
    std::env::var("SIDECAR_API_KEY")
        .ok()
        .filter(|k| !k.is_empty())
        .map(|k| ("x-sidecar-key".to_string(), k))
}

/// x-agent-vc: AgentCredential del self-play engine (gate agent_vc de
/// :8084, scope subagents:execute). Solo :8084 la lee; el resto de los
/// sidecars ignoran el header. Fallback a la credencial genérica.
fn agent_vc_header() -> Option<(String, String)> {
    std::env::var("BYEBUT_AGENT_VC_SELFPLAY")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .or_else(|| {
            std::env::var("BYEBUT_AGENT_VC")
                .ok()
                .filter(|v| !v.trim().is_empty())
        })
        .map(|v| ("x-agent-vc".to_string(), v.trim().to_string()))
}

/// Firma HMAC del request saliente (x-sidecar-ts + x-sidecar-sig). El
/// path firmado se extrae de la URL en runtime — sin query ni host, que
/// es lo que ve `req.path()` del guard actix del otro lado. No-op si
/// SIDECAR_API_KEY no está (mismo criterio que sidecar_key_header).
fn sign_probe(
    req: reqwest::RequestBuilder,
    method: &str,
    url: &str,
) -> reqwest::RequestBuilder {
    match reqwest::Url::parse(url) {
        Ok(u) => rust_shared_modules::sidecar_auth::sign_reqwest(req, method, u.path()),
        Err(_) => req,
    }
}

/// Lista de probes del ciclo. Los nombres son estables — las stats del
/// TimingPredictor se acumulan por step_name entre ciclos.
fn probes() -> Vec<Probe> {
    let mut out = Vec::new();
    for port in parse_ports(
        "BYEBUT_SELFPLAY_HTTP_PORTS",
        "8087,8080,8083,8084,8090,8091,8092",
    ) {
        out.push(Probe {
            name: format!("http_health_{}", port),
            kind: ProbeKind::HttpHealth { port },
        });
    }
    for port in parse_ports("BYEBUT_SELFPLAY_TCP_PORTS", "6380,54322") {
        out.push(Probe {
            name: format!("tcp_connect_{}", port),
            kind: ProbeKind::TcpConnect { port },
        });
    }
    out.push(Probe {
        name: "git_head".to_string(),
        kind: ProbeKind::GitHead,
    });
    out.push(Probe {
        name: "file_read".to_string(),
        kind: ProbeKind::FileRead,
    });

    // ── Probes de trabajo real ──────────────────────────────────────────
    // Estos ejercitan el pipeline de predicción de verdad: ensemble con
    // todos los backends, orchestrator unificado, métricas de dominio,
    // battery quality y un oracle externo (crypto). Acá el self-play
    // predice cuánto tarda una predicción — la métrica que importa.
    out.push(Probe {
        name: "api_domain_metrics".to_string(),
        kind: ProbeKind::ApiGet {
            path: "/api/v1/predictions/domain/metrics".to_string(),
        },
    });
    out.push(Probe {
        name: "api_learning_metrics".to_string(),
        kind: ProbeKind::ApiGet {
            path: "/api/v1/predictions/learning/metrics".to_string(),
        },
    });
    out.push(Probe {
        name: "api_battery_quality".to_string(),
        kind: ProbeKind::ApiGet {
            path: "/api/v1/battery/quality".to_string(),
        },
    });
    out.push(Probe {
        name: "api_ensemble_predict".to_string(),
        kind: ProbeKind::EnsembleDomainPredict,
    });
    // ── Probes cross-sidecar: trabajo real de OTROS engines del mesh ──
    // URLs absolutas — run_probe las usa tal cual. Mismo x-sidecar-key.
    out.push(Probe {
        name: "api_autonomous_agents".to_string(),
        kind: ProbeKind::ApiGet {
            path: "http://127.0.0.1:8084/api/v1/subagents/agents".to_string(),
        },
    });
    out.push(Probe {
        name: "api_autonomous_dataset".to_string(),
        kind: ProbeKind::ApiGet {
            path: "http://127.0.0.1:8084/api/v1/subagents/dataset".to_string(),
        },
    });
    out.push(Probe {
        name: "api_gamedev_learning".to_string(),
        kind: ProbeKind::ApiGet {
            path: "http://127.0.0.1:8090/api/v1/game-dev/learning/metrics".to_string(),
        },
    });
    out.push(Probe {
        name: "api_llm_models".to_string(),
        kind: ProbeKind::ApiGet {
            path: "http://127.0.0.1:8092/v1/models".to_string(),
        },
    });
    out.push(Probe {
        name: "api_llm_fusion".to_string(),
        kind: ProbeKind::ApiGet {
            path: "http://127.0.0.1:8092/api/v1/fusion/models".to_string(),
        },
    });
    out.push(Probe {
        name: "api_unified_predict".to_string(),
        kind: ProbeKind::ApiPost {
            path: "/api/v1/predictions/unified/predict".to_string(),
            body: serde_json::json!({ "scope": "DomainSpecific" }),
        },
    });
    out.push(Probe {
        name: "api_crypto_health".to_string(),
        kind: ProbeKind::ApiGet {
            path: "/api/v1/predictions/crypto/health-score".to_string(),
        },
    });
    // live=true → compute_score_with_live_research → WebResearchClient
    // pega a fuentes externas reales (arXiv, GitHub, Semantic Scholar,
    // Crossref, etc.) — el único probe que sale a la WAN. Es NUESTRO
    // cliente de research, pero el trabajo es externo: mide cuánto tarda
    // una investigación web real multi-fuente.
    out.push(Probe {
        name: "api_crypto_health_live".to_string(),
        kind: ProbeKind::ApiGet {
            path: "/api/v1/predictions/crypto/health-score?live=true".to_string(),
        },
    });

    // ── Pipeline propio :8087 — el resto de la superficie de predicción ──
    for (name, path) in [
        ("api_battery_stats", "/api/v1/battery/stats"),
        ("api_battery_sense", "/api/v1/battery/sense"),
        ("api_predictions_metrics", "/api/v1/predictions/metrics"),
        ("api_ml_status", "/api/v1/predictions/ml/status"),
        ("api_validation_metrics", "/api/v1/validation/metrics"),
        ("api_factcheck_health", "/api/v1/factcheck/health"),
        ("api_marketplace_listings", "/api/v1/marketplace/listings"),
        ("api_messaging_status", "/api/v1/messaging/status"),
        ("api_state_status", "/api/v1/state/status"),
        ("api_market_data_sources", "/api/v1/market-data/sources"),
        ("api_predictions_list", "/api/v1/predictions"),
        ("api_metrics", "/metrics"),
    ] {
        out.push(Probe {
            name: name.to_string(),
            kind: ProbeKind::ApiGet {
                path: path.to_string(),
            },
        });
    }

    // ── Swarm de agentes :8084 — TODOS los subagentes/autonomous ──────
    // La "gente" del sistema: cada endpoint ejercita un contrato de
    // agente distinto (registry, capacidad, tareas, RAG, verdict, power).
    for (name, path) in [
        ("api_subagents_agents", "/api/v1/subagents/agents"),
        ("api_subagents_capacity", "/api/v1/subagents/capacity"),
        ("api_subagents_contracts", "/api/v1/subagents/contracts"),
        ("api_subagents_tasks", "/api/v1/subagents/tasks"),
        ("api_subagents_smoke", "/api/v1/subagents/smoke/last"),
        ("api_subagents_rag_eval", "/api/v1/subagents/rag/eval"),
        ("api_subagents_verdict", "/api/v1/subagents/verdict"),
        ("api_autonomous_events", "/api/v1/autonomous/events"),
        ("api_training_metrics", "/api/v1/training/metrics"),
        (
            "api_training_curriculum",
            "/api/v1/training/curriculum/status",
        ),
        ("api_training_gap_analysis", "/api/v1/training/gap-analysis"),
        ("api_power_status", "/api/v1/power/status"),
    ] {
        out.push(Probe {
            name: name.to_string(),
            kind: ProbeKind::ApiGet {
                path: format!("http://127.0.0.1:8084{}", path),
            },
        });
    }

    // ── Game-dev :8090 — juegos, aprendizaje, plugins ─────────────────
    for (name, path) in [
        ("api_gamedev_casino_games", "/api/v1/game-dev/casino/games"),
        (
            "api_gamedev_learning_insights",
            "/api/v1/game-dev/learning/insights",
        ),
        ("api_gamedev_metrics", "/metrics"),
    ] {
        out.push(Probe {
            name: name.to_string(),
            kind: ProbeKind::ApiGet {
                path: format!("http://127.0.0.1:8090{}", path),
            },
        });
    }

    // ── Core :8091 — DRP, curfew, device agents ────────────────────────
    for (name, path) in [
        ("api_core_drp_status", "/api/v1/drp/status"),
        ("api_core_metrics", "/metrics"),
    ] {
        out.push(Probe {
            name: name.to_string(),
            kind: ProbeKind::ApiGet {
                path: format!("http://127.0.0.1:8091{}", path),
            },
        });
    }

    // ── LLM :8092 — routing, billing, usage ────────────────────────────
    for (name, path) in [
        ("api_llm_usage", "/api/v1/usage"),
        ("api_llm_billing_plans", "/api/v1/billing/plans"),
        ("api_llm_metrics", "/metrics"),
    ] {
        out.push(Probe {
            name: name.to_string(),
            kind: ProbeKind::ApiGet {
                path: format!("http://127.0.0.1:8092{}", path),
            },
        });
    }

    // ── Monolito :8080 — blockchain L1, self-play v1, mesh ─────────────
    for (name, path) in [
        ("api_monolith_metrics", "/metrics"),
        ("api_monolith_selfplay", "/api/agent/self-play/stats"),
    ] {
        out.push(Probe {
            name: name.to_string(),
            kind: ProbeKind::ApiGet {
                path: format!("http://127.0.0.1:8080{}", path),
            },
        });
    }

    // ── FASE 2: self-play que EJECUTA trabajo real ─────────────────────
    // Antes solo medíamos latencias de endpoints de lectura. Estos
    // probes disparan trabajo de verdad: un subagente corre, se juega
    // una partida provably-fair, hay una inferencia LLM real. El
    // predictor aprende cuánto tarda cada TIPO de trabajo — que es lo
    // que después usa para routing y scheduling.

    // Subagentes reales del swarm :8084 — rotación entre agentes
    // livianos/read-only (fast_deterministic, sin costo LLM).
    // parameters por agente: ChronosAgent exige inputs (manifest_deps/
    // crates/dag_deps o auto_workspace) — con {} vacío fallaba el 100%
    // de los probes y envenenaba su agent_perf (3.9% accuracy).
    let swarm_exec = "http://127.0.0.1:8084/api/v1/subagents/execute";
    let agent_probes: [(&str, serde_json::Value); 6] = [
        ("InsightsAgent", serde_json::json!({})),
        ("ChronosAgent", serde_json::json!({"auto_workspace": true})),
        ("ObservabilityAgent", serde_json::json!({})),
        ("ContextAgent", serde_json::json!({})),
        ("DebtTrackerAgent", serde_json::json!({})),
        ("DocFreshnessAgent", serde_json::json!({})),
    ];
    out.push(Probe {
        name: "exec_subagent".to_string(),
        kind: ProbeKind::RotatingApiPost {
            options: agent_probes
                .iter()
                .map(|(a, params)| {
                    (
                        swarm_exec.to_string(),
                        serde_json::json!({
                            "agent_name": a,
                            "task": format!("selfplay probe cycle — {} status check", a),
                            "parameters": params
                        }),
                    )
                })
                .collect(),
        },
    });

    // Partidas reales del casino play-money :8090 — rotación entre los
    // juegos que aceptan {bet, client_seed} sin params extra (verificado
    // live: slots ×9 + crash OK; plinko/baccarat/roulette/dice/mines
    // requieren bets/pick/cashout → 400, quedan afuera).
    let casino_games = [
        "byebut-slots-fruity",
        "byebut-slots-wheel",
        "byebut-slots-pick",
        "byebut-slots-respins",
        "byebut-slots-cluster",
        "byebut-slots-classic",
        "byebut-slots-megaways",
        "byebut-slots-olympus",
        "byebut-slots-ways",
        "byebut-slots-hold",
        "byebut-crash",
    ];
    out.push(Probe {
        name: "exec_casino_play".to_string(),
        kind: ProbeKind::RotatingApiPost {
            options: casino_games
                .iter()
                .map(|g| {
                    (
                        format!(
                            "http://127.0.0.1:8090/api/v1/game-dev/casino/games/{}/play",
                            g
                        ),
                        serde_json::json!({
                            "bet": 1,
                            "client_seed": format!(
                                "selfplay-{}",
                                std::time::SystemTime::now()
                                    .duration_since(std::time::UNIX_EPOCH)
                                    .map(|d| d.as_millis())
                                    .unwrap_or(0)
                            )
                        }),
                    )
                })
                .collect(),
        },
    });

    // Monte Carlo del motor de casino :8090 — verificación estadística
    // real (RTP empírico, uniformidad de mines, torneo de cashout en
    // crash). 300 rondas/juego ≈ 30k sims, <1s. Reporta house_edge_holds.
    out.push(Probe {
        name: "exec_casino_self_play".to_string(),
        kind: ProbeKind::RotatingApiPost {
            options: vec![(
                "http://127.0.0.1:8090/api/v1/game-dev/casino/self-play".to_string(),
                serde_json::json!({"rounds": 300}),
            )],
        },
    });

    // Inferencia LLM real :8092 — provider gratuito (gemini-flash-lite),
    // prompt mínimo. Rota entre los providers gratuitos del mesh.
    let llm_models = [
        "gemini-flash-lite-latest",
        "openai/gpt-oss-20b",
        "qwen/qwen3.8-27b",
    ];
    out.push(Probe {
        name: "exec_llm_infer".to_string(),
        kind: ProbeKind::RotatingApiPost {
            options: llm_models
                .iter()
                .map(|m| {
                    (
                        "http://127.0.0.1:8092/v1/chat/completions".to_string(),
                        serde_json::json!({
                            "model": m,
                            "messages": [{"role": "user", "content": "Reply with the single word: ok"}],
                            // task_type alimenta el routing aprendido UCB1
                            // del :8092 (model_stats por tipo de tarea).
                            "task_type": "selfplay_llm",
                            "max_tokens": 5
                        }),
                    )
                })
                .collect(),
        },
    });
    out
}

/// Ejecuta un probe real y devuelve ProbeOutcome (éxito, duración_ms,
/// detalle, dominio si aplica). Un probe que falla (puerto caído,
/// timeout, 401) sigue siendo una medición válida: el modelo aprende
/// que ese target es lento/caído/roto.
async fn run_probe(probe: &Probe) -> ProbeOutcome {
    let kind = &probe.kind;
    let start = Instant::now();
    let elapsed = || start.elapsed().as_millis() as u64;
    match kind {
        ProbeKind::HttpHealth { port } => {
            let url = format!("http://127.0.0.1:{}/health", port);
            let client = match reqwest::Client::builder()
                .timeout(Duration::from_millis(probe_timeout_ms()))
                .build()
            {
                Ok(c) => c,
                Err(e) => return ProbeOutcome::new(false, 0, format!("client: {}", e)),
            };
            match client.get(&url).send().await {
                Ok(resp) => {
                    let status = resp.status();
                    ProbeOutcome::new(status.is_success(), elapsed(), status.to_string())
                }
                Err(e) => ProbeOutcome::new(false, elapsed(), format!("http: {}", e)),
            }
        }
        ProbeKind::TcpConnect { port } => {
            match tokio::net::TcpStream::connect(("127.0.0.1", *port)).await {
                Ok(_) => ProbeOutcome::new(true, elapsed(), "connected".to_string()),
                Err(e) => ProbeOutcome::new(false, elapsed(), format!("tcp: {}", e)),
            }
        }
        ProbeKind::GitHead => {
            match rust_shared_modules::hidden_command::hidden_tokio_command("git")
                .args(["rev-parse", "HEAD"])
                .current_dir(repo_root())
                .output()
                .await
            {
                Ok(out) if out.status.success() => {
                    let head = String::from_utf8_lossy(&out.stdout)
                        .trim()
                        .chars()
                        .take(8)
                        .collect::<String>();
                    ProbeOutcome::new(true, elapsed(), format!("head={}", head))
                }
                Ok(out) => ProbeOutcome::new(
                    false,
                    elapsed(),
                    format!("git exit {}", out.status.code().unwrap_or(-1)),
                ),
                Err(e) => ProbeOutcome::new(false, elapsed(), format!("git: {}", e)),
            }
        }
        ProbeKind::FileRead => match tokio::fs::metadata(repo_root().join("Cargo.toml")).await {
            Ok(meta) => ProbeOutcome::new(true, elapsed(), format!("{} bytes", meta.len())),
            Err(e) => ProbeOutcome::new(false, elapsed(), format!("fs: {}", e)),
        },
        ProbeKind::EnsembleDomainPredict => {
            // Dominios rotativos: cada ejecución predice sobre un
            // DomainType distinto → el ensemble acumula samples reales
            // en TODO el espacio de dominios, no solo Technology.
            let domain = rotated_domain();
            let domain_name = serde_json::to_value(domain)
                .ok()
                .and_then(|v| v.as_str().map(|s| s.to_string()))
                .unwrap_or_else(|| "Technology".to_string());
            let client = match reqwest::Client::builder()
                .timeout(Duration::from_millis(api_probe_timeout_ms()))
                .build()
            {
                Ok(c) => c,
                Err(e) => return ProbeOutcome::new(false, 0, format!("client: {}", e)),
            };
            let url = format!("{}/api/v1/predictions/ensemble/predict", api_base());
            let mut req = client.post(&url).json(&serde_json::json!({
                "domain": domain_name,
                "features": { "selfplay_probe": 1.0, "probe_kind": 7.0 }
            }));
            if let Some((name, value)) = sidecar_key_header() {
                req = req.header(name, value);
            }
            if let Some((name, value)) = agent_vc_header() {
                req = req.header(name, value);
            }
            req = sign_probe(req, "POST", &url);
            match req.send().await {
                Ok(resp) => {
                    let status = resp.status();
                    match resp.bytes().await {
                        Ok(bytes) => {
                            let mut out = ProbeOutcome::new(
                                status.is_success(),
                                elapsed(),
                                format!("{} {}B domain={}", status, bytes.len(), domain_name),
                            );
                            out.domain = Some(domain);
                            out
                        }
                        Err(e) => ProbeOutcome::new(false, elapsed(), format!("body: {}", e)),
                    }
                }
                Err(e) => ProbeOutcome::new(false, elapsed(), format!("api: {}", e)),
            }
        }
        ProbeKind::RotatingApiPost { options } => {
            // Elige (url, body) según el ciclo actual — rota por el
            // largo de options. Mismo tratamiento que ApiPost: URL
            // puede ser absoluta (cross-sidecar) y consume body entero.
            if options.is_empty() {
                return ProbeOutcome::new(false, 0, "no options".to_string());
            }
            let (url, body) = &options[(current_cycle() as usize) % options.len()];
            let client = match reqwest::Client::builder()
                .timeout(Duration::from_millis(api_probe_timeout_ms()))
                .build()
            {
                Ok(c) => c,
                Err(e) => return ProbeOutcome::new(false, 0, format!("client: {}", e)),
            };
            let mut req = client.post(url.as_str()).json(body);
            if let Some((name, value)) = sidecar_key_header() {
                req = req.header(name, value);
            }
            if let Some((name, value)) = agent_vc_header() {
                req = req.header(name, value);
            }
            req = sign_probe(req, "POST", url.as_str());
            match req.send().await {
                Ok(resp) => {
                    let status = resp.status();
                    match resp.bytes().await {
                        Ok(bytes) => {
                            // Extrae señales estructuradas del trabajo
                            // real ejecutado — alimentan el leaderboard.
                            let mut out = ProbeOutcome::new(
                                status.is_success(),
                                elapsed(),
                                format!("{} {}B", status, bytes.len()),
                            );
                            if status.is_success() {
                                if let Ok(json) =
                                    serde_json::from_slice::<serde_json::Value>(&bytes)
                                {
                                    if let Some(sig) =
                                        extract_work_signals(&probe.name, &json, body, url)
                                    {
                                        out = out.with_signals(sig);
                                    }
                                }
                            }
                            out
                        }
                        Err(e) => ProbeOutcome::new(false, elapsed(), format!("body: {}", e)),
                    }
                }
                Err(e) => ProbeOutcome::new(false, elapsed(), format!("api: {}", e)),
            }
        }
        ProbeKind::ApiGet { path } | ProbeKind::ApiPost { path, .. } => {
            // Trabajo real de API: se consume el body completo para
            // medir el e2e true (handler + serialización), no solo TTFB.
            // `path` puede ser URL absoluta → probes cross-sidecar.
            let is_post = matches!(kind, ProbeKind::ApiPost { .. });
            let client = match reqwest::Client::builder()
                .timeout(Duration::from_millis(api_probe_timeout_ms()))
                .build()
            {
                Ok(c) => c,
                Err(e) => return ProbeOutcome::new(false, 0, format!("client: {}", e)),
            };
            let url = if path.starts_with("http") {
                path.to_string()
            } else {
                format!("{}{}", api_base(), path)
            };
            let mut req = if is_post {
                let body = match kind {
                    ProbeKind::ApiPost { body, .. } => body.clone(),
                    _ => serde_json::json!({}),
                };
                client.post(&url).json(&body)
            } else {
                client.get(&url)
            };
            if let Some((name, value)) = sidecar_key_header() {
                req = req.header(name, value);
            }
            if let Some((name, value)) = agent_vc_header() {
                req = req.header(name, value);
            }
            req = sign_probe(req, if is_post { "POST" } else { "GET" }, &url);
            match req.send().await {
                Ok(resp) => {
                    let status = resp.status();
                    match resp.bytes().await {
                        Ok(bytes) => ProbeOutcome::new(
                            status.is_success(),
                            elapsed(),
                            format!("{} {}B", status, bytes.len()),
                        ),
                        Err(e) => ProbeOutcome::new(false, elapsed(), format!("body: {}", e)),
                    }
                }
                Err(e) => ProbeOutcome::new(false, elapsed(), format!("api: {}", e)),
            }
        }
    }
}

// ============================================================================
// CYCLE
// ============================================================================

fn ms_to_hours(ms: u64) -> f64 {
    ms as f64 / 3_600_000.0
}

/// Graba el resultado medido en el battery canónico. `source:
/// selfplay:measured` → `legitimacy_class` = "measured" (auto-medición
/// real, no simulación ni evidencia externa). dedup_key único por ciclo —
/// las series temporales NO deben colapsar.
fn record_battery(probe: &str, predicted_ms: u64, actual_ms: u64, probe_ok: bool) {
    let error_ms = actual_ms as f64 - predicted_ms as f64;
    let accuracy_pct = if predicted_ms > 0 {
        (1.0 - (error_ms.abs() / predicted_ms as f64) * 100.0).max(0.0)
    } else {
        0.0
    };
    // La query lleva el timestamp del ciclo: is_duplicate() compara
    // input.query y sin esto todos los ciclos del mismo probe colapsarían
    // en un solo registro (la serie temporal es el dato, no debe deduplicar).
    let cycle_ts = Utc::now().timestamp_millis();
    let mut entry = BatteryEntry::new(
        "prediction_feedback.jsonl",
        "selfplay:timing",
        &format!(
            "Self-play measured probe '{}' @{} — predicted vs real duration (ms)",
            probe, cycle_ts
        ),
        json!({
            "task_type": probe,
            "predicted_ms": predicted_ms,
            "actual_ms": actual_ms,
            "error_ms": error_ms,
            "accuracy_pct": accuracy_pct,
            "measured": true,
            "probe_ok": probe_ok,
        }),
    );
    entry.confidence = 0.7;
    entry.source = "selfplay:measured".to_string();
    entry.dedup_key = Some(format!("sp2-{}-{}", probe, cycle_ts));
    entry.metadata = json!({
        "type": "selfplay_measured",
        "engine": "self_play_v2",
        "probe": probe,
    });
    if let Err(e) = BatteryRecorder::new().record(&entry) {
        warn!("[SelfPlayV2] battery record failed: {}", e);
    }
}

/// Un ciclo completo: corre todos los probes, alimenta TimingPredictor y
/// (cuando hay predicción) escribe execution records + battery.
/// Devuelve un resumen JSON — también lo expone el endpoint manual.
// ============================================================================
// WORKFORCE — leaderboard vivo del trabajo real ejecutado por self-play
// ============================================================================
//
// Los probes de ejecución (subagente, partida, inferencia LLM) extraen
// señales estructuradas de cada respuesta y las agregan acá: qué agente
// corre más rápido, qué modelo LLM rinde mejor, qué juegos pagan. Es el
// dataset que después puede alimentar routing (elegir el agente/modelo
// más rápido para cada tipo de tarea) y es visible en /status + panel.

#[derive(Default, Clone)]
struct WorkAgg {
    runs: u64,
    fails: u64,
    total_ms: f64,
    wins: u64,
    tokens: u64,
}

fn workforce() -> &'static std::sync::Mutex<std::collections::HashMap<String, WorkAgg>> {
    static W: std::sync::OnceLock<std::sync::Mutex<std::collections::HashMap<String, WorkAgg>>> =
        std::sync::OnceLock::new();
    W.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
}

fn dig<'a>(v: &'a serde_json::Value, keys: &[&str]) -> Option<&'a serde_json::Value> {
    let mut cur = v;
    for k in keys {
        cur = cur.get(*k)?;
    }
    Some(cur)
}

fn dig_f64(v: &serde_json::Value, paths: &[&[&str]]) -> Option<f64> {
    paths
        .iter()
        .find_map(|p| dig(v, p).and_then(|x| x.as_f64()))
}

/// Extrae señales del trabajo real según el probe que las produjo.
/// Devuelve {kind, name, ...métricas} o None si la respuesta no trae
/// nada útil. `kind` ∈ agent|game|model — es la dimensión del leaderboard.
fn extract_work_signals(
    probe_name: &str,
    json: &serde_json::Value,
    body: &serde_json::Value,
    url: &str,
) -> Option<serde_json::Value> {
    match probe_name {
        "exec_subagent" => {
            // El agente que pedimos lo sabemos del body; del response
            // sacamos cuánto tardó ADENTRO del agente (execution_time_ms)
            // vs el wall-clock del probe — esa diferencia es overhead
            // del orquestador y también es señal.
            let agent = body.get("agent_name")?.as_str()?.to_string();
            let exec_ms = dig_f64(
                json,
                &[
                    &["execution_time_ms"],
                    &["result", "execution_time_ms"],
                    &["data", "execution_time_ms"],
                ],
            );
            let wall_ms = dig_f64(
                json,
                &[
                    &["wall_time_ms"],
                    &["result", "wall_time_ms"],
                    &["data", "wall_time_ms"],
                ],
            );
            let success = dig(json, &["success"])
                .or_else(|| dig(json, &["result", "success"]))
                .and_then(|x| x.as_bool());
            Some(json!({
                "kind": "agent",
                "name": agent,
                "exec_ms": exec_ms,
                "inner_wall_ms": wall_ms,
                "reported_success": success,
            }))
        }
        "exec_casino_play" => {
            // Game id sale de la URL (.../games/{id}/play); del response
            // el resultado económico real de la partida.
            let game = url.rsplit('/').nth(1).unwrap_or("unknown").to_string();
            let win = dig_f64(
                json,
                &[
                    &["result", "total_win"],
                    &["total_win"],
                    &["win"],
                    &["result", "win"],
                    &["payout"],
                ],
            );
            let bet = body.get("bet").and_then(|x| x.as_f64()).unwrap_or(0.0);
            Some(json!({
                "kind": "game",
                "name": game,
                "bet": bet,
                "win": win,
            }))
        }
        "exec_llm_infer" => {
            // `model` del request es lo pedido; `model` del response es
            // lo que realmente sirvió el mesh — si difieren, el router
            // hizo fallback y eso también es señal.
            let requested = body.get("model").and_then(|x| x.as_str()).unwrap_or("?");
            let served = json
                .get("model")
                .and_then(|x| x.as_str())
                .unwrap_or(requested);
            let tokens = dig_f64(
                json,
                &[&["usage", "total_tokens"], &["usage", "completion_tokens"]],
            );
            Some(json!({
                "kind": "model",
                "name": served,
                "requested": requested,
                "tokens": tokens,
            }))
        }
        _ => None,
    }
}

/// Agrega las señales de un probe al leaderboard del workforce.
fn record_workforce(signals: &serde_json::Value, ok: bool, wall_ms: u64) {
    let (kind, name) = match (
        signals.get("kind").and_then(|x| x.as_str()),
        signals.get("name").and_then(|x| x.as_str()),
    ) {
        (Some(k), Some(n)) => (k.to_string(), n.to_string()),
        _ => return,
    };
    let key = format!("{}/{}", kind, name);
    if let Ok(mut map) = workforce().lock() {
        let agg = map.entry(key).or_default();
        agg.runs += 1;
        if !ok {
            agg.fails += 1;
        }
        agg.total_ms += wall_ms as f64;
        if kind == "game" && signals.get("win").and_then(|x| x.as_f64()).unwrap_or(0.0) > 0.0 {
            agg.wins += 1;
        }
        if let Some(t) = signals.get("tokens").and_then(|x| x.as_f64()) {
            agg.tokens += t as u64;
        }
    }
}

/// Serializa el leaderboard para /status — ordenado por runs desc.
fn workforce_snapshot() -> serde_json::Value {
    let map = match workforce().lock() {
        Ok(m) => m.clone(),
        Err(_) => return json!({}),
    };
    let mut rows: Vec<serde_json::Value> = map
        .iter()
        .map(|(key, a)| {
            let (kind, name) = key.split_once('/').unwrap_or(("?", key.as_str()));
            json!({
                "kind": kind,
                "name": name,
                "runs": a.runs,
                "fails": a.fails,
                "avg_ms": if a.runs > 0 { a.total_ms / a.runs as f64 } else { 0.0 },
                "wins": a.wins,
                "tokens": a.tokens,
            })
        })
        .collect();
    rows.sort_by(|a, b| {
        b["runs"]
            .as_u64()
            .unwrap_or(0)
            .cmp(&a["runs"].as_u64().unwrap_or(0))
    });
    json!(rows)
}

pub async fn run_cycle() -> serde_json::Value {
    let cycle = next_cycle();
    let probe_list: Vec<Probe> = probes()
        .into_iter()
        .filter(|p| cycle.is_multiple_of(probe_cycle_mod(&p.name) as u64))
        .collect();

    // Fase 1 — predicciones: stats puras, sin ejecutar nada. Se toman
    // ANTES de correr los probes → la comparación predicho-vs-real es
    // honesta (el predictor no vio esta muestra).
    let mut pending = Vec::with_capacity(probe_list.len());
    for probe in &probe_list {
        let step = format!("selfplay:{}", probe.name);
        let prediction = timing_shared().predict_step_duration(&step).await;
        pending.push((probe.clone(), step, prediction));
    }

    // Fase 2 — ejecución con concurrencia acotada (chunks de 8) para evitar
    // picos de ~95% CPU al lanzar 58 probes pesados simultáneamente.
    let mut outcomes = Vec::with_capacity(pending.len());
    for chunk in pending.chunks(8) {
        let batch =
            futures_util::future::join_all(chunk.iter().map(|(probe, _, _)| run_probe(probe)))
                .await;
        outcomes.extend(batch);
    }

    // Fase 3 — registro secuencial: timing stats + learning engine +
    // battery (el battery escribe JSONL — serializado a propósito para
    // no intercalar líneas en el archivo).
    let mut results = Vec::with_capacity(pending.len());
    let mut records_written = 0usize;
    let mut skipped_no_prediction = 0usize;

    for ((probe, step, prediction), outcome) in pending.into_iter().zip(outcomes) {
        let (ok, actual_ms, detail) = (outcome.ok, outcome.actual_ms, outcome.detail);
        let signals = outcome.signals;
        // Dominio real del probe (rotación ensemble) — el execution
        // record lo usa para que las métricas por dominio sean honestas.
        let record_domain = outcome.domain.unwrap_or(DomainType::Technology);
        timing_shared()
            .record_step_timing(step.clone(), actual_ms)
            .await;

        let mut entry = json!({
            "probe": probe.name,
            "ok": ok,
            "actual_ms": actual_ms,
            "detail": detail,
        });
        // Señales del trabajo real ejecutado → leaderboard del workforce.
        if let Some(sig) = &signals {
            record_workforce(sig, ok, actual_ms);
            entry["signals"] = sig.clone();
        }

        if let Some(pred) = prediction {
            // Features del contexto + voto del ensemble REAL: los members
            // quedan atribuidos en el record (method_id por backend:
            // domain_stats, recent_ema, global_stats, ml_v1) → el
            // CombinationSearcher puede evaluar combinaciones de métodos
            // de verdad, no solo el scalar del TimingPredictor.
            let mut features = std::collections::HashMap::new();
            features.insert("selfplay_probe".to_string(), 1.0);
            features.insert(
                "probe_kind".to_string(),
                match probe.kind {
                    ProbeKind::HttpHealth { .. } => 1.0,
                    ProbeKind::TcpConnect { .. } => 2.0,
                    ProbeKind::GitHead => 3.0,
                    ProbeKind::FileRead => 4.0,
                    ProbeKind::ApiGet { .. } => 5.0,
                    ProbeKind::ApiPost { .. } => 6.0,
                    ProbeKind::EnsembleDomainPredict => 7.0,
                    ProbeKind::RotatingApiPost { .. } => 8.0,
                },
            );
            let ctx = PredictionContext {
                domain: Some(record_domain),
                features: features.clone(),
                timestamp: None,
            };
            let mut members = ensemble_shared().collect_members(&ctx);
            // El TimingPredictor per-step ("selfplay:{probe}") es el único
            // miembro que conoce la IDENTIDAD del probe — sin él el
            // ensemble solo promedia el dominio y las duraciones de probes
            // son bimodales (ms ↔ decenas de segundos), lo que dejaba
            // was_successful en ~15-36% estructural. Entra como voter
            // "timing_stats": el Hedge aprende su peso real por dominio.
            members.push(crate::prediction_modules::learning_engine::EnsembleMember {
                method_id: "timing_stats".to_string(),
                predicted_impact: 0.0,
                predicted_cost: 0.0,
                predicted_time_hours: ms_to_hours(pred.predicted_ms),
                confidence: (pred.confidence_percent / 100.0).clamp(0.0, 1.0),
                outcomes: std::collections::BTreeMap::new(),
            });
            let fused = if members.is_empty() {
                None
            } else {
                ensemble_shared().fuse(Some(record_domain), &members)
            };

            // Predicción registrada: la fusión del ensemble si existe
            // (method_id "ensemble", igual que producción); si no, el
            // scalar del TimingPredictor (method_id selfplay_measured).
            // El "actual" es la duración medida del probe — y SOLO esa
            // dimensión tiene outcome real: el probe mide tiempo, no
            // impacto ni costo. Por eso predicted_impact/cost van en 0
            // (convención "no predije esto" → no votan en métricas,
            // Hedge ni ML) y los members conservan únicamente su voto
            // time_hours (+dims extra). Antes se replicaba la duración
            // en las 3 dims — contaminaba impact/cost con valores de
            // tiempo y diluía el accuracy de cada método.
            let (pi, pc, pt, ai, ac, at, method_id, conf, mut ensemble_members) = match &fused {
                Some(f) => {
                    let a = ms_to_hours(actual_ms);
                    (
                        0.0,
                        0.0,
                        f.predicted_time_hours,
                        0.0,
                        0.0,
                        a,
                        "ensemble".to_string(),
                        f.confidence_pct,
                        members.clone(),
                    )
                }
                None => {
                    let v = ms_to_hours(pred.predicted_ms);
                    let a = ms_to_hours(actual_ms);
                    (
                        0.0,
                        0.0,
                        v,
                        0.0,
                        0.0,
                        a,
                        "selfplay_measured".to_string(),
                        pred.confidence_percent,
                        Vec::new(),
                    )
                }
            };
            // Confidence calibrada por la accuracy histórica del dominio
            // (learning_engine::calibrate_confidence, mismo criterio que
            // unified_engine). Sin esto el ensemble reporta su confianza
            // cruda (~95-100) y domains con outcomes reales medidos mal
            // (p.ej. probes selfplay) inflan confidence_calibration.
            let conf = learning_engine_shared().calibrate_confidence(conf, Some(record_domain));

            for m in &mut ensemble_members {
                m.predicted_impact = 0.0;
                m.predicted_cost = 0.0;
            }

            let _ack = dispatch_outcome(OutcomeEnvelope {
                source_stream: OutcomeStream::SelfPlay,
                prediction_id: Uuid::new_v4(),
                domain: record_domain,
                predicted_impact: pi,
                actual_impact: ai,
                predicted_cost: pc,
                actual_cost: ac,
                predicted_time_hours: pt,
                actual_time_hours: at,
                confidence_pct: conf,
                // was_successful = la PREDICCIÓN de tiempo acertó
                // (±25% del actual medido), no "el probe corrió" —
                // `ok` es solo ejecución. Mandar ok envenenaba
                // confidence_calibration con ~100% success artificial.
                was_successful: crate::prediction_modules::learning_engine::time_prediction_success(
                    pt, at,
                )
                .unwrap_or(false),
                executed_at: Utc::now(),
                method_id: Some(method_id),
                features,
                ensemble_members,
                outcomes: std::collections::BTreeMap::new(),
            });
            record_battery(&probe.name, pred.predicted_ms, actual_ms, ok);
            records_written += 1;
            entry["predicted_ms"] = json!(pred.predicted_ms);
            entry["ensemble_members"] = json!(members.len());
            entry["fused"] = json!(fused.is_some());
            entry["recorded"] = json!(true);
        } else {
            skipped_no_prediction += 1;
            entry["recorded"] = json!(false);
            entry["reason"] = json!("cold_start(<3 samples)");
        }
        results.push(entry);
    }

    info!(
        "[SelfPlayV2] ciclo completo: {} records escritos, {} probes sin predicción (cold-start)",
        records_written, skipped_no_prediction
    );

    json!({
        "status": "ok",
        "engine": "self_play_v2",
        "probes_ran": results.len(),
        "records_written": records_written,
        "skipped_no_prediction": skipped_no_prediction,
        "results": results,
        "timestamp": Utc::now().to_rfc3339(),
    })
}

// ============================================================================
// HTTP HANDLERS + SCHEDULER
// ============================================================================

/// Último resumen de ciclo — lo lee el endpoint de status.
fn last_cycle() -> &'static std::sync::RwLock<Option<serde_json::Value>> {
    static LAST: std::sync::OnceLock<std::sync::RwLock<Option<serde_json::Value>>> =
        std::sync::OnceLock::new();
    LAST.get_or_init(|| std::sync::RwLock::new(None))
}

/// Snapshot liviano de self-play para `/api/v1/predictions/overview`.
pub fn overview_snapshot() -> serde_json::Value {
    let last = last_cycle().read().ok().and_then(|g| g.clone());
    let last_summary = last.as_ref().map(|v| {
        json!({
            "timestamp": v.get("timestamp"),
            "probes_ran": v.get("probes_ran"),
            "records_written": v.get("records_written"),
        })
    });
    json!({
        "enabled": selfplay_enabled(),
        "interval_secs": interval_secs(),
        "probes_total": probes().len(),
        "timing_samples": timing_shared().get_sample_count(),
        "last_cycle": last_summary,
    })
}

/// GET /api/v1/predictions/selfplay/status — estado del engine.
pub async fn status() -> actix_web::HttpResponse {
    let last = last_cycle().read().ok().and_then(|g| g.clone());
    actix_web::HttpResponse::Ok().json(json!({
        "engine": "self_play_v2",
        "enabled": selfplay_enabled(),
        "interval_secs": interval_secs(),
        "probes_configured": probes().iter().map(|p| p.name.clone()).collect::<Vec<_>>(),
        "timing_samples": timing_shared().get_sample_count(),
        "workforce": workforce_snapshot(),
        "last_cycle": last,
    }))
}

/// POST /api/v1/predictions/selfplay/run — dispara un ciclo manual.
pub async fn trigger() -> actix_web::HttpResponse {
    let summary = run_cycle().await;
    if let Ok(mut guard) = last_cycle().write() {
        *guard = Some(summary.clone());
    }
    actix_web::HttpResponse::Ok().json(summary)
}

/// Wrapper del ciclo que persiste el resumen para /status. Lo usa el
/// scheduler de main.rs.
pub async fn run_cycle_tracked() -> serde_json::Value {
    let summary = run_cycle().await;
    if let Ok(mut guard) = last_cycle().write() {
        *guard = Some(summary.clone());
    }
    summary
}

pub fn selfplay_enabled() -> bool {
    std::env::var("BYEBUT_SELFPLAY_V2")
        .map(|v| {
            !matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(true)
}

pub fn interval_secs() -> u64 {
    std::env::var("BYEBUT_SELFPLAY_V2_INTERVAL_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(180)
}

/// Scheduler background: primer ciclo inmediato (warm-up de stats), luego
/// cada `interval_secs`. Se invoca una vez desde main().
pub fn spawn_scheduler() {
    if !selfplay_enabled() {
        info!("[SelfPlayV2] deshabilitado por BYEBUT_SELFPLAY_V2");
        return;
    }
    let secs = interval_secs();
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(secs));
        // primer tick inmediato → ciclo warm-up al boot
        loop {
            ticker.tick().await;
            let _ = run_cycle_tracked().await;
        }
    });
    info!("[SelfPlayV2] scheduler iniciado (intervalo {}s)", secs);
}
