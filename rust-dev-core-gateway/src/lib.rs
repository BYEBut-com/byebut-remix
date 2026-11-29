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
//! Phase-1 scaffold: Layers 2 (inspector), 4 (auditor), 5 (debt) y 6
//! (cache) están implementadas como módulos (`inspector/`, `auditor/`,
//! `debt/`, `cache/`) con sus flags de config (`inspector_interval_secs`,
//! `debt_watcher_enabled`, `response_cache_enabled`,
//! `security_scanning_enabled`), pero aún NO están cableadas al runtime
//! en `main.rs` — wiring pendiente para Phase 2.

pub mod config;
pub mod proxy;
pub mod sentinel;
pub mod inspector;
pub mod auditor;
pub mod debt;
pub mod cache;
pub mod dispatcher;
pub mod health_monitor;
pub mod api;

pub use config::GatewayConfig;

/// Initialize structured logging for the gateway
pub fn init_logging() {
    use tracing_subscriber::{fmt, EnvFilter};

    let env_filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| {
            EnvFilter::new("info")
                .add_directive("rust_dev_core_gateway=debug".parse().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"))
        });

    fmt()
        .with_env_filter(env_filter)
        .with_target(true)
        .with_thread_ids(false)
        .with_file(true)
        .with_line_number(true)
        .init();
}