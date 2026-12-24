// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

//! Dev-Core Gateway — The Development Environment Aduana
//!
//! This is the 7th Rust sidecar: an intelligent local reverse proxy that
//! acts as the central orchestration nucleus for the entire development
//! environment. It cohesions all 6 Innovation Engines into a unified
//! traffic-intercepting, OOM-preventing, debt-scanning, cache-accelerating
//! development gateway.
//!
//! Port: 4040
//!
//! Architecture:
//! - Layer 1: Reverse Proxy (traffic interception + route mapping)
//! - Layer 2: Route Inspector (FE↔BE cross-reference)
//! - Layer 3: Memory Sentinel (SPARK OOM prevention)
//! - Layer 4: Security Auditor (GUARDIAN transit scanning)
//! - Layer 5: Debt Watcher (DIANA incremental scanning)
//! - Layer 6: Response Cache (BICC prefetch)
//! - Layer 7: Task Dispatcher (NEXUS + CHRONOS delegation)
//!
//! Phase-2 wiring (2026-12-10):
//! - Layer 4 (auditor): `TransitScanner` corre en `proxy_handler` sobre el
//!   body de cada request cuando `security_scanning_enabled` — modo auditoría
//!   (log + header `X-DevCore-Security-Findings`, no bloquea).
//! - Layer 5 (debt): `DebtWatcher` (DIANA) escanea `workspace_root` al boot y
//!   cada `debt_interval_secs` (`GATEWAY_DEBT_INTERVAL_SECS`, default 3600) en
//!   `spawn_blocking`; resultado en `LiveDebtIndex` → `GET /api/v1/gateway/debt`.
//! - Layer 6 (cache): `ResponseCache` sirve GETs solo de prefijos en
//!   `GATEWAY_CACHE_PATHS` (csv, default vacío = inerte) y nunca con headers
//!   Authorization/Cookie; hit → `X-DevCore-Cache: HIT`.
//! - Layer 2 (inspector): el "route inspector" es el RouteMap/route_observations
//!   del proxy — `record_observation` ahora alimenta `route_map` y
//!   `GET /api/v1/gateway/summary` expone coverage + huérfanas.

pub mod api;
pub mod auditor;
pub mod cache;
pub mod config;
pub mod debt;
pub mod dispatcher;
pub mod health_monitor;
pub mod proxy;
pub mod sentinel;
pub mod traffic_log;

pub use config::GatewayConfig;

/// Initialize structured logging for the gateway
pub fn init_logging() {
    use tracing_subscriber::{fmt, EnvFilter};

    let env_filter =
        EnvFilter::try_from_default_env().unwrap_or_else(|_| {
            EnvFilter::new("info").add_directive("rust_dev_core_gateway=debug".parse().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production",
            ))
        });

    fmt()
        .with_env_filter(env_filter)
        .with_target(true)
        .with_thread_ids(false)
        .with_file(true)
        .with_line_number(true)
        .init();
}
