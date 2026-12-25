//! Battery Regulator — la batería con regulador.
//!
//! Loop de balanceo del knowledge flywheel: lee `BatteryStats`, detecta
//! dominios estratégicos con pocos registros SFT y dispara research web
//! (fast-path, sin LLM) para generar ejemplos que los.
//!
//! Config por env:
//! - `BYEBUT_BATTERY_REGULATOR` — "off"/"0"/"false" desactiva (default: on).
//! - `BYEBUT_BATTERY_INTERVAL_SECS` — período del ciclo (default 21600 = 6h).
//! - `BYEBUT_BATTERY_MIN_DOMAIN` — mínimo de registros por dominio (default 3).
//! - `BYEBUT_BATTERY_MAX_QUERIES` — research queries por ciclo (default 2).
//! - `BYEBUT_BATTERY_DOMAINS` — watchlist override, separada por `;` o `,`
//!   (formato `domain=keywords de búsqueda`; sin `=` usa el dominio como query).
//!
//! Cada ciclo escribe en `self_generated/battery_regulated.jsonl` con
//! `domain` = dominio objetivo (así `by_domain` se equilibra de verdad) y
//! `source: "automated"`, confidence 0.4 (digest determinista, no LLM).

use rust_shared_modules::learning::{BatteryEntry, BatteryRecorder, BatteryStats};
use serde::Serialize;

/// Dominio estratégico → keywords de búsqueda web.
/// Verticales ByeBut priorizadas (portfolio/ANII): ESG, wellness,
/// construction AI, marketing, prediction agents, fusion, blockchain,
/// nuclear, Code Clone Army.
const DEFAULT_WATCHLIST: &[(&str, &str)] = &[
    (
        "vertical:esg",
        "ESG reporting standards carbon credits verification 2026",
    ),
    (
        "vertical:parental-control",
        "parental control software market AI features 2026",
    ),
    (
        "vertical:digital-wellness",
        "digital wellness app market screen time 2026",
    ),
    (
        "vertical:construction-ai",
        "construction AI software market adoption 2026",
    ),
    (
        "vertical:marketing-autonomy",
        "autonomous marketing agent platforms 2026",
    ),
    (
        "agents:prediction",
        "LLM prediction agents forecasting benchmarks 2026",
    ),
    (
        "agents:fusion-engines",
        "neural procedural generation reaction diffusion 2026",
    ),
    (
        "blockchain:l1",
        "layer 1 blockchain consensus proof of impact 2026",
    ),
    (
        "nuclear:energy",
        "nuclear energy SMR carbon free baseload 2026",
    ),
    (
        "product:code-clone-army",
        "code clone SaaS productized engineering tools 2026",
    ),
];

/// Carga la watchlist desde `.harness/knowledge-domains.json` (SSOT) con
/// fallback seguro a `DEFAULT_WATCHLIST`.
fn load_manifest_watchlist() -> Vec<(String, String)> {
    let candidates = [
        std::path::PathBuf::from(".harness/knowledge-domains.json"),
        std::path::PathBuf::from("../.harness/knowledge-domains.json"),
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join(".harness")
            .join("knowledge-domains.json"),
    ];
    for path in candidates {
        let Ok(raw) = std::fs::read_to_string(&path) else {
            continue;
        };
        let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else {
            continue;
        };
        let Some(domains) = val.get("domains").and_then(|d| d.as_object()) else {
            continue;
        };
        let mut out = Vec::new();
        for (domain, cfg) in domains {
            let kws: Vec<&str> = cfg
                .get("keywords")
                .and_then(|k| k.as_array())
                .map(|arr| arr.iter().filter_map(|v| v.as_str()).take(4).collect())
                .unwrap_or_default();
            if kws.is_empty() {
                continue;
            }
            out.push((domain.clone(), kws.join(" ")));
        }
        if !out.is_empty() {
            return out;
        }
    }
    DEFAULT_WATCHLIST
        .iter()
        .map(|(d, q)| (d.to_string(), q.to_string()))
        .collect()
}

fn cursor_path() -> std::path::PathBuf {
    std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("battery_regulator_cursor.json")
}

fn load_cursor() -> usize {
    std::fs::read_to_string(cursor_path())
        .ok()
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
        .and_then(|v| v.get("cursor").and_then(|c| c.as_u64()))
        .map(|c| c as usize)
        .unwrap_or(0)
}

fn save_cursor(cursor: usize) {
    let p = cursor_path();
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(
        &p,
        serde_json::json!({
            "cursor": cursor,
            "updated_at": chrono::Utc::now().to_rfc3339(),
        })
        .to_string(),
    );
}

#[derive(Debug, Clone)]
pub struct RegulatorConfig {
    pub enabled: bool,
    pub interval_secs: u64,
    pub min_domain_records: u64,
    pub max_queries_per_cycle: usize,
    /// (domain, search keywords)
    pub watchlist: Vec<(String, String)>,
}

impl RegulatorConfig {
    pub fn from_env() -> Self {
        let enabled = std::env::var("BYEBUT_BATTERY_REGULATOR")
            .map(|v| {
                !matches!(
                    v.trim().to_lowercase().as_str(),
                    "off" | "0" | "false" | "no"
                )
            })
            .unwrap_or(true);
        let interval_secs = std::env::var("BYEBUT_BATTERY_INTERVAL_SECS")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(21_600);
        let min_domain_records = std::env::var("BYEBUT_BATTERY_MIN_DOMAIN")
            .ok()
            .and_then(|v| v.parse::<u64>().ok())
            .unwrap_or(6);
        let max_queries_per_cycle = std::env::var("BYEBUT_BATTERY_MAX_QUERIES")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(3);
        let watchlist = std::env::var("BYEBUT_BATTERY_DOMAINS")
            .ok()
            .map(|raw| parse_watchlist(&raw))
            .filter(|w| !w.is_empty())
            .unwrap_or_else(load_manifest_watchlist);
        Self {
            enabled,
            interval_secs,
            min_domain_records,
            max_queries_per_cycle,
            watchlist,
        }
    }
}

/// Parsea `dominio=keywords;dominio2=keywords2` o lista simple de dominios.
fn parse_watchlist(raw: &str) -> Vec<(String, String)> {
    raw.split([';', ','])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|part| {
            if let Some((d, q)) = part.split_once('=') {
                (d.trim().to_string(), q.trim().to_string())
            } else {
                (part.to_string(), part.to_string())
            }
        })
        .collect()
}

#[derive(Debug, Clone, Serialize)]
pub struct RegulatorReport {
    pub domains_checked: usize,
    /// Dominios bajo el mínimo (domain, count, min).
    pub domains_deficient: Vec<(String, u64, u64)>,
    pub queries_run: usize,
    pub recorded: usize,
    pub deduplicated: usize,
    pub errors: Vec<String>,
    pub skipped_reason: Option<String>,
}

/// Un ciclo de balanceo. `force_domains` (endpoint manual) limita la
/// watchlist; `None` usa la config completa.
pub async fn balance_once(
    cfg: &RegulatorConfig,
    force_domains: Option<Vec<String>>,
) -> RegulatorReport {
    if !cfg.enabled && force_domains.is_none() {
        return RegulatorReport {
            domains_checked: 0,
            domains_deficient: vec![],
            queries_run: 0,
            recorded: 0,
            deduplicated: 0,
            errors: vec![],
            skipped_reason: Some("regulator disabled (BYEBUT_BATTERY_REGULATOR=off)".into()),
        };
    }

    let stats = BatteryStats::collect_default();
    let watchlist: Vec<(String, String)> = match &force_domains {
        Some(domains) => cfg
            .watchlist
            .iter()
            .filter(|(d, _)| domains.iter().any(|fd| fd == d))
            .cloned()
            .collect(),
        None => {
            // Rotación persistida por cursor: evita atascarse siempre en los
            // mismos 2 dominios ya deduplicados ciclo tras ciclo.
            let len = cfg.watchlist.len();
            if len == 0 {
                vec![]
            } else {
                let start = load_cursor() % len;
                let mut rotated = Vec::with_capacity(len);
                for i in 0..len {
                    rotated.push(cfg.watchlist[(start + i) % len].clone());
                }
                rotated
            }
        }
    };

    let mut report = RegulatorReport {
        domains_checked: watchlist.len(),
        domains_deficient: vec![],
        queries_run: 0,
        recorded: 0,
        deduplicated: 0,
        errors: vec![],
        skipped_reason: None,
    };

    let client = crate::prediction_modules::web_research::WebResearchClient::new();
    let recorder = BatteryRecorder::new();

    for (domain, keywords) in watchlist {
        if report.queries_run >= cfg.max_queries_per_cycle {
            break;
        }
        let count = stats.by_domain.get(&domain).copied().unwrap_or(0);
        if count >= cfg.min_domain_records {
            continue;
        }
        report
            .domains_deficient
            .push((domain.clone(), count, cfg.min_domain_records));

        // Research web real (19 proveedores públicos, mejor esfuerzo).
        let sources = client.research(&keywords).await;
        report.queries_run += 1;
        if sources.is_empty() {
            report.errors.push(format!("{}: sin fuentes web", domain));
            continue;
        }

        // Digest determinista — mismo principio que fast_interpretation del
        // research endpoint (sin generación LLM, ~ms).
        let digest = build_regulated_digest(&keywords, &domain, &sources);

        let mut entry = BatteryEntry::new(
            "battery_regulated.jsonl",
            &domain,
            &format!("Investigación regulada: {}", keywords),
            digest,
        );
        entry.confidence = 0.4;
        entry.source = "automated".to_string();
        entry.metadata = serde_json::json!({
            "type": "battery_regulated",
            "sources_retrieved": sources.len(),
            "regulator": "battery_regulator",
        });

        match recorder.record(&entry) {
            Ok(outcome) => {
                if outcome.deduplicated {
                    report.deduplicated += 1;
                } else {
                    report.recorded += 1;
                }
            }
            Err(e) => report.errors.push(format!("{}: {}", domain, e)),
        }
    }

    if report.domains_deficient.is_empty() && report.queries_run == 0 {
        report.skipped_reason = Some("all watchlist domains at minimum".into());
    }
    if force_domains.is_none() && !cfg.watchlist.is_empty() {
        let advance = report.queries_run.max(1);
        save_cursor((load_cursor() + advance) % cfg.watchlist.len());
    }
    report
}

/// Digest compacto de la evidencia — estructura equivalente al
/// fast-path del research endpoint pero autocontenida en el regulador.
/// `pub(crate)`: battery_sense::act_once lo reusa para dominios hambrientos
/// detectados por los sentidos (no solo la watchlist estratégica).
pub(crate) fn build_regulated_digest(
    keywords: &str,
    domain: &str,
    sources: &[crate::prediction_modules::validation::DataSource],
) -> serde_json::Value {
    let mut synthesis = format!(
        "[battery-regulator] Dominio '{}' — investigación automática sobre: {}\n\n",
        domain, keywords
    );
    for source in sources.iter().take(7) {
        synthesis.push_str(&format!("## {}\n", source.name));
        for dp in source.data_points.iter().take(5) {
            synthesis.push_str(&format!("- {}\n", dp.chars().take(200).collect::<String>()));
        }
        synthesis.push('\n');
    }
    synthesis.push_str(
        "NOTA: registro generado por el battery regulator (fast-path, sin LLM) \
         para balancear cobertura del dataset canónico.",
    );
    serde_json::json!({
        "mode": "battery_regulated",
        "model": "none",
        "synthesis": synthesis,
        "self_critique": "",
        "internal_context_used": false,
        "internal_examples_count": 0,
        "degraded": serde_json::Value::Null,
    })
}

/// Loop periódico — spawn una vez en main(). Duerme `interval` entre ciclos;
/// el primer ciclo corre después del primer intervalo (no al boot).
pub async fn run_loop(cfg: RegulatorConfig) {
    let mut ticker = tokio::time::interval(std::time::Duration::from_secs(cfg.interval_secs));
    ticker.tick().await; // consume el tick inmediato
    loop {
        ticker.tick().await;
        let report = balance_once(&cfg, None).await;
        // Métrica de masa crítica: records con confidence >= 0.7 (ground truth
        // y benchmarks verificados). Cuando llegue a ~2000 el dataset está
        // listo para el primer fine-tune de byebut-mistral.
        let (eligible, target, pct) =
            rust_shared_modules::learning::finetune_progress_default(2_000);
        tracing::info!(
            "[BatteryRegulator] checked={} deficient={} queries={} recorded={} dedup={} errors={} | finetune {} / {} ({:.0}%)",
            report.domains_checked,
            report.domains_deficient.len(),
            report.queries_run,
            report.recorded,
            report.deduplicated,
            report.errors.len(),
            eligible,
            target,
            pct * 100.0
        );
    }
}
