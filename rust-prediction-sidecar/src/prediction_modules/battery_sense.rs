//! Battery Sense — los sentidos de la batería (Fase A: sensing).
//!
//! Loop determinista (sin LLM) que lee el tráfico LLM real desde
//! `llm_sidecar.db` (:8092) + `BatteryStats` del corpus canónico, y
//! produce un `SenseReport` con:
//!
//! - consumo por provider/modelo/día → medidor de cuota free-tier
//! - hit-rate del cache semántico (:8092 llm_cache)
//! - task_types más pedidos y más fallados
//! - cobertura de dominios de la battery
//! - findings deterministas (errores, cuota al límite, dominios pobres)
//!
//! Los datos ya existían — nadie los agregaba en conclusiones. Este módulo
//! es el prerrequisito de B (actuar sobre gaps) y C (empujar conocimiento).
//!
//! Config por env:
//! - `BYEBUT_BATTERY_SENSE` — "off"/"0"/"false" desactiva el loop (default on;
//!   el endpoint `/battery/sense` siempre responde, loop o no).
//! - `BYEBUT_BATTERY_SENSE_SECS` — período del ciclo (default 3600 = 1h).
//! - `BYEBUT_LLM_SIDECAR_DB` — path a llm_sidecar.db (default: resuelve
//!   `../llm_sidecar.db` desde el manifest y `llm_sidecar.db` desde cwd).
//! - `BYEBUT_QUOTA_{PROVIDER}_RPD` — requests/día estimados del free tier
//!   por provider (defaults conservadores abajo; son ESTIMACIONES — ajustar
//!   con los límites reales de cada cuenta).

use rusqlite::Connection;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::PathBuf;

// ─── Resolución de la DB de tráfico LLM ─────────────────────────────────────

/// Path a `llm_sidecar.db`. El sidecar LLM corre con cwd=workspace root;
/// prediction-sidecar corre con cwd=rust-prediction-sidecar, así que el
/// default busca `../llm_sidecar.db` (manifest-relativo) y cae a cwd.
fn llm_db_path() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("BYEBUT_LLM_SIDECAR_DB") {
        let p = PathBuf::from(p.trim());
        if p.is_file() {
            return Some(p);
        }
    }
    let candidates = [
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("llm_sidecar.db"),
        PathBuf::from("llm_sidecar.db"),
        PathBuf::from("..").join("llm_sidecar.db"),
    ];
    candidates.into_iter().find(|p| p.is_file())
}

// ─── Provider de cada modelo ────────────────────────────────────────────────
//
// Espejo de la tabla de rust-llm-sidecar/src/remote.rs — si allá se agrega
// un provider, acá hay que mapear su prefijo de nombre. Los nombres con '/'
// son de Groq (openai/gpt-oss-*, qwen/*); 'gemini-*' es Google; los nombres
// pelados GLM/gemma/MiniMax/gpt-oss-120b son SambaNova.

fn provider_of_model(model: &str) -> &'static str {
    let m = model.to_lowercase();
    if m.starts_with("gemini") {
        "gemini"
    } else if m.starts_with("deepseek") {
        "deepseek"
    } else if m.starts_with("grok") {
        "xai"
    } else if m.starts_with("gpt-") || m.starts_with("mistral") {
        "openai/mistral"
    } else if m.contains('/') || m.starts_with("qwen") || m.starts_with("llama") {
        "groq"
    } else if m.starts_with("glm") || m.starts_with("gemma") || m.starts_with("minimax") {
        "sambanova"
    } else if m.contains("embed") || m.contains("nomic") || m.contains("bge") {
        "embed"
    } else {
        "local"
    }
}

/// Requests/día estimados del free tier por provider.
/// DEFAULTS CONSERVADORES — son estimaciones, no límites oficiales.
/// Override por env: BYEBUT_QUOTA_GROQ_RPD, BYEBUT_QUOTA_GEMINI_RPD, etc.
fn quota_rpd(provider: &str) -> Option<u64> {
    let env_name = format!(
        "BYEBUT_QUOTA_{}_RPD",
        provider.to_uppercase().replace(['/', '-'], "_")
    );
    if let Ok(v) = std::env::var(&env_name) {
        if let Ok(n) = v.trim().parse::<u64>() {
            return Some(n);
        }
    }
    match provider {
        "groq" => Some(1_000),
        "gemini" => Some(1_500),
        "xai" => Some(200),
        // deepseek/sambanova/openai/mistral: sin free tier confiable → None
        // (se reportan consumo pero sin semáforo de cuota).
        _ => None,
    }
}

// ─── Reporte ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize)]
pub struct ProviderSense {
    pub provider: String,
    /// Requests que pegaron al provider remoto (excluye cache_hit).
    pub requests: u64,
    pub cache_hits: u64,
    pub errors: u64,
    pub prompt_tokens: u64,
    pub completion_tokens: u64,
    pub avg_latency_ms: f64,
    /// requests/día estimados del free tier (None = sin cuota conocida).
    pub quota_rpd_est: Option<u64>,
    /// requests hoy / estimado (0..1+; None si no hay cuota configurada).
    pub quota_used_today_frac: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ModelSense {
    pub model: String,
    pub provider: String,
    pub requests: u64,
    pub errors: u64,
    pub cache_hits: u64,
    pub prompt_tokens: u64,
    pub completion_tokens: u64,
    pub avg_latency_ms: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskTypeSense {
    pub task_type: String,
    pub requests: u64,
    pub errors: u64,
    pub cache_hits: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct BatteryCoverage {
    pub total_records: u64,
    pub non_selfplay_records: u64,
    pub sft_records: u64,
    pub last_24h_records: u64,
    /// Dominios estratégicos/reales con menos records (excluye selfplay:*).
    pub weakest_domains: Vec<(String, u64)>,
    pub domain_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct Finding {
    pub severity: String, // "info" | "warn" | "critical"
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RagAgentImpact {
    pub agent: String,
    pub injected_tasks: u64,
    pub injected_success_rate: Option<f64>,
    pub baseline_tasks: u64,
    pub baseline_success_rate: Option<f64>,
}

/// Impacto de la inyección de conocimiento (battery push) sobre outcomes
/// reales — join rag_usage.jsonl × agent_perf.jsonl por task_id.
#[derive(Debug, Clone, Serialize)]
pub struct RagImpact {
    pub injected_tasks: u64,
    pub injected_success_rate: Option<f64>,
    pub injected_avg_ms: Option<f64>,
    pub baseline_tasks: u64,
    pub baseline_success_rate: Option<f64>,
    pub baseline_avg_ms: Option<f64>,
    pub per_agent: Vec<RagAgentImpact>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SenseReport {
    pub generated_at: String,
    pub window_hours: u64,
    pub db_path: String,
    pub db_missing: bool,
    pub providers: Vec<ProviderSense>,
    pub top_models: Vec<ModelSense>,
    pub task_types: Vec<TaskTypeSense>,
    pub cache: CacheSense,
    pub battery: Option<BatteryCoverage>,
    pub rag_impact: Option<RagImpact>,
    pub findings: Vec<Finding>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CacheSense {
    pub entries: u64,
    pub total_hits: u64,
    /// hits / (hits + requests remotos) en la ventana — ahorro real del gate.
    pub hit_rate: Option<f64>,
}

fn manifest_strategic_domains() -> Vec<String> {
    let candidates = [
        PathBuf::from(".harness/knowledge-domains.json"),
        PathBuf::from("../.harness/knowledge-domains.json"),
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join(".harness")
            .join("knowledge-domains.json"),
    ];
    for p in candidates {
        if let Ok(raw) = std::fs::read_to_string(&p) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                if let Some(domains) = val.get("domains").and_then(|d| d.as_object()) {
                    return domains.keys().cloned().collect();
                }
            }
        }
    }
    vec![]
}

fn rfc3339_cutoff(hours: u64) -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64 - (hours as i64) * 3600)
        .unwrap_or(0);
    chrono::DateTime::from_timestamp(secs, 0)
        .map(|dt| dt.to_rfc3339())
        .unwrap_or_default()
}

fn now_rfc3339() -> String {
    chrono::DateTime::from_timestamp(
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0),
        0,
    )
    .map(|dt| dt.to_rfc3339())
    .unwrap_or_default()
}

/// Sentido completo con cache en RAM (TTL 60s) para evitar I/O SQLite +
/// JSONL repetido en el hot path de `GET /api/v1/battery/sense` (pasaba >5s).
pub fn sense_once_cached(window_hours: u64, force_fresh: bool) -> SenseReport {
    static SENSE_CACHE: std::sync::OnceLock<
        std::sync::Mutex<std::collections::HashMap<u64, (std::time::Instant, SenseReport)>>,
    > = std::sync::OnceLock::new();
    const TTL_SECS: u64 = 60;

    let cache = SENSE_CACHE.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()));
    if !force_fresh {
        if let Ok(guard) = cache.lock() {
            if let Some((at, rep)) = guard.get(&window_hours) {
                if at.elapsed().as_secs() < TTL_SECS {
                    return rep.clone();
                }
            }
        }
    }
    let fresh = sense_once(window_hours);
    if let Ok(mut guard) = cache.lock() {
        guard.insert(window_hours, (std::time::Instant::now(), fresh.clone()));
    }
    fresh
}

/// Sentido completo — sincrónico (SQLite local, ms). Lo usa el endpoint
/// y el loop; no hace I/O de red.
pub fn sense_once(window_hours: u64) -> SenseReport {
    let cutoff = rfc3339_cutoff(window_hours);
    let cutoff_today = rfc3339_cutoff(0)
        .split('T')
        .next()
        .unwrap_or("")
        .to_string();

    let mut report = SenseReport {
        generated_at: now_rfc3339(),
        window_hours,
        db_path: String::new(),
        db_missing: true,
        providers: vec![],
        top_models: vec![],
        task_types: vec![],
        cache: CacheSense {
            entries: 0,
            total_hits: 0,
            hit_rate: None,
        },
        battery: None,
        rag_impact: None,
        findings: vec![],
    };

    // ── Battery coverage (prioriza dominios del manifiesto, excluye selfplay:*) ──
    let stats = rust_shared_modules::learning::BatteryStats::collect_default();
    let non_selfplay_records: u64 = stats
        .by_domain
        .iter()
        .filter(|(d, _)| !d.starts_with("selfplay:") && !d.starts_with("prediction:feedback:selfplay:"))
        .map(|(_, c)| *c)
        .sum();
    let manifest_domains = manifest_strategic_domains();
    let mut weakest: Vec<(String, u64)> = if !manifest_domains.is_empty() {
        manifest_domains
            .into_iter()
            .map(|d| {
                let c = stats.by_domain.get(&d).copied().unwrap_or(0);
                (d, c)
            })
            .collect()
    } else {
        stats
            .by_domain
            .iter()
            .filter(|(d, _)| {
                !d.starts_with("selfplay:") && !d.starts_with("prediction:feedback:selfplay:")
            })
            .map(|(d, c)| (d.clone(), *c))
            .collect()
    };
    weakest.sort_by_key(|(_, c)| *c);
    weakest.truncate(5);
    report.battery = Some(BatteryCoverage {
        total_records: stats.total_records,
        non_selfplay_records,
        sft_records: stats.sft_records,
        last_24h_records: stats.last_24h_records,
        weakest_domains: weakest,
        domain_count: stats.by_domain.len(),
    });

    // ── Impacto del battery push (rag_usage × agent_perf por task_id) ──
    report.rag_impact = rag_impact_once();
    if let Some(ri) = &report.rag_impact {
        if ri.injected_tasks >= 10 {
            if let (Some(i), Some(b)) = (ri.injected_success_rate, ri.baseline_success_rate) {
                if i + 0.10 < b {
                    report.findings.push(Finding {
                        severity: "warn".into(),
                        code: "rag_injection_negative".into(),
                        message: format!(
                            "tasks con inyección: {:.0}% éxito vs {:.0}% baseline — el few-shot puede estar degradando",
                            i * 100.0,
                            b * 100.0
                        ),
                    });
                } else if i > b + 0.05 {
                    report.findings.push(Finding {
                        severity: "info".into(),
                        code: "rag_injection_positive".into(),
                        message: format!(
                            "tasks con inyección: {:.0}% éxito vs {:.0}% baseline — el battery push está ayudando",
                            i * 100.0,
                            b * 100.0
                        ),
                    });
                }
            }
        }
    }

    // ── Tráfico LLM ──
    let Some(db) = llm_db_path() else {
        report.findings.push(Finding {
            severity: "warn".into(),
            code: "llm_db_missing".into(),
            message: "llm_sidecar.db no encontrada — sin datos de tráfico LLM".into(),
        });
        return report;
    };
    report.db_path = db.display().to_string();
    report.db_missing = false;

    let conn = match Connection::open(&db) {
        Ok(c) => c,
        Err(e) => {
            report.findings.push(Finding {
                severity: "warn".into(),
                code: "llm_db_open_error".into(),
                message: format!("no se pudo abrir {}: {}", db.display(), e),
            });
            return report;
        }
    };

    // Por modelo+status en la ventana.
    let mut model_map: BTreeMap<(String, String), ModelAgg> = BTreeMap::new();
    let mut task_map: BTreeMap<(String, String), TaskAgg> = BTreeMap::new();
    let mut provider_map: BTreeMap<String, ProviderAgg> = BTreeMap::new();

    let rows = conn
        .prepare(
            "SELECT model, endpoint, status, task_type, COUNT(*), \
             COALESCE(SUM(prompt_tokens),0), COALESCE(SUM(completion_tokens),0), \
             COALESCE(AVG(latency_ms),0) \
             FROM llm_requests WHERE created_at >= ?1 \
             GROUP BY model, endpoint, status, task_type",
        )
        .and_then(|mut s| {
            s.query_map([&cutoff], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, Option<String>>(3)?,
                    r.get::<_, i64>(4)?,
                    r.get::<_, i64>(5)?,
                    r.get::<_, i64>(6)?,
                    r.get::<_, f64>(7)?,
                ))
            })
            .map(|it| it.filter_map(|r| r.ok()).collect::<Vec<_>>())
        });

    let Ok(rows) = rows else {
        report.findings.push(Finding {
            severity: "warn".into(),
            code: "llm_db_query_error".into(),
            message: "query a llm_requests falló (¿schema viejo?)".into(),
        });
        return report;
    };

    for (model, _endpoint, status, task_type, n, pt, ct, lat) in rows {
        let n = n.max(0) as u64;
        let is_hit = status == "cache_hit";
        let is_err = matches!(status.as_str(), "remote_error" | "runner_error" | "error");
        let provider = provider_of_model(&model).to_string();

        let m = model_map
            .entry((model.clone(), status.clone()))
            .or_default();
        m.requests += n;
        m.errors += if is_err { n } else { 0 };
        m.cache_hits += if is_hit { n } else { 0 };
        m.prompt_tokens += pt.max(0) as u64;
        m.completion_tokens += ct.max(0) as u64;
        m.lat_sum += lat * n as f64;
        m.lat_n += n;

        if let Some(tt) = task_type.filter(|t| !t.trim().is_empty()) {
            let t = task_map.entry((tt, status.clone())).or_default();
            t.requests += n;
            t.errors += if is_err { n } else { 0 };
            t.cache_hits += if is_hit { n } else { 0 };
        }

        // Quota: solo requests que pegaron al provider (no cache, no errores
        // de runner local — esos nunca salieron a la API).
        let p = provider_map.entry(provider.clone()).or_default();
        if is_hit {
            p.cache_hits += n;
        } else if !is_err {
            p.requests += n;
        }
        if is_err {
            p.errors += n;
        }
        p.prompt_tokens += pt.max(0) as u64;
        p.completion_tokens += ct.max(0) as u64;
        p.lat_sum += lat * n as f64;
        p.lat_n += n;
    }

    // Requests hoy por provider (para cuota diaria) — query aparte porque el
    // cutoff es distinto (medianoche UTC vs ventana móvil).
    let mut today_map: BTreeMap<String, u64> = BTreeMap::new();
    if let Ok(mut stmt) = conn.prepare(
        "SELECT model, COUNT(*) FROM llm_requests \
         WHERE created_at >= ?1 AND status NOT IN ('cache_hit','remote_error','runner_error','error') \
         GROUP BY model",
    ) {
        if let Ok(rows2) = stmt.query_map([&cutoff_today], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
        }) {
            for r in rows2.flatten() {
                *today_map.entry(provider_of_model(&r.0).to_string()).or_default() +=
                    r.1.max(0) as u64;
            }
        }
    }

    // Cache stats globales.
    if let Ok((entries, hits)) = conn.query_row(
        "SELECT COUNT(*), COALESCE(SUM(hits),0) FROM llm_cache",
        [],
        |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)),
    ) {
        report.cache.entries = entries.max(0) as u64;
        report.cache.total_hits = hits.max(0) as u64;
    }
    let remote_calls: u64 = provider_map.values().map(|p| p.requests).sum();
    let total_hits: u64 = provider_map.values().map(|p| p.cache_hits).sum();
    if remote_calls + total_hits > 0 {
        report.cache.hit_rate = Some(total_hits as f64 / (remote_calls + total_hits) as f64);
    }

    // ── Agregados finales ──
    let mut providers: Vec<ProviderSense> = provider_map
        .into_iter()
        .map(|(provider, a)| {
            let quota = quota_rpd(&provider);
            let used_today = today_map.get(&provider).copied().unwrap_or(0);
            ProviderSense {
                quota_used_today_frac: quota.map(|q| used_today as f64 / q.max(1) as f64),
                provider,
                requests: a.requests,
                cache_hits: a.cache_hits,
                errors: a.errors,
                prompt_tokens: a.prompt_tokens,
                completion_tokens: a.completion_tokens,
                avg_latency_ms: if a.lat_n > 0 {
                    a.lat_sum / a.lat_n as f64
                } else {
                    0.0
                },
                quota_rpd_est: quota,
            }
        })
        .collect();
    providers.sort_by(|a, b| b.requests.cmp(&a.requests));
    report.providers = providers;

    // Merge por modelo (un modelo puede tener varios statuses/endpoint).
    // Latencia: promedio ponderado por cantidad de requests.
    let mut merged: BTreeMap<String, ModelSense> = BTreeMap::new();
    for ((model, _status), a) in model_map {
        let provider = provider_of_model(&model).to_string();
        let e = merged.entry(model.clone()).or_insert(ModelSense {
            model,
            provider,
            requests: 0,
            errors: 0,
            cache_hits: 0,
            prompt_tokens: 0,
            completion_tokens: 0,
            avg_latency_ms: 0.0,
        });
        let lat = if a.lat_n > 0 {
            a.lat_sum / a.lat_n as f64
        } else {
            0.0
        };
        let prev_n = e.requests;
        let new_n = e.requests + a.requests;
        e.avg_latency_ms = if new_n > 0 {
            (e.avg_latency_ms * prev_n as f64 + lat * a.requests as f64) / new_n as f64
        } else {
            0.0
        };
        e.requests += a.requests;
        e.errors += a.errors;
        e.cache_hits += a.cache_hits;
        e.prompt_tokens += a.prompt_tokens;
        e.completion_tokens += a.completion_tokens;
    }
    let mut models: Vec<ModelSense> = merged.into_values().collect();
    models.sort_by(|a, b| b.requests.cmp(&a.requests));
    models.truncate(15);
    report.top_models = models;

    let mut tasks: BTreeMap<String, TaskTypeSense> = BTreeMap::new();
    for ((tt, _status), a) in task_map {
        let e = tasks.entry(tt.clone()).or_insert(TaskTypeSense {
            task_type: tt,
            requests: 0,
            errors: 0,
            cache_hits: 0,
        });
        e.requests += a.requests;
        e.errors += a.errors;
        e.cache_hits += a.cache_hits;
    }
    let mut tasks_vec: Vec<TaskTypeSense> = tasks.into_values().collect();
    tasks_vec.sort_by(|a, b| b.requests.cmp(&a.requests));
    report.task_types = tasks_vec;

    // ── Findings deterministas ──
    generate_findings(&mut report);
    report
}

#[derive(Default)]
struct ModelAgg {
    requests: u64,
    errors: u64,
    cache_hits: u64,
    prompt_tokens: u64,
    completion_tokens: u64,
    lat_sum: f64,
    lat_n: u64,
}

#[derive(Default)]
struct ProviderAgg {
    requests: u64,
    cache_hits: u64,
    errors: u64,
    prompt_tokens: u64,
    completion_tokens: u64,
    lat_sum: f64,
    lat_n: u64,
}

#[derive(Default)]
struct TaskAgg {
    requests: u64,
    errors: u64,
    cache_hits: u64,
}

fn generate_findings(report: &mut SenseReport) {
    // Cuota al límite.
    for p in &report.providers {
        if let Some(frac) = p.quota_used_today_frac {
            if frac >= 1.0 {
                report.findings.push(Finding {
                    severity: "critical".into(),
                    code: "quota_exceeded".into(),
                    message: format!(
                        "{} superó la cuota diaria estimada ({:.0}%) — requests remotos pueden empezar a fallar 429",
                        p.provider,
                        frac * 100.0
                    ),
                });
            } else if frac >= 0.8 {
                report.findings.push(Finding {
                    severity: "warn".into(),
                    code: "quota_high".into(),
                    message: format!(
                        "{} al {:.0}% de la cuota diaria estimada — conviene rutar carga al otro provider o confiar en cache",
                        p.provider,
                        frac * 100.0
                    ),
                });
            }
        }
        // Tasa de error alta.
        let total = p.requests + p.errors;
        if total >= 10 && p.errors as f64 / total as f64 > 0.15 {
            report.findings.push(Finding {
                severity: "warn".into(),
                code: "provider_error_rate".into(),
                message: format!(
                    "{} con {:.0}% de errores en la ventana ({} de {}) — revisar key/modelo",
                    p.provider,
                    p.errors as f64 / total as f64 * 100.0,
                    p.errors,
                    total
                ),
            });
        }
    }
    // Cache hit-rate bajo sostenido = oportunidad de ahorro.
    if let Some(rate) = report.cache.hit_rate {
        if report.cache.entries > 50 && rate < 0.2 {
            report.findings.push(Finding {
                severity: "info".into(),
                code: "cache_underused".into(),
                message: format!(
                    "cache semántico con hit-rate {:.0}% sobre {} entries — las consultas se repiten poco; considerar prompts más canónicos para subir hits",
                    rate * 100.0,
                    report.cache.entries
                ),
            });
        }
    }
    // Dominios hambrientos de la battery.
    if let Some(b) = &report.battery {
        for (domain, count) in b.weakest_domains.iter().take(3) {
            if *count <= 2 {
                report.findings.push(Finding {
                    severity: "info".into(),
                    code: "domain_starved".into(),
                    message: format!(
                        "dominio '{}' con solo {} records — candidato para battery regulator o destilación",
                        domain, count
                    ),
                });
            }
        }
    }
    // Tráfico LLM nulo = sensores ciegos.
    let total_requests: u64 = report
        .providers
        .iter()
        .map(|p| p.requests + p.cache_hits + p.errors)
        .sum();
    if total_requests == 0 && !report.db_missing {
        report.findings.push(Finding {
            severity: "info".into(),
            code: "no_llm_traffic".into(),
            message:
                "sin requests LLM en la ventana — los agentes no están consumiendo modelos remotos"
                    .into(),
        });
    }
}

// ─── Impacto del battery push (rag_usage × agent_perf) ──────────────────────
//
// Join por task_id: rag_usage.jsonl graba qué ejemplos canónicos se
// inyectaron (caller="auto:<Agente>", task_id desde 2026-11-28) y
// agent_perf.jsonl graba el outcome real (success + latencia). Compara
// tareas CON inyección vs SIN inyección del mismo agente — es la primera
// medición real de si el few-shot canónico ayuda o molesta.

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn read_jsonl(path: &PathBuf) -> Vec<serde_json::Value> {
    let Ok(content) = std::fs::read_to_string(path) else {
        return vec![];
    };
    content
        .lines()
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect()
}

#[derive(Default)]
struct OutcomeBucket {
    tasks: u64,
    successes: u64,
    total_ms: u64,
}

impl OutcomeBucket {
    fn success_rate(&self) -> Option<f64> {
        (self.tasks > 0).then(|| self.successes as f64 / self.tasks as f64)
    }
    fn avg_ms(&self) -> Option<f64> {
        (self.tasks > 0).then(|| self.total_ms as f64 / self.tasks as f64)
    }
}

fn rag_impact_once() -> Option<RagImpact> {
    let usage_path = repo_root()
        .join(".agents")
        .join("training")
        .join("rag_usage.jsonl");
    let perf_path = std::env::var("BYEBUT_AGENT_PERF_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("./data/agent_perf.jsonl"));
    let usage = read_jsonl(&usage_path);
    let perf = read_jsonl(&perf_path);
    if usage.is_empty() || perf.is_empty() {
        return None;
    }

    // task_id → agente que recibió inyección (caller "auto:<Agent>").
    let mut injected: std::collections::HashMap<String, String> = std::collections::HashMap::new();
    for u in &usage {
        let tid = u.get("task_id").and_then(|v| v.as_str()).unwrap_or("");
        let caller = u.get("caller").and_then(|v| v.as_str()).unwrap_or("");
        if tid.is_empty() || !caller.starts_with("auto:") {
            continue;
        }
        let agent = caller.trim_start_matches("auto:").to_string();
        injected.entry(tid.to_string()).or_insert(agent);
    }
    if injected.is_empty() {
        return None;
    }

    // Buckets globales y por agente: con-inyección vs baseline.
    let mut g_inj = OutcomeBucket::default();
    let mut g_base = OutcomeBucket::default();
    let mut per_agent: std::collections::HashMap<String, (OutcomeBucket, OutcomeBucket)> =
        std::collections::HashMap::new();

    for p in &perf {
        let tid = p.get("task_id").and_then(|v| v.as_str()).unwrap_or("");
        let agent = p
            .get("agent_name")
            .and_then(|v| v.as_str())
            .unwrap_or("?")
            .to_string();
        let success = p.get("success").and_then(|v| v.as_bool()).unwrap_or(false);
        let ms = p
            .get("execution_time_ms")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let agent_key = injected.get(tid);

        let bump = |b: &mut OutcomeBucket| {
            b.tasks += 1;
            if success {
                b.successes += 1;
            }
            b.total_ms += ms;
        };
        match agent_key {
            Some(_) => {
                bump(&mut g_inj);
                bump(&mut per_agent.entry(agent).or_default().0);
            }
            None => {
                bump(&mut g_base);
                bump(&mut per_agent.entry(agent).or_default().1);
            }
        }
    }

    let mut agents: Vec<RagAgentImpact> = per_agent
        .into_iter()
        .map(|(agent, (inj, base))| RagAgentImpact {
            agent,
            injected_tasks: inj.tasks,
            injected_success_rate: inj.success_rate(),
            baseline_tasks: base.tasks,
            baseline_success_rate: base.success_rate(),
        })
        .filter(|a| a.injected_tasks > 0 || a.baseline_tasks > 0)
        .collect();
    agents.sort_by_key(|a| std::cmp::Reverse(a.injected_tasks + a.baseline_tasks));
    agents.truncate(10);

    Some(RagImpact {
        injected_tasks: g_inj.tasks,
        injected_success_rate: g_inj.success_rate(),
        injected_avg_ms: g_inj.avg_ms(),
        baseline_tasks: g_base.tasks,
        baseline_success_rate: g_base.success_rate(),
        baseline_avg_ms: g_base.avg_ms(),
        per_agent: agents,
    })
}

// ─── Fase B: actuar sobre los findings ──────────────────────────────────────
//
// Los sentidos detectan; esto actúa. Dos frentes:
//
// 1. `domain_starved` → research web (mismo fast-path que el regulator,
//    sin LLM) + record al corpus canónico en ESE dominio. El regulator
//    solo mira su watchlist estratégica fija; esto ataca la hambruna
//    real medida sobre los 414 dominios del dataset.
// 2. `quota_high` / `provider_error_rate` → recomendaciones deterministas
//    de routing (el re-routing dinámico es Fase C; acá se emite la
//    recomendación con evidencia, no se toca config en caliente).

#[derive(Debug, Clone, Serialize)]
pub struct ActReport {
    pub acted_at: String,
    pub domains_attempted: usize,
    pub recorded: usize,
    pub deduplicated: usize,
    pub errors: Vec<String>,
    /// Recomendaciones de routing/confiabilidad derivadas de findings.
    pub recommendations: Vec<String>,
    pub skipped_reason: Option<String>,
}

/// "agent:AccessibilityTestAgent" → "Accessibility Test Agent" —
/// keywords de búsqueda legibles para dominios con namespace `x:y`.
fn domain_keywords(domain: &str) -> String {
    let last = domain.rsplit(':').next().unwrap_or(domain).trim();
    let mut out = String::with_capacity(last.len() + 8);
    let mut prev_lower = false;
    for c in last.chars() {
        if c.is_ascii_uppercase() && prev_lower {
            out.push(' ');
        }
        prev_lower = c.is_ascii_lowercase() || c.is_ascii_digit();
        out.push(c);
    }
    out
}

/// Un ciclo de acción sobre un SenseReport. `max_domains` capea cuántos
/// dominios hambrientos se investigan por ciclo (research web no es gratis
/// en tiempo — cada dominio es una query multi-provider).
pub async fn act_once(report: &SenseReport, max_domains: usize) -> ActReport {
    let mut act = ActReport {
        acted_at: now_rfc3339(),
        domains_attempted: 0,
        recorded: 0,
        deduplicated: 0,
        errors: vec![],
        recommendations: vec![],
        skipped_reason: None,
    };

    // Dominios hambrientos: bottom de cobertura con <= 2 records.
    let starved: Vec<String> = report
        .battery
        .as_ref()
        .map(|b| {
            b.weakest_domains
                .iter()
                .filter(|(_, c)| *c <= 2)
                .map(|(d, _)| d.clone())
                .take(max_domains)
                .collect()
        })
        .unwrap_or_default();

    let client = crate::prediction_modules::web_research::WebResearchClient::new();
    let recorder = rust_shared_modules::learning::BatteryRecorder::new();

    for domain in &starved {
        act.domains_attempted += 1;
        let keywords = domain_keywords(domain);
        let sources = client.research(&keywords).await;
        if sources.is_empty() {
            act.errors.push(format!("{}: sin fuentes web", domain));
            continue;
        }
        let digest = crate::prediction_modules::battery_regulator::build_regulated_digest(
            &keywords, domain, &sources,
        );
        let mut entry = rust_shared_modules::learning::BatteryEntry::new(
            "battery_sense_act.jsonl",
            domain,
            &format!("Investigación por sentidos: {}", keywords),
            digest,
        );
        entry.confidence = 0.4;
        entry.source = "automated".to_string();
        entry.metadata = serde_json::json!({
            "type": "battery_sense_act",
            "sources_retrieved": sources.len(),
            "sense": "battery_sense",
        });
        match recorder.record(&entry) {
            Ok(outcome) => {
                if outcome.deduplicated {
                    act.deduplicated += 1;
                } else {
                    act.recorded += 1;
                }
            }
            Err(e) => act.errors.push(format!("{}: {}", domain, e)),
        }
    }

    // Recomendaciones deterministas desde findings de infra.
    for f in &report.findings {
        match f.code.as_str() {
            "quota_high" | "quota_exceeded" => {
                // Sugerir el otro free-tier como destino del overflow.
                let alt = if f.message.contains("groq") {
                    "gemini-flash-lite-latest"
                } else if f.message.contains("gemini") {
                    "openai/gpt-oss-20b"
                } else {
                    "gemini-flash-lite-latest"
                };
                act.recommendations.push(format!(
                    "{} — considerar rutear task_types no urgentes a {} hasta que libere cuota",
                    f.message, alt
                ));
            }
            "provider_error_rate" => {
                act.recommendations.push(format!(
                    "{} — verificar API key y catálogo de modelos del provider antes de seguir rutando carga",
                    f.message
                ));
            }
            _ => {}
        }
    }

    if act.domains_attempted == 0 && act.recommendations.is_empty() {
        act.skipped_reason = Some("sin dominios hambrientos ni findings accionables".into());
    }
    act
}

// ─── Loop periódico ─────────────────────────────────────────────────────────

/// Loop de sensing — corre `sense_once` cada `interval` y deja el último
/// reporte en `.agents/state/battery_sense_latest.json` + log INFO.
/// El primer ciclo corre después del primer intervalo (no al boot).
pub async fn run_loop(interval_secs: u64) {
    // Fase B — acción sobre findings, con su propio intervalo (default 6h,
    // alineado al regulator). BYEBUT_BATTERY_ACT=off la desactiva.
    let act_enabled = std::env::var("BYEBUT_BATTERY_ACT")
        .map(|v| {
            !matches!(
                v.trim().to_lowercase().as_str(),
                "off" | "0" | "false" | "no"
            )
        })
        .unwrap_or(true);
    let act_interval = std::env::var("BYEBUT_BATTERY_ACT_SECS")
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(21_600);
    let act_max_domains = std::env::var("BYEBUT_BATTERY_ACT_MAX_DOMAINS")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(2);
    let mut last_act = std::time::Instant::now();

    let mut ticker = tokio::time::interval(std::time::Duration::from_secs(interval_secs));
    ticker.tick().await; // consume el tick inmediato
    loop {
        ticker.tick().await;
        let report = sense_once_cached(24, true);
        let critical = report
            .findings
            .iter()
            .filter(|f| f.severity == "critical")
            .count();
        let warns = report
            .findings
            .iter()
            .filter(|f| f.severity == "warn")
            .count();
        tracing::info!(
            "[BatterySense] providers={} models={} tasks={} cache_hit_rate={:?} battery_records={} findings(critical={},warn={})",
            report.providers.len(),
            report.top_models.len(),
            report.task_types.len(),
            report.cache.hit_rate,
            report.battery.as_ref().map(|b| b.total_records).unwrap_or(0),
            critical,
            warns
        );
        for f in &report.findings {
            match f.severity.as_str() {
                "critical" => tracing::error!("[BatterySense] {} {}", f.code, f.message),
                "warn" => tracing::warn!("[BatterySense] {} {}", f.code, f.message),
                _ => tracing::info!("[BatterySense] {} {}", f.code, f.message),
            }
        }
        persist_latest(&report);

        // Fase B: actuar si venció el intervalo de acción.
        if act_enabled && last_act.elapsed().as_secs() >= act_interval {
            let act = act_once(&report, act_max_domains).await;
            tracing::info!(
                "[BatteryAct] domains={} recorded={} dedup={} errors={} recs={}",
                act.domains_attempted,
                act.recorded,
                act.deduplicated,
                act.errors.len(),
                act.recommendations.len()
            );
            for r in &act.recommendations {
                tracing::info!("[BatteryAct] rec: {}", r);
            }
            persist_act(&act);
            last_act = std::time::Instant::now();
        }
    }
}

/// Último ActReport a `.agents/state/battery_act_latest.json`.
fn persist_act(act: &ActReport) {
    let state_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state");
    let _ = std::fs::create_dir_all(&state_dir);
    if let Ok(json) = serde_json::to_string_pretty(act) {
        let _ = std::fs::write(state_dir.join("battery_act_latest.json"), json);
    }
}

/// Último reporte a `.agents/state/battery_sense_latest.json` — consumible
/// por otros sidecars/agentes sin pegarle al endpoint.
fn persist_latest(report: &SenseReport) {
    let state_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state");
    let _ = std::fs::create_dir_all(&state_dir);
    let path = state_dir.join("battery_sense_latest.json");
    if let Ok(json) = serde_json::to_string_pretty(report) {
        let _ = std::fs::write(&path, json);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sense_once_cached_returns_valid_report_and_caches_window() {
        let first = sense_once_cached(12, true);
        let second = sense_once_cached(12, false);
        assert_eq!(first.window_hours, 12);
        assert_eq!(second.window_hours, 12);
        assert_eq!(first.generated_at, second.generated_at);
    }
}
