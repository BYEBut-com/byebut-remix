//! VAI 2.0 — Value Anchor Index medido (Pilar 4: Modelo Anti-Frinkcoin)
//!
//! Reemplaza el cálculo legacy de `rust-sidecar` (constantes por env vars)
//! por telemetría real con provenance por input:
//!
//! 1. `co2_saved_kg` — SUM(real) de `carbon_logs.co2_grams` en Supabase
//!    (RPC `vai_co2_totals`, fallback fetch+sum acotado).
//! 2. `compute_hours` — Σ `total_wall_ms` de `.local-runtime/event-stats*.json`
//!    (telemetría medida del enjambre de agentes).
//! 3. `data_sovereignty_score` — score 0-100 computado de probes live:
//!    ratio de sidecars sanos, LLM local (:8092), hash agility SHA-256/BLAKE3.
//!
//! Doctrina KeepHonest: un input que no se puede medir queda `value:null`
//! + `status:"unavailable"` — nunca se inventa. `data_quality` reporta la
//! cobertura real de fuentes. El score se normaliza contra targets
//! declarados (env) y queda acotado 0-100.

use chrono::{DateTime, Utc};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::env;

// ============================================================================
// TIPOS
// ============================================================================

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum InputStatus {
    /// Medido ahora contra fuente viva.
    Live,
    /// Fuente respondió pero el dato es viejo (ventana superada).
    Stale,
    /// Fuente inaccesible / no configurada — value es null.
    Unavailable,
}

#[derive(Debug, Clone, Serialize)]
pub struct VaiInput {
    pub value: Option<f64>,
    pub unit: &'static str,
    pub source: String,
    pub method: String,
    pub fetched_at: DateTime<Utc>,
    pub confidence: f64,
    pub status: InputStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

impl VaiInput {
    fn live(value: f64, unit: &'static str, source: &str, method: &str, confidence: f64) -> Self {
        Self {
            value: Some(value),
            unit,
            source: source.to_string(),
            method: method.to_string(),
            fetched_at: Utc::now(),
            confidence,
            status: InputStatus::Live,
            detail: None,
        }
    }

    fn unavailable(unit: &'static str, source: &str, method: &str, detail: impl Into<String>) -> Self {
        Self {
            value: None,
            unit,
            source: source.to_string(),
            method: method.to_string(),
            fetched_at: Utc::now(),
            confidence: 0.0,
            status: InputStatus::Unavailable,
            detail: Some(detail.into()),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct VaiDataQuality {
    pub inputs_total: usize,
    pub inputs_live: usize,
    pub coverage_pct: f64,
    pub partial: bool,
    pub missing: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct VaiReport {
    // ── Campos legacy (backward compat con AntiBurnsRadarCard) ──
    pub vai_score: f64,
    pub co2_saved_kg: Option<f64>,
    pub compute_hours: Option<f64>,
    pub data_sovereignty_score: Option<f64>,
    pub token_backing_ratio: String,
    pub last_audit: DateTime<Utc>,
    pub audit_hash: String,
    /// Algoritmo de hash activo (crypto agility) — legacy compat.
    pub algorithm_used: String,
    // ── Campos nuevos ──
    pub engine: String,
    pub inputs: serde_json::Value,
    pub data_quality: VaiDataQuality,
}

// ============================================================================
// HELPERS
// ============================================================================

fn env_f64(key: &str, default: f64) -> f64 {
    env::var(key)
        .ok()
        .and_then(|v| v.parse::<f64>().ok())
        .unwrap_or(default)
}

fn env_string(key: &str, default: &str) -> String {
    env::var(key).unwrap_or_else(|_| default.to_string())
}

/// Cliente HTTP compartido con timeout corto — las fuentes VAI son
/// auxiliares; un provider lento no puede colgar el endpoint.
fn http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(6))
        .user_agent("byebut-vai-engine/2.0")
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

// ============================================================================
// INPUT 1 — CO2 ahorrado real (Supabase carbon_logs)
// ============================================================================

async fn fetch_co2_saved_kg() -> VaiInput {
    let source = "supabase:carbon_logs";
    let method = "rpc:vai_co2_totals";
    let base = env_string("SUPABASE_URL", "");
    let key = env_string("SUPABASE_SERVICE_ROLE_KEY", "");
    if base.is_empty() || key.is_empty() {
        return VaiInput::unavailable("kg", source, method, "SUPABASE_URL/SERVICE_ROLE_KEY no configuradas");
    }
    let rpc_name = env_string("BYEBUT_VAI_CO2_RPC", "vai_co2_totals");
    let client = http_client();

    // Intento 1: RPC agregada (post-migración 20261214000001).
    let rpc_url = format!("{}/rest/v1/rpc/{}", base.trim_end_matches('/'), rpc_name);
    if let Ok(resp) = client
        .get(&rpc_url)
        .header("apikey", &key)
        .header("Authorization", format!("Bearer {}", key))
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(body) = resp.json::<serde_json::Value>().await {
                let grams = body
                    .get("total_grams_all_time")
                    .and_then(|v| v.as_f64())
                    .or_else(|| body.as_f64());
                if let Some(g) = grams {
                    let kg = g / 1000.0;
                    let mut input = VaiInput::live(
                        kg,
                        "kg",
                        source,
                        method,
                        0.95,
                    );
                    input.detail = Some(format!(
                        "all_time={}g 30d={}g logs={} devices={}",
                        body.get("total_grams_all_time").and_then(|v| v.as_f64()).unwrap_or(0.0),
                        body.get("total_grams_30d").and_then(|v| v.as_f64()).unwrap_or(0.0),
                        body.get("log_count").and_then(|v| v.as_f64()).unwrap_or(0.0),
                        body.get("active_devices").and_then(|v| v.as_f64()).unwrap_or(0.0),
                    ));
                    return input;
                }
            }
        }
    }

    // Intento 2 (degradado): fetch acotado + suma local. PostgREST no hace
    // SUM; cap 50k filas — si hay más, el detail lo declara.
    let fallback_url = format!(
        "{}/rest/v1/carbon_logs?select=co2_grams&order=created_at.desc&limit=50000",
        base.trim_end_matches('/')
    );
    match client
        .get(&fallback_url)
        .header("apikey", &key)
        .header("Authorization", format!("Bearer {}", key))
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => {
            match resp.json::<Vec<serde_json::Value>>().await {
                Ok(rows) => {
                    let grams: f64 = rows
                        .iter()
                        .filter_map(|r| r.get("co2_grams").and_then(|v| v.as_f64()))
                        .sum();
                    let capped = rows.len() >= 50_000;
                    let mut input = VaiInput::live(
                        grams / 1000.0,
                        "kg",
                        source,
                        "fetch_sum_capped_50k",
                        if capped { 0.6 } else { 0.85 },
                    );
                    input.detail = Some(format!(
                        "{} filas sumadas localmente{}",
                        rows.len(),
                        if capped { " (CAP — subestima el total real)" } else { "" }
                    ));
                    input
                }
                Err(e) => VaiInput::unavailable("kg", source, method, format!("json parse: {}", e)),
            }
        }
        Ok(resp) => VaiInput::unavailable(
            "kg",
            source,
            method,
            format!("http {}", resp.status().as_u16()),
        ),
        Err(e) => VaiInput::unavailable("kg", source, method, format!("fetch: {}", e)),
    }
}

// ============================================================================
// INPUT 2 — Horas de cómputo del enjambre (event-stats*.json)
// ============================================================================

fn fetch_compute_hours() -> VaiInput {
    let source = ".local-runtime/event-stats*.json";
    let method = "sum(total_wall_ms)/3.6e6";
    let dir = env_string("BYEBUT_EVENT_STATS_DIR", ".local-runtime");

    let read_dir = match std::fs::read_dir(&dir) {
        Ok(d) => d,
        Err(e) => {
            return VaiInput::unavailable("h", source, method, format!("dir '{}': {}", dir, e));
        }
    };

    let mut files = 0usize;
    let mut agents = 0usize;
    let mut executions = 0u64;
    let mut wall_ms: u64 = 0;

    for entry in read_dir.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !(name.starts_with("event-stats") && name.ends_with(".json")) {
            continue;
        }
        let content = match std::fs::read_to_string(entry.path()) {
            Ok(c) => c,
            Err(_) => continue,
        };
        let parsed: serde_json::Value = match serde_json::from_str(&content) {
            Ok(v) => v,
            Err(_) => continue,
        };
        let Some(map) = parsed.get("agents").and_then(|a| a.as_object()) else {
            continue;
        };
        files += 1;
        for (_agent, stats) in map {
            agents += 1;
            executions += stats
                .get("executions")
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            // total_wall_ms es el wall-clock real; total_ms es CPU-ish y
            // puede ser 0 en agentes que no lo reportan.
            wall_ms += stats
                .get("total_wall_ms")
                .and_then(|v| v.as_u64())
                .or_else(|| stats.get("total_ms").and_then(|v| v.as_u64()))
                .unwrap_or(0);
        }
    }

    if files == 0 {
        return VaiInput::unavailable(
            "h",
            source,
            method,
            format!("sin archivos event-stats*.json en '{}'", dir),
        );
    }

    let hours = wall_ms as f64 / 3_600_000.0;
    let mut input = VaiInput::live(hours, "h", source, method, 0.9);
    input.detail = Some(format!(
        "{} archivos, {} agentes, {} ejecuciones",
        files, agents, executions
    ));
    input
}

// ============================================================================
// INPUT 3 — Soberanía de datos (probes live)
// ============================================================================

/// Probe HTTP liviano: GET url, status 2xx-3xx = sano.
async fn probe_ok(client: &reqwest::Client, url: &str, timeout_ms: u64) -> bool {
    matches!(
        tokio::time::timeout(
            std::time::Duration::from_millis(timeout_ms),
            client.get(url).send()
        )
        .await,
        Ok(Ok(resp)) if resp.status().is_success() || resp.status().is_redirection()
    )
}

/// Hash agility real: hashea un payload fijo con SHA-256 y BLAKE3 dos veces
/// cada uno; pasa si ambos son deterministas y producen digests distintos.
fn hash_agility_ok() -> bool {
    let payload = b"byebut-vai-agility-probe-v2";
    let sha1 = Sha256::digest(payload);
    let sha2 = Sha256::digest(payload);
    let b3a = blake3::hash(payload);
    let b3b = blake3::hash(payload);
    sha1[..] == sha2[..] && b3a.as_bytes() == b3b.as_bytes() && sha1[..] != b3a.as_bytes()[..]
}

async fn fetch_data_sovereignty() -> VaiInput {
    let source = "live_probes";
    let method = "sidecars_up*0.5 + local_llm*0.3 + hash_agility*0.2";

    // URLs de sidecars a probe-ear (health checks).
    let urls_env = env_string(
        "BYEBUT_VAI_SIDECAR_URLS",
        "http://127.0.0.1:8080/health,http://127.0.0.1:8083/health,http://127.0.0.1:8084/health,http://127.0.0.1:8085/health,http://127.0.0.1:8090/health,http://127.0.0.1:8091/health,http://127.0.0.1:8092/health,http://127.0.0.1:4040/health",
    );
    let urls: Vec<String> = urls_env
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let client = http_client();
    // Probes en paralelo — cada uno con timeout propio.
    let probe_futs: Vec<_> = urls
        .iter()
        .map(|u| {
            let c = client.clone();
            let u = u.clone();
            async move { probe_ok(&c, &u, 900).await }
        })
        .collect();
    let results = futures_util::future::join_all(probe_futs).await;
    let up = results.iter().filter(|r| **r).count();
    let total = results.len().max(1);
    let sidecars_score = up as f64 / total as f64;

    // LLM local: el llm-sidecar :8092 (Ollama local) — ya está en la lista,
    // pero lo ponderamos aparte como componente de soberanía de inferencia.
    let llm_url = env_string("BYEBUT_VAI_LLM_URL", "http://127.0.0.1:8092/health");
    let llm_ok = probe_ok(&client, &llm_url, 900).await;
    let llm_score = if llm_ok { 1.0 } else { 0.0 };

    let agility_ok = hash_agility_ok();
    let agility_score = if agility_ok { 1.0 } else { 0.0 };

    let score = (sidecars_score * 0.5 + llm_score * 0.3 + agility_score * 0.2) * 100.0;
    let mut input = VaiInput::live(
        (score * 100.0).round() / 100.0,
        "pts",
        source,
        method,
        0.85,
    );
    input.detail = Some(format!(
        "sidecars {}/{} up, llm_local={}, hash_agility={}",
        up, total, llm_ok, agility_ok
    ));
    input
}

// ============================================================================
// CÁLCULO
// ============================================================================

pub struct VaiEngine;

impl VaiEngine {
    pub fn new() -> Self {
        Self
    }

    /// Computa el VAI con telemetría real. Nunca falla: los inputs
    /// inaccesibles quedan `unavailable` y el score se calcula sobre
    /// cobertura parcial honesta.
    pub async fn compute(&self) -> VaiReport {
        // Env overrides siguen existiendo como escape de operador, pero se
        // etiquetan method:"env_override" — no se disimulan de medición.
        let co2 = match env::var("BYEBUT_VAI_CO2_OVERRIDE")
            .ok()
            .and_then(|v| v.parse::<f64>().ok())
        {
            Some(v) => {
                let mut i = VaiInput::live(v, "kg", "env:BYEBUT_VAI_CO2_OVERRIDE", "env_override", 0.5);
                i.detail = Some("override de operador — no es medición".to_string());
                i
            }
            None => fetch_co2_saved_kg().await,
        };

        let compute = match env::var("BYEBUT_VAI_COMPUTE_OVERRIDE")
            .ok()
            .and_then(|v| v.parse::<f64>().ok())
        {
            Some(v) => {
                let mut i = VaiInput::live(v, "h", "env:BYEBUT_VAI_COMPUTE_OVERRIDE", "env_override", 0.5);
                i.detail = Some("override de operador — no es medición".to_string());
                i
            }
            None => fetch_compute_hours(),
        };

        let sovereignty = match env::var("BYEBUT_VAI_SOVEREIGNTY_OVERRIDE")
            .ok()
            .and_then(|v| v.parse::<f64>().ok())
        {
            Some(v) => {
                let mut i = VaiInput::live(v, "pts", "env:BYEBUT_VAI_SOVEREIGNTY_OVERRIDE", "env_override", 0.5);
                i.detail = Some("override de operador — no es medición".to_string());
                i
            }
            None => fetch_data_sovereignty().await,
        };

        self.build_report(co2, compute, sovereignty)
    }

    fn build_report(
        &self,
        co2: VaiInput,
        compute: VaiInput,
        sovereignty: VaiInput,
    ) -> VaiReport {
        let w_co2 = env_f64("BYEBUT_VAI_WEIGHT_CO2", 0.40);
        let w_compute = env_f64("BYEBUT_VAI_WEIGHT_COMPUTE", 0.35);
        let w_sov = env_f64("BYEBUT_VAI_WEIGHT_SOVEREIGNTY", 0.25);

        let target_co2 = env_f64("BYEBUT_VAI_TARGET_CO2_KG", 100_000.0);
        let target_compute = env_f64("BYEBUT_VAI_TARGET_COMPUTE_H", 10_000.0);

        // Normalización acotada: cada input live aporta min(1, value/target);
        // sovereignty ya viene 0-100 → /100. Pesos se redistribuyen sobre
        // los inputs disponibles (cobertura parcial honesta).
        let norm_co2 = co2.value.map(|v| (v / target_co2).min(1.0).max(0.0));
        let norm_compute = compute.value.map(|v| (v / target_compute).min(1.0).max(0.0));
        let norm_sov = sovereignty.value.map(|v| (v / 100.0).clamp(0.0, 1.0));

        let mut weighted_sum = 0.0;
        let mut weight_total = 0.0;
        for (norm, w) in [
            (norm_co2, w_co2),
            (norm_compute, w_compute),
            (norm_sov, w_sov),
        ] {
            if let Some(n) = norm {
                weighted_sum += n * w;
                weight_total += w;
            }
        }

        let (vai_score, coverage_pct, partial) = if weight_total > 0.0 {
            let score = (weighted_sum / weight_total * 1000.0).round() / 10.0;
            let cov = weight_total
                / (w_co2 + w_compute + w_sov).max(f64::EPSILON)
                * 100.0;
            (score, (cov * 10.0).round() / 10.0, weight_total < w_co2 + w_compute + w_sov - f64::EPSILON)
        } else {
            // Sin ninguna fuente: score 0 honesto, no null — el índice
            // "no puede afirmar respaldo" y eso es información.
            (0.0, 0.0, true)
        };

        let missing: Vec<String> = [
            ("co2_saved_kg", &co2),
            ("compute_hours", &compute),
            ("data_sovereignty_score", &sovereignty),
        ]
        .iter()
        .filter(|(_, i)| i.status == InputStatus::Unavailable)
        .map(|(n, _)| n.to_string())
        .collect();

        let inputs_live = 3 - missing.len();
        let data_quality = VaiDataQuality {
            inputs_total: 3,
            inputs_live,
            coverage_pct,
            partial,
            missing,
        };

        // Respaldo declarado solo con lo medido — si un input falta, la
        // frase lo omite en vez de inventar la cifra.
        let backing_ratio = {
            let mut parts: Vec<String> = Vec::new();
            if let Some(kg) = co2.value {
                parts.push(format!("{:.4} kg CO2e", kg / 1_000_000.0));
            }
            if let Some(h) = compute.value {
                parts.push(format!("{:.1} h cómputo enjambre", h));
            }
            if parts.is_empty() {
                "sin respaldo medido — fuentes no disponibles".to_string()
            } else {
                format!("1 BYE ≈ {} (medido)", parts.join(" + "))
            }
        };

        let now = Utc::now();
        let inputs_json = serde_json::json!({
            "co2_saved_kg": co2,
            "compute_hours": compute,
            "data_sovereignty_score": sovereignty,
        });

        // Audit hash sobre contenido canónico (sin timestamp — mismo
        // criterio que calibration.rs: dedup por contenido).
        let canonical = serde_json::json!({
            "engine": "vai_v2",
            "vai_score": vai_score,
            "co2_saved_kg": co2.value,
            "compute_hours": compute.value,
            "data_sovereignty_score": sovereignty.value,
        });
        let payload_bytes = serde_json::to_vec(&canonical).unwrap_or_default();
        let audit_hash = format!("{:x}", Sha256::digest(&payload_bytes));

        VaiReport {
            vai_score,
            co2_saved_kg: co2.value,
            compute_hours: compute.value,
            data_sovereignty_score: sovereignty.value,
            token_backing_ratio: backing_ratio,
            last_audit: now,
            audit_hash,
            algorithm_used: env_string("BYEBUT_HASH_ALGORITHM", "sha256"),
            engine: "vai_v2".to_string(),
            inputs: inputs_json,
            data_quality,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn inp(value: Option<f64>) -> VaiInput {
        match value {
            Some(v) => VaiInput::live(v, "u", "test", "test", 1.0),
            None => VaiInput::unavailable("u", "test", "test", "no data"),
        }
    }

    #[test]
    fn score_bounded_0_100() {
        let engine = VaiEngine::new();
        let report = engine.build_report(inp(Some(50_000.0)), inp(Some(5_000.0)), inp(Some(80.0)));
        assert!(report.vai_score >= 0.0 && report.vai_score <= 100.0);
        assert!(!report.data_quality.partial);
        assert_eq!(report.data_quality.inputs_live, 3);
    }

    #[test]
    fn missing_inputs_marked_honest() {
        let engine = VaiEngine::new();
        let report = engine.build_report(inp(Some(50_000.0)), inp(None), inp(None));
        assert!(report.data_quality.partial);
        assert_eq!(report.data_quality.inputs_live, 1);
        assert!(report.data_quality.missing.contains(&"compute_hours".to_string()));
        assert!(report.compute_hours.is_none());
        assert!(report.token_backing_ratio.contains("medido"));
    }

    #[test]
    fn zero_sources_score_is_zero_not_fake() {
        let engine = VaiEngine::new();
        let report = engine.build_report(inp(None), inp(None), inp(None));
        assert_eq!(report.vai_score, 0.0);
        assert_eq!(report.data_quality.coverage_pct, 0.0);
        assert!(report.token_backing_ratio.contains("sin respaldo medido"));
        assert_eq!(report.audit_hash.len(), 64);
    }

    #[test]
    fn audit_hash_deterministic() {
        let engine = VaiEngine::new();
        let a = engine.build_report(inp(Some(1.0)), inp(Some(2.0)), inp(Some(3.0)));
        let b = engine.build_report(inp(Some(1.0)), inp(Some(2.0)), inp(Some(3.0)));
        assert_eq!(a.audit_hash, b.audit_hash);
    }
}
