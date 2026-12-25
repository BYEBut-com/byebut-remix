// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! ByeBut Sidecar - Main entry point
//!
//! This is the main binary that runs the Rust sidecar service.
//! It provides REST API and WebSocket endpoints for blind relay and core features.
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

use actix_cors::Cors;
use actix_governor::{Governor, GovernorConfigBuilder};
use actix_web::http::header;
use actix_web::{middleware, web, App, HttpRequest, HttpResponse, HttpServer};
use byebut_sidecar::agent_interface::{
    AgentCommandProcessor, ChatInterface, CodeInspector, SecuritySentry,
};
use byebut_sidecar::api::v1::strategic_risk::{
    configure_routes as configure_strategic_risk_routes, StrategicRiskState,
};
#[allow(unused_imports)]
use byebut_sidecar::api::{
    self, dashboard::DashboardHandler, landing::LandingHandler, landing_assets,
    landing_composition, landing_copy, landing_optimization, ui_optimization,
    verifiable_credentials, webauthn,
};
use byebut_sidecar::autonomous::bybotbot::{ByBotBotConfig, ByBotBotRuntime};
use byebut_sidecar::autonomous::continuous_learning::ContinuousLearning;
use byebut_sidecar::autonomous::full_stack_orchestrator::FullStackOrchestrator;
use byebut_sidecar::autonomous::self_healing_orchestrator::SelfHealingOrchestrator;
use byebut_sidecar::autonomous::subagents::{
    AccessibilityTestAgent, AutoDiscoveryAgent, AutoFormatAgent, AutoRepairAgent,
    AutomationDocumentationAgent, BackendGeneratorAgent, CICDPredictionAgent, CodeAnalysisAgent,
    CodeGenerationAgent, CodeQualityAgent, CodeSearchAgent, CompilerFixAgent, CreativityAgent,
    DataVizAgent, DebtTrackerAgent, DependencyFixAgent, DocGeneratorAgent, DocumentWriterAgent,
    DocumentationAgent, E2ETestAgent, ErrorPatternAgent, FrontendGeneratorAgent, GitHubAgent,
    InsightsAgent, IntegrationTestAgent, MarketAgent, MigrationGeneratorAgent,
    MigrationValidatorAgent, PerformanceTestAgent, PredictionsAgent, ReviewLocalStateAgent,
    ReviewSecondContractAgent, SecurityAgent, SecurityTestAgent, StackOverflowAgent,
    SubagentOrchestrator, TechnologyAgent, TerminalCommandPredictionAgent, TestExecutionAgent,
    UnitTestAgent, WarningCleanerAgent, WebSearchAgent, WorkflowAgent,
};
use byebut_sidecar::autonomous::AutonomousAgent;
use byebut_sidecar::autonomous::FrontendExecutor;
use byebut_sidecar::code_evolution::CodeEvolutionEngine;
use byebut_sidecar::data_aggregation::LicenseManager;
use byebut_sidecar::extraordinary::IntelligenceCore;
use byebut_sidecar::init_logging;
use byebut_sidecar::modules::auth::AuthEngine;
use byebut_sidecar::modules::automation_config::AutomationConfig;
use byebut_sidecar::modules::meta_orchestrator::BiologicalRecoveryPlugin;
// MIGRATED: Now using Unified Prediction Engine's learning engine via PredictionOrchestrator
use byebut_sidecar::modules::blind_relay;
use byebut_sidecar::modules::co2_tracker::Co2Tracker;
use byebut_sidecar::modules::code_generator::CodeGenerator;

use byebut_sidecar::modules::code_generator_offline::OfflineCodeGenerator;
#[allow(unused_imports)]
use byebut_sidecar::modules::cohesion_bridge::{global_bridge, init_global_bridge};
use byebut_sidecar::modules::cohesive_ecosystem::CohesiveEcosystem;
use byebut_sidecar::modules::console_alert_system::ConsoleAlertSystem;
use byebut_sidecar::modules::content_generation_engine::ContentGenerationEngine;
use byebut_sidecar::modules::ecosystem_fusion_engine::EcosystemFusionEngine;
use byebut_sidecar::modules::esg_reporting_engine::EsgReportingEngine;
use byebut_sidecar::modules::imperial_intelligence_engine::ImperialIntelligenceEngine;
#[allow(unused_imports)]
use byebut_sidecar::modules::interactive_training_bot::{
    InteractiveTrainingBot, TrainingBotConfig,
};
use byebut_sidecar::modules::legal_compliance_engine::LegalComplianceEngine;
use byebut_sidecar::modules::market_research_engine::MarketResearchEngine;
use byebut_sidecar::modules::meta_learning_engine::NeuralLearningBridge;
use byebut_sidecar::modules::meta_orchestrator::MetaOrchestrator;
use byebut_sidecar::modules::meta_orchestrator::{ExtraordinaryPlugin, UserFlowPlugin};
use byebut_sidecar::modules::sidecar_mesh::{MeshCohesionBridge, SidecarMesh};
use byebut_sidecar::modules::swarm_mesh::{SwarmMeshManager, SwarmNodeRole};
// use byebut_sidecar::modules::media_generation::{ImageGenerator, LocalImageGenerator, VideoGenerator, MediaCache, QualityChecker}; // TEMPORARILY DISABLED: compilation errors, not related to roadmaps
use byebut_sidecar::modules::blockchain::{
    abi_codec::AbiCodec,
    atomic_cross_chain_swaps::{AtomicCrossChainSwaps, AtomicSwapConfig},
    bug_bounty::{BugBountyConfig, BugBountySystem},
    carbon_credits::CarbonCreditsEngine,
    carbon_marketplace::CarbonMarketplace,
    consensus_engine::{ConsensusConfig, ProofOfImpactConsensus},
    dht_storage::{DhtStorage, DhtStorageConfig},
    esg_onchain::EsgOnchain,
    formal_verification::FormalVerifier,
    hsm_integration::{HsmClient, HsmConfig},
    impact_dao::ImpactDao,
    impact_tracker_integration::ImpactTrackerIntegration,
    impact_verification::ImpactVerificationEngine,
    launch_config::LaunchConfigBuilder,
    layer1_token_engine::{L1TokenEngine, ProofOfImpact},
    layer2_rollups::{Layer2Rollups, RollupConfig},
    mainnet_genesis::MainnetGenesisBlock,
    mpc_key_management::{MpcConfig, MpcKeyManager},
    p2p_network::{P2PConfig, P2PNetwork},
    permissionless_validators::{PermissionlessValidatorConfig, PermissionlessValidators},
    rpc_server::{ByeButChainRpcServer, RpcServerState},
    solana_bridge::{SolanaBridge, SolanaBridgeConfig},
    solidity_compiler::{CompilerConfig, SolidityCompiler},
    spv_verification::{SpvConfig, SpvVerifier},
    staking_contract::{StakingConfig, StakingContract},
    state_db::StateDb,
    svm_compatibility::{SvmCompatibilityLayer, SvmConfig},
    validator_onboarding::{ValidatorOnboarding, ValidatorOnboardingConfig},
    wasm_vm::WasmVmRuntime,
    zk_proving_system::{ZkConfig, ZkProvingSystem},
};
#[cfg(feature = "feedback-system")]
use byebut_sidecar::modules::feedback_system::{FeedbackConfig, FeedbackSystem};
#[cfg(feature = "documentation-automation")]
use byebut_sidecar::modules::file_organizer::FileOrganizer;
use byebut_sidecar::modules::landing_asset_coordinator::LandingAssetCoordinator;
use byebut_sidecar::modules::landing_composition_engine::LandingCompositionEngine;
use byebut_sidecar::modules::landing_copy_generator::LandingCopyGenerator;
use byebut_sidecar::modules::landing_dpg_optimizer::LandingDpgOptimizer;
use byebut_sidecar::modules::landing_generator::LandingGenerator;
use byebut_sidecar::modules::landing_learning_engine::LandingLearningEngine;
#[cfg(feature = "lexicon-updater")]
use byebut_sidecar::modules::lexicon_updater::{LexiconUpdater, LexiconUpdaterConfig};
use byebut_sidecar::modules::multi_product_pricing_engine::MultiProductPricingEngine;
use byebut_sidecar::modules::policy_validator::PolicyValidator;
use byebut_sidecar::modules::scientific_calculator::ScientificCalculator;
#[cfg(feature = "documentation-automation")]
use byebut_sidecar::modules::state_tracker::StateTracker;
use byebut_sidecar::modules::system_bridge::SystemBridge;
use byebut_sidecar::modules::technology_fusion_engine::TechnologyFusionEngine;
use byebut_sidecar::modules::tenant_router::TenantRouter;
#[cfg(feature = "training-engine")]
use byebut_sidecar::modules::training_engine::{LLMProvider, TrainingConfig, TrainingEngine};
use byebut_sidecar::modules::unified_prediction_engine::{
    PredictionEngine, PredictionOrchestrator,
};
use byebut_sidecar::modules::uruguay_digital_legislative_protocol::{
    AgesicPdiConfig, GoogleWorkspaceConfig, MicrosoftGraphConfig, MicrosoftGraphEnvironment,
    UruguayDigitalLegislativeProtocol,
};
#[cfg(feature = "broadcaster")]
use byebut_sidecar::modules::websocket_broadcaster::Broadcaster;
use byebut_sidecar::modules::wellness_engine::WellnessEngine;
use byebut_sidecar::modules::xp_calculator::XpCalculator;
use byebut_sidecar::nervio_bridge::NervioBridge;
use byebut_sidecar::nervio_swarm_interceptor::NervioSwarmInterceptor;
use byebut_sidecar::swarm::database::CurfewDatabase;
use byebut_sidecar::tick_scheduler::TickScheduler;
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
use std::env;
use std::sync::Arc;
use std::sync::Mutex;
use std::sync::OnceLock;
use tokio::signal;
use tracing::{error, info};

// Constants
#[allow(dead_code)]
const DEFAULT_HOST: &str = "127.0.0.1";
#[allow(dead_code)]
const DEFAULT_PORT: u16 = 8080;
#[allow(dead_code)]
const DEFAULT_WORKERS: usize = 4;

// Middleware para restringir endpoint a localhost solamente
fn localhost_only(req: HttpRequest) -> bool {
    is_loopback_peer(req.peer_addr())
}

fn is_loopback_peer(peer_addr: Option<std::net::SocketAddr>) -> bool {
    peer_addr.is_some_and(|addr| addr.ip().is_loopback())
}

// ─── Shared-secret guard (mismo contrato que los demás sidecars) ─────────────
// Si SIDECAR_API_KEY está configurada, todas las rutas (excepto health probes)
// exigen el header `x-sidecar-key`. Si no está configurada, el guard es no-op —
// pero el servidor solo debe bindear a interfaces no-loopback con la key seteada.
static SIDECAR_API_KEY: OnceLock<Option<String>> = OnceLock::new();

async fn sidecar_api_key_guard(
    req: actix_web::dev::ServiceRequest,
    next: actix_web::middleware::Next<impl actix_web::body::MessageBody>,
) -> Result<actix_web::dev::ServiceResponse<impl actix_web::body::MessageBody>, actix_web::Error> {
    if matches!(req.path(), "/live" | "/ready" | "/health" | "/healthz") {
        return next.call(req).await;
    }

    if let Some(expected) = SIDECAR_API_KEY.get().and_then(|k| k.as_deref()) {
        let header_key = req
            .headers()
            .get("x-sidecar-key")
            .and_then(|v| v.to_str().ok());
        // ?key= en query string: mismo escape que tiene el guard de :8087 —
        // Prometheus scrape_config no puede mandar headers custom en todas
        // las versiones y necesita una vía de auth para /metrics.
        let query_key = req
            .query_string()
            .split('&')
            .find_map(|pair| pair.strip_prefix("key=").map(str::to_string));
        let provided = header_key.map(str::to_string).or(query_key);

        if provided.as_deref() != Some(expected) {
            return Err(actix_web::error::ErrorUnauthorized(
                "invalid or missing X-Sidecar-Key",
            ));
        }

        // Firma HMAC por request (anti-TOFU/replay): ver sidecar_auth.
        let sig_ts = req
            .headers()
            .get("x-sidecar-ts")
            .and_then(|v| v.to_str().ok());
        let sig = req
            .headers()
            .get("x-sidecar-sig")
            .and_then(|v| v.to_str().ok());
        if let Err(msg) = rust_shared_modules::sidecar_auth::guard_check(
            req.method().as_str(),
            req.path(),
            sig_ts,
            sig,
            expected,
        ) {
            return Err(actix_web::error::ErrorUnauthorized(msg));
        }
    }

    next.call(req).await
}

// ─── Helper Functions for Initialization ─────────────────────────────────────

async fn init_database() -> (PgPool, String) {
    let mut database_url = env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgres://postgres:postgres@localhost:5432/byebut".to_string());

    // sqlx only accepts disable, allow, prefer, require, verify-ca, verify-full
    if database_url.contains("sslmode=no-verify") {
        database_url = database_url.replace("sslmode=no-verify", "sslmode=require");
    }

    let pool = match PgPoolOptions::new()
        .max_connections(10)
        .connect(&database_url)
        .await
    {
        Ok(pool) => {
            tracing::info!("Connected to PostgreSQL database");
            pool
        }
        Err(err) => {
            tracing::warn!(
                "PostgreSQL unavailable at startup ({}). Starting in degraded mode with lazy connection pool.",
                err
            );
            PgPoolOptions::new()
                .max_connections(10)
                .connect_lazy(&database_url)
                .unwrap_or_else(|lazy_err| {
                    tracing::error!(
                        "Lazy PostgreSQL pool could not initialize ({}). Falling back to a local development URL.",
                        lazy_err
                    );
                    PgPoolOptions::new()
                        .max_connections(10)
                        .connect_lazy("postgres://postgres:postgres@localhost:5432/byebut")
                        .expect("Failed to initialize any PostgreSQL pool for degraded startup")
                })
        }
    };

    (pool, database_url)
}

async fn init_llm_clients(
) -> std::io::Result<Vec<Arc<byebut_sidecar::llm_integration::AdvancedLLMClient>>> {
    use byebut_sidecar::llm_integration::{LLMConfig, LLMProvider};
    use byebut_sidecar::modules::deepseek_loader::{DeepSeekConfig, DeepSeekEngine};

    let requested_provider = env::var("LLM_PROVIDER").unwrap_or_else(|_| "auto".to_string());
    let local_enabled = requested_provider == "deepseek-local"
        || (requested_provider == "auto"
            && env::var("DEEPSEEK_LOCAL_ENABLED")
                .is_ok_and(|value| value.eq_ignore_ascii_case("true")));
    let mut local_client = None;
    if local_enabled {
        let mut local_config = DeepSeekConfig::default();
        if let Ok(path) = env::var("DEEPSEEK_LOCAL_MODEL_PATH") {
            local_config.model_path = path;
        }
        if let Ok(repo) = env::var("DEEPSEEK_LOCAL_MODEL_REPO") {
            local_config.model_repo = repo;
        }
        local_config.allow_download = env::var("DEEPSEEK_LOCAL_DOWNLOAD")
            .is_ok_and(|value| value.eq_ignore_ascii_case("true"))
            || env::var("DEEPSEEK_LOCAL_ENABLED")
                .is_ok_and(|value| value.eq_ignore_ascii_case("true"));

        let mut engine = DeepSeekEngine::with_config(local_config.clone());
        if let Err(error) = engine.load_model().await {
            tracing::warn!("Local DeepSeek model not yet loaded at startup ({error}). Loading will be retried on first request.");
        }
        let config = LLMConfig {
            provider: LLMProvider::LocalDeepSeek,
            api_key: String::new(),
            model: local_config.model_repo,
            base_url: None,
            max_retries: 0,
            timeout_seconds: 30,
            rate_limit_rpm: 10,
        };
        tracing::info!("Internal LLM provider initialized with local DeepSeek Candle");
        local_client = Some(Arc::new(
            byebut_sidecar::llm_integration::AdvancedLLMClient::new_with_local_deepseek(
                config, engine,
            ),
        ));
    }

    let deepseek_api_client = env::var("DEEPSEEK_API_KEY")
        .ok()
        .filter(|key| !key.trim().is_empty())
        .map(|api_key| {
            let model =
                env::var("DEEPSEEK_API_MODEL").unwrap_or_else(|_| "deepseek-chat".to_string());
            let base_url = env::var("DEEPSEEK_API_BASE_URL").ok();
            tracing::info!("Internal LLM provider configured with DeepSeek API");
            Arc::new(byebut_sidecar::llm_integration::AdvancedLLMClient::new(
                LLMConfig {
                    provider: LLMProvider::DeepSeek,
                    api_key,
                    model,
                    base_url,
                    max_retries: 3,
                    timeout_seconds: 60,
                    rate_limit_rpm: 30,
                },
            ))
        });

    let mut groq_client = None;

    // Try Groq first (primary)
    if let Ok(api_key) = env::var("GROQ_API_KEY") {
        if !api_key.is_empty() && api_key != "gsk-your-groq-api-key-here" {
            let config = LLMConfig {
                provider: LLMProvider::Groq,
                api_key,
                model: "openai/gpt-oss-120b".to_string(),
                base_url: None,
                max_retries: 3,
                timeout_seconds: 30,
                rate_limit_rpm: 60,
            };
            tracing::info!("LLM client initialized with Groq (openai/gpt-oss-120b) - PRIMARY");
            groq_client = Some(Arc::new(
                byebut_sidecar::llm_integration::AdvancedLLMClient::new(config),
            ));
        }
    }

    // Try OpenAI as fallback
    let mut openai_client = None;
    if let Ok(api_key) = env::var("OPENAI_API_KEY") {
        if !api_key.is_empty() && api_key != "sk-your-openai-api-key-here" {
            let config = LLMConfig {
                provider: LLMProvider::OpenAI,
                api_key,
                model: env::var("OPENAI_MODEL").unwrap_or_else(|_| "gpt-4o-mini".to_string()),
                base_url: env::var("OPENAI_BASE_URL")
                    .ok()
                    .filter(|u| !u.trim().is_empty()),
                max_retries: 3,
                timeout_seconds: 30,
                rate_limit_rpm: 60,
            };
            tracing::info!("LLM client initialized with OpenAI (gpt-4o-mini) - FALLBACK");
            openai_client = Some(Arc::new(
                byebut_sidecar::llm_integration::AdvancedLLMClient::new(config),
            ));
        }
    }

    let mut llm_clients = Vec::new();
    match requested_provider.as_str() {
        "auto" => {
            if let Some(client) = local_client {
                llm_clients.push(client);
            }
            if let Some(client) = groq_client {
                llm_clients.push(client);
            }
            if let Some(client) = openai_client {
                llm_clients.push(client);
            }
            if let Some(client) = deepseek_api_client {
                llm_clients.push(client);
            }
        }
        "deepseek-local" => {
            llm_clients.push(local_client.ok_or_else(|| {
                std::io::Error::other("Local DeepSeek was requested but not initialized")
            })?);
        }
        "deepseek-api" => {
            llm_clients.push(deepseek_api_client.ok_or_else(|| {
                std::io::Error::other(
                    "DeepSeek API was requested but DEEPSEEK_API_KEY is not configured",
                )
            })?);
        }
        "groq" => {
            llm_clients.push(groq_client.ok_or_else(|| {
                std::io::Error::other("Groq was requested but GROQ_API_KEY is not configured")
            })?);
        }
        "openai" => {
            llm_clients.push(openai_client.ok_or_else(|| {
                std::io::Error::other("OpenAI was requested but OPENAI_API_KEY is not configured")
            })?);
        }
        other => {
            return Err(std::io::Error::other(format!(
                "Unsupported LLM_PROVIDER '{other}'. Use auto, deepseek-local, deepseek-api, groq, or openai"
            )));
        }
    }

    Ok(llm_clients)
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize logging
    init_logging();
    let manifest_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    for env_path in [manifest_dir.join(".env"), manifest_dir.join("../.env")] {
        if env_path.is_file() {
            if let Err(error) = dotenvy::from_path(&env_path) {
                tracing::warn!(
                    path = %env_path.display(),
                    %error,
                    "Could not fully load optional environment file"
                );
            }
        }
    }

    let marketplace_state =
        api::plugins::initialize_marketplace_state()
            .await
            .map_err(|error| {
                std::io::Error::other(format!("Plugin marketplace startup failed: {error}"))
            })?;

    // Load environment variables

    // Initialize Nervio Bridge (sistema nervioso para multi-agent work)
    let nervio_bridge = Arc::new(NervioBridge::new());
    if let Err(e) = nervio_bridge.init().await {
        tracing::warn!("[NervioBridge] No se pudo inicializar Nervio: {}", e);
        // No es fatal - el sidecar puede funcionar sin Nervio
    }

    // Keep the listener local unless deployment explicitly selects a trusted interface with HOST.
    let node_env = env::var("NODE_ENV").unwrap_or_default();
    let railway_marker_present =
        has_railway_environment(env::var("RAILWAY_ENVIRONMENT").ok().as_deref());
    let production_environment =
        node_env.eq_ignore_ascii_case("production") || railway_marker_present;
    let host =
        env::var("HOST").unwrap_or_else(|_| default_host(production_environment).to_string());
    let port = env::var("RUST_SIDECAR_PORT").unwrap_or_else(|_| "8080".to_string());
    let bind_address = format!("{}:{}", host, port);

    // SIDECAR_API_KEY: shared-secret para todas las rutas no-health.
    // Este monolito antes NO tenía guard — cualquier proceso con acceso de red
    // podía pegarle a toda la API. Mismo contrato que los sidecars microservicio.
    let sidecar_api_key = env::var("SIDECAR_API_KEY").ok().filter(|k| !k.is_empty());
    if host != DEFAULT_HOST && sidecar_api_key.is_none() {
        tracing::warn!(
            host = %host,
            "SIDECAR WARNING: bound to non-localhost interface WITHOUT SIDECAR_API_KEY — \
             all API routes are reachable by anyone who can connect"
        );
    }
    let _ = SIDECAR_API_KEY.set(sidecar_api_key);
    let is_production = is_production_mode(&host, &node_env, railway_marker_present);
    tracing::info!(
        host = %host,
        node_env = %node_env,
        is_production,
        railway_marker_present,
        "Runtime mode selected"
    );
    let local_frontend_origins = ["http://localhost:3100", "http://127.0.0.1:3100"];
    let is_loopback_origin = |origin: &str| {
        origin
            .strip_prefix("http://")
            .and_then(|authority| authority.split_once(':'))
            .is_some_and(|(hostname, port)| {
                matches!(hostname, "localhost" | "127.0.0.1") && port.parse::<u16>().is_ok()
            })
    };
    let cors_allowed_origins = env::var("CORS_ALLOWED_ORIGINS")
        .map(|origins| {
            origins
                .split(',')
                .map(str::trim)
                .filter(|origin| {
                    !origin.is_empty()
                        && !origin.contains('*')
                        && (is_production
                            || local_frontend_origins.contains(origin)
                            || is_loopback_origin(origin))
                })
                .map(str::to_owned)
                .collect::<Vec<_>>()
        })
        .unwrap_or_else(|_| {
            if is_production {
                Vec::new()
            } else {
                local_frontend_origins
                    .iter()
                    .map(|origin| (*origin).to_owned())
                    .collect()
            }
        });
    if cors_allowed_origins.is_empty() {
        tracing::warn!(
            "No CORS origins are allowed; configure CORS_ALLOWED_ORIGINS explicitly when needed"
        );
    }

    // ─── Database (PostgreSQL) ─────────────────────────────────────────
    let (db_pool, database_url) = init_database().await;

    // ─── Auth Engine (JWT) ─────────────────────────────────────────────
    // SECURITY: JWT_SECRET must be set via environment variable.
    // Never use a hardcoded fallback in production.
    let jwt_secret = env::var("JWT_SECRET")
        .expect("FATAL: JWT_SECRET environment variable is required. Set it in .env or as a system variable. See rust-sidecar/.env.example.");
    let auth_engine = AuthEngine::new(jwt_secret);

    // Initialize blind relay state
    let relay_state = Arc::new(Mutex::new(blind_relay::BlindRelayState::new()));
    let agent_processor = Arc::new(tokio::sync::Mutex::new(AgentCommandProcessor::new()));
    let system_bridge = Arc::new(SystemBridge::new());

    // Initialize LLM clients with fallback strategy
    let llm_clients = init_llm_clients().await?;

    // ─── Cohesion Bridge (Conexión total entre 100+ módulos) ─────────────
    let _cohesion_bridge = init_global_bridge().await;
    tracing::info!("[CohesionBridge] Inicializado - Conexiones activas entre Swarm, Autonomous, Biological, Blockchain, CodeGenerator, HybridRAG, ExtraordinaryOrchestrator, LearningEngine");

    // ─── Sidecar Mesh (Conexión entre todos los sidecars Rust) ────────────
    let sidecar_mesh = Arc::new(SidecarMesh::new());
    let mesh_bridge = MeshCohesionBridge::new(sidecar_mesh.clone());
    mesh_bridge.initialize_all_sidecars().await;
    mesh_bridge.start_learning_sync().await;
    tracing::info!("[SidecarMesh] Inicializado - Conexiones activas entre rust-sidecar, rust-autonomous-sidecar, rust-game-dev-sidecar, rust-media-sidecar, rust-prediction-sidecar");

    // ─── Service Bridge (registry de bridges a sidecars por env RUST_*_SIDECAR_URL) ──
    let service_bridge = Arc::new(byebut_sidecar::services::service_bridge::ServiceBridge::new());
    tracing::info!("[ServiceBridge] Inicializado - Registry de sidecars expuesto en GET /api/v1/services/registry");

    // ─── Feature Flags (defaults en memoria + override Postgres si existe la tabla) ──
    let feature_flags = Arc::new(tokio::sync::RwLock::new(
        byebut_sidecar::modules::feature_flags::FeatureFlags::with_pool(db_pool.clone()),
    ));
    {
        let feature_flags_bg = feature_flags.clone();
        tokio::spawn(async move {
            let mut guard = feature_flags_bg.write().await;
            if let Err(e) = guard.load_from_db().await {
                tracing::warn!(
                    "[FeatureFlags] load_from_db falló, usando defaults en memoria: {}",
                    e
                );
            }
        });
    }
    tracing::info!("[FeatureFlags] Inicializado - Flags expuestos en /api/v1/flags");

    // ─── Financial Sovereignty Engine (cap table + evaluación de propuestas) ──
    let financial_engine = Arc::new(
        byebut_sidecar::modules::financial_sovereignty::FinancialSovereigntyEngine::new(
            byebut_sidecar::modules::financial_sovereignty::CapTable::default(),
        ),
    );
    tracing::info!("[FinancialSovereignty] Inicializado - API en /api/v1/financial");

    // ─── Swarm Mesh (identidad Ed25519 + registry local de peers, sin transporte P2P) ──
    let swarm_peer_id = std::env::var("SWARM_MESH_PEER_ID")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "byebut-sidecar".to_string());
    let swarm_role = match std::env::var("SWARM_MESH_ROLE")
        .unwrap_or_default()
        .to_lowercase()
        .as_str()
    {
        "edge_evaluator" | "edgeevaluator" => SwarmNodeRole::EdgeEvaluator,
        "relay_bridge" | "relaybridge" => SwarmNodeRole::RelayBridge,
        "observer" => SwarmNodeRole::Observer,
        _ => SwarmNodeRole::MasterSentinel,
    };
    let swarm_endpoint =
        std::env::var("SWARM_MESH_ENDPOINT").unwrap_or_else(|_| "127.0.0.1:8080".to_string());
    let swarm_mesh_manager = Arc::new(SwarmMeshManager::new(
        &swarm_peer_id,
        swarm_role,
        &swarm_endpoint,
    ));
    tracing::info!(
        "[SwarmMesh] Inicializado - peer={} role={:?} API en /api/v1/swarm-mesh",
        swarm_peer_id,
        swarm_role
    );

    // ─── Neural Learning Bridge con Cohesion Layer ────────────────────────
    let _neural_bridge = NeuralLearningBridge::new(Arc::new(
        byebut_sidecar::agent_interface::agent_http_client::AgentHttpClient::default_client(),
    ))
    .with_cohesion_bridge(_cohesion_bridge.clone());
    tracing::info!("[NeuralLearningBridge] Inicializado - Conectado con Cohesion Layer para aprendizaje multi-agente");

    // ─── TRAINING ORCHESTRATOR (Phase 1-2, 2026-11-06) ────────────────────
    let training_orchestrator =
        Arc::new(byebut_sidecar::modules::training_orchestrator::TrainingOrchestrator::new());
    tracing::info!("[TrainingOrchestrator] Inicializado - Listo para entrenar 12 agentes con progressive curriculum");

    // Use first available client (Groq preferred, then OpenAI)
    let llm_client = llm_clients.first().cloned();

    if llm_client.is_none() {
        tracing::warn!(
            "Neither GROQ_API_KEY nor OPENAI_API_KEY set. Chat will use fallback responses."
        );
    }

    // Initialize Scrapping Engine for pattern collection from GitHub
    let scrapping_config = byebut_sidecar::modules::scrapping_engine::ScrappingConfig::default();
    let sqlite_pool = Arc::new(
        sqlx::SqlitePool::connect_with(
            sqlx::sqlite::SqliteConnectOptions::new()
                .filename(":memory:")
                .create_if_missing(true),
        )
        .await
        .expect("Failed to create SQLite pool for scrapping"),
    );
    let scrapping_engine = Arc::new(
        byebut_sidecar::modules::scrapping_engine::ScrappingEngine::new(
            scrapping_config,
            sqlite_pool.clone(),
        ),
    );
    tracing::info!("Scrapping Engine initialized for pattern collection");

    let mut chat_interface = ChatInterface::new().with_system_bridge(system_bridge.clone());
    if let Some(llm) = llm_client.clone() {
        chat_interface = chat_interface.with_llm_client(llm.clone());
    }
    let chat_interface = Arc::new(tokio::sync::Mutex::new(chat_interface));

    #[cfg(feature = "llm-client")]
    {
        // TODO [2026-10-11][devin]: Initialize LLM client for autonomous development agent modules (debugger, iterative_refinement)
        if let Some(client) = llm_client.clone() {
            byebut_sidecar::modules::code_generator::set_llm_client(client);
        }
        // byebut_sidecar::modules::debugger::set_llm_client(llm.clone());
        // byebut_sidecar::modules::iterative_refinement::set_llm_client(llm.clone());
        tracing::info!("LLM client initialized for autonomous modules (feature: llm-client)");
    }

    let code_inspector = Arc::new(tokio::sync::Mutex::new(CodeInspector::new()));
    let mirror_service = Arc::new({
        let svc = byebut_sidecar::mirror::MirrorService::new(code_inspector.clone());
        match llm_client.clone() {
            Some(client) => svc.with_llm_client(client),
            None => svc,
        }
    });
    let security_sentry = Arc::new(SecuritySentry::new());

    // Initialize core business logic engines
    let wellness_engine = Arc::new(WellnessEngine::new()); // Consolidated curfew + habits
    let xp_calculator = Arc::new(XpCalculator::new());
    let scientific_calculator = Arc::new(ScientificCalculator::new()); // Autonomous Agent tool
    let policy_validator = Arc::new(std::sync::Mutex::new(PolicyValidator::new()));
    let co2_tracker = Arc::new(Co2Tracker::new());

    // Initialize ESG Reporting Engine for carbon credits
    let esg_engine = Arc::new(EsgReportingEngine::new());
    tracing::info!("[Ecosystem Fusion] ESG Reporting Engine initialized");

    // ─── Blockchain ByeBut Chain L1 Initialization ─────────────────────────────
    let consensus = Arc::new(ProofOfImpactConsensus::new(ConsensusConfig::default()));
    tracing::info!("[Blockchain] Proof-of-Impact Consensus Engine initialized");

    // P2PNetwork initialization - async initialization in tokio::spawn
    // P2PNetwork contains libp2p Swarm which is not Sync, so we wrap it in Arc<Mutex<Option<>>>
    let p2p_network = Arc::new(std::sync::Mutex::new(None::<P2PNetwork>));
    let p2p_network_clone = p2p_network.clone();

    tokio::spawn(async move {
        match P2PNetwork::new(P2PConfig::default()).await {
            Ok(network) => {
                *p2p_network_clone.lock().unwrap_or_else(|e| e.into_inner()) = Some(network);
                tracing::info!("[Blockchain] P2P Network initialized async successfully");
            }
            Err(e) => {
                tracing::error!("[Blockchain] Failed to initialize P2P Network: {}", e);
            }
        }
    });

    // Give the async initialization a moment to complete
    tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;

    tracing::info!("[Blockchain] P2P Network container ready for Actix-Web integration");

    let state_db =
        Arc::new(StateDb::new("byebut_chain.db").expect("failed to open byebut_chain.db"));
    tracing::info!("[Blockchain] State DB initialized with SQLite WAL mode");

    // Token engine compartido: rpc_server, validator onboarding y la API
    // /api/v1/blockchain-l1 usan la MISMA instancia (antes había dos
    // L1TokenEngine distintos → estado de tokens $BYE dividido).
    let l1_token_engine_shared = Arc::new(L1TokenEngine::new());

    // Validator onboarding + launch config (2026-11-12): antes eran campos
    // Option<()> en rpc_server nunca instanciados → endpoints
    // /validator/{id}/info|metrics respondían "not configured".
    let validator_onboarding = Arc::new(ValidatorOnboarding::new(
        ValidatorOnboardingConfig::default(),
        state_db.clone(),
        l1_token_engine_shared.clone(),
        consensus.clone(),
    ));
    let launch_config = Arc::new(LaunchConfigBuilder::new().chain_id(8884).build());

    let rpc_server = Arc::new(ByeButChainRpcServer::with_validator_onboarding(
        consensus.clone(),
        Some(p2p_network),
        8884, // ByeBut Chain ID
        l1_token_engine_shared.clone(),
        validator_onboarding,
        launch_config,
    ));
    tracing::info!("[Blockchain] RPC Server initialized (Chain ID: 8884)");

    let rpc_state = web::Data::new(RpcServerState {
        server: rpc_server.clone(),
    });
    tracing::info!("[Blockchain] RPC Server State ready for Actix-Web integration");

    // Initialize ImageGenerator for marketing content generation
    // TEMPORARILY DISABLED: media_generation disabled
    /*
    let openai_key = env::var("OPENAI_API_KEY").unwrap_or_else(|_| "".to_string());
    let image_generator = if let Some(llm) = llm_client.clone() {
        tracing::info!("ImageGenerator initialized with OpenAI DALL-E 3");
        Arc::new(ImageGenerator::new(llm, openai_key))
    } else {
        tracing::warn!("ImageGenerator not available (no LLM client)");
        // Create dummy generator without LLM client
        Arc::new(ImageGenerator::new(
            Arc::new(byebut_sidecar::llm_integration::AdvancedLLMClient::new(
                byebut_sidecar::llm_integration::LLMConfig::default(),
            )),
            openai_key,
        ))
    };
    */
    let image_generator: Arc<()> = Arc::new(()); // Dummy placeholder

    // Initialize Neural Media Studio State (2026-10-14)
    // TEMPORARILY DISABLED: media_generation disabled
    /*
    let local_generator = Arc::new(LocalImageGenerator);
    let media_cache = Arc::new(MediaCache::new());
    let quality_checker = Arc::new(QualityChecker::new());
    let neural_media_state = web::Data::new(
        crate::api::neural_media::NeuralMediaState::new(
            image_generator.clone(),
            local_generator,
            media_cache,
            quality_checker,
        ),
    );
    tracing::info!("Neural Media Studio State initialized");
    */

    // Initialize CodeGenerator for autonomous execution
    let code_generator = if let Some(llm) = llm_client.clone() {
        tracing::info!("CodeGenerator initialized with LLM client (with fallback support)");
        let code_gen = Arc::new(CodeGenerator::new(llm));

        // Load patterns from Scrapping Engine into CodeGenerator
        let patterns = scrapping_engine.get_all_patterns().await;
        code_gen.load_patterns_from_scrapping(patterns).await;
        tracing::info!("Loaded language patterns from Scrapping Engine into CodeGenerator");

        // Initialize global singleton for API access
        if let Err(e) =
            byebut_sidecar::modules::code_generator::init_global_code_generator(code_gen.clone())
        {
            tracing::warn!("Failed to initialize global CodeGenerator: {}", e);
        }

        Some(code_gen)
    } else {
        tracing::warn!("CodeGenerator not available (no LLM client)");
        None
    };

    // Initialize OfflineCodeGenerator for fallback when LLM fails
    let offline_generator = Arc::new(OfflineCodeGenerator::new(
        byebut_sidecar::modules::code_generator_offline::OfflineConfig::default(),
    ));
    tracing::info!("OfflineCodeGenerator initialized for LLM fallback");

    // Initialize Interactive Training Bot (Devin trains the bot)
    let interactive_training_bot = Arc::new(
        byebut_sidecar::modules::interactive_training_bot::InteractiveTrainingBot::new(
            byebut_sidecar::modules::interactive_training_bot::TrainingBotConfig::default(),
        ),
    );
    tracing::info!("Interactive Training Bot initialized for Devin-to-bot training");

    // TODO [2026-10-11][devin]: Initialize Training Engine when autonomous development modules are stable
    // Runtime gate: TRAINING_ENABLED=true + GROQ_API_KEY|OPENAI_API_KEY.
    // `training_engine` queda en scope para lexicon-updater/feedback-system
    // (Cargo.toml declara esas features como dependientes de training-engine).
    #[cfg(feature = "training-engine")]
    let training_engine = {
        let training_config = TrainingConfig {
            enabled: env::var("TRAINING_ENABLED").unwrap_or_else(|_| "false".to_string()) == "true",
            llm_provider: if env::var("GROQ_API_KEY").is_ok() {
                LLMProvider::Groq
            } else if env::var("OPENAI_API_KEY").is_ok() {
                LLMProvider::OpenAI
            } else {
                LLMProvider::Groq // Default
            },
            llm_api_key: env::var("GROQ_API_KEY")
                .or_else(|_| env::var("OPENAI_API_KEY"))
                .unwrap_or_else(|_| "".to_string()),
            llm_model: if env::var("GROQ_API_KEY").is_ok() {
                "openai/gpt-oss-120b".to_string()
            } else {
                "gpt-4o-mini".to_string()
            },
            training_interval_hours: 24,
            min_confidence_threshold: 0.7,
            max_patterns_per_training: 100,
            auto_deploy: false, // Start with manual deployment
        };
        Arc::new(TrainingEngine::new(training_config))
    };
    #[cfg(feature = "training-engine")]
    tracing::info!(
        "Training Engine initialized (TRAINING_ENABLED={}, provider={:?})",
        training_engine.config.enabled,
        training_engine.config.llm_provider
    );

    // TODO [2026-10-11][devin]: Initialize Lexicon Updater when autonomous development modules are stable
    // Runtime gate: AUTO_UPDATE_LEXICONS=true.
    #[cfg(feature = "lexicon-updater")]
    let lexicon_updater = Arc::new(LexiconUpdater::new(
        LexiconUpdaterConfig {
            auto_update_enabled: env::var("AUTO_UPDATE_LEXICONS")
                .unwrap_or_else(|_| "false".to_string())
                == "true",
            update_interval_hours: 24,
            validation_threshold: 0.7,
            ab_testing_enabled: false,
            ab_test_duration_hours: 168,
            rollback_on_failure: true,
            backup_lexicons: true,
        },
        scrapping_engine.clone(),
        training_engine.clone(),
    ));
    #[cfg(feature = "lexicon-updater")]
    tracing::info!("Lexicon Updater initialized for automatic lexicon updates");

    // Initialize Feedback System for user feedback loop
    // TODO [2026-10-11][devin]: Initialize feedback system when autonomous development modules are stable
    // Runtime gate: FEEDBACK_ENABLED=false lo desactiva (default: activo si el feature está).
    #[cfg(feature = "feedback-system")]
    let _feedback_system = Arc::new(FeedbackSystem::new(
        FeedbackConfig {
            feedback_enabled: env::var("FEEDBACK_ENABLED")
                .map(|v| v != "false" && v != "0")
                .unwrap_or(true),
            auto_validate_threshold: 10,
            auto_remove_threshold: 5,
            feedback_retention_days: 30,
            user_weight: 0.7,
        },
        lexicon_updater.clone(),
    ));
    #[cfg(feature = "feedback-system")]
    tracing::info!("Feedback System initialized for continuous improvement");

    // TODO [2026-10-11][devin]: Start background task for auto-training when autonomous development modules are stable
    #[cfg(all(feature = "training-engine", feature = "lexicon-updater"))]
    {
        if training_engine.config.enabled {
            let lexicon_updater_clone = lexicon_updater.clone();
            tokio::spawn(async move {
                loop {
                    if byebut_sidecar::background::sleep_or_shutdown(tokio::time::Duration::from_secs(3600)).await {
                        break; // shutdown pedido por graceful_shutdown
                    } // Check every hour
                    if lexicon_updater_clone.config.auto_update_enabled {
                        match lexicon_updater_clone.start_auto_update_cycle().await {
                            Ok(result) => {
                                tracing::info!(
                                    "Auto-update cycle completed: v{} -> v{}, patterns added: {}",
                                    result.previous_version,
                                    result.new_version,
                                    result.patterns_added
                                );
                            }
                            Err(e) => {
                                tracing::warn!("Auto-update cycle failed: {}", e);
                            }
                        }
                    }
                }
            });
            tracing::info!("Auto-training background task started");
        }
    }

    // TODO [2026-10-11][devin]: Initialize Documentation Automation System when autonomous development modules are stable
    // Regenera docs/MODULE_STATE.md + docs/FILE_INDEX.md cada 24h.
    // Runtime gate: DOC_AUTOMATION_ENABLED=true (default: off — escribe en docs/).
    #[cfg(feature = "documentation-automation")]
    {
        let project_root = env::var("CARGO_MANIFEST_DIR").unwrap_or_else(|_| ".".to_string());

        let state_tracker = Arc::new(StateTracker::new(project_root.clone()));
        let file_organizer = Arc::new(FileOrganizer::new(project_root.clone()));

        tracing::info!("Documentation Automation System initialized");

        let doc_automation_enabled = env::var("DOC_AUTOMATION_ENABLED")
            .map(|v| v == "true" || v == "1")
            .unwrap_or(false);
        if doc_automation_enabled {
            let docs_path = format!("{}/docs", project_root);
            let state_tracker_clone = state_tracker.clone();
            let file_organizer_clone = file_organizer.clone();
            let docs_path_clone = docs_path.clone();
            tokio::spawn(async move {
                loop {
                    if byebut_sidecar::background::sleep_or_shutdown(tokio::time::Duration::from_secs(86400)).await {
                        break; // shutdown pedido por graceful_shutdown
                    } // Every 24 hours

                    tracing::info!("Starting automatic documentation update cycle");

                    match state_tracker_clone.scan_modules() {
                        Ok(states) => {
                            tracing::info!(
                                "State tracker scan completed: {} modules scanned",
                                states.len()
                            );
                            let report_path = format!("{}/MODULE_STATE.md", docs_path_clone);
                            if let Err(e) = std::fs::write(
                                &report_path,
                                state_tracker_clone.generate_markdown_report(),
                            ) {
                                tracing::warn!("Failed to write {}: {}", report_path, e);
                            }
                        }
                        Err(e) => {
                            tracing::warn!("State tracker scan failed: {}", e);
                        }
                    }

                    match file_organizer_clone.generate_index() {
                        Ok(index) => {
                            let index_path = format!("{}/FILE_INDEX.md", docs_path_clone);
                            if let Err(e) = std::fs::write(&index_path, index) {
                                tracing::warn!("Failed to write {}: {}", index_path, e);
                            }
                            tracing::info!("Documentation update cycle completed successfully");
                        }
                        Err(e) => {
                            tracing::warn!("File index generation failed: {}", e);
                        }
                    }
                }
            });
            tracing::info!("Automatic documentation update background task started (daily)");
        } else {
            tracing::info!("DOC_AUTOMATION_ENABLED not set — documentation automation idle");
            let _ = (state_tracker, file_organizer);
        }
    }

    // Initialize CurfewDatabase for real curfew rules
    let curfew_database = Arc::new(
        CurfewDatabase::new(&database_url, 60) // 60 seconds cache TTL
            .await
            .expect("Failed to initialize CurfewDatabase"),
    );

    // Initialize autonomous Swarm Orchestrator
    let swarm_orchestrator = Arc::new(byebut_sidecar::swarm::SwarmOrchestrator::new());

    // Initialize Tick Scheduler (Unreal Engine Tick Groups Pattern)
    let tick_scheduler = Arc::new(TickScheduler::with_interval(100)); // 100ms frame interval

    // Initialize Automation System (ConsoleAlertSystem + AutomationConfig)
    let automation_config = Arc::new(AutomationConfig::default());
    let console_alert_system = Arc::new(ConsoleAlertSystem::default());

    tracing::info!(
        "[Automation] Console Alert System initialized with {} alert history",
        console_alert_system.get_statistics().total
    );
    tracing::info!("[Automation] Automation Config loaded: CI/CD prediction={}, Quality scan={}, Security scan={}",
        automation_config.cicd_prediction_enabled,
        automation_config.quality_scan_interval_minutes,
        automation_config.security_scan_interval_minutes
    );

    // Initialize Self-Healing Orchestrator (conectado a console alerts)
    let self_healing_orchestrator = Arc::new(std::sync::Mutex::new(
        SelfHealingOrchestrator::new(
            automation_config.auto_healing_max_retries,
            automation_config.auto_healing_rollback_on_failure,
        )
        .with_console_alert_system(console_alert_system.clone()),
    ));

    // Initialize Continuous Learning System (conectado a console alerts)
    let continuous_learning = Arc::new(std::sync::Mutex::new(
        ContinuousLearning::new().with_console_alert_system(console_alert_system.clone()),
    ));

    // A/B Testing Engine (2026-11-18 WIRE_IT): existía declarado en
    // modules/ pero sin consumidor. Ahora sirve /api/v1/ab-tests —
    // tests predictivos de conversión con análisis estadístico y
    // auto-deploy del ganador.
    let ab_testing_engine = Arc::new(std::sync::Mutex::new(
        byebut_sidecar::modules::ab_testing_engine::ABTestingEngine::new(
            byebut_sidecar::modules::ab_testing_engine::ABTestingConfig::default(),
        ),
    ));
    tracing::info!("[ABTestingEngine] Inicializado - API en /api/v1/ab-tests");

    // Tool Composition Engine (2026-11-18 WIRE_IT): superficie de tools
    // para agentes — plan LLM + ejecución REAL via executors registrados.
    // Sin LLM client → Data(None) y los endpoints responden 503 honesto.
    let tool_composition_state = match &llm_client {
        Some(llm) => {
            use byebut_sidecar::autonomous::tool_composition::{
                Tool, ToolCategory, ToolCompositionConfig, ToolCompositionEngine, ToolExecutor,
            };
            let engine = Arc::new(ToolCompositionEngine::new(
                ToolCompositionConfig::default(),
                llm.clone(),
            ));

            let mk_tool = |id: &str, name: &str, desc: &str| Tool {
                tool_id: id.to_string(),
                name: name.to_string(),
                description: desc.to_string(),
                parameters: vec![],
                return_type: "json".to_string(),
                is_async: true,
                category: ToolCategory::Utility,
            };

            // Tool 1: cohesion_status — estado vivo del learning bridge.
            let _ = engine
                .register_tool(mk_tool(
                    "cohesion_status",
                    "Cohesion Bridge Status",
                    "Eventos procesados, conexiones activas y salud del learning loop",
                ))
                .await;
            let cohesion_exec: ToolExecutor = Arc::new(|_params| {
                Box::pin(async move {
                    let bridge = byebut_sidecar::modules::cohesion_bridge::global_bridge();
                    let status = bridge.get_status().await;
                    serde_json::to_value(status)
                        .map_err(|e| byebut_sidecar::error::SidecarError::internal(e.to_string()))
                })
            });
            engine
                .register_executor("cohesion_status", cohesion_exec)
                .await;

            // Tool 2: ab_tests_status — tests A/B activos/completados.
            let _ = engine
                .register_tool(mk_tool(
                    "ab_tests_status",
                    "A/B Tests Status",
                    "Tests A/B predictivos activos e historial de conversión",
                ))
                .await;
            let ab_engine = ab_testing_engine.clone();
            let ab_exec: ToolExecutor = Arc::new(move |_params| {
                let ab_engine = ab_engine.clone();
                Box::pin(async move {
                    let engine = ab_engine.lock().unwrap_or_else(|e| e.into_inner());
                    Ok(serde_json::json!({
                        "active": engine.get_active_tests_status().len(),
                        "completed": engine.get_completed_tests_history().len(),
                    }))
                })
            });
            engine.register_executor("ab_tests_status", ab_exec).await;

            // Tool 3: knowledge_graph_stats — tamaño del grafo de conocimiento.
            let _ = engine
                .register_tool(mk_tool(
                    "knowledge_graph_stats",
                    "Knowledge Graph Stats",
                    "Nodos y conexiones del UniversalKnowledgeGraph (aprendizaje persistido)",
                ))
                .await;
            let kg_exec: ToolExecutor = Arc::new(|_params| {
                Box::pin(async move {
                    let bridge = byebut_sidecar::modules::cohesion_bridge::global_bridge();
                    let stats = bridge.knowledge_graph.get_stats().await;
                    serde_json::to_value(stats)
                        .map_err(|e| byebut_sidecar::error::SidecarError::internal(e.to_string()))
                })
            });
            engine
                .register_executor("knowledge_graph_stats", kg_exec)
                .await;

            tracing::info!(
                "[ToolCompositionEngine] Inicializado con {} tools reales — API en /api/v1/autonomous-tools",
                engine.executor_ids().await.len()
            );
            web::Data::new(Some(engine))
        }
        None => {
            tracing::warn!(
                "[ToolCompositionEngine] sin LLM client — /api/v1/autonomous-tools responde 503"
            );
            web::Data::new(None)
        }
    };

    tracing::info!(
        "[Automation] Self-Healing Orchestrator initialized (max retries: {}, rollback: {})",
        automation_config.auto_healing_max_retries,
        automation_config.auto_healing_rollback_on_failure
    );
    tracing::info!("[Automation] Continuous Learning System initialized");

    // Initialize Nervio-Swarm Interceptor (meta-coordinador, fire-and-forget)
    let nervio_swarm = Arc::new(NervioSwarmInterceptor::new(
        nervio_bridge.clone(),
        swarm_orchestrator.clone(),
    ));

    // Initialize License Manager for data products
    let license_manager = Arc::new(LicenseManager::new());

    // Initialize Landing Handler for public metrics with database access
    let landing_handler = Arc::new(LandingHandler::new(Arc::new(db_pool.clone())));

    // Initialize Landing Asset Coordinator for BSRE asset generation
    let landing_asset_coordinator = Arc::new(LandingAssetCoordinator::new());

    // Initialize Landing Generator for deterministic landing spec generation
    let landing_generator = LandingGenerator::new();

    // Initialize Landing Composition Engine for HTML/CSS/JS rendering
    let _landing_composition_engine = LandingCompositionEngine::with_default_config();

    // Initialize Landing Copy Generator for LLM-powered copywriting
    let _landing_copy_generator = Arc::new(LandingCopyGenerator::default());

    // Initialize Landing DPG Optimizer for Phase 2 - T4 (DPG + BSRE integration)
    let landing_dpg_optimizer = Arc::new(LandingDpgOptimizer::default());

    // Initialize Landing Learning Engine for Phase 2 - T5 (engagement tracking & learning)
    let landing_learning_engine = Arc::new(LandingLearningEngine::new());

    // Initialize Dashboard Handler for dashboard metrics with database access
    let dashboard_handler = Arc::new(DashboardHandler::new(Arc::new(db_pool.clone())));

    let orchestrator = Arc::new(UserFlowPlugin::new());
    // TODO [2026-10-11][devin]: Initialize Broadcaster when autonomous development modules are stable
    // Runtime gate: BROADCASTER_ENABLED=true (default: off — aún no hay consumidores
    // de la app_data; ver bloque comentado en el App::new).
    #[cfg(feature = "broadcaster")]
    let broadcaster = Arc::new(Broadcaster::new());
    #[cfg(feature = "broadcaster")]
    {
        let enabled = env::var("BROADCASTER_ENABLED")
            .map(|v| v == "true" || v == "1")
            .unwrap_or(false);
        tracing::info!("Broadcaster initialized (BROADCASTER_ENABLED={})", enabled);
        #[allow(unused_variables)]
        let _ = &broadcaster;
    }

    // Initialize Multi-Product Pricing Engine for 8 products
    let pricing_engine = Arc::new(MultiProductPricingEngine::new());

    // Initialize Tenant Router for subdomain-based multi-tenant architecture
    let tenant_router = Arc::new(TenantRouter::new());

    // Initialize Imperial Intelligence Engine for code analysis and predictions
    let imperial_intelligence = Arc::new(ImperialIntelligenceEngine::new());

    // Initialize Market Research Engine for market analysis and competitor research
    let market_research = Arc::new(MarketResearchEngine::new());

    // Initialize Prediction Engine for optimization predictions with data
    let prediction_engine = Arc::new(PredictionEngine::new());

    // Initialize Prediction Orchestrator for comprehensive predictions
    let prediction_orchestrator = Arc::new(PredictionOrchestrator::new(None));

    // Initialize Ecosystem Fusion Engine with Supabase
    // Using Unified Prediction Engine's learning engine via prediction_orchestrator.get_learning_engine()
    let ecosystem_fusion = EcosystemFusionEngine::new_with_supabase(
        co2_tracker.clone(),
        esg_engine.clone(),
        prediction_orchestrator.get_learning_engine(),
        Arc::new(db_pool.clone()),
        0.000001, // Initial $BYE price: $0.000001 USD
    );
    tracing::info!("[Ecosystem Fusion] Ecosystem Fusion Engine initialized");

    // Initialize Ecosystem Fusion API State
    let ecosystem_fusion_admin_key = env::var("ECOSYSTEM_FUSION_ADMIN_KEY")
        .unwrap_or_else(|_| "byebut-fusion-admin-2026".to_string());
    let ecosystem_fusion_state =
        Arc::new(api::ecosystem_fusion::EcosystemFusionState::with_database(
            ecosystem_fusion,
            prediction_orchestrator.get_learning_engine(),
            Arc::new(db_pool.clone()),
            ecosystem_fusion_admin_key,
        ));
    tracing::info!("[Ecosystem Fusion] API State initialized");

    // ─── Blockchain ESG On-Chain Engines (2026-11-11) ─────────────────────────
    // Wires previously orphaned modules into /api/v1/esg-onchain/*:
    // EsgOnchain (report hashes + Merkle proofs), CarbonCreditsEngine (mint/
    // transfer/retire against StateDb), ImpactVerificationEngine (PoI verify),
    // ZkProvingSystem (circuits/stats; proofs are real Schnorr sigma protocol — flagged
    // in API responses).
    let prediction_learning = prediction_orchestrator.get_learning_engine();
    let blockchain_esg_state = Arc::new(api::blockchain_esg::BlockchainEsgState {
        esg_onchain: Arc::new(EsgOnchain::new(
            state_db.clone(),
            prediction_learning.clone(),
        )),
        carbon_engine: Arc::new(CarbonCreditsEngine::new(
            state_db.clone(),
            prediction_learning.clone(),
        )),
        impact_engine: Arc::new(tokio::sync::Mutex::new(ImpactVerificationEngine::new(
            state_db.clone(),
            prediction_learning.clone(),
        ))),
        zk_system: Arc::new(tokio::sync::Mutex::new(ZkProvingSystem::new(
            ZkConfig::default(),
        ))),
        state_db: state_db.clone(),
    });
    tracing::info!("[Blockchain ESG] On-chain engines initialized → /api/v1/esg-onchain/*");

    // ─── Blockchain L1 Extended Surface (2026-11-11) ─────────────────────────
    // Wires the 17 previously orphaned modules/blockchain/* submodules into
    // /api/v1/blockchain-l1/*: ABI codec, atomic swaps (HTLC), carbon
    // marketplace, DHT storage, Impact DAO, L2 rollups, permissionless
    // validators, Solana bridge, staking, bug bounty, HSM, MPC, formal
    // verification, Solidity compiler, SPV, SVM compat and mainnet genesis.
    // HSM/MPC/formal/SVM carry "simulated": true flags — see api/blockchain_l1.rs.
    let blockchain_l1_state = Arc::new(api::blockchain_l1::BlockchainL1State {
        abi_codec: Arc::new(tokio::sync::Mutex::new(AbiCodec::new())),
        swaps: Arc::new(tokio::sync::Mutex::new(AtomicCrossChainSwaps::new(
            AtomicSwapConfig::default(),
            state_db.clone(),
        ))),
        bounty: Arc::new(BugBountySystem::new(BugBountyConfig::default())),
        marketplace: Arc::new(tokio::sync::Mutex::new(CarbonMarketplace::new(
            state_db.clone(),
            blockchain_esg_state.carbon_engine.clone(),
            prediction_learning.clone(),
        ))),
        dht: Arc::new(tokio::sync::Mutex::new(DhtStorage::new(
            DhtStorageConfig::default(),
            state_db.clone(),
        ))),
        formal: Arc::new(FormalVerifier::new()),
        hsm: Arc::new(tokio::sync::Mutex::new(
            HsmClient::new(HsmConfig::default()),
        )),
        dao: Arc::new(tokio::sync::Mutex::new(ImpactDao::new(
            state_db.clone(),
            prediction_learning.clone(),
        ))),
        rollups: Arc::new(tokio::sync::Mutex::new(Layer2Rollups::new(
            RollupConfig::default(),
            state_db.clone(),
        ))),
        genesis: Arc::new(MainnetGenesisBlock::with_default_config()),
        mpc: Arc::new(tokio::sync::Mutex::new(MpcKeyManager::new(
            MpcConfig::default(),
            state_db.clone(),
        ))),
        validators: Arc::new(tokio::sync::Mutex::new(PermissionlessValidators::new(
            PermissionlessValidatorConfig::default(),
            state_db.clone(),
            l1_token_engine_shared.clone(),
        ))),
        solana_bridge: Arc::new(tokio::sync::Mutex::new(SolanaBridge::new(
            SolanaBridgeConfig::default(),
            state_db.clone(),
            l1_token_engine_shared.clone(),
            prediction_learning.clone(),
        ))),
        compiler: Arc::new(SolidityCompiler::new(CompilerConfig::default())),
        spv: Arc::new(tokio::sync::Mutex::new(SpvVerifier::new(
            SpvConfig::default(),
        ))),
        staking: Arc::new(tokio::sync::Mutex::new(StakingContract::new(
            state_db.clone(),
            prediction_learning.clone(),
            StakingConfig::default(),
        ))),
        svm: Arc::new(tokio::sync::Mutex::new(SvmCompatibilityLayer::new(
            SvmConfig::default(),
        ))),
        wasm_vm: Arc::new(WasmVmRuntime::with_default_config_and_db(state_db.clone())),
        token_engine: l1_token_engine_shared,
        state_db: state_db.clone(),
    });
    tracing::info!(
        "[Blockchain L1] Extended surface initialized → /api/v1/blockchain-l1/* (17 modules)"
    );

    // Impact tracker bridge (2026-11-12): conecta co2_tracker → blockchain.
    // Convierte eventos CO2 en BlockImpactProof y los registra on-chain vía
    // consensus.register_impact_proof (verificación de firma + score de
    // validador + learning engine). Antes era huérfano: nadie llamaba a
    // set_impact_tracker.
    let impact_tracker = Arc::new(ImpactTrackerIntegration::new(
        state_db.clone(),
        prediction_learning.clone(),
    ));
    consensus.set_impact_tracker(impact_tracker);
    tracing::info!("[Blockchain] Impact tracker integration activated");

    // ─── Presentation Agent (2026-11-11) ─────────────────────────────────────
    // Wires the previously orphaned modules/presentation_agent: RealTimeOrchestrator
    // coordinates ContextEngine (memory), EmotionalIntelligenceEngine (voice/
    // sentiment/emotion) and PresentationGenerator (Ollama byebut-mistral).
    let presentation_state = Arc::new(api::presentation::PresentationState {
        orchestrator: Arc::new(
            byebut_sidecar::modules::presentation_agent::RealTimeOrchestrator::new(),
        ),
    });
    tracing::info!("[Presentation Agent] Initialized → /api/v1/presentation/*");

    // ─── UDLP — Uruguay Digital Legislative Protocol (2026-11-11) ────────────
    // Wires the previously orphaned uruguay_digital_legislative_protocol module:
    // legislative vote prediction (real validator + tracking), Agesic PDI
    // gateway, MS Office / Google Workspace bridges (mock tokens) and
    // BlockchainVoteIntegrity (real SHA-256 PoI proof, no L1 tx yet).
    // Credentials come from env; bridges degrade to mock tokens when absent.
    let udlp_state = Arc::new(api::udlp::UdlpState {
        protocol: Arc::new(UruguayDigitalLegislativeProtocol::new(
            MicrosoftGraphConfig {
                tenant_id: env::var("MS_GRAPH_TENANT_ID").unwrap_or_default(),
                client_id: env::var("MS_GRAPH_CLIENT_ID").unwrap_or_default(),
                client_secret: env::var("MS_GRAPH_CLIENT_SECRET").unwrap_or_default(),
                environment: MicrosoftGraphEnvironment::Commercial,
            },
            GoogleWorkspaceConfig {
                project_id: env::var("GOOGLE_WORKSPACE_PROJECT_ID").unwrap_or_default(),
                private_key_id: env::var("GOOGLE_WORKSPACE_PRIVATE_KEY_ID").unwrap_or_default(),
                private_key: env::var("GOOGLE_WORKSPACE_PRIVATE_KEY").unwrap_or_default(),
                client_email: env::var("GOOGLE_WORKSPACE_CLIENT_EMAIL").unwrap_or_default(),
                client_id: env::var("GOOGLE_WORKSPACE_CLIENT_ID").unwrap_or_default(),
            },
            AgesicPdiConfig {
                base_url: env::var("AGESIC_PDI_BASE_URL")
                    .unwrap_or_else(|_| "https://pdi.gub.uy".to_string()),
                api_key: env::var("AGESIC_PDI_API_KEY").unwrap_or_default(),
                organization_id: env::var("AGESIC_PDI_ORG_ID").unwrap_or_default(),
            },
            prediction_engine.clone(),
            Arc::new(ProofOfImpact::new()),
        )),
    });
    tracing::info!("[UDLP] Uruguay Digital Legislative Protocol initialized → /api/v1/udlp/*");

    // Shared operational agent that receives predictor output and builds the execution plan
    let autonomous_agent = Arc::new(Mutex::new(AutonomousAgent::new(
        "ByeBut-Predictive-Executor",
    )));

    // Initialize Legal Compliance Engine for proactive legal compliance
    let legal_compliance = Arc::new(LegalComplianceEngine::new());

    // Initialize Content Generation Engine for social media content
    let content_generation = Arc::new(ContentGenerationEngine::new(legal_compliance.clone()));

    // Initialize Technology Fusion Engine for multi-niche fusion detection
    let technology_fusion = Arc::new(TechnologyFusionEngine::new());

    // Initialize IntelligenceCore for UI/UX predictions
    let intelligence_core = Arc::new(IntelligenceCore::new("ui-optimization-system".to_string()));

    // Initialize FrontendExecutor for applying UI changes
    let frontend_executor_config = byebut_sidecar::autonomous::FrontendExecutorConfig::default();
    let frontend_executor = Arc::new(FrontendExecutor::new(frontend_executor_config));

    // Initialize UI Optimization Handler
    let ui_optimization_handler = Arc::new(ui_optimization::UIOptimizationHandler::new(
        intelligence_core.clone(),
        frontend_executor.clone(),
    ));

    // NOTE: las 5 apps demo (cache_manager/perf_profiler/metrics_dashboard/
    // task_executor/document_analyzer + api/v1/apps_5) fueron archivadas en
    // _attic/apps5/ el 2026-11-13 — módulos huérfanos redundantes con
    // rust-intelligent-cache, Bull, OpenTelemetry y el RAG canónico.

    // Initialize Strategic Risk Orchestrator for deep tech project risk management
    let strategic_risk_orchestrator =
        byebut_sidecar::modules::strategic_risk_orchestrator::StrategicRiskOrchestrator::default();
    let strategic_risk_state = web::Data::new(StrategicRiskState::new(strategic_risk_orchestrator));
    tracing::info!("Strategic Risk Orchestrator initialized for deep tech project risk management");

    // NOTE: ByeBut Chain L1 RPC usa la única instancia `rpc_state` creada arriba
    // (consenso + P2P + StateDb). Antes había una segunda RpcServerState acá que
    // pisaba a la primera en el app-data de Actix y dejaba el P2P inalcanzable.

    // NOTA: LearningEngine (meta_learning_engine) ya se inicializa
    // incondicionalmente más abajo (~línea 1500) con TimingPredictor +
    // AnomalyDetector para el feedback loop y SelfPlayTrainingEngine.
    // El feature flag `learning-engine` queda como no-op documentado.

    // Initialize Biological Recovery Plugin for auto-recovery and adaptive defense
    let recovery_orchestrator = Arc::new(BiologicalRecoveryPlugin::new());

    // Initialize Extraordinary Orchestrator for autonomous system management
    let project_root = env::current_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_else(|_| ".".to_string());
    let extraordinary_orchestrator = Arc::new(ExtraordinaryPlugin::new(project_root.clone()));

    // ─── Cohesive Ecosystem: AI Orchestrator + SubagentOrchestrator + CohesionBridge + Prediction Engine ─────────────
    // NOTA: SubagentOrchestrator se inicializa más adelante (línea 1283)
    // El ecosistema cohesivo se conectará con SubagentOrchestrator cuando esté disponible
    tracing::info!("[CohesiveEcosystem] Cohesive ecosystem components initialized (SubagentOrchestrator will be connected after initialization)");

    // ─── Register Tick Tasks (Unreal Engine Tick Groups Pattern) ─────────────────
    // Register DRP Orchestrator (Nervio group - 1ms budget, must complete)
    let drp_orchestrator =
        Arc::new(byebut_sidecar::modules::drp_orchestrator::DrpOrchestrator::new());
    tick_scheduler.register_task(drp_orchestrator.clone()).await;
    let drp_monitor = drp_orchestrator.clone();
    tokio::spawn(async move {
        drp_monitor.run_monitoring_loop().await;
    });

    // Register Co2Tracker (EsgMerkle group - 50ms budget, can defer)
    tick_scheduler.register_task(co2_tracker.clone()).await;

    // Register SwarmOrchestrator (Swarm group - 10ms budget, must complete)
    tick_scheduler
        .register_task(swarm_orchestrator.clone())
        .await;

    // Register SwarmReflectionTask (Automation group - periodic self-learning:
    // triggers agent.reflect() so the swarm actually learns from decisions).
    // Interval: SWARM_REFLECT_INTERVAL_SECS (default 3600s).
    tick_scheduler
        .register_task(Arc::new(byebut_sidecar::swarm::SwarmReflectionTask::new(
            swarm_orchestrator.clone(),
        )))
        .await;

    // Register Automation Console Alert System (Automation group - 50ms budget, can defer)
    tick_scheduler
        .register_task(console_alert_system.clone())
        .await;

    // Register Mirror Autonomy Task (Automation group - periodic code-mirror
    // cycle: snapshot → options → dispatch to CodeImprovementAgent when the
    // swarm autonomy level allows it). Interval: MIRROR_INTERVAL_SECS (default 6h).
    tick_scheduler
        .register_task(Arc::new(
            byebut_sidecar::mirror::autonomy_task::MirrorAutonomyTask::new(
                mirror_service.clone(),
                swarm_orchestrator.clone(),
            ),
        ))
        .await;

    // Start Tick Scheduler loop
    let tick_scheduler_clone = tick_scheduler.clone();
    tokio::spawn(async move {
        tracing::info!("[TickScheduler] Starting tick loop with 100ms frame interval");
        tick_scheduler_clone.run_loop().await;
    });

    // Start extraordinary orchestrator background tasks safely
    let orchestrator_clone = extraordinary_orchestrator.clone();
    tokio::spawn(async move {
        tracing::info!(
            "[Extraordinary Orchestrator] Iniciando orquestador autónomo extraordinario..."
        );

        // Initialize superpowers
        match orchestrator_clone.initialize_superpowers().await {
            Ok(superpowers) => {
                tracing::info!(
                    "[Extraordinary Orchestrator] {} superpoderes inicializados: {:?}",
                    superpowers.len(),
                    superpowers.keys().collect::<Vec<_>>()
                );
            }
            Err(e) => {
                tracing::error!(
                    "[Extraordinary Orchestrator] Error inicializando superpoderes: {}",
                    e
                );
            }
        }

        // Start pattern detection - TODO: Reimplement in meta_orchestrator
        // if let Err(e) = orchestrator_clone.start_pattern_detection().await {
        //     tracing::error!(
        //         "[Extraordinary Orchestrator] Error iniciando detección de patrones: {}",
        //         e
        //     );
        // }

        // Initial scan for temporary files - TODO: Reimplement in meta_orchestrator
        // match orchestrator_clone.scan_blocked_files().await {
        //     Ok(blocked_files) => {
        //         tracing::info!(
        //             "[Extraordinary Orchestrator] {} archivos temporales detectados",
        //             blocked_files.len()
        //         );
        //         if !blocked_files.is_empty() {
        //             let auto_unblock_types = vec![
        //                 byebut_sidecar::modules::meta_orchestrator::BlockedFileType::TempFiles,
        //                 byebut_sidecar::modules::meta_orchestrator::BlockedFileType::Logs,
        //             ];
        //             if let Ok(unblocked) =
        //                 orchestrator_clone.unblock_files(auto_unblock_types).await
        //             {
        //                 if !unblocked.is_empty() {
        //                     tracing::info!(
        //                         "[Extraordinary Orchestrator] {} archivos temporales limpiados",
        //                         unblocked.len()
        //                     );
        //                 }
        //             }
        //         }
        //     }
        //     Err(e) => {
        //         tracing::warn!(
        //             "[Extraordinary Orchestrator] Escaneo temporal omitido: {}",
        //             e
        //         );
        //     }
        // }

        // Periodic superpower expansion (every hour) - TODO: Reimplement in meta_orchestrator
        // loop {
        //     tokio::time::sleep(tokio::time::Duration::from_secs(3600)).await;
        //     if let Ok(expanded) = orchestrator_clone.expand_superpowers().await {
        //         if !expanded.is_empty() {
        //             tracing::info!(
        //                 "[Extraordinary Orchestrator] Superpoderes ampliados: {:?}",
        //                 expanded
        //             );
        //         }
        //     }
        // }
    });

    // Initialize state for the 5 Rust Sidecar Superpowers
    let local_ai_state = web::Data::new(api::ai::LocalAiState::default());
    let crypto_relay_state = web::Data::new(api::crypto::CryptoRelayState::default());
    let rule_engine_state = web::Data::new(api::rules::RuleEngineState::default());
    let security_state = web::Data::new(api::security::SecurityState::new());

    // Initialize state for WebAuthn and Verifiable Credentials
    let webauthn_engine =
        web::Data::new(byebut_sidecar::modules::webauthn_engine::WebAuthnEngine::default());
    let vc_arc = Arc::new(
        byebut_sidecar::modules::verifiable_credentials::VerifiableCredentialsEngine::default(),
    );
    let vc_engine = web::Data::from(vc_arc.clone());
    // Capa de identidad soberana (2026-12-04): comparte el mismo engine de VC.
    let identity_engine = Arc::new(byebut_sidecar::modules::identity::IdentityEngine::new(
        vc_arc.clone(),
    ));
    let identity_data = web::Data::from(identity_engine.clone());
    // Bootstrap de AgentCredentials: BYEBUT_AGENT_CREDENTIALS es un JSON
    // [{"name":"...","scopes":["..."],"expiration_days":N}] — emite o
    // reusa (ensure) una VC por agente para auth interna del swarm.
    if let Ok(raw) = env::var("BYEBUT_AGENT_CREDENTIALS") {
        #[derive(serde::Deserialize)]
        struct AgentCredSpec {
            name: String,
            #[serde(default)]
            scopes: Vec<String>,
            expiration_days: Option<u32>,
        }
        match serde_json::from_str::<Vec<AgentCredSpec>>(&raw) {
            Ok(specs) => {
                for spec in specs {
                    match vc_arc.ensure_agent_credential(
                        &spec.name,
                        spec.scopes,
                        spec.expiration_days,
                    ) {
                        Ok(resp) => tracing::info!(
                            agent = %spec.name,
                            vc_id = %resp.vc_id,
                            did = %resp.verifiable_credential.credential_subject.id,
                            "AgentCredential ensured"
                        ),
                        Err(e) => tracing::warn!(
                            agent = %spec.name,
                            error = %e,
                            "AgentCredential bootstrap failed"
                        ),
                    }
                }
            }
            Err(e) => tracing::warn!(
                "BYEBUT_AGENT_CREDENTIALS no es JSON válido [{}]: {}",
                raw,
                e
            ),
        }
    }
    let attestation_engine =
        web::Data::new(byebut_sidecar::modules::web_attestation::WebAttestationEngine::new());

    // Initialize IAEA Data Client for nuclear integration (2026-09-28)
    let iaea_client =
        Arc::new(byebut_sidecar::modules::iaea_data_client::IaeaDataClient::default());
    tracing::info!("IAEA Data Client initialized for nuclear integration");

    let experimental_enabled = env::var("ENABLE_EXPERIMENTAL_SYSTEMS")
        .map(|value| value == "true" || value == "1")
        .unwrap_or(false);

    swarm_orchestrator
        .register_agent(byebut_sidecar::swarm::agents::CurfewAgent::new(
            curfew_database.clone(),
        ))
        .await;
    swarm_orchestrator
        .register_agent(byebut_sidecar::swarm::agents::Co2Agent::new())
        .await;
    swarm_orchestrator
        .register_agent(byebut_sidecar::swarm::agents::SecurityAgent::new())
        .await;
    swarm_orchestrator
        .register_agent(byebut_sidecar::swarm::agents::RelayAgent::new())
        .await;

    if experimental_enabled {
        let database_url = std::env::var("DATABASE_URL")
            .unwrap_or_else(|_| "postgres://postgres:postgres@localhost:5432/byebut".to_string());

        if let Ok(usage_repo) =
            byebut_sidecar::swarm::UsageDataRepository::new(&database_url, 60).await
        {
            let repo = Arc::new(usage_repo);
            swarm_orchestrator
                .register_agent(byebut_sidecar::swarm::agents::SentimentAgent::new(
                    repo.clone(),
                ))
                .await;
            swarm_orchestrator
                .register_agent(byebut_sidecar::swarm::agents::LearningAgent::new())
                .await;
            swarm_orchestrator
                .register_agent(
                    byebut_sidecar::swarm::agents::WebFilterAgent::with_usage_repo(Some(repo)),
                )
                .await;
        } else {
            eprintln!("Warning: experimental swarm agents enabled but UsageDataRepository could not be initialized.");
        }

        // Code Improvement Agent — autonomous code mirror/actor (Shadow mode
        // by default; autonomy is raised via swarm agent_overrides).
        if let Some(client) = llm_client.clone() {
            let project_root = std::env::current_dir()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_else(|_| ".".to_string());
            swarm_orchestrator
                .register_agent(
                    byebut_sidecar::swarm::agents::CodeImprovementAgent::with_llm_client(
                        client,
                        project_root,
                    ),
                )
                .await;
        } else {
            eprintln!("Warning: CodeImprovementAgent not registered — no LLM client available.");
        }
    }

    // Emit boot event to Nervio
    if let Err(e) = nervio_bridge.emit_boot_event().await {
        tracing::warn!("[NervioBridge] No se pudo emitir evento de boot: {}", e);
    }

    // Connect Blind Relay to Swarm Orchestrator for zero-knowledge telemetry.
    if let Ok(mut relay) = relay_state.lock() {
        relay.set_swarm_orchestrator(swarm_orchestrator.clone());
    } else {
        tracing::error!("Failed to acquire relay_state lock for swarm orchestrator");
    }

    tracing::info!("Starting ByeBut Sidecar v{}", byebut_sidecar::VERSION);
    tracing::info!("Binding to {}", bind_address);
    tracing::info!("Blind relay initialized (LocalFirst architecture)");
    tracing::info!(
        "Autonomous Swarm Orchestrator initialized (core agents: Curfew, CO2, Security, Relay; experimental={})",
        experimental_enabled
    );

    let swarm_data = web::Data::new(swarm_orchestrator.clone());
    let code_evolution = Arc::new(CodeEvolutionEngine::new());

    let db_service =
        Arc::new(byebut_sidecar::modules::database_service::DatabaseService::new(db_pool.clone()));
    let batch_persistence = Arc::new(
        byebut_sidecar::modules::batch_persistence::BatchPersistence::new(
            db_service.clone(),
            5000,
            50,
        ),
    );

    // Clonar recursos para graceful shutdown (antes de mover al closure)
    let db_pool_shutdown = db_pool.clone();
    let tick_scheduler_shutdown = tick_scheduler.clone();

    // Initialize Biomimesis Simulator shared state
    let biomimesis_state = Arc::new(byebut_sidecar::api::biomimesis::BiomimesisAppState {
        batch_persistence: batch_persistence.clone(),
        db_service: db_service.clone(),
    });

    // Initialize Autonomous Agent engines (Week 2 - 2026-09-28)
    let anticipation_engine =
        Arc::new(byebut_sidecar::modules::anticipation::AnticipationEngine::new());
    let investigation_engine =
        Arc::new(byebut_sidecar::modules::investigation::InvestigationEngine::new());
    let web_search_bridge = Arc::new(rust_shared_modules::web_search::WebSearchBridge::new());

    // Initialize ByBotBot Runtime (2026-09-30)
    let bybotbot_config = ByBotBotConfig::default();
    let bybotbot_runtime = Arc::new(
        ByBotBotRuntime::new(bybotbot_config.clone())
            .await
            .expect("Failed to initialize ByBotBot runtime"),
    );
    tracing::info!("ByBotBot Runtime initialized");

    // Initialize Learning Engine components for feedback loop
    let timing_predictor =
        Arc::new(byebut_sidecar::modules::timing_predictor::TimingPredictor::new());
    let anomaly_detector =
        Arc::new(byebut_sidecar::modules::anomaly_detector::AnomalyDetector::new(100));
    let learning_engine = Arc::new(
        byebut_sidecar::modules::meta_learning_engine::LearningEngine::new(
            timing_predictor.clone(),
            anomaly_detector.clone(),
        ),
    );
    tracing::info!("Learning Engine initialized for feedback loop");

    // ─── Wave-2 orphan wiring: LearningQueue + TaskHealthMonitor + WebhookManager ───
    // learning_queue: batch shipping de LearningRequests al endpoint /agent/learn
    //   (productor: POST /api/v1/learning/metrics encola; consumidor: BatchProcessor).
    // task_health_monitor: heartbeat/timeout/estado de cada batch en curso.
    // webhook_manager: AlertingEngine → WebhookEvent::SecurityAlert a webhooks
    //   suscriptos bajo el user_id de sistema (Uuid::nil()).
    let task_health_monitor =
        Arc::new(byebut_sidecar::modules::task_health_monitor::TaskHealthMonitor::new(30, 300));
    task_health_monitor.start_monitoring().await;
    let learning_queue = byebut_sidecar::modules::learning_queue::init_global_learning_queue(
        Arc::new(
            byebut_sidecar::agent_interface::agent_http_client::AgentHttpClient::default_client(),
        ),
        Some(task_health_monitor.clone()),
    )
    .await;
    let webhook_manager = Arc::new(byebut_sidecar::modules::webhook_system::WebhookManager::new());
    learning_engine.attach_webhook_manager(webhook_manager.clone());
    tracing::info!("[Wave2] LearningQueue + TaskHealthMonitor + WebhookManager wired");

    // Initialize Self-Play Training Mode for proactive continuous learning
    let self_play_engine = Arc::new(
        byebut_sidecar::modules::self_play_training::SelfPlayTrainingEngine::new(
            learning_engine.clone(),
            timing_predictor.clone(),
        ),
    );
    // Start self-play training in background
    self_play_engine.start().await;
    tracing::info!("Self-Play Training Mode started for proactive learning");

    // Initialize SevenStepExecutor con TODAS las capacidades extraordinarias
    let executor = if let Some(code_gen) = code_generator.clone() {
        // Use hybrid mode: LLM + offline fallback + todas las capacidades extraordinarias
        tracing::info!(
            "Using hybrid Executor (LLM + offline fallback + extraordinary capabilities)"
        );
        Arc::new(
            byebut_sidecar::modules::executor::SevenStepExecutor::with_hybrid_generator(
                anticipation_engine.clone(),
                investigation_engine.clone(),
                web_search_bridge.clone(),
                code_gen,
                offline_generator.clone(),
            ),
        )
    } else {
        // Use offline generator con todas las capacidades extraordinarias como fallback cuando no LLM
        tracing::info!(
            "Using OfflineCodeGenerator (no LLM available) + ALL extraordinary capabilities"
        );
        Arc::new(byebut_sidecar::modules::executor::SevenStepExecutor::with_offline_generator_and_learning(
            anticipation_engine.clone(),
            investigation_engine.clone(),
            web_search_bridge.clone(),
            offline_generator.clone(),
            learning_engine.clone(),
        ))
    };

    // Initialize Subagent Orchestrator with 4 concurrent workers (NEW: Unified Superpowers & Subagents)
    let subagent_orchestrator = Arc::new(SubagentOrchestrator::new(4));

    // ─── Biological Feeder ────────────────────────────────────────────────
    // Alimenta el MitochondrialSystem (singleton en api::biological_healing)
    // con telemetría viva de swarm/tick/subagents cada N segundos.
    {
        let feeder_swarm = swarm_orchestrator.clone();
        let feeder_tick = tick_scheduler.clone();
        let feeder_subagents = subagent_orchestrator.clone();
        tokio::spawn(async move {
            byebut_sidecar::api::biological_healing::run_biological_feeder(
                feeder_swarm,
                feeder_tick,
                feeder_subagents,
            )
            .await;
        });
        tracing::info!("[BioFeeder] spawned — MitochondrialSystem alimentado por telemetría viva");
    }

    // ─── Connect CohesiveEcosystem with SubagentOrchestrator ─────────────────────────────────────────────────────────
    tracing::info!("[CohesiveEcosystem] Connecting with SubagentOrchestrator, CohesionBridge, Prediction Engine, and Meta-Orchestrator");

    // Initialize AI Plugin (Meta-Orchestrator pattern) with Subagent Integration
    #[allow(deprecated)]
    let ai_orchestrator_state = Arc::new(
        byebut_sidecar::modules::ai_orchestrator::AiOrchestratorState::new_with_subagent_integration(
            subagent_orchestrator.clone()
        )
    );
    let ai_plugin = byebut_sidecar::modules::meta_orchestrator::AiPlugin::with_state(
        ai_orchestrator_state.clone(),
    );
    let _ai_plugin_arc = Arc::new(ai_plugin);

    let meta_orchestrator = Arc::new(MetaOrchestrator::new());
    let cohesion_bridge = global_bridge();

    // Register plugins — antes la instancia quedaba vacía y execute() siempre
    // devolvía PluginNotFound. Misma composición que create_meta_orchestrator()
    // pero reutilizando el AiPlugin ya cableado al AiOrchestratorState.
    {
        use byebut_sidecar::modules::meta_orchestrator::{
            BiologicalRecoveryPlugin, ExtraordinaryPlugin, NuclearPlugin, OrchestratorPlugin,
            UserFlowPlugin,
        };
        let _ = meta_orchestrator
            .register_plugin(Arc::new(UserFlowPlugin::new()) as Arc<dyn OrchestratorPlugin>)
            .await;
        let _ = meta_orchestrator
            .register_plugin(
                Arc::new(ExtraordinaryPlugin::new(".".to_string())) as Arc<dyn OrchestratorPlugin>
            )
            .await;
        let _ = meta_orchestrator
            .register_plugin(_ai_plugin_arc.clone() as Arc<dyn OrchestratorPlugin>)
            .await;
        let _ = meta_orchestrator
            .register_plugin(Arc::new(NuclearPlugin::new()) as Arc<dyn OrchestratorPlugin>)
            .await;
        let _ = meta_orchestrator
            .register_plugin(
                Arc::new(BiologicalRecoveryPlugin::new()) as Arc<dyn OrchestratorPlugin>
            )
            .await;
        tracing::info!("[MetaOrchestrator] plugins registrados (user_flow/extraordinary/ai/nuclear/biological_recovery)");
    }

    let cohesive_ecosystem = Arc::new(CohesiveEcosystem::new(
        ai_orchestrator_state.clone(),
        subagent_orchestrator.clone(),
        cohesion_bridge.clone(),
        prediction_engine.clone(),
        prediction_orchestrator.clone(),
        meta_orchestrator.clone(),
    ));

    tracing::info!("[CohesiveEcosystem] Connected - AI Orchestrator now coordinates 43 subagents with CohesionBridge and Prediction Engine");

    // ===== MINIMAL MODE FLAG =====
    // Disable subagent registration if ENABLE_SUBAGENTS=false
    // This is a temporary fix for the timeout issue - 42 subagents may be causing deadlock
    let enable_subagents = env::var("ENABLE_SUBAGENTS")
        .unwrap_or_else(|_| "true".to_string())
        .parse::<bool>()
        .unwrap_or(true);

    if !enable_subagents {
        tracing::warn!("[MINIMAL MODE] Subagent registration DISABLED (ENABLE_SUBAGENTS=false)");
        tracing::warn!("[MINIMAL MODE] This disables many features but may fix timeout issues");
    } else {
        tracing::info!("[FULL MODE] Registering 42 subagents for full feature support");
    }

    // Register Generator Subagents
    if enable_subagents {
        if let Some(llm) = llm_client.clone() {
            // Crear dependencias para DataVizAgent
            let ts_analyzer = Arc::new(
                byebut_sidecar::modules::typescript_analyzer::TypeScriptAnalyzer::new(None),
            );
            let template_engine = Arc::new(
                byebut_sidecar::modules::visualization_templates::VisualizationTemplateEngine::new(
                    None,
                ),
            );
            let frontend_generator =
                Arc::new(FrontendGeneratorAgent::new_with_defaults(llm.clone()));

            // Register DataVizAgent (FASE 4 - 2026-10-20)
            subagent_orchestrator
                .register_subagent(Box::new(DataVizAgent::new(
                    ts_analyzer,
                    template_engine,
                    frontend_generator,
                    None, // Sin Knowledge Graph por ahora
                )))
                .await;

            subagent_orchestrator
                .register_subagent(Box::new(FrontendGeneratorAgent::new_with_defaults(
                    llm.clone(),
                )))
                .await;
            subagent_orchestrator
                .register_subagent(Box::new(BackendGeneratorAgent::new(llm.clone())))
                .await;
            subagent_orchestrator
                .register_subagent(Box::new(MigrationGeneratorAgent::new(llm.clone())))
                .await;
            subagent_orchestrator
                .register_subagent(Box::new(DocGeneratorAgent::new(llm.clone())))
                .await;
        }
    }

    // Register Predictions Subagents (7 motores para PredictionsPanel)
    if enable_subagents {
        subagent_orchestrator
            .register_subagent(Box::new(CodeAnalysisAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(PredictionsAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(InsightsAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(WorkflowAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(CreativityAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(TechnologyAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(MarketAgent))
            .await;
    }

    // Register Testing Subagents
    if enable_subagents {
        subagent_orchestrator
            .register_subagent(Box::new(UnitTestAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(IntegrationTestAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(E2ETestAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(PerformanceTestAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(SecurityTestAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(AccessibilityTestAgent))
            .await;
    }

    // Register Investigation Subagents
    if enable_subagents {
        subagent_orchestrator
            .register_subagent(Box::new(CodeSearchAgent))
            .await;
        let search_cache_path = env::var("SEARCH_CACHE_DB_PATH")
            .unwrap_or_else(|_| "data/search_cache.sqlite3".to_string());
        let allow_brave_fallback = match env::var("BRAVE_SEARCH_ALLOW_EGRESS") {
            Ok(value) => value
                .parse::<bool>()
                .expect("BRAVE_SEARCH_ALLOW_EGRESS must be true or false"),
            Err(env::VarError::NotPresent) => false,
            Err(error) => panic!("BRAVE_SEARCH_ALLOW_EGRESS is not valid Unicode: {error}"),
        };
        let search_processor = Arc::new(
            byebut_sidecar::modules::search_processor::SearchProcessor::new(search_cache_path)
                .await
                .expect("Failed to initialize local SQLite search cache"),
        );
        let brave_search_client = Arc::new(
            byebut_sidecar::modules::web_search_client::BraveSearchClient::with_local_processing(
                env::var("BRAVE_SEARCH_API_KEY").unwrap_or_default(),
                60,
                search_processor,
                allow_brave_fallback,
            ),
        );
        subagent_orchestrator
            .register_subagent(Box::new(WebSearchAgent::new(brave_search_client)))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(StackOverflowAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(DocumentationAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(GitHubAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(ErrorPatternAgent))
            .await;
    }

    // Register Semantic Review Subagents (2026-10-02)
    if enable_subagents {
        subagent_orchestrator
            .register_subagent(Box::new(ReviewLocalStateAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(ReviewSecondContractAgent))
            .await;
    }

    // Register Auto-Discovery Subagents (2026-10-04)
    if enable_subagents {
        subagent_orchestrator
            .register_subagent(Box::new(AutoDiscoveryAgent))
            .await;
        subagent_orchestrator
            .register_subagent(Box::new(DebtTrackerAgent))
            .await;
    }

    // Register AUTOMATION Subagents (2026-10-06) - Zero-Touch Autonomous Development Loop
    if enable_subagents {
        let doc_agent = AutomationDocumentationAgent::new(".".to_string(), "docs".to_string())
            .with_console_alert_system(console_alert_system.clone());
        subagent_orchestrator
            .register_subagent(Box::new(doc_agent))
            .await;

        // Register Document Writer Agent - Escritura documental con permisos restringidos
        let allowed_files = vec![
            "docs/PROMPT_VSCODE_COPILOT_SUBAGENTS_ORCHESTRATION.md".to_string(),
            "docs/GAPS_ANALYSIS_EXTERNAL_TOOLS_2026-10-22.md".to_string(),
            "docs/PREDICTOR_GAPS_INNOVATION_RESULTS.md".to_string(),
        ];
        let project_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("rust-sidecar must be inside the repository")
            .to_path_buf();
        let doc_writer = DocumentWriterAgent::new(project_root, allowed_files)
            .expect("DocumentWriterAgent allowed paths must be inside the repository");
        subagent_orchestrator
            .register_subagent(Box::new(doc_writer))
            .await;

        let workspace_writer = DocumentWriterAgent::new_workspace(
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .expect("rust-sidecar must be inside the repository"),
        )
        .expect("WorkspaceWriterAgent root must resolve to the repository");
        subagent_orchestrator
            .register_subagent(Box::new(workspace_writer))
            .await;

        let code_generation_agent = CodeGenerationAgent::new(
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .parent()
                .expect("rust-sidecar must be inside the repository"),
        )
        .expect("CodeGenerationAgent root must resolve to the repository");
        subagent_orchestrator
            .register_subagent(Box::new(code_generation_agent))
            .await;

        let quality_agent = CodeQualityAgent::new(
            automation_config.quality_min_score,
            automation_config.quality_block_commit,
        )
        .with_console_alert_system(console_alert_system.clone());
        subagent_orchestrator
            .register_subagent(Box::new(quality_agent))
            .await;

        let security_agent = SecurityAgent::new(
            automation_config.security_block_on_critical,
            automation_config.security_block_on_high,
        )
        .with_console_alert_system(console_alert_system.clone());
        subagent_orchestrator
            .register_subagent(Box::new(security_agent))
            .await;

        let cicd_agent = CICDPredictionAgent::new(automation_config.cicd_failure_threshold)
            .with_console_alert_system(console_alert_system.clone());
        subagent_orchestrator
            .register_subagent(Box::new(cicd_agent))
            .await;
    }

    // ========== NUEVOS AGENTES DE AUTO-REPAIR & TESTING (2026-10-22) ==========
    if enable_subagents {
        let workspace_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .expect("rust-sidecar must be inside the repository")
            .to_path_buf();

        // TestExecutionAgent - Ejecución real de tests (reemplaza stub)
        let test_config = byebut_sidecar::autonomous::subagents::TestExecutionConfig::default();
        let test_agent = TestExecutionAgent::new(test_config);
        subagent_orchestrator
            .register_subagent(Box::new(test_agent))
            .await;

        // AutoRepairAgent - Reparación automática de errores
        let error_db = Arc::new(
            byebut_sidecar::modules::error_pattern_database::ErrorPatternDatabase::default(),
        );
        let mutator = Arc::new(byebut_sidecar::autonomous::code_mutator::CodeMutator::new(
            None,
        ));
        let rollback_manager = Arc::new(
            byebut_sidecar::modules::rollback_manager::RollbackManager::default(
                workspace_root.clone(),
            ),
        );
        let auto_repair_agent = AutoRepairAgent::new(
            workspace_root.clone(),
            error_db.clone(),
            mutator.clone(),
            rollback_manager.clone(),
        );
        subagent_orchestrator
            .register_subagent(Box::new(auto_repair_agent))
            .await;

        // CompilerFixAgent - Fixes específicos de Rust
        let compiler_fix_agent = CompilerFixAgent::new(".".to_string());
        subagent_orchestrator
            .register_subagent(Box::new(compiler_fix_agent))
            .await;

        // DependencyFixAgent - Reparación de dependencias
        let dependency_fix_agent = DependencyFixAgent::new(".".to_string());
        subagent_orchestrator
            .register_subagent(Box::new(dependency_fix_agent))
            .await;

        // WarningCleanerAgent - Limpieza de warnings
        let warning_cleaner_agent = WarningCleanerAgent::new(".".to_string());
        subagent_orchestrator
            .register_subagent(Box::new(warning_cleaner_agent))
            .await;

        // AutoFormatAgent - Formateo automático
        let auto_format_agent = AutoFormatAgent::new(".".to_string());
        subagent_orchestrator
            .register_subagent(Box::new(auto_format_agent))
            .await;

        // MigrationValidatorAgent - Validación de migraciones
        let migration_validator_agent = MigrationValidatorAgent::new(".".to_string());
        subagent_orchestrator
            .register_subagent(Box::new(migration_validator_agent))
            .await;

        // TerminalCommandPredictionAgent - IDE-specific command prediction (2026-10-25)
        subagent_orchestrator
            .register_subagent(Box::new(TerminalCommandPredictionAgent))
            .await;
    }

    // Store self-healing and learning for potential future use
    let _healing_ref = self_healing_orchestrator.clone();
    let _learning_ref = continuous_learning.clone();

    tracing::info!("[Automation] Registered 4 automation subagents: Documentation, Quality, Security, CI/CD Prediction");

    // Initialize Full Stack Orchestrator (2026-10-04)
    let full_stack_orchestrator = Arc::new(FullStackOrchestrator::new());

    tracing::info!(
        "Subagent Orchestrator initialized with {} specialized subagents",
        subagent_orchestrator.registered_subagents_count().await
    );

    // Start background processing loop for Subagent Orchestrator
    let orchestrator_worker = subagent_orchestrator.clone();
    tokio::spawn(async move {
        orchestrator_worker.start().await;
    });

    // Initialize Tech Radar Worker (2026-10-07)
    let tech_radar_worker = byebut_sidecar::autonomous::TechRadarWorker::new();
    tech_radar_worker.clone().start_background_worker();

    // Initialize Multiverse & Wormhole Router (Quantum Speculative Reality Engine)
    let multiverse_router =
        Arc::new(byebut_sidecar::modules::multiverse_router::MultiverseRouter::new());
    let multiverse_state = web::Data::new(api::multiverse::MultiverseApiState {
        router: multiverse_router.clone(),
    });

    // Initialize Quantum Swarm Copilot state
    let quantum_swarm_state = web::Data::new(api::quantum_swarm::QuantumSwarmState::load());

    // Initialize Knowledge Synthesizer (Hybrid RAG + IAEA Scraper + Local KB)
    let knowledge_synthesizer_state =
        Arc::new(api::knowledge_synthesizer::KnowledgeSynthesizerState::new().await);

    // ─── Recovered systems (2026-11-11): dialogue, collaboration, public agent, visualization ───
    // Shared knowledge base used by dialogue manager, collaboration manager,
    // knowledge-graph visualizer and the knowledge bridge.
    let unified_kb = Arc::new(tokio::sync::RwLock::new(
        byebut_sidecar::knowledge::UnifiedKnowledgeBase::new(),
    ));

    // Biological-defense MetaOrchestrator + DialogueManager require an LLM
    // client; when none is configured the API scopes stay mounted but report
    // "Advanced systems not enabled" (same contract as before recovery).
    let (dialogue_manager_opt, bio_meta_opt) = if let Some(client) = llm_client.clone() {
        let knowledge_bridge = Arc::new(
            byebut_sidecar::integration::knowledge_bridge::KnowledgeBridge::new(
                unified_kb.clone(),
                client.clone(),
            ),
        );
        let unified_orchestrator = Arc::new(
            byebut_sidecar::integration::unified_orchestrator::UnifiedOrchestrator::new(
                swarm_orchestrator.clone(),
                client.clone(),
                knowledge_bridge,
            ),
        );
        let bio_meta = Arc::new(
            byebut_sidecar::integration::biological_defense::MetaOrchestrator::new(
                unified_orchestrator,
                client.clone(),
            ),
        );
        let dialogue_manager = Arc::new(byebut_sidecar::interactive::DialogueManager::new(
            bio_meta.clone(),
            unified_kb.clone(),
            client.clone(),
        ));
        (Some(dialogue_manager), Some(bio_meta))
    } else {
        (None, None)
    };

    // Collaboration manager slot: populated only when a dialogue manager exists.
    let collaboration_manager_slot: Arc<
        tokio::sync::RwLock<
            Option<Arc<byebut_sidecar::collaboration::MultiUserCollaborationManager>>,
        >,
    > = Arc::new(tokio::sync::RwLock::new(dialogue_manager_opt.clone().map(
        |dm| {
            Arc::new(
                byebut_sidecar::collaboration::MultiUserCollaborationManager::new(
                    dm,
                    unified_kb.clone(),
                ),
            )
        },
    )));

    // Knowledge graph visualizer backed by the shared knowledge base.
    let visualizer_slot: Arc<
        tokio::sync::RwLock<Option<Arc<byebut_sidecar::visualization::KnowledgeGraphVisualizer>>>,
    > = Arc::new(tokio::sync::RwLock::new(Some(Arc::new(
        byebut_sidecar::visualization::KnowledgeGraphVisualizer::new(unified_kb.clone()),
    ))));

    // Public autonomous agent (no auth) with sensible public-search defaults.
    let public_agent = Arc::new(byebut_sidecar::public_agent::PublicAutonomousAgent::new(
        byebut_sidecar::public_agent::PublicSearchConfig {
            max_results: 10,
            use_stackoverflow: true,
            use_github: true,
            use_wikipedia: true,
            use_hackernews: true,
        },
    ));

    // Evolution API (auto-evolution engine): needs the shared knowledge base,
    // an LLM client and the biological-defense MetaOrchestrator. Populated
    // only when an LLM client exists — routes stay mounted and report
    // "Evolution engine not available" otherwise (same contract as
    // dialogue/collaboration above).
    let evolution_engine_slot: Arc<
        tokio::sync::RwLock<Option<Arc<byebut_sidecar::evolution::AutoEvolutionEngine>>>,
    > = Arc::new(tokio::sync::RwLock::new(
        match (llm_client.clone(), bio_meta_opt.clone()) {
            (Some(client), Some(meta)) => Some(Arc::new(
                byebut_sidecar::evolution::AutoEvolutionEngine::new(
                    unified_kb.clone(),
                    client,
                    meta,
                ),
            )),
            _ => None,
        },
    ));
    let evolution_handler_data = web::Data::new(api::evolution::EvolutionApiHandler::new(
        evolution_engine_slot,
    ));

    let dialogue_manager_data = web::Data::new(dialogue_manager_opt);
    let bio_meta_data = web::Data::new(bio_meta_opt);
    let unified_kb_data = web::Data::new(Some(unified_kb));
    let collaboration_handler_data = web::Data::new(
        api::collaboration::CollaborationApiHandler::new(collaboration_manager_slot),
    );
    let visualizer_handler_data = web::Data::new(api::visualization::VisualizationApiHandler::new(
        visualizer_slot,
    ));
    let public_agent_handler_data =
        web::Data::new(api::public_agent::PublicAgentApiHandler::new(public_agent));

    // Use the unified AI Orchestrator State with Subagent Integration (FASE 5)
    // Already initialized at line 1234 with subagent integration
    let ai_orchestrator_state_web = web::Data::new(ai_orchestrator_state.clone());
    tracing::info!("[AI Orchestrator] Unified AI Orchestrator initialized with sovereign Rust decision fabric and Subagent Integration (FASE 5)");

    // Sentient Architect state - UNA instancia compartida entre workers Actix
    // (el grafo del repo no debe duplicarse por worker).
    let architect_state = web::Data::new(api::architect::ArchitectState::new());

    // ByeBut Notebook state - SQLite propia (NOTEBOOK_DB_PATH), compartida
    // entre workers. Degradada si la DB no abre (endpoints CRUD → 503).
    let notebook_state = web::Data::new(api::notebook::NotebookApiState::new().await);

    // Coordination state (2026-11-XX wiring): SidecarMesh + ServiceBridge +
    // FeatureFlags + FinancialSovereignty + SwarmMesh — una instancia compartida
    // entre workers Actix (los Arc subyacentes ya son compartidos).
    let sidecar_mesh_data = web::Data::new(sidecar_mesh.clone());
    let service_bridge_data = web::Data::new(service_bridge.clone());
    let feature_flags_data = web::Data::new(feature_flags.clone());
    let financial_engine_data = web::Data::new(financial_engine.clone());
    let swarm_mesh_data = web::Data::new(swarm_mesh_manager.clone());

    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop → swarm caído.
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(&bind_address) {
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
                Err(e) => return Err(e.into()),
            }
        }
    }

    HttpServer::new(move || {
        let allowed_origins = cors_allowed_origins.clone();
        // Clone por worker: el Data subyacente (Arc) es compartido entre todos.
        let architect_state = architect_state.clone();
        let notebook_state = notebook_state.clone();
        let sidecar_mesh_data = sidecar_mesh_data.clone();
        let service_bridge_data = service_bridge_data.clone();
        let feature_flags_data = feature_flags_data.clone();
        let financial_engine_data = financial_engine_data.clone();
        let swarm_mesh_data = swarm_mesh_data.clone();
        let cors = Cors::default()
            .allowed_origin_fn(move |origin, _| {
                allowed_origins
                    .iter()
                    .any(|allowed| origin.as_bytes() == allowed.as_bytes())
            })
            .allowed_methods(["GET", "POST", "PUT", "PATCH", "DELETE"])
            .allowed_headers([header::AUTHORIZATION, header::CONTENT_TYPE])
            .max_age(3600);

        // Rate limiting configuration (10 requests per second, burst of 30)
        let governor_conf = GovernorConfigBuilder::default()
            .per_second(1)
            .burst_size(30)
            .finish()
            .expect("Failed to build rate limiter configuration");

        let app = App::new()
            .wrap(cors)
            .wrap(Governor::new(&governor_conf))
            .wrap(middleware::Logger::default())
            .wrap(middleware::Compress::default())
            .wrap(middleware::from_fn(sidecar_api_key_guard))
            .app_data(web::JsonConfig::default().limit(50 * 1024 * 1024)) // 50MB para audio
            .app_data(web::Data::new(relay_state.clone()))
            .app_data(web::Data::new(agent_processor.clone()))
            .app_data(web::Data::new(chat_interface.clone()))
            .app_data(web::Data::new(Arc::new(
                byebut_sidecar::modules::context_awareness_engine::ContextAwarenessEngine::new(),
            )))
            .app_data(web::Data::new(code_inspector.clone()))
            .app_data(web::Data::new(mirror_service.clone()))
            .app_data(web::Data::new(security_sentry.clone()))
            .app_data(web::Data::new(system_bridge.clone()))
            .app_data(swarm_data.clone())
            .app_data(web::Data::new(nervio_swarm.clone()))
            .app_data(web::Data::new(db_pool.clone()))
            .app_data(web::Data::new(xp_calculator.clone()))
            .app_data(web::Data::from(scientific_calculator.clone()))
            .app_data(web::Data::new(auth_engine.clone()))
            .app_data(web::Data::new(co2_tracker.clone()))
            .app_data(web::Data::new(wellness_engine.clone()))
            .app_data(web::Data::new(policy_validator.clone()))
            // .app_data(web::Data::new(layer2_engine.clone())) // DEPRECATED: layer2_token_engine
            .app_data(web::Data::new(license_manager.clone()))
            .app_data(web::Data::new(landing_handler.clone()))
            .app_data(web::Data::new(landing_asset_coordinator.clone()))
            .app_data(web::Data::new(landing_generator))
            .app_data(web::Data::new(landing_dpg_optimizer.clone()))
            .app_data(web::Data::new(landing_learning_engine.clone()))
            .app_data(web::Data::new(dashboard_handler.clone()))
            .app_data(web::Data::new(orchestrator.clone()))
            .app_data(web::Data::new(tick_scheduler.clone()))
            .app_data(web::Data::new(drp_orchestrator.clone()))
            // TODO [2026-10-11][devin]: Add broadcaster when autonomous development modules are stable
            // #[cfg(feature = "broadcaster")]
            // .app_data(web::Data::new(broadcaster.clone()))
            .app_data(web::Data::new(pricing_engine.clone()))
            .app_data(web::Data::new(tenant_router.clone()))
            .app_data(web::Data::new(recovery_orchestrator.clone()))
            .app_data(web::Data::new(imperial_intelligence.clone()))
            .app_data(web::Data::new(market_research.clone()))
            .app_data(web::Data::new(intelligence_core.clone()))
            .app_data(web::Data::new(prediction_engine.clone()))
            .app_data(web::Data::new(prediction_orchestrator.clone()))
            .app_data(web::Data::new(self_play_engine.clone()))
            .app_data(web::Data::new(autonomous_agent.clone()))
            .app_data(web::Data::new(legal_compliance.clone()))
            .app_data(web::Data::new(content_generation.clone()))
            .app_data(web::Data::new(technology_fusion.clone()))
            .app_data(web::Data::new(extraordinary_orchestrator.clone()))
            .app_data(web::Data::new(frontend_executor.clone()))
            // TODO [2026-10-11][devin]: Add learning_engine when autonomous development modules are stable
            // #[cfg(feature = "learning-engine")]
            // .app_data(web::Data::new(learning_engine.clone()))
            // Wave-2 orphan wiring:LearningQueue global + health monitor + webhooks
            .app_data(web::Data::new(learning_queue.clone()))
            .app_data(web::Data::new(task_health_monitor.clone()))
            .app_data(web::Data::new(webhook_manager.clone()))
            // .app_data(neural_media_state.clone()) // Neural Media Studio - TEMPORARILY DISABLED 2026-10-20
            .app_data(local_ai_state.clone())
            .app_data(crypto_relay_state.clone())
            .app_data(rule_engine_state.clone())
            .app_data(security_state.clone())
            .app_data(web::Data::new(nervio_bridge.clone()))
            .app_data(web::Data::new(code_evolution.clone()))
            .app_data(strategic_risk_state.clone())
            // Autonomous Agent engines (Week 2 - 2026-09-28)
            .app_data(web::Data::new(anticipation_engine.clone()))
            .app_data(web::Data::new(investigation_engine.clone()))
            .app_data(web::Data::new(web_search_bridge.clone()))
            .app_data(web::Data::new(executor.clone()))
            .app_data(web::Data::new(db_service.clone()))
            .app_data(web::Data::new(batch_persistence.clone()))
            .app_data(web::Data::new(biomimesis_state.clone()))
            .app_data(web::Data::new(image_generator.clone()))
            .app_data(web::Data::new(bybotbot_runtime.clone()))
            .app_data(web::Data::new(subagent_orchestrator.clone()))
            .app_data(ecosystem_fusion_state.clone())
            .app_data(web::Data::new(cohesive_ecosystem.clone()))
            .app_data(ai_orchestrator_state_web.clone())
            // Recovered systems (2026-11-11)
            .app_data(dialogue_manager_data.clone())
            .app_data(bio_meta_data.clone())
            .app_data(unified_kb_data.clone())
            .app_data(collaboration_handler_data.clone())
            .app_data(evolution_handler_data.clone())
            .app_data(visualizer_handler_data.clone())
            .app_data(public_agent_handler_data.clone())
            .app_data(rpc_state.clone())
            .app_data(marketplace_state.clone())
            // Coordination systems wiring (2026-11-XX)
            .app_data(sidecar_mesh_data)
            .app_data(service_bridge_data)
            .app_data(feature_flags_data)
            .app_data(financial_engine_data)
            .app_data(swarm_mesh_data)
            .configure(api::plugins::configure)
            // Expose the canonical media paths; the nested legacy mount remains below.
            .configure(api::neural_media::configure)
            .route("/health", web::get().to(api::health::health_check))
            .route("/live", web::get().to(api::health::liveness_check))
            // FIX 7: Prometheus metrics endpoint
            .service(api::prometheus_metrics::prometheus_metrics_routes())
            .route(
                "/api/v1/learning/metrics",
                web::post().to(api::agent_learning::receive_learning_metrics),
            )
            // Wave-2: registro de webhooks del LearningQueue/AlertingEngine
            // (mismo namespace /api/v1/learning que metrics).
            .route(
                "/api/v1/learning/webhooks",
                web::post().to(api::agent_learning::register_learning_webhook),
            )
            .route(
                "/api/v1/learning/webhooks",
                web::get().to(api::agent_learning::list_learning_webhooks),
            )
            .route(
                "/api/v1/learning/webhooks/{id}",
                web::delete().to(api::agent_learning::delete_learning_webhook),
            )
            .route(
                "/api/v1/llm/generate",
                web::post().to(api::agent::llm_generate),
            )
            .route("/v1/llm/generate", web::post().to(api::agent::llm_generate))
            .route(
                "/api/v1/cohesion/test",
                web::post().to(api::cohesion_test::test_connection),
            )
            .route(
                "/api/v1/cohesion/status",
                web::get().to(api::cohesion_test::get_cohesion_status),
            )
            .route(
                "/api/v1/cohesion/test-full-stack",
                web::post().to(api::cohesion_test::test_full_stack_with_cohesion),
            )
            .route(
                "/api/v1/cohesion/test-neural-learning",
                web::post().to(api::cohesion_test::test_neural_learning_with_cohesion),
            )
            .route(
                "/__nervio/handoff",
                web::get().to(
                    |req: HttpRequest, bridge: web::Data<Arc<NervioBridge>>| async move {
                        if !localhost_only(req) {
                            return HttpResponse::Forbidden().json("Access denied: localhost only");
                        }
                        let handoff = bridge.get_handoff().await;
                        HttpResponse::Ok().json(handoff)
                    },
                ),
            )
            // ─── Coordination & newly-wired module APIs (2026-11-XX) ────────
            // Registrados ANTES de scope("/api"): actix resuelve en orden de
            // registro y scope("/api") claimea todo /api/* — montados después
            // quedaban shadowed y devolvían 404 (verificado en vivo 2026-11-30).
            // Los scopes son absolutos /api/v1/* — no hay double-prefix.
            // Sidecar Mesh observability (health checks + learning sync ya corren)
            .service(api::mesh::mesh_routes())
            // Service Bridge registry (qué bridges a sidecars están configurados)
            .service(api::services::services_routes())
            // Feature Flags (GET /flags, check, toggle)
            .service(api::feature_flags::feature_flags_routes())
            // Financial Sovereignty (cap table, evaluate-proposal, floor-price)
            .service(api::financial_sovereignty::financial_sovereignty_routes())
            // Swarm Mesh Ed25519 (peers, consensus, tasks — in-memory, sin P2P real)
            .service(api::swarm_mesh::swarm_mesh_routes())
            .route("/ws/relay", web::get().to(blind_relay::ws_connect))
            .service(
                web::scope("/api")
                    // ByeBut Chain L1 RPC API (Proof-of-Impact, Blocks,
                    // Validators, ESG, token $BYE, mainnet RPC).
                    // IMPORTANTE: montado ACÁ, antes del scope("/v1") greedy
                    // del final — si queda después, el greedy lo sombrea y
                    // toda la superficie /api/v1/blockchain/* da 404
                    // (bug histórico: el configure estaba al final y además
                    // su scope interno era "/api/v1/blockchain" absoluto →
                    // doble /api → mount muerto; fix 2026-12-09).
                    .app_data(rpc_state.clone())
                    .configure(byebut_sidecar::modules::blockchain::configure_blockchain_rpc_routes)
                    // ESG on-chain surface (2026-11-11): carbon credits, ESG
                    // report hashes/Merkle proofs, impact verification, ZK stats.
                    // ZK proof endpoints return "simulated": true (see module docs).
                    .service(
                        web::scope("/v1/esg-onchain")
                            .app_data(web::Data::new(blockchain_esg_state.clone()))
                            .configure(api::blockchain_esg::configure_blockchain_esg_routes),
                    )
                    // Extended L1 surface (2026-11-11): 17 previously orphaned
                    // blockchain submodules — swaps, marketplace, DHT, DAO,
                    // rollups, validators, Solana bridge, staking, bounty, HSM,
                    // MPC, formal verification, Solidity, SPV, SVM, genesis.
                    // HSM/MPC/formal/SVM responses carry "simulated": true.
                    .service(
                        web::scope("/v1/blockchain-l1")
                            .app_data(web::Data::new(blockchain_l1_state.clone()))
                            .configure(api::blockchain_l1::configure_blockchain_l1_routes),
                    )
                    .service(
                        web::scope("/api/v1/blockchain-l1")
                            .app_data(web::Data::new(blockchain_l1_state.clone()))
                            .configure(api::blockchain_l1::configure_blockchain_l1_routes),
                    )
                    // Presentation Agent surface (2026-11-11): previously orphaned
                    // presentation_agent module — orchestrator, generation,
                    // emotion/sentiment, conversation memory.
                    .service(
                        web::scope("/v1/presentation")
                            .app_data(web::Data::new(presentation_state.clone()))
                            .configure(api::presentation::configure_presentation_routes),
                    )
                    // UDLP surface (2026-11-11): previously orphaned
                    // uruguay_digital_legislative_protocol — predictions,
                    // PDI gateway, MS/Google bridges, chain vote integrity.
                    .service(
                        web::scope("/v1/udlp")
                            .app_data(web::Data::new(udlp_state.clone()))
                            .configure(api::udlp::configure_udlp_routes),
                    )
                    .service(api::health::health_routes())
                    .service(
                        api::health_summary::health_summary_routes()
                            .app_data(web::Data::new(tick_scheduler.clone()))
                            .app_data(web::Data::new(swarm_orchestrator.clone()))
                            .app_data(web::Data::new(subagent_orchestrator.clone())),
                    )
                    .route(
                        "/relay/create-session",
                        web::post().to(blind_relay::create_session),
                    )
                    .route(
                        "/relay/session/{id}/stats",
                        web::get().to(blind_relay::get_session_stats),
                    )
                    .service(api::auth::auth_routes())
                    .service(api::curfew::curfew_routes())
                    .service(api::co2::co2_routes())
                    .service(api::habits::habit_routes())
                    // Quantum Swarm Copilot API
                    .service(
                        web::scope("/v1/quantum")
                            .app_data(quantum_swarm_state.clone())
                            .configure(|cfg| {
                                api::quantum_swarm::configure_quantum_swarm_routes(
                                    cfg,
                                    quantum_swarm_state.clone(),
                                )
                            }),
                    )
                    // Knowledge Synthesizer (Hybrid RAG & IAEA Nuclear Knowledge)
                    .service(
                        web::scope("/v1/knowledge")
                            .app_data(web::Data::new(knowledge_synthesizer_state.clone()))
                            .configure(api::knowledge_synthesizer::configure),
                    )
                    // Energy Discovery API (Quantum Energy Analysis)
                    .service(
                        web::scope("/v1/energy")
                            .configure(api::energy_discovery_v2::configure),
                    )
                    .service(api::xp::xp_routes())
                    .service(api::scientific_calculator::scientific_calculator_routes())
                    .service(api::policy::policy_routes())
                    .service(api::agent::agent_routes())
                    .service(api::mirror::mirror_routes())
                    .service(api::agent_learning::agent_learning_routes())
                    .service(api::decision_fabric::decision_fabric_routes())
                    .service(api::swarm::swarm_routes())
                    .configure(|cfg| {
                        if !is_production {
                            cfg.service(
                                web::scope("/v1/autonomous")
                                    .app_data(web::Data::new(full_stack_orchestrator.clone()))
                                    .configure(api::autonomous::configure_autonomous_routes),
                            );
                        }
                    })
                    .service(
                        web::scope("/api/v1/training")
                            .app_data(web::Data::new(interactive_training_bot.clone()))
                            .app_data(web::Data::new(training_orchestrator.clone()))
                            .configure(api::interactive_training::configure_training_routes)
                            .configure(api::training::configure_training_routes),
                    )
                    .service(api::heartbeat::heartbeat_routes())
                    .service(api::context::context_routes())
                    .service(api::data_products::data_products_routes())
                    .service(api::ai::ai_routes())
                    .service(api::ai_orchestrator::configure_ai_orchestrator_routes())
                    .service(api::crypto::crypto_routes())
                    .service(api::rules::rule_routes())
                    .service(api::landing::landing_routes())
                    .service(landing_assets::landing_assets_routes())
                    .service(landing_composition::landing_composition_routes())
                    .service(landing_copy::landing_copy_routes())
                    .configure(api::landing_optimization::configure_landing_optimization_routes)
                    .service(api::evolution::evolution_routes())
                    // Dashboard routes (multi-vertical metrics)
                    .service(
                        web::scope("/dashboard")
                            .app_data(dashboard_handler.clone())
                            .configure(|cfg| {
                                api::dashboard::configure_dashboard_routes(
                                    cfg,
                                    dashboard_handler.clone(),
                                )
                            }),
                    )
                    .service(api::onboarding::onboarding_routes())
                    .service(api::orchestrator::orchestrator_routes())
                    // Recovered API surfaces (2026-11-11)
                    .service(api::collaboration::collaboration_routes())
                    .service(api::dialogue::dialogue_routes())
                    .service(api::public_agent::public_agent_routes())
                    .service(api::visualization::visualization_routes())
                    .service(api::multi_product::multi_product_routes())
                    .service(api::imperial_intelligence::imperial_intelligence_routes())
                    .service(api::legal_compliance::legal_compliance_routes())
                    .service(api::content_generation::content_generation_routes())
                    .service(api::technology_fusion::technology_fusion_routes())
                    .service(api::ecosystem_fusion::ecosystem_fusion_routes())
                    .service(api::analysis::analysis_routes())
                    .service(
                        web::scope("/ui-optimization")
                            .app_data(ui_optimization_handler.clone())
                            .configure(|cfg| {
                                ui_optimization::configure_ui_optimization_routes(
                                    cfg,
                                    ui_optimization_handler.clone(),
                                )
                            }),
                    )
                    // Adaptive UI Component Library (AUG-MF) routes (2026-10-20)
                    .configure(api::ui_generation::config)
                    // DEPRECATED: Layer 2 Token Engine routes - use blockchain::layer1_token_engine instead
                    // .service(
                    //     web::scope("/v1/layer2")
                    //         .configure(api::layer2_token::configure_layer2_routes),
                    // )
                    // WebAuthn and Verifiable Credentials routes
                    .service(
                        web::scope("/webauthn")
                            .app_data(webauthn_engine.clone())
                            .configure(webauthn::configure_webauthn_routes),
                    )
                    .service(
                        web::scope("/vc")
                            .app_data(vc_engine.clone())
                            .configure(verifiable_credentials::configure_vc_routes),
                    )
                    // Sovereign Identity routes (2026-12-04): DIDs, personas,
                    // selective disclosure, ZK-SSO auth-requests, recovery, attestations
                    .service(
                        web::scope("/identity")
                            .app_data(identity_data.clone())
                            .app_data(attestation_engine.clone())
                            .configure(api::identity::configure_identity_routes),
                    )
                    // Semantic Review routes (2026-10-02) — IDE internal only
                    .service(
                        web::scope("/v1/review")
                            .configure(api::review_api::configure_review_routes),
                    )
                    // Biomimesis Simulator routes (2026-09-27)
                    .service(
                        web::scope("/v1/biomimesis")
                            .app_data(web::Data::new(biomimesis_state.clone()))
                            .configure(api::biomimesis::configure_biomimesis_routes),
                    )
                    // Sustainable Architecture routes (Geology & Graphene)
                    .service(
                        web::scope("/v1/sustainable-architecture")
                            .configure(api::sustainable_materials::configure_sustainability_routes),
                    )
                    // Media Generation routes - VideoCreator (2026-09-29)
                    // RE-ENABLED: media_generation module compiles into lib (restored 2026-11-11)
                    .service(web::scope("/v1/media").configure(api::media::configure))
                    // Neural Media Studio routes & Sovereign Engine (2026-10-18)
                    // NOTE: mounted once at App level (line ~2133) — its
                    // configure() registers absolute /api/v1/media + /api/media
                    // scopes, so a second mount here produced dead /api/api/* paths.
                    // Speech-to-Text routes - Whisper local (2026-09-30)
                    .service(
                        web::scope("/v1/speech")
                            .configure(api::speech::configure_speech_routes)
                            .configure(api::voice_pipeline::configure_voice_pipeline_routes),
                    )
                    // File & Image Analysis routes (2026-09-30)
                    .service(
                        web::scope("/v1/analyze")
                            .configure(api::analysis::configure_analysis_routes),
                    )
                    // Screen capture streaming routes (2026-09-30)
                    .service(
                        web::scope("/v1/screen").configure(api::screen::configure_screen_routes),
                    )
                    // GIF Generator routes (2026-10-29)
                    .service(
                        web::scope("/v1/gif").configure(api::gif::configure_gif_routes),
                    )
                    // ByBotBot Autonomous Agent routes (2026-09-30)
                    .service(
                        web::scope("/v1/bybotbot")
                            .app_data(web::Data::new(bybotbot_runtime.clone()))
                            .configure(api::bybotbot::configure_bybotbot_routes),
                    )
                    // Subagent Orchestrator routes (NEW: 2026-09-30)
                    .service(
                        web::scope("/v1/subagents")
                            .app_data(web::Data::new(subagent_orchestrator.clone()))
                            .configure(api::subagents::configure_subagents_routes),
                    )
                    // ========== NUCLEAR IAEA INTEGRATION ROUTES (2026-09-28) ==========
                    // Nuclear Base API endpoints
                    .service(
                        web::scope("/v1/nuclear")
                            .app_data(iaea_client.clone())
                            .configure(api::nuclear_base::configure_nuclear_base_routes),
                    )
                    // Nuclear Enhanced Climate Tracker (NECT)
                    .service(
                        web::scope("/v1/nuclear/climate")
                            .configure(api::nuclear_climate::configure_nuclear_climate_routes),
                    )
                    // Nuclear Water Intelligence (NWI)
                    .service(
                        web::scope("/v1/nuclear/water")
                            .configure(api::nuclear_water::configure_nuclear_water_routes),
                    )
                    // Nuclear Material Science (NMS)
                    .service(
                        web::scope("/v1/nuclear/materials")
                            .configure(api::nuclear_materials::configure_nuclear_materials_routes),
                    )
                    // Nuclear Security Integration (NSI)
                    .service(
                        web::scope("/v1/nuclear/security")
                            .configure(api::nuclear_security::configure_nuclear_security_routes),
                    )
                    // IAEA Knowledge Scraper (IKS)
                    .service(
                        web::scope("/v1/nuclear/knowledge")
                            .configure(api::iaea_knowledge::configure_iaea_knowledge_routes),
                    )
                    // Nuclear Orchestrator (NO)
                    .service(web::scope("/v1/nuclear/orchestration").configure(
                        api::nuclear_orchestration::configure_nuclear_orchestration_routes,
                    ))
                    // ESG Reporting & DRP Orchestration (2026-10-01)
                    // NOTE: scope("/v1") is greedy — actix commits to the first
                    // scope whose prefix matches, so this merged scope MUST stay
                    // after every specific /v1/* scope above. It hosts the
                    // Strategic Risk Orchestrator (moved here 2026-11-11: its old
                    // position shadowed ALL later /api/v1/* routes) plus the
                    // ESG/DRP routes that previously lived in a second greedy
                    // scope("/v1") which was itself unreachable.
                    // Sentient Architect API - grafo de arquitectura real del repo (2026-11-13)
                    // Debe ir ANTES del scope genérico "/v1" (Actix: primer prefijo gana).
                    .configure(move |cfg| {
                        api::architect::configure_architect_routes(cfg, architect_state)
                    })
                    // ByeBut Notebook API - research assistant local-first (2026-11-13)
                    // Mismo requisito: antes del scope genérico "/v1".
                    .configure(move |cfg| {
                        api::notebook::configure_notebook_routes(cfg, notebook_state)
                    })
                    // Headless app generation API - scaffold real + proxy a
                    // GeneratorEngine (Express) si HEADLESS_EXPRESS_* configurado (2026-11-13)
                    .configure(api::headless::configure_headless_routes)
                    // ─── Devtools (2026-11-XX wiring audit) ─────────────────
                    // DANGEROUS modules: web_browser, file_system (read/write/
                    // delete), git_operations (clone/commit/push), command_executor
                    // (arbitrary commands), debugger, iterative_refinement.
                    // Mounted ONLY when ENABLE_DEVTOOLS=true|1 — each under its
                    // own /api/v1/devtools/* scope so /status etc. don't collide.
                    // NOTE: must stay BEFORE the greedy scope("/v1") below.
                    // The global SIDECAR_API_KEY guard (x-sidecar-key header)
                    // still applies to these routes when configured.
                    .configure(|cfg| {
                        if std::env::var("ENABLE_DEVTOOLS")
                            .map(|v| v == "true" || v == "1")
                            .unwrap_or(false)
                        {
                            cfg.service(
                                web::scope("/v1/devtools/browser")
                                    .configure(byebut_sidecar::modules::web_browser::config),
                            )
                            .service(
                                web::scope("/v1/devtools/fs")
                                    .configure(byebut_sidecar::modules::file_system::config),
                            )
                            .service(
                                web::scope("/v1/devtools/git")
                                    .configure(byebut_sidecar::modules::git_operations::config),
                            )
                            // SECURITY: arbitrary command execution — devtools gate only
                            .service(
                                web::scope("/v1/devtools/exec")
                                    .configure(byebut_sidecar::modules::command_executor::config),
                            )
                            .service(
                                web::scope("/v1/devtools/debug")
                                    .configure(byebut_sidecar::modules::debugger::config),
                            )
                            .service(
                                web::scope("/v1/devtools/refine")
                                    .configure(
                                        byebut_sidecar::modules::iterative_refinement::config,
                                    ),
                            );
                        }
                    })
                    // A/B Testing Engine API (2026-11-18 WIRE_IT).
                    // NOTE: mounted BEFORE the greedy scope("/v1") below —
                    // produces canonical /api/v1/ab-tests/* inside scope("/api").
                    .service(
                        web::scope("/v1/ab-tests")
                            .app_data(web::Data::new(ab_testing_engine.clone()))
                            .configure(api::ab_testing::configure),
                    )
                    // Studio Generators API (2026-11-18 WIRE_IT):
                    // cicd/docker/logging/git-hook — sin estado.
                    // Canonical /api/v1/studio/*.
                    // Integrity Audit API (2026-11-XX WIRE_IT): escaneo real del
                    // workspace — el módulo existía pero nunca se montó.
                    // Canonical /api/v1/integrity-audit (POST).
                    .route(
                        "/v1/integrity-audit",
                        web::post().to(api::integrity_audit::integrity_audit_handler),
                    )
                    .service(web::scope("/v1/studio").configure(api::studio_generators::configure))
                    // Tool Composition Engine API (2026-11-18 WIRE_IT):
                    // tools con executors reales — /api/v1/autonomous-tools/*
                    .service(
                        web::scope("/v1/autonomous-tools")
                            .app_data(tool_composition_state.clone())
                            .configure(api::tool_composition::configure),
                    )
                    // Wave-3 fix (2026-12-02): estos mounts estaban con scope
                    // "/api/v1/*" DENTRO de scope("/api") → producían rutas
                    // muertas /api/api/v1/* (verificado live: /api/v1/automation/*
                    // → 404 mientras /api/api/v1/automation/metrics → 200).
                    // El scope interno debe ser "/v1/*" y va ANTES del
                    // scope("/v1") greedy de abajo (misma convención que
                    // /api/v1/ab-tests más arriba).
                    // Automation Metrics API (2026-10-06) — consumido por
                    // server/routes/automation.ts → RustSidecarBridge :8080.
                    .service(
                        web::scope("/v1/automation")
                            .app_data(web::Data::new(continuous_learning.clone()))
                            .app_data(web::Data::new(self_healing_orchestrator.clone()))
                            .app_data(web::Data::new(console_alert_system.clone()))
                            .configure(api::automation::configure_automation_routes),
                    )
                    // Predictions en :8080 — un solo scope("/v1/predictions") con
                    // ambos configs (before el /v1 greedy). with_db va primero:
                    // su /feedback (PredictionFeedbackRequest + db_pool) es el
                    // handler canónico de prediction feedback; el /feedback del
                    // generator queda shadowed en la ruta compartida pero sus
                    // paths únicos (/code_analysis/analyze, /tech-radar/*, etc.)
                    // siguen registrados.
                    .service(web::scope("/v1/predictions")
                        .app_data(web::Data::new(subagent_orchestrator.clone()))
                        .app_data(web::Data::new(tech_radar_worker.clone()))
                        .configure(|cfg| {
                            api::predictions::configure_predictions_with_db(
                                cfg,
                                Arc::new(db_pool.clone()),
                            )
                        })
                        .configure(api::generator_predictions::configure_predictions_routes))
                    .service(web::scope("/v1")
                        .app_data(strategic_risk_state.clone())
                        .configure(configure_strategic_risk_routes)
                        .configure(api::esg_drp::configure_esg_drp_routes)
                        // Proof of Reserves API - Merkle Tree para auditoría de
                        // custodia $BYE (2026-10-20). Antes era
                        // scope("/api/v1") dentro de scope("/api") → /api/api/v1/*
                        // muerto; acá queda /api/v1/proof-of-reserves/*.
                        .service(
                            api::proof_of_reserves::proof_of_reserves_routes().app_data(
                                web::Data::new(
                                    api::proof_of_reserves::ProofOfReservesApiState::default(),
                                ),
                            ),
                        ))
                    // NOTE: esg_drp::configure_esg_drp_routes registers relative
                    // /esg + /drp scopes. The scope("/v1") mount above already
                    // produces the canonical /api/v1/{esg,drp}/* consumed by the
                    // frontend (server/config/sidecar.ts, landing drp-client).
                    // A second mount under scope("/api/v1") here generated dead
                    // /api/api/v1/* paths — removed (2026-11-XX wiring audit).
                    // Devtools modules (web_browser, file_system, git_operations,
                    // command_executor, debugger, iterative_refinement) are mounted
                    // above under gated /api/v1/devtools/* scopes (ENABLE_DEVTOOLS).
                    .configure(byebut_sidecar::modules::code_generator::config)
                    // Biological Self-Healing System API (2026-10-13)
                    // NOTE: `configure` adds scope("/biological") internally —
                    // final paths are /api/biological/* (see api/biological_healing.rs).
                    .configure(api::biological_healing::configure)
                    .configure(api::security::configure_security_routes)
                    // Quantum Speculative Reality Engine (Multiverse & Wormhole Router) API
                    .service(
                        web::scope("")
                            .app_data(multiverse_state.clone())
                            .configure(api::multiverse::configure),
                    )
            );
        app
    })
    .bind(bind_address)?
    .run()
    .await?;

    // Iniciar graceful shutdown cuando el servidor termina
    graceful_shutdown(db_pool_shutdown, sqlite_pool, tick_scheduler_shutdown).await;

    Ok(())
}

#[allow(dead_code)]
fn is_production_mode(host: &str, node_env: &str, railway_marker_present: bool) -> bool {
    railway_marker_present
        || node_env.eq_ignore_ascii_case("production")
        || !matches!(host, "127.0.0.1" | "localhost" | "::1")
}

fn has_railway_environment(value: Option<&str>) -> bool {
    matches!(value, Some(value) if !value.trim().is_empty())
}

#[allow(dead_code)]
fn default_host(is_production: bool) -> &'static str {
    if is_production {
        "0.0.0.0"
    } else {
        "127.0.0.1"
    }
}

#[cfg(test)]
mod environment_tests {
    use super::{default_host, has_railway_environment, is_loopback_peer, is_production_mode};
    use std::net::SocketAddr;

    #[test]
    fn default_listener_matches_runtime_environment() {
        assert_eq!(default_host(false), "127.0.0.1");
        assert_eq!(default_host(true), "0.0.0.0");
    }

    #[test]
    fn localhost_guard_checks_peer_address_instead_of_host_header() {
        assert!(is_loopback_peer(Some(
            "127.0.0.1:8080".parse::<SocketAddr>().unwrap()
        )));
        assert!(is_loopback_peer(Some(
            "[::1]:8080".parse::<SocketAddr>().unwrap()
        )));
        assert!(!is_loopback_peer(Some(
            "192.0.2.1:8080".parse::<SocketAddr>().unwrap()
        )));
        assert!(!is_loopback_peer(None));
    }

    #[test]
    fn loopback_development_is_not_production() {
        assert!(!is_production_mode("127.0.0.1", "development", false));
    }

    #[test]
    fn network_bind_remains_production_in_development_mode() {
        assert!(is_production_mode("0.0.0.0", "development", false));
    }

    #[test]
    fn production_node_env_remains_production_on_loopback() {
        assert!(is_production_mode("127.0.0.1", "production", false));
    }

    #[test]
    fn railway_environment_is_production_even_with_loopback_host() {
        assert!(is_production_mode("127.0.0.1", "development", true));
    }

    #[test]
    fn empty_railway_environment_is_not_a_deployment_marker() {
        assert!(!has_railway_environment(None));
        assert!(!has_railway_environment(Some("")));
        assert!(!has_railway_environment(Some("  ")));
        assert!(has_railway_environment(Some("production")));
    }
}

/// Graceful shutdown handler - Maneja señales SIGTERM y SIGINT
/// Espera a que las conexiones activas terminen antes de cerrar
async fn graceful_shutdown(
    db_pool: PgPool,
    sqlite_pool: Arc<sqlx::SqlitePool>,
    tick_scheduler: Arc<TickScheduler>,
) {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{signal, SignalKind};

        let mut sigterm = match signal(SignalKind::terminate()) {
            Ok(s) => s,
            Err(e) => {
                error!("Failed to install SIGTERM handler: {}", e);
                return;
            }
        };
        let mut sigint = match signal(SignalKind::interrupt()) {
            Ok(s) => s,
            Err(e) => {
                error!("Failed to install SIGINT handler: {}", e);
                return;
            }
        };

        tokio::select! {
            _ = sigterm.recv() => {
                info!("Received SIGTERM, initiating graceful shutdown");
            }
            _ = sigint.recv() => {
                info!("Received SIGINT, initiating graceful shutdown");
            }
        }
    }

    #[cfg(windows)]
    {
        let ctrl_c = signal::ctrl_c();
        match ctrl_c.await {
            Ok(_) => info!("Received Ctrl+C, initiating graceful shutdown"),
            Err(e) => {
                error!("Failed to install Ctrl+C handler: {}", e);
                info!("Proceeding with shutdown anyway");
            }
        }
    }

    // Cleanup de recursos
    info!("Starting resource cleanup");

    // 0. Pedir shutdown a todos los loops de larga vida (background tasks
    //    tokio::spawn sin condición de salida propia). Debe ir primero:
    //    los tasks con sleep largo se despiertan vía Notify y terminan
    //    antes de que cerremos pools/conexiones.
    byebut_sidecar::background::request_shutdown();

    // 1. Detener Tick Scheduler
    info!("Stopping tick scheduler");
    tick_scheduler.stop().await;

    // 2. Cerrar conexiones de base de datos
    info!("Closing database connections");
    db_pool.close().await;
    sqlite_pool.close().await;

    // 3. TODO [2026-10-11][devin]: Detener background tasks (subagent_orchestrator, etc.)
    // TODO [2026-10-11][devin]: Cerrar conexiones WebSocket
    // TODO [2026-10-11][devin]: Guardar estado en caché

    info!("Graceful shutdown completed");
}
