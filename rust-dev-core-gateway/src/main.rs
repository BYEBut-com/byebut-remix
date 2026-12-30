// BYEBUT PROPRIETARY - TRADE SECRET
// Dev-Core Gateway - Entry Point Binary

use actix_cors::Cors;
use actix_web::{web, App, HttpServer};
use rust_shared_modules::meta_orchestrator::MetaOrchestrator;
use std::sync::Arc; // Wave 4 Task 6.5b: Meta-Orchestrator integration

use rust_dev_core_gateway::{
    api::{
        configure_api,
        health::{health_handler, live_handler, ready_handler},
    },
    config::GatewayConfig,
    debt::DebtWatcher,
    dispatcher::TaskDispatcher,
    health_monitor::{HealthMonitor, HealthMonitorConfig},
    init_logging,
    proxy::{proxy_handler, ProxyState},
    sentinel::MemorySentinel,
};

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    init_logging();
    log::info!("Starting Dev-Core Gateway (ByeBut Central Traffic Customs)...");

    let config = GatewayConfig::from_env();
    let port = config.port;
    // Respeta config.host (default 127.0.0.1): la Aduana es edge local,
    // no debe exponerse a la LAN sin auth.
    let bind_addr = format!("{}:{}", config.host, port);

    // Initialize Memory Sentinel (SPARK engine)
    let sentinel = MemorySentinel::new(config.clone());
    sentinel.spawn_monitoring_task();
    log::info!("Memory Sentinel (SPARK) active and monitoring processes");

    // Initialize Task Dispatcher (NEXUS + CHRONOS engines)
    let task_dispatcher = Arc::new(TaskDispatcher::new());
    log::info!("Task Dispatcher (NEXUS + CHRONOS) initialized with mesh of agents");

    // Initialize Health Monitor for NEXUS mesh
    let health_monitor_config = HealthMonitorConfig::default();
    let health_monitor = HealthMonitor::new(task_dispatcher.clone(), health_monitor_config);
    health_monitor.spawn_monitoring_task();
    log::info!("Health Monitor started for NEXUS mesh agents");

    // Initialize Debt Watcher (DIANA engine) — periodic workspace scan.
    // The scan is CPU/IO heavy, so it runs in spawn_blocking on an interval.
    let debt_watcher = Arc::new(DebtWatcher::new());
    if config.debt_watcher_enabled {
        let watcher = debt_watcher.clone();
        let workspace_root = config.workspace_root.clone();
        let interval_secs = config.debt_interval_secs.max(60);
        tokio::spawn(async move {
            let mut ticker = tokio::time::interval(std::time::Duration::from_secs(interval_secs));
            ticker.tick().await; // consume the immediate first tick
            loop {
                ticker.tick().await;
                let diana = watcher.diana();
                let root = workspace_root.clone();
                let index = watcher.index();
                let result = tokio::task::spawn_blocking(move || diana.analyze_directory(&root))
                    .await;
                match result {
                    Ok(report) => {
                        log::info!(
                            "[DIANA] Debt scan complete: {} items, score {:.1}",
                            report.summary.total_items,
                            report.summary.overall_debt_score
                        );
                        index.update_report(&report);
                    }
                    Err(e) => {
                        log::error!("[DIANA] Debt scan task failed: {}", e);
                    }
                }
            }
        });
        // First scan at boot (non-blocking).
        let watcher_boot = debt_watcher.clone();
        let root_boot = config.workspace_root.clone();
        tokio::spawn(async move {
            let diana = watcher_boot.diana();
            let index = watcher_boot.index();
            match tokio::task::spawn_blocking(move || diana.analyze_directory(&root_boot)).await {
                Ok(report) => {
                    log::info!(
                        "[DIANA] Initial debt scan complete: {} items, score {:.1}",
                        report.summary.total_items,
                        report.summary.overall_debt_score
                    );
                    index.update_report(&report);
                }
                Err(e) => log::error!("[DIANA] Initial debt scan failed: {}", e),
            }
        });
        log::info!(
            "Debt Watcher (DIANA) active — scan every {}s on {}",
            interval_secs,
            config.workspace_root.display()
        );
    } else {
        log::info!("Debt Watcher disabled via GATEWAY_DEBT_WATCHER=0 (scan task not spawned)");
    }

    // Wave 4 Task 6.5b: Initialize Meta-Orchestrator (unified orchestration hub)
    let meta_orchestrator = match MetaOrchestrator::with_all_plugins().await {
        Ok(orchestrator) => {
            log::info!("[Meta-Orchestrator] Initialized with 5 plugins: UserFlow, AI, BiologicalRecovery, Blockchain, DRP");
            Arc::new(orchestrator)
        }
        Err(e) => {
            log::error!("[Meta-Orchestrator] Initialization failed: {}. Continuing without unified orchestration.", e);
            Arc::new(MetaOrchestrator::new()) // Fallback to empty
        }
    };

    let public_edge_port = config.public_edge_port;
    let proxy_state = Arc::new(ProxyState::new(config));
    proxy_state.restore_rate_windows();
    let meta_orchestrator_clone = meta_orchestrator.clone(); // Wave 4 Task 6.5b

    // Public edge (:4042 default): listener dedicado para cloudflared →
    // api.byebut.com. SOLO proxy transparente — sin rutas internas
    // (/api/v1/gateway/*, /health propio) para no exponer la API de la
    // Aduana a internet. Todo request (incl. /health) va a Express.
    if let Some(public_edge_port) = public_edge_port {
        let edge_state = proxy_state.clone();
        let edge_bind = format!("127.0.0.1:{}", public_edge_port);
        // HttpServer es !Send → hilo propio con su propio actix System.
        std::thread::spawn(move || {
            let sys = actix_web::rt::System::new();
            sys.block_on(async move {
                let server = HttpServer::new(move || {
                    App::new()
                        .app_data(web::Data::new(edge_state.clone()))
                        .default_service(web::to(proxy_handler))
                })
                .bind(&edge_bind);
                match server {
                    Ok(s) => {
                        log::info!("Public edge listener on {} (proxy-only)", edge_bind);
                        if let Err(e) = s.run().await {
                            log::error!("Public edge server stopped: {}", e);
                        }
                    }
                    Err(e) => log::error!("Public edge bind {} failed: {}", edge_bind, e),
                }
            });
        });
    }

    log::info!("Dev-Core Gateway binding to {}", bind_addr);

    // Bind-retry: si un huérfano retiene el puerto (AddrInUse), esperar a que
    // auto-remediate lo libere en vez de crashear → pm2 restart-loop → swarm caído.
    {
        let mut bind_attempts = 0u32;
        loop {
            match std::net::TcpListener::bind(&bind_addr) {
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
        let cors = Cors::default()
            .allow_any_origin()
            .allow_any_method()
            .allow_any_header()
            .supports_credentials()
            .max_age(3600);
        let meta_orchestrator_data = meta_orchestrator_clone.clone(); // Wave 4 Task 6.5b

        App::new()
            .wrap(cors)
            .app_data(web::Data::new(proxy_state.clone()))
            .app_data(web::Data::new(task_dispatcher.clone()))
            .app_data(web::Data::new(debt_watcher.clone()))
            .app_data(web::Data::new(meta_orchestrator_data)) // Wave 4 Task 6.5b: Meta-Orchestrator registration
            // Health checks
            .route("/health", web::get().to(health_handler))
            .route("/ready", web::get().to(ready_handler))
            .route("/live", web::get().to(live_handler))
            // Gateway internal API
            .configure(configure_api)
            // Catch-all Reverse Proxy for all API routes
            .default_service(web::to(proxy_handler))
    })
    .bind(&bind_addr)?
    .run()
    .await
}
