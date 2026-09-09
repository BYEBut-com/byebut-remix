//! ByeBut Sidecar - Main entry point
//! 
//! This is the main binary that runs the Rust sidecar service.
//! It provides REST API and WebSocket endpoints for blind relay and core features.

use actix_web::{web, App, HttpServer, middleware};
use actix_cors::Cors;
use byebut_sidecar::agent_interface::{AgentCommandProcessor, ChatInterface, CodeInspector, SecuritySentry};
use byebut_sidecar::init_logging;
use byebut_sidecar::modules::auth::AuthEngine;
use byebut_sidecar::modules::blind_relay;
use byebut_sidecar::modules::co2_tracker::Co2Tracker;
use byebut_sidecar::modules::habit_tracker::HabitTracker;
use byebut_sidecar::modules::xp_calculator::XpCalculator;
use byebut_sidecar::modules::policy_validator::PolicyValidator;
use byebut_sidecar::modules::system_bridge::SystemBridge;
use byebut_sidecar::modules::web_browser;
use byebut_sidecar::modules::file_system;
use byebut_sidecar::modules::git_operations;
use byebut_sidecar::modules::command_executor;
use byebut_sidecar::modules::code_generator;
use byebut_sidecar::modules::debugger;
use byebut_sidecar::modules::iterative_refinement;
use byebut_sidecar::swarm::database::CurfewDatabase;
use byebut_sidecar::api::{self, landing::LandingHandler};
use byebut_sidecar::data_aggregation::LicenseManager;
use byebut_sidecar::llm_integration::{AdvancedLLMClient, LLMConfig, LLMProvider};
use byebut_sidecar::modules::biological::BiologicalImmuneSystem;
use sqlx::postgres::PgPoolOptions;
use std::env;
use std::sync::Arc;
use std::sync::Mutex;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    // Initialize logging
    init_logging();
    
    // Load environment variables
    dotenv::dotenv().ok();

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
                provider: LLMProvider::Groq,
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
                provider: LLMProvider::OpenAI,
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
        
        // Initialize LLM client for autonomous development agent modules
        code_generator::set_llm_client(llm.clone());
        debugger::set_llm_client(llm.clone());
        iterative_refinement::set_llm_client(llm.clone());
        
        tracing::info!("LLM client initialized for autonomous development agent modules");
    }
    let chat_interface = Arc::new(tokio::sync::Mutex::new(chat_interface));
    
    let code_inspector = Arc::new(tokio::sync::Mutex::new(CodeInspector::new()));
    let security_sentry = Arc::new(SecuritySentry::new());
    
    // Initialize core business logic engines
    let habit_tracker = Arc::new(HabitTracker::new());
    let xp_calculator = Arc::new(XpCalculator::new());
    let policy_validator = Arc::new(PolicyValidator::new());
    let co2_tracker = Arc::new(Co2Tracker::new());

    
    // Initialize CurfewDatabase for real curfew rules
    let curfew_database = Arc::new(
        CurfewDatabase::new(&database_url, 60) // 60 seconds cache TTL
            .await
            .expect("Failed to initialize CurfewDatabase")
    );
    
    // Initialize autonomous Swarm Orchestrator
    let swarm_orchestrator = Arc::new(byebut_sidecar::swarm::SwarmOrchestrator::new());

    // Initialize License Manager for data products
    let license_manager = Arc::new(LicenseManager::new());
    
    // Initialize Landing Handler for public metrics with database access
    let landing_handler = Arc::new(LandingHandler::new(Arc::new(db_pool.clone())));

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
            .app_data(web::Data::new(db_pool.clone()))
            .app_data(web::Data::new(auth_engine.clone()))
            .app_data(web::Data::new(co2_tracker.clone()))
            .app_data(web::Data::new(habit_tracker.clone()))
            .app_data(web::Data::new(xp_calculator.clone()))
            .app_data(web::Data::new(policy_validator.clone()))
            .app_data(web::Data::new(license_manager.clone()))
            .app_data(web::Data::new(landing_handler.clone()))
            .app_data(web::Data::new(immune_system.clone()))
            .app_data(local_ai_state.clone())
            .app_data(crypto_relay_state.clone())
            .app_data(rule_engine_state.clone())
            .app_data(security_state.clone())

            .route("/health", web::get().to(api::health::health_check))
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
                    .service(api::policy::policy_routes())
                    .service(api::agent::agent_routes())
                    .service(api::agent_learning::agent_learning_routes())
                    .service(api::swarm::swarm_routes())
                    .service(api::heartbeat::heartbeat_routes())
                    .service(api::context::context_routes())
                    .service(api::data_products::data_products_routes())
                    .service(api::ai::ai_routes())
                    .service(api::crypto::crypto_routes())
                    .service(api::rules::rule_routes())
                    .service(api::landing::landing_routes())
                    // New autonomous development agent modules
                    .configure(web_browser::config)
                    .configure(file_system::config)
                    .configure(git_operations::config)
                    .configure(command_executor::config)
                    .configure(code_generator::config)
                    .configure(debugger::config)
                    .configure(iterative_refinement::config)
                    .configure(api::security::configure_security_routes)
            )
            .route("/ws/relay", web::get().to(blind_relay::ws_connect))
    })
    .bind(&bind_address)?
    .run()
    .await
}
