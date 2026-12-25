//! API VAI 2.0 — Value Anchor Index medido (Pilar 4 Anti-Frinkcoin).
//!
//! `GET /api/v1/predictions/vai` — score con provenance por input
//!   (CO₂ real Supabase, compute_hours del event-stats del enjambre,
//!   soberanía de datos por probes live) + data_quality honesto.
//!
//! `GET /api/v1/predictions/vai/history?n=` — serie de snapshots
//!   persistidos en SQLite (`BYEBUT_VAI_DB`).
//!
//! Anclaje L1: cada `BYEBUT_VAI_ANCHOR_INTERVAL_SECS` (default 24h, 0=off)
//! el snapshot se hashea y se ancla en `:8080/api/v1/blockchain-l1/anchor`
//! kind=`vai_snapshot` — mismo patrón que `calibration.rs`.
//!
//! OJO ordering: este scope va ANTES de `configure_ollama_inference`
//! (mismo motivo que crypto_health — actix no hace fallthrough).

use actix_web::{web, HttpResponse, Responder};
use chrono::Utc;
use serde_json::json;

use crate::api::vai_store;
use crate::prediction_modules::vai_engine::VaiEngine;

/// GET /api/v1/predictions/vai
pub async fn get_vai() -> impl Responder {
    let engine = VaiEngine::new();
    let report = engine.compute().await;

    // Persistir snapshot (si el store está disponible). Dedupe por
    // audit_hash: inputs idénticos → mismo hash canónico → misma fila,
    // no se inserta duplicado (protege contra polling anónimo).
    let snapshot_id = if vai_store::latest_audit_hash().as_deref() == Some(report.audit_hash.as_str()) {
        vai_store::history(1)
            .first()
            .and_then(|r| r.get("id"))
            .and_then(|v| v.as_i64())
    } else {
        vai_store::record_snapshot(
            &report.last_audit.to_rfc3339(),
            report.vai_score,
            report.data_quality.coverage_pct,
            &serde_json::to_string(&report.inputs).unwrap_or_else(|_| "{}".to_string()),
            &report.audit_hash,
        )
    };

    // Anclaje L1 por intervalo — fire-and-forget honesto: el resultado
    // queda en el snapshot (anchor_status) y en la respuesta.
    let mut anchor_info = json!({"attempted": false});
    if let Some(id) = snapshot_id {
        let interval = std::env::var("BYEBUT_VAI_ANCHOR_INTERVAL_SECS")
            .ok()
            .and_then(|v| v.parse::<i64>().ok())
            .unwrap_or(86400);
        if interval > 0 {
            let due = vai_store::last_anchored_ts()
                .and_then(|ts| chrono::DateTime::parse_from_rfc3339(&ts).ok())
                .map(|last| {
                    (Utc::now() - last.with_timezone(&Utc)).num_seconds() >= interval
                })
                .unwrap_or(true); // nunca anclado → anclar ahora
            if due {
                anchor_info = anchor_snapshot(id, &report).await;
            } else {
                anchor_info = json!({"attempted": false, "reason": "interval_not_elapsed"});
            }
        } else {
            anchor_info = json!({"attempted": false, "reason": "disabled_by_env"});
        }
    }

    let mut body = serde_json::to_value(&report).unwrap_or_else(|_| json!({}));
    if let Some(obj) = body.as_object_mut() {
        obj.insert("snapshot_id".to_string(), json!(snapshot_id));
        obj.insert("anchor".to_string(), anchor_info);
    }
    HttpResponse::Ok().json(body)
}

/// POST del snapshot a la L1 (mismo contrato que calibration.rs).
async fn anchor_snapshot(id: i64, report: &crate::prediction_modules::vai_engine::VaiReport) -> serde_json::Value {
    let base = std::env::var("BYEBUT_CHAIN_URL")
        .unwrap_or_else(|_| "http://127.0.0.1:8080".to_string());
    rust_shared_modules::power::ensure_url(&base).await;

    // Payload acotado: score + provenance resumida (inputs ya son chicos).
    let payload = json!({
        "engine": "vai_v2",
        "vai_score": report.vai_score,
        "coverage_pct": report.data_quality.coverage_pct,
        "co2_saved_kg": report.co2_saved_kg,
        "compute_hours": report.compute_hours,
        "data_sovereignty_score": report.data_sovereignty_score,
        "audit_hash": report.audit_hash,
        "inputs": report.inputs,
    });

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());
    let url = format!("{}/api/v1/blockchain-l1/anchor", base);
    let mut req = client.post(&url).json(&json!({
        "kind": "vai_snapshot",
        "ref_id": report.audit_hash,
        "payload": payload,
    }));
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.is_empty() {
            req = req.header("x-sidecar-key", key);
        }
    }
    if let Ok(u) = reqwest::Url::parse(&url) {
        req = rust_shared_modules::sidecar_auth::sign_reqwest(req, "POST", u.path());
    }

    match req.send().await {
        Ok(resp) => {
            let status = resp.status();
            let anchor_resp = resp.json::<serde_json::Value>().await.unwrap_or(json!({}));
            let anchored = status.is_success()
                && anchor_resp.get("anchored").and_then(|v| v.as_bool()).unwrap_or(false);
            let hash = anchor_resp
                .pointer("/attestation/hash")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            vai_store::set_anchor(
                id,
                hash.as_deref(),
                if anchored { "anchored" } else { "failed" },
            );
            json!({
                "attempted": true,
                "anchored": anchored,
                "chain_status": status.as_u16(),
                "anchor_hash": hash,
                "verify_url": format!("/api/v1/blockchain-l1/anchor/vai_snapshot/{}", report.audit_hash),
            })
        }
        Err(e) => {
            vai_store::set_anchor(id, None, "unreachable");
            json!({"attempted": true, "anchored": false, "error": e.to_string()})
        }
    }
}

/// GET /api/v1/predictions/vai/history?n=90
pub async fn get_vai_history(query: web::Query<std::collections::HashMap<String, String>>) -> impl Responder {
    let n = query
        .get("n")
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(90)
        .min(500);
    let rows = vai_store::history(n);
    HttpResponse::Ok().json(json!({
        "count": rows.len(),
        "snapshots": rows,
        "store": if vai_store::db().is_some() { "sqlite" } else { "unavailable" },
    }))
}

pub fn configure_vai(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api/v1/predictions/vai")
            .route("", web::get().to(get_vai))
            .route("/history", web::get().to(get_vai_history)),
    );
}
