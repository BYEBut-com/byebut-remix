//! ByeBut Sidecar - Main entry point
//!
//! This is the main binary that runs the Rust sidecar service.
//! It provides REST API and WebSocket endpoints for blind relay and core features.
//!
//! Performance optimization applied: Optimize maintainability
//! Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC

use actix_web::{web, App, HttpServer, middleware, HttpRequest, HttpResponse};
use actix_cors::Cors;
use byebut_sidecar::agent_interface::{AgentCommandProcessor, ChatInterface, CodeInspector, SecuritySentry};
use byebut_sidecar::init_logging;
use byebut_sidecar::modules::auth::AuthEngine;
use byebut_sidecar::modules::blind_relay;
use byebut_sidecar::modules::co2_tracker::Co2Tracker;
use byebut_sidecar::modules::wellness_engine::WellnessEngine;
use byebut_sidecar::modules::xp_calculator::XpCalculator;
use byebut_sidecar::modules::scientific_calculator::ScientificCalculator;
use byebut_sidecar::modules::policy_validator::PolicyValidator;
use byebut_sidecar::modules::layer2_token_engine::{Layer2TokenEngine, Layer2Config};
use byebut_sidecar::modules::system_bridge::SystemBridge;
use byebut_sidecar::swarm::database::CurfewDatabase;
#[allow(unused_imports)]
use byebut_sidecar::api::{self, landing::LandingHandler, dashboard::DashboardHandler, webauthn, verifiable_credentials, ui_optimization};
use byebut_sidecar::modules::orchestrator::UserFlowOrchestrator;
use byebut_sidecar::modules::multi_product_pricing_engine::MultiProductPricingEngine;
use byebut_sidecar::modules::tenant_router::TenantRouter;
use byebut_sidecar::modules::imperial_intelligence_engine::ImperialIntelligenceEngine;
use byebut_sidecar::modules::market_research_engine::MarketResearchEngine;
use byebut_sidecar::modules::prediction_engine::PredictionEngine;
use byebut_sidecar::modules::legal_compliance_engine::LegalComplianceEngine;
use byebut_sidecar::modules::content_generation_engine::ContentGenerationEngine;
use byebut_sidecar::modules::technology_fusion_engine::TechnologyFusionEngine;
use byebut_sidecar::autonomous::AutonomousAgent;
use byebut_sidecar::autonomous::FrontendExecutor;
use byebut_sidecar::extraordinary::IntelligenceCore;
use std::sync::Arc;
use byebut_sidecar::data_aggregation::LicenseManager;

// Constants
#[allow(dead_code)]
const DEFAULT_HOST: &str = "127.0.0.1";
#[allow(dead_code)]
const DEFAULT_PORT: u16 = 8080;
#[allow(dead_code)]
const DEFAULT_WORKERS: usize = 4;
use byebut_sidecar::llm_integration::{AdvancedLLMClient, LLMConfig, LLMProvider as LLMProviderLegacy};
use byebut_sidecar::modules::biological::BiologicalImmuneSystem;
use byebut_sidecar::nervio_bridge::NervioBridge;
use byebut_sidecar::nervio_swarm_interceptor::NervioSwarmInterceptor;
use byebut_sidecar::code_evolution::CodeEvolutionEngine;
use sqlx::postgres::PgPoolOptions;
use std::env;
use std::sync::Mutex;

// Middleware para restringir endpoint a localhost solamente
fn localhost_only(req: HttpRequest) -> bool {
    let conn_info = req.connection_info();
    let host = conn_info.host();
    host.starts_with("127.0.0.1") || host.starts_with("localhost") || host.starts_with("[::1]")
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize logging
    init_logging();
    
    // Load environment variables
    dotenv::dotenv().ok();

    // Initialize Nervio Bridge (sistema nervioso para multi-agent work)
    let nervio_bridge = Arc::new(NervioBridge::new());
    if let Err(e) = nervio_bridge.init().await {
        tracing::warn!("[NervioBridge] No se pudo inicializar Nervio: {}", e);
        // No es fatal - el sidecar puede funcionar sin Nervio
    }

    // Railway: Use 0.0.0.0 to accept external connections
    // Local development: Use 127.0.0.1 for security
    let host = env::var("HOST")
        .unwrap_or_else(|_| {
            if env::var("RAILWAY_ENVIRONMENT").is_ok() || env::var("NODE_ENV").unwrap_or_default() == "production" {
                "0.0.0.0".to_string() // Railway/cloud deployment
            } else {
                "127.0.0.1".to_string() // Local development
            }
        });
    let port = env::var("PORT").unwrap_or_else(|_| "8080".to_string());
    let bind_address = format!("{}:{}", host, port);
    
    // ─── Database (PostgreSQL) ─────────────────────────────────────────
    let mut database_url = env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgres://postgres:postgres@localhost:5432/byebut".to_string());
    
    // sqlx only accepts disable, allow, prefer, require, verify-ca, verify-full
    if database_url.contains("sslmode=no-verify") {
        database_url = database_url.replace("sslmode=no-verify", "sslmode=require");
    }

    let db_pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&database_url)
        .await
        .expect("Failed to connect to PostgreSQL. Check DATABASE_URL.");
    
    tracing::info!("Connected to PostgreSQL database");
    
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
    
    // Initialize LLM client for chat interface
    let llm_client = if let Ok(api_key) = env::var("GROQ_API_KEY") {
        if !api_key.is_empty() && api_key != "gsk-your-groq-api-key-here" {
            let config = LLMConfig {
                provider: LLMProviderLegacy::Groq,
                api_key,
                model: "openai/gpt-oss-120b".to_string(), // Available Groq model (GPT OSS 120B)
                base_url: None,
                max_retries: 3,
                timeout_seconds: 30,
                rate_limit_rpm: 60,
            };
            tracing::info!("LLM client initialized with Groq (openai/gpt-oss-120b)");
            Some(Arc::new(AdvancedLLMClient::new(config)))
        } else {
            tracing::warn!("GROQ_API_KEY is set but empty or placeholder. Chat will use fallback responses.");
            None
        }
    } else if let Ok(api_key) = env::var("OPENAI_API_KEY") {
        if !api_key.is_empty() && api_key != "sk-your-openai-api-key-here" {
            let config = LLMConfig {
                provider: LLMProviderLegacy::OpenAI,
                api_key,
                model: "gpt-4o-mini".to_string(),
                base_url: None,
                max_retries: 3,
                timeout_seconds: 30,
                rate_limit_rpm: 60,
            };
            tracing::info!("LLM client initialized with OpenAI (gpt-4o-mini)");
            Some(Arc::new(AdvancedLLMClient::new(config)))
        } else {
            tracing::warn!("OPENAI_API_KEY is set but empty or placeholder. Chat will use fallback responses.");
            None
        }
    } else {
        tracing::warn!("Neither GROQ_API_KEY nor OPENAI_API_KEY set. Chat will use fallback responses.");
        None
    };
    
    let mut chat_interface = ChatInterface::new().with_system_bridge(system_bridge.clone());
    if let Some(llm) = llm_client.clone() {
        chat_interface = chat_interface.with_llm_client(llm.clone());
        
        // TODO: Initialize LLM client for autonomous development agent modules when they are stable
        byebut_sidecar::modules::code_generator::set_llm_client(llm.clone());
        // byebut_sidecar::modules::debugger::set_llm_client(llm.clone());
        // byebut_sidecar::modules::iterative_refinement::set_llm_client(llm.clone());
        
        // tracing::info!("LLM client initialized for autonomous development agent modules");
    }
    let chat_interface = Arc::new(tokio::sync::Mutex::new(chat_interface));
    
    let code_inspector = Arc::new(tokio::sync::Mutex::new(CodeInspector::new()));
    let security_sentry = Arc::new(SecuritySentry::new());
    
    // Initialize core business logic engines
    let wellness_engine = Arc::new(WellnessEngine::new()); // Consolidated curfew + habits
    let xp_calculator = Arc::new(XpCalculator::new());
    let scientific_calculator = Arc::new(ScientificCalculator::new()); // Autonomous Agent tool
    let policy_validator = Arc::new(PolicyValidator::new());
    let co2_tracker = Arc::new(Co2Tracker::new());

    // Initialize Layer 2 Token Engine for $BYE token with custom blockchain
    let layer2_master_seed = env::var("LAYER2_MASTER_SEED")
        .unwrap_or_else(|_| "byebut-layer2-master-seed-32-bytes-long".to_string())
        .as_bytes()
        .to_vec();
    let layer2_config = Layer2Config::default();
    let layer2_engine = Arc::new(Layer2TokenEngine::new(layer2_config, layer2_master_seed));
    tracing::info!("Layer 2 Token Engine initialized for $BYE token with Merkle tree state");

    // TODO: Initialize Scrapping Engine when autonomous development modules are stable
    // let scrapping_config = byebut_sidecar::modules::scrapping_engine::ScrappingConfig::default();
    // let scrapping_engine = Arc::new(ScrappingEngine::new(
    //     scrapping_config,
    //     Arc::new(sqlx::SqlitePool::connect_with(
    //         sqlx::sqlite::SqliteConnectOptions::new()
    //             .filename(":memory:")
    //             .create_if_missing(true)
    //     ).await.expect("Failed to create SQLite pool for scrapping"))
    // ));
    // tracing::info!("Scrapping Engine initialized for auto-training");

    // TODO: Initialize Training Engine when autonomous development modules are stable
    // let training_config = TrainingConfig {
    //     enabled: env::var("TRAINING_ENABLED").unwrap_or_else(|_| "false".to_string()) == "true",
    //     llm_provider: if env::var("GROQ_API_KEY").is_ok() {
    //         LLMProvider::Groq
    //     } else if env::var("OPENAI_API_KEY").is_ok() {
    //         LLMProvider::OpenAI
    //     } else {
    //         LLMProvider::Groq // Default
    //     },
    //     llm_api_key: env::var("GROQ_API_KEY")
    //         .or_else(|_| env::var("OPENAI_API_KEY"))
    //         .unwrap_or_else(|_| "".to_string()),
    //     llm_model: if env::var("GROQ_API_KEY").is_ok() {
    //         "openai/gpt-oss-120b".to_string()
    //     } else {
    //         "gpt-4o-mini".to_string()
    //     },
    //     training_interval_hours: 24,
    //     min_confidence_threshold: 0.7,
    //     max_patterns_per_training: 100,
    //     auto_deploy: false, // Start with manual deployment
    // };
    // let training_engine = Arc::new(TrainingEngine::new(training_config));
    // tracing::info!("Training Engine initialized with LLM integration");

    // TODO: Initialize Lexicon Updater when autonomous development modules are stable
    // let lexicon_updater_config = LexiconUpdaterConfig {
    //     auto_update_enabled: env::var("AUTO_UPDATE_LEXICONS").unwrap_or_else(|_| "false".to_string()) == "true",
    //     update_interval_hours: 24,
    //     validation_threshold: 0.7,
    //     ab_testing_enabled: false,
    //     ab_test_duration_hours: 168,
    //     rollback_on_failure: true,
    //     backup_lexicons: true,
    // };
    // let lexicon_updater = Arc::new(LexiconUpdater::new(
    //     lexicon_updater_config,
    //     scrapping_engine.clone(),
    //     training_engine.clone(),
    // ));
    // tracing::info!("Lexicon Updater initialized for automatic lexicon updates");

    // Initialize Feedback System for user feedback loop
    // TODO: Initialize feedback system when autonomous development modules are stable
    // let feedback_config = FeedbackConfig {
    //     feedback_enabled: true,
    //     auto_validate_threshold: 10,
    //     auto_remove_threshold: 5,
    //     feedback_retention_days: 30,
    //     user_weight: 0.7,
    // };
    // let feedback_system = Arc::new(FeedbackSystem::new(feedback_config, lexicon_updater.clone()));
    // tracing::info!("Feedback System initialized for continuous improvement");

    // TODO: Start background task for auto-training when autonomous development modules are stable
    // if training_engine.config.enabled {
    //     let lexicon_updater_clone = lexicon_updater.clone();
    //     tokio::spawn(async move {
    //         loop {
    //             tokio::time::sleep(tokio::time::Duration::from_secs(3600)).await; // Check every hour
    //             if lexicon_updater_clone.config.auto_update_enabled {
    //                 match lexicon_updater_clone.start_auto_update_cycle().await {
    //                     Ok(result) => {
    //                         tracing::info!("Auto-update cycle completed: v{} -> v{}, patterns added: {}",
    //                             result.previous_version, result.new_version, result.patterns_added);
    //                     }
    //                     Err(e) => {
    //                         tracing::warn!("Auto-update cycle failed: {}", e);
    //                     }
    //                 }
    //             }
    //         }
    //     });
    //     tracing::info!("Auto-training background task started");
    // }

    // TODO: Initialize Documentation Automation System when autonomous development modules are stable
    // let project_root = env::var("CARGO_MANIFEST_DIR")
    //     .unwrap_or_else(|_| ".".to_string());
    // let docs_path = format!("{}/docs", project_root);
    // 
    // let documentation_generator = Arc::new(DocumentationGenerator::new(
    //     project_root.clone(),
    //     docs_path.clone(),
    // ));
    // let state_tracker = Arc::new(StateTracker::new(project_root.clone()));
    // let file_organizer = Arc::new(FileOrganizer::new(project_root.clone()));
    // 
    // tracing::info!("Documentation Automation System initialized");

    // TODO: Start background task for automatic documentation updates (daily) when autonomous development modules are stable
    // let doc_generator_clone = documentation_generator.clone();
    // let state_tracker_clone = state_tracker.clone();
    // tokio::spawn(async move {
    //     loop {
    //         tokio::time::sleep(tokio::time::Duration::from_secs(86400)).await; // Every 24 hours
    //         
    //         tracing::info!("Starting automatic documentation update cycle");
    //         
    //         // Scan modules for state
    //         match state_tracker_clone.scan_modules() {
    //             Ok(states) => {
    //                 tracing::info!("State tracker scan completed: {} modules scanned", states.len());
    //             }
    //             Err(e) => {
    //                 tracing::warn!("State tracker scan failed: {}", e);
    //             }
    //         }
    //         
    //         // Update documentation for all modules
    //         match doc_generator_clone.update_all_docs() {
    //             Ok(_) => {
    //                 tracing::info!("Documentation update cycle completed successfully");
    //             }
    //             Err(e) => {
    //                 tracing::warn!("Documentation update cycle failed: {}", e);
    //             }
    //         }
    //     }
    // });
    // tracing::info!("Automatic documentation update background task started (daily)");

    
    // Initialize CurfewDatabase for real curfew rules
    let curfew_database = Arc::new(
        CurfewDatabase::new(&database_url, 60) // 60 seconds cache TTL
            .await
            .expect("Failed to initialize CurfewDatabase")
    );
    
    // Initialize autonomous Swarm Orchestrator
    let swarm_orchestrator = Arc::new(byebut_sidecar::swarm::SwarmOrchestrator::new());

    // Initialize Nervio-Swarm Interceptor (meta-coordinador, fire-and-forget)
    let nervio_swarm = Arc::new(NervioSwarmInterceptor::new(
        nervio_bridge.clone(),
        swarm_orchestrator.clone(),
    ));

    // Initialize License Manager for data products
    let license_manager = Arc::new(LicenseManager::new());
    
    // Initialize Landing Handler for public metrics with database access
    let landing_handler = Arc::new(LandingHandler::new(Arc::new(db_pool.clone())));

    // Initialize Dashboard Handler for dashboard metrics with database access
    let dashboard_handler = Arc::new(DashboardHandler::new(Arc::new(db_pool.clone())));

    let orchestrator = Arc::new(UserFlowOrchestrator::new());
    // TODO: Initialize Broadcaster when autonomous development modules are stable
    // let broadcaster = Arc::new(Broadcaster::new());
    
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

    // Shared operational agent that receives predictor output and builds the execution plan
    let autonomous_agent = Arc::new(Mutex::new(AutonomousAgent::new("ByeBut-Predictive-Executor")));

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
        frontend_executor.clone()
    ));
    
    // TODO: Initialize Learning Engine when autonomous development modules are stable
    // let learning_engine = Arc::new(LearningEngine::new());

    // Initialize Biological Immune System for auto-repair and adaptive defense
    let immune_system = Arc::new(BiologicalImmuneSystem::new());
    
    // Start immune system background tasks
    let immune_system_clone = immune_system.clone();
    tokio::spawn(async move {
        tracing::info!("[Biological] Starting immune system background tasks...");
        
        // Hourly vulnerability scan
        loop {
            tokio::time::sleep(tokio::time::Duration::from_secs(3600)).await;
            if let Err(e) = immune_system_clone.scan_vulnerabilities().await {
                tracing::error!("[Biological] Vulnerability scan failed: {}", e);
            }
            if let Err(e) = immune_system_clone.heal_detected_issues().await {
                tracing::error!("[Biological] Auto-repair failed: {}", e);
            }
        }
    });

    // Initialize state for the 5 Rust Sidecar Superpowers
    let local_ai_state = web::Data::new(api::ai::LocalAiState::default());
    let crypto_relay_state = web::Data::new(api::crypto::CryptoRelayState::default());
    let rule_engine_state = web::Data::new(api::rules::RuleEngineState::default());
    let security_state = web::Data::new(api::security::SecurityState::new());
    
    // Initialize state for WebAuthn and Verifiable Credentials
    let webauthn_engine = web::Data::new(byebut_sidecar::modules::webauthn_engine::WebAuthnEngine::default());
    let vc_engine = web::Data::new(byebut_sidecar::modules::verifiable_credentials::VerifiableCredentialsEngine::default());

    let experimental_enabled = env::var("ENABLE_EXPERIMENTAL_SYSTEMS")
        .map(|value| value == "true" || value == "1")
        .unwrap_or(false);

    swarm_orchestrator.register_agent(byebut_sidecar::swarm::agents::CurfewAgent::new(curfew_database.clone())).await;
    swarm_orchestrator.register_agent(byebut_sidecar::swarm::agents::Co2Agent::new()).await;
    swarm_orchestrator.register_agent(byebut_sidecar::swarm::agents::SecurityAgent::new()).await;
    swarm_orchestrator.register_agent(byebut_sidecar::swarm::agents::RelayAgent::new()).await;
    
    if experimental_enabled {
        let database_url = std::env::var("DATABASE_URL")
            .unwrap_or_else(|_| "postgres://postgres:postgres@localhost:5432/byebut".to_string());

        if let Ok(usage_repo) = byebut_sidecar::swarm::UsageDataRepository::new(&database_url, 60).await {
            let repo = Arc::new(usage_repo);
            swarm_orchestrator.register_agent(byebut_sidecar::swarm::agents::SentimentAgent::new(repo.clone())).await;
            swarm_orchestrator.register_agent(byebut_sidecar::swarm::agents::LearningAgent::new()).await;
            swarm_orchestrator.register_agent(byebut_sidecar::swarm::agents::WebFilterAgent::with_usage_repo(Some(repo))).await;
        } else {
            eprintln!("Warning: experimental swarm agents enabled but UsageDataRepository could not be initialized.");
        }
    }

    // Emit boot event to Nervio
    if let Err(e) = nervio_bridge.emit_boot_event().await {
        tracing::warn!("[NervioBridge] No se pudo emitir evento de boot: {}", e);
    }

    // Connect Blind Relay to Swarm Orchestrator for zero-knowledge telemetry.
    relay_state.lock().unwrap().set_swarm_orchestrator(swarm_orchestrator.clone());
    
    tracing::info!("Starting ByeBut Sidecar v{}", byebut_sidecar::VERSION);
    tracing::info!("Binding to {}", bind_address);
    tracing::info!("Blind relay initialized (LocalFirst architecture)");
    tracing::info!(
        "Autonomous Swarm Orchestrator initialized (core agents: Curfew, CO2, Security, Relay; experimental={})",
        experimental_enabled
    );

    let swarm_data = web::Data::new(swarm_orchestrator.clone());
    let code_evolution = Arc::new(CodeEvolutionEngine::new());

    HttpServer::new(move || {
        let cors = Cors::permissive();
        
        App::new()
            .wrap(cors)
            .wrap(middleware::Logger::default())
            .wrap(middleware::Compress::default())
            .app_data(web::Data::new(relay_state.clone()))
            .app_data(web::Data::new(agent_processor.clone()))
            .app_data(web::Data::new(chat_interface.clone()))
            .app_data(web::Data::new(code_inspector.clone()))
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
            .app_data(web::Data::new(layer2_engine.clone()))
            .app_data(web::Data::new(license_manager.clone()))
            .app_data(web::Data::new(landing_handler.clone()))
            .app_data(web::Data::new(dashboard_handler.clone()))
            .app_data(web::Data::new(orchestrator.clone()))
            // TODO: Add broadcaster when autonomous development modules are stable
            // .app_data(web::Data::new(broadcaster.clone()))
            .app_data(web::Data::new(pricing_engine.clone()))
            .app_data(web::Data::new(tenant_router.clone()))
            .app_data(web::Data::new(immune_system.clone()))
            .app_data(web::Data::new(imperial_intelligence.clone()))
            .app_data(web::Data::new(market_research.clone()))
            .app_data(web::Data::new(prediction_engine.clone()))
            .app_data(web::Data::new(autonomous_agent.clone()))
            .app_data(web::Data::new(legal_compliance.clone()))
            .app_data(web::Data::new(content_generation.clone()))
            .app_data(web::Data::new(technology_fusion.clone()))
            .app_data(web::Data::new(intelligence_core.clone()))
            .app_data(web::Data::new(frontend_executor.clone()))
            // TODO: Add learning_engine when autonomous development modules are stable
            // .app_data(web::Data::new(learning_engine.clone()))
            .app_data(local_ai_state.clone())
            .app_data(crypto_relay_state.clone())
            .app_data(rule_engine_state.clone())
            .app_data(security_state.clone())
            .app_data(web::Data::new(nervio_bridge.clone()))
            .app_data(web::Data::new(code_evolution.clone()))

            .route("/health", web::get().to(api::health::health_check))
            .route("/__nervio/handoff", web::get().to(|req: HttpRequest, bridge: web::Data<Arc<NervioBridge>>| async move {
                if !localhost_only(req) {
                    return HttpResponse::Forbidden().json("Access denied: localhost only");
                }
                let handoff = bridge.get_handoff().await;
                HttpResponse::Ok().json(handoff)
            }))
            .service(
                web::scope("/api")
                    .service(api::health::health_routes())
                    .route("/relay/create-session", web::post().to(blind_relay::create_session))
                    .route("/relay/session/{id}/stats", web::get().to(blind_relay::get_session_stats))
                    .service(api::auth::auth_routes())
                    .service(api::curfew::curfew_routes())
                    .service(api::co2::co2_routes())
                    .service(api::habits::habit_routes())
                    .service(api::xp::xp_routes())
                    .service(api::scientific_calculator::scientific_calculator_routes())
                    .service(api::policy::policy_routes())
                    .service(api::agent::agent_routes())
                    .service(api::agent_learning::agent_learning_routes())
                    .service(api::decision_fabric::decision_fabric_routes())
                    .service(api::swarm::swarm_routes())
                    .service(api::heartbeat::heartbeat_routes())
                    .service(api::context::context_routes())
                    .service(api::data_products::data_products_routes())
                    .service(api::ai::ai_routes())
                    .service(api::crypto::crypto_routes())
                    .service(api::rules::rule_routes())
                    .service(api::landing::landing_routes())
                    .service(api::evolution::evolution_routes())
                    .service(api::onboarding::onboarding_routes())
                    .service(api::orchestrator::orchestrator_routes())
                    .service(api::multi_product::multi_product_routes())
                    .service(api::imperial_intelligence::imperial_intelligence_routes())
                    .service(api::legal_compliance::legal_compliance_routes())
                    .service(api::content_generation::content_generation_routes())
                    .service(api::technology_fusion::technology_fusion_routes())
                    .service(web::scope("/ui-optimization").app_data(ui_optimization_handler.clone()).configure(|cfg| {
                        ui_optimization::configure_ui_optimization_routes(cfg, ui_optimization_handler.clone())
                    }))
                    // Layer 2 Token Engine routes
                    .service(web::scope("/v1/layer2").configure(api::layer2_token::configure_layer2_routes))
                    // WebAuthn and Verifiable Credentials routes
                    .service(web::scope("/webauthn").app_data(webauthn_engine.clone()).configure(webauthn::configure_webauthn_routes))
                    .service(web::scope("/vc").app_data(vc_engine.clone()).configure(verifiable_credentials::configure_vc_routes))
                    // TODO: Configure autonomous development agent modules when they are stable
                    // .configure(byebut_sidecar::modules::web_browser::config)
                    // .configure(byebut_sidecar::modules::file_system::config)
                    // .configure(byebut_sidecar::modules::git_operations::config)
                    // .configure(byebut_sidecar::modules::command_executor::config)
                    .configure(byebut_sidecar::modules::code_generator::config)
                    // .configure(byebut_sidecar::modules::debugger::config)
                    // .configure(byebut_sidecar::modules::iterative_refinement::config)
                    .configure(api::security::configure_security_routes)
            )
            .route("/ws/relay", web::get().to(blind_relay::ws_connect))
    })
    .bind("127.0.0.1:8080")?
    .run()
    .await
}
