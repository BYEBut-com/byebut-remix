//! Adaptive Memory — "Peso Cero": fine-tuning funcional sin entrenar pesos.
//!
//! La knowledge battery (`.agents/training/canonical/self_generated/`) deja de
//! ser insumo pasivo de un fine-tune futuro y pasa a ser MEMORIA ACTIVA: las
//! respuestas verificadas (confidence >= umbral, tier verified/agent_reported,
//! output textual) se indexan por embedding y se sirven DIRECTAMENTE cuando
//! una query es semánticamente equivalente — sin llamar al LLM, en ~ms.
//!
//! Lo que un fine-tune de pesos haría (meter conocimiento en parámetros),
//! esto lo hace en inference time: el "modelo" es base + datastore verificado.
//! Cuando exista GPU, `battery/export/sft` sigue siendo el pipeline del LoRA
//! real — este módulo y ese export crecen del mismo dataset.
//!
//! Modos (`BYEBUT_AM_MODE`):
//! - `shadow` (default): loguea hits hipotéticos sin responder — sirve para
//!   calibrar el threshold con tráfico real antes de confiar en él.
//! - `live`: responde con el output almacenado cuando el coseno >= threshold.
//! - `off`: desactivado.
//!
//! Reglas de honestidad:
//! - Solo records con output de tipo STRING (respuestas naturales). Los
//!   outputs JSON de agentes (`agent:*`) quedan afuera — no son respuestas
//!   conversacionales.
//! - Dominios `selfplay:*` / `prediction:feedback:selfplay:*` excluidos: son
//!   métricas de performance, no conocimiento.
//! - `legitimacy_check` del battery se reutiliza (query>=10 chars, sin
//!   contaminación de benchmarks, sin simulated, confidence>=0.4).
//! - Hits y misses se loguean en `.agents/data/adaptive_memory/usage.jsonl`
//!   para auditoría — nada se sirve sin rastro.

use std::collections::HashMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::learning::{canonical_root, legitimacy_check, record_repo, repo_tag};
use crate::llm::canonical_rag::{cosine, ollama_embed};

// ─── Config por env ──────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum AmMode {
    Off,
    Shadow,
    Live,
}

fn am_mode() -> AmMode {
    match std::env::var("BYEBUT_AM_MODE")
        .unwrap_or_else(|_| "shadow".to_string())
        .trim()
        .to_lowercase()
        .as_str()
    {
        "live" | "on" | "1" | "true" => AmMode::Live,
        "off" | "0" | "false" | "disabled" => AmMode::Off,
        _ => AmMode::Shadow,
    }
}

fn am_threshold() -> f32 {
    std::env::var("BYEBUT_AM_THRESHOLD")
        .ok()
        .and_then(|v| v.parse::<f32>().ok())
        .filter(|v| (0.0..=1.0).contains(v))
        .unwrap_or(0.90)
}

fn am_min_confidence() -> f64 {
    std::env::var("BYEBUT_AM_MIN_CONFIDENCE")
        .ok()
        .and_then(|v| v.parse::<f64>().ok())
        .filter(|v| (0.0..=1.0).contains(v))
        .unwrap_or(0.70)
}

/// Cap del índice AM: los records se ordenan por confidence desc y se
/// truncan — el primer build embebe este número de textos vía Ollama y en
/// CPU saturada miles de embeddings son horas de Ollama ocupado. Default
/// 5000 ≈ 10-25min de embed único (los vectores persisten en sqlite).
fn am_max_records() -> usize {
    std::env::var("BYEBUT_AM_MAX_RECORDS")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .filter(|v| *v > 0)
        .unwrap_or(5000)
}

fn battery_base_url() -> String {
    std::env::var("BYEBUT_BATTERY_URL")
        .or_else(|_| std::env::var("RUST_PREDICTION_SIDECAR_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string())
        .trim_end_matches('/')
        .to_string()
}

/// Hash estable de un entry AM: blake3 hex de `domain\0query` — misma
/// convención que `SemanticStore::example_hash` (se reimplementa local
/// para no depender del feature `sqlite`).
fn am_hash(domain: &str, query: &str) -> String {
    let mut hasher = blake3::Hasher::new();
    hasher.update(domain.as_bytes());
    hasher.update(&[0u8]);
    hasher.update(query.as_bytes());
    hasher.finalize().to_hex().to_string()
}

// ─── Records elegibles ───────────────────────────────────────────────────

/// Un record de la battery que puede servirse como respuesta directa.
#[derive(Debug, Clone)]
struct AmRecord {
    domain: String,
    query: String,
    /// Output ya serializado a texto plano (solo strings del JSONL).
    output: String,
    confidence: f64,
    /// Productor del record (verified:*, agent:*, curriculum:*, etc.) —
    /// metadato de procedencia para auditoría/status.
    #[allow(dead_code)]
    source: String,
}

/// Extrae (domain, query, output_string, confidence) de un record JSONL si
/// es elegible para Adaptive Memory. `None` = no indexable.
///
/// Requisitos:
/// - SFT-shaped: query no vacía (input.query | query | prompt | input.prompt)
///   y output STRING en expected_output | output | response.
/// - Dominio no-selfplay.
/// - Repo local (namespacing multi-repo).
/// - legitimacy_check del battery pasa (anti-simulated, anti-benchmark,
///   query>=10 chars) y confidence >= umbral configurado.
fn extract_record(v: &serde_json::Value, min_conf: f64, local_repo: &str) -> Option<AmRecord> {
    if record_repo(v) != local_repo {
        return None;
    }
    let domain = v
        .get("domain")
        .and_then(|d| d.as_str())
        .unwrap_or("general")
        .to_string();
    if domain.contains("selfplay") {
        return None;
    }
    // Output debe ser string JSON — respuestas agent:* serializadas como
    // objeto no son contestables en chat.
    let output = v
        .get("expected_output")
        .or_else(|| v.get("output"))
        .or_else(|| v.get("response"))
        .and_then(|o| o.as_str())?
        .trim()
        .to_string();
    if output.is_empty() {
        return None;
    }
    let query = v
        .pointer("/input/query")
        .or_else(|| v.get("query"))
        .or_else(|| v.get("prompt"))
        .or_else(|| v.pointer("/input/prompt"))
        .and_then(|q| q.as_str())?
        .trim()
        .to_string();
    if query.is_empty() {
        return None;
    }
    if legitimacy_check(v).is_err() {
        return None;
    }
    let confidence = v
        .get("confidence")
        .and_then(|c| c.as_f64())
        .or_else(|| v.pointer("/metadata/confidence").and_then(|c| c.as_f64()))
        .unwrap_or(0.0);
    if confidence < min_conf {
        return None;
    }
    let source = v
        .get("source")
        .and_then(|s| s.as_str())
        .or_else(|| v.pointer("/metadata/source").and_then(|s| s.as_str()))
        .unwrap_or("unknown")
        .to_string();
    Some(AmRecord {
        domain,
        query,
        output,
        confidence,
        source,
    })
}

/// Escanea `self_generated/*.jsonl` y devuelve los records elegibles,
/// deduplicados por (domain, query normalizada) quedándose con el de mayor
/// confidence. Solo archivos del repo local.
fn load_records() -> Vec<AmRecord> {
    let root = canonical_root().join("self_generated");
    let min_conf = am_min_confidence();
    let local_repo = repo_tag();
    let mut best: HashMap<(String, String), AmRecord> = HashMap::new();

    let Ok(entries) = fs::read_dir(&root) else {
        return Vec::new();
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
            continue;
        }
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };
        for line in content.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                continue;
            };
            let Some(rec) = extract_record(&v, min_conf, &local_repo) else {
                continue;
            };
            let key = (rec.domain.clone(), rec.query.trim().to_lowercase());
            match best.get(&key) {
                Some(existing) if existing.confidence >= rec.confidence => {}
                _ => {
                    best.insert(key, rec);
                }
            }
        }
    }
    let mut records: Vec<AmRecord> = best.into_values().collect();
    // Cap por confidence: lo mejor verificado primero; el excedente queda
    // disponible si se sube BYEBUT_AM_MAX_RECORDS.
    records.sort_by(|a, b| {
        b.confidence
            .partial_cmp(&a.confidence)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    records.truncate(am_max_records());
    records
}

// ─── Índice semántico ────────────────────────────────────────────────────

#[derive(Debug)]
struct AmEntry {
    record: AmRecord,
    /// blake3 hex de (domain, query) — clave en SemanticStore.
    hash: String,
    /// Embedding del texto `"{domain} {query}"`. Vacío = pendiente de embed.
    vector: Vec<f32>,
}

#[derive(Debug)]
struct AmIndex {
    entries: Vec<AmEntry>,
    /// Entradas con vector cargado (para status/observabilidad).
    embedded: usize,
}

struct AmState {
    index: Option<Arc<AmIndex>>,
    building: bool,
    /// Fingerprint del dataset al último build (mtime+len por archivo).
    fingerprint: u64,
    /// Epoch secs del último chequeo de fingerprint (throttle 60s).
    last_fp_check: u64,
    hits: u64,
    misses: u64,
    shadow_hits: u64,
    records_total: usize,
    last_error: Option<String>,
    built_at: Option<String>,
}

fn state() -> &'static RwLock<AmState> {
    static S: OnceLock<RwLock<AmState>> = OnceLock::new();
    S.get_or_init(|| {
        RwLock::new(AmState {
            index: None,
            building: false,
            fingerprint: 0,
            last_fp_check: 0,
            hits: 0,
            misses: 0,
            shadow_hits: 0,
            records_total: 0,
            last_error: None,
            built_at: None,
        })
    })
}

fn now_epoch() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Fingerprint del corpus AM: FNV-1a sobre (nombre, mtime, len) de cada
/// *.jsonl en self_generated. Cambia cuando la battery crece — dispara
/// rebuild incremental del índice.
fn dataset_fingerprint() -> u64 {
    let dir = canonical_root().join("self_generated");
    let mut items: Vec<(String, u64, u64)> = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for e in entries.flatten() {
            let p = e.path();
            if p.extension().and_then(|x| x.to_str()) != Some("jsonl") {
                continue;
            }
            let meta = fs::metadata(&p);
            let name = p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_default();
            let (mtime, len) = meta
                .map(|m| {
                    (
                        m.modified()
                            .ok()
                            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                            .map(|d| d.as_secs())
                            .unwrap_or(0),
                        m.len(),
                    )
                })
                .unwrap_or((0, 0));
            items.push((name, mtime, len));
        }
    }
    items.sort();
    let mut h: u64 = 0xcbf29ce484222325;
    for (name, mtime, len) in items {
        for b in name
            .as_bytes()
            .iter()
            .chain(mtime.to_le_bytes().iter().chain(len.to_le_bytes().iter()))
        {
            h ^= *b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
    }
    h
}

fn vector_db_path() -> PathBuf {
    if let Ok(custom) = std::env::var("BYEBUT_AM_VECTOR_DB") {
        let p = custom.trim();
        if !p.is_empty() {
            return PathBuf::from(p);
        }
    }
    // .agents/data/adaptive_memory_vectors.sqlite — separado del store del
    // RAG (rag_embeddings.sqlite) para no mezclar meta ni vectores.
    let root = canonical_root();
    if let Some(agents_dir) = root.parent().and_then(|p| p.parent()) {
        return agents_dir
            .join("data")
            .join("adaptive_memory_vectors.sqlite");
    }
    PathBuf::from(".agents")
        .join("data")
        .join("adaptive_memory_vectors.sqlite")
}

/// Dispara (una sola vez por cambio de fingerprint) el rebuild del índice.
/// Throttle de chequeo: 60s entre evaluaciones de fingerprint.
async fn maybe_refresh(base_url: &str, embed_model: &str) {
    const FP_CHECK_SECS: u64 = 60;
    let now = now_epoch();
    let should_check = {
        let Ok(g) = state().read() else { return };
        now.saturating_sub(g.last_fp_check) >= FP_CHECK_SECS
    };
    if !should_check {
        return;
    }
    let fp = dataset_fingerprint();
    let (already_building, same_fp, has_index) = {
        let Ok(mut g) = state().write() else { return };
        g.last_fp_check = now;
        (g.building, g.fingerprint == fp, g.index.is_some())
    };
    if already_building || (same_fp && has_index) {
        return;
    }
    {
        let Ok(mut g) = state().write() else { return };
        g.building = true;
        g.fingerprint = fp;
    }
    let base = base_url.to_string();
    let model = embed_model.to_string();
    tokio::spawn(async move {
        if let Err(e) = build_index(&base, &model).await {
            if let Ok(mut g) = state().write() {
                g.last_error = Some(e.clone());
                // Reset del fingerprint para reintentar en el próximo check
                // (throttle de 60s evita reintentos en loop apretado).
                g.fingerprint = 0;
            }
            tracing::warn!("adaptive_memory rebuild failed: {e}");
        }
        if let Ok(mut g) = state().write() {
            g.building = false;
        }
    });
}

/// Warmup manual del índice Adaptive Memory (POST /api/v1/battery/adaptive-memory/build).
/// Resuelve base_url/embed_model igual que el path Ollama (BYEBUT_LLM_URL →
/// BYEBUT_OLLAMA_URL → OLLAMA_URL, default :11434) y dispara maybe_refresh.
/// Si no hay índice construido resetea el fingerprint para forzar el build;
/// si ya existe, maybe_refresh skipea por fingerprint (no rebuild innecesario).
/// El build es background (tokio::spawn dentro de maybe_refresh) — el endpoint
/// responde inmediato y el índice tarda minutos la primera vez (embeddings).
pub async fn warmup() {
    let base_url = std::env::var("BYEBUT_LLM_URL")
        .or_else(|_| std::env::var("BYEBUT_OLLAMA_URL"))
        .or_else(|_| std::env::var("OLLAMA_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:11434".to_string())
        .trim_end_matches('/')
        .to_string();
    let embed_model = std::env::var("BYEBUT_EMBED_MODEL")
        .unwrap_or_else(|_| "nomic-embed-text:latest".to_string());
    {
        let Ok(mut g) = state().write() else { return };
        g.last_fp_check = 0;
        if g.index.is_none() {
            g.fingerprint = 0;
        }
    }
    maybe_refresh(&base_url, &embed_model).await;
}

/// Construye/reconstruye el índice: carga records, resuelve vectores desde
/// SemanticStore (persistente, incremental por hash) y embebe los faltantes.
async fn build_index(base_url: &str, embed_model: &str) -> Result<(), String> {
    let records = load_records();
    if records.is_empty() {
        return Err("no eligible records".to_string());
    }

    // Vectores persistidos (feature sqlite). Sin sqlite se embebe todo en
    // cada rebuild — lento pero funcional.
    #[cfg(feature = "sqlite")]
    let store = {
        use crate::llm::semantic_store::SemanticStore;
        match SemanticStore::open(&vector_db_path()) {
            Ok(s) => {
                if let Err(e) = s.ensure_model(embed_model) {
                    tracing::warn!("adaptive_memory ensure_model: {e}");
                }
                Some(s)
            }
            Err(e) => {
                tracing::warn!("adaptive_memory vector store open failed: {e}");
                None
            }
        }
    };
    #[cfg(not(feature = "sqlite"))]
    let _store_marker: Option<()> = None;

    #[cfg(feature = "sqlite")]
    let persisted: HashMap<String, Vec<f32>> = store
        .as_ref()
        .and_then(|s| s.load_all(embed_model).ok())
        .unwrap_or_default();
    #[cfg(not(feature = "sqlite"))]
    let persisted: HashMap<String, Vec<f32>> = HashMap::new();

    let mut entries: Vec<AmEntry> = records
        .into_iter()
        .map(|record| {
            let hash = am_hash(&record.domain, &record.query);
            AmEntry {
                vector: persisted.get(&hash).cloned().unwrap_or_default(),
                record,
                hash,
            }
        })
        .collect();

    // Embeddings faltantes por chunks de 32 (límite práctico de /api/embed).
    let mut pending: Vec<usize> = entries
        .iter()
        .enumerate()
        .filter(|(_, e)| e.vector.is_empty())
        .map(|(i, _)| i)
        .collect();
    let mut embedded_now = 0usize;
    while !pending.is_empty() {
        let take = pending.len().min(32);
        let batch_idx: Vec<usize> = pending.drain(..take).collect();
        let texts: Vec<String> = batch_idx
            .iter()
            .map(|&i| format!("{} {}", entries[i].record.domain, entries[i].record.query))
            .collect();
        match ollama_embed(base_url, embed_model, &texts).await {
            Ok(vectors) => {
                #[cfg(feature = "sqlite")]
                {
                    if let Some(s) = &store {
                        let dim = vectors.first().map(|v| v.len()).unwrap_or(0);
                        let items: Vec<(String, Vec<f32>)> = batch_idx
                            .iter()
                            .zip(vectors.iter())
                            .map(|(&i, v)| (entries[i].hash.clone(), v.clone()))
                            .collect();
                        let _ = s.insert_batch(embed_model, dim, &items);
                    }
                }
                for (&i, v) in batch_idx.iter().zip(vectors) {
                    entries[i].vector = v;
                    embedded_now += 1;
                }
            }
            Err(e) => {
                tracing::warn!("adaptive_memory embed batch failed: {e}");
                break;
            }
        }
    }

    let embedded = entries.iter().filter(|e| !e.vector.is_empty()).count();
    let total = entries.len();
    let index = AmIndex { entries, embedded };
    if let Ok(mut g) = state().write() {
        g.index = Some(Arc::new(index));
        g.records_total = total;
        g.built_at = Some(chrono::Utc::now().to_rfc3339());
        g.last_error = None;
    }
    tracing::info!(
        "adaptive_memory index built: {} records, {} embedded (+{} new)",
        total,
        embedded,
        embedded_now
    );
    Ok(())
}

// ─── Lookup ──────────────────────────────────────────────────────────────

/// Log de uso del AM (hits/shadow/miss) — auditoría del "fine-tune en
/// inference". Append-only JSONL, errores ignorados (nunca rompe inferencia).
fn log_usage(event: &serde_json::Value) {
    let path = data_dir().join("usage.jsonl");
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(&path) {
        if let Ok(line) = serde_json::to_string(event) {
            let _ = writeln!(f, "{}", line);
        }
    }
}

fn data_dir() -> PathBuf {
    let root = canonical_root();
    if let Some(agents_dir) = root.parent().and_then(|p| p.parent()) {
        return agents_dir.join("data").join("adaptive_memory");
    }
    PathBuf::from(".agents")
        .join("data")
        .join("adaptive_memory")
}

fn usage_event(
    action: &str,
    mode: AmMode,
    score: f32,
    domain: Option<&str>,
    caller: Option<&str>,
    query: &str,
) {
    let _ = fs::create_dir_all(data_dir());
    log_usage(&serde_json::json!({
        "ts": chrono::Utc::now().to_rfc3339(),
        "action": action,
        "mode": format!("{:?}", mode).to_lowercase(),
        "score": score,
        "domain": domain,
        "caller": caller,
        "query": query.chars().take(300).collect::<String>(),
    }));
}

/// Consulta la Adaptive Memory. Devuelve `Some(output)` solo en modo `live`
/// con hit >= threshold. En `shadow` loguea el hit hipotético y devuelve
/// `None` (el flujo RAG/LLM sigue igual). `qv` es el embedding de la query
/// ya computado por el caller (ollama_embed) — no se re-embebe.
pub async fn consult(
    base_url: &str,
    embed_model: &str,
    qv: Option<&[f32]>,
    query: &str,
    caller: Option<&str>,
) -> Option<String> {
    let mode = am_mode();
    if mode == AmMode::Off {
        return None;
    }
    let Some(qv) = qv else {
        return None;
    };

    maybe_refresh(base_url, embed_model).await;

    let index = {
        let Ok(g) = state().read() else { return None };
        g.index.clone()
    };
    let Some(index) = index else {
        return None;
    };

    // kNN lineal — el subset AM es ~1-2K entradas (no las 250K de la
    // battery): ~2K×768 dims ≈ pocos ms en CPU.
    let mut best_score = f32::NEG_INFINITY;
    let mut best: Option<&AmEntry> = None;
    for e in &index.entries {
        if e.vector.is_empty() {
            continue;
        }
        let s = cosine(qv, &e.vector);
        if s > best_score {
            best_score = s;
            best = Some(e);
        }
    }
    let threshold = am_threshold();
    let hit = best.filter(|_| best_score >= threshold);

    match hit {
        Some(e) => {
            let score = best_score;
            match mode {
                AmMode::Live => {
                    if let Ok(mut g) = state().write() {
                        g.hits += 1;
                    }
                    usage_event("hit", mode, score, Some(&e.record.domain), caller, query);
                    Some(e.record.output.clone())
                }
                AmMode::Shadow => {
                    if let Ok(mut g) = state().write() {
                        g.shadow_hits += 1;
                    }
                    usage_event(
                        "shadow_hit",
                        mode,
                        score,
                        Some(&e.record.domain),
                        caller,
                        query,
                    );
                    None
                }
                AmMode::Off => None,
            }
        }
        None => {
            if let Ok(mut g) = state().write() {
                g.misses += 1;
            }
            if best_score > f32::NEG_INFINITY {
                usage_event(
                    "miss",
                    mode,
                    best_score,
                    best.map(|e| e.record.domain.as_str()),
                    caller,
                    query,
                );
            }
            None
        }
    }
}

// ─── Auto-destilación (post-LLM → battery) ───────────────────────────────

/// Tras una respuesta del LLM en cache-miss, decide si el par
/// (query → output) merece re-ingestarse al battery. Solo actúa con
/// `BYEBUT_AM_DISTILL=on` y caller en `BYEBUT_AM_DISTILL_CALLERS`
/// (lista por comas; vacío = todos; "none" = nadie). Confidence fija 0.5 —
/// tier honesto, nunca se disfraza de verified.
pub fn maybe_distill(query: &str, output: &str, caller: Option<&str>, model: &str) {
    let enabled = std::env::var("BYEBUT_AM_DISTILL")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "on" | "1" | "true" | "yes"
            )
        })
        .unwrap_or(false);
    if !enabled {
        return;
    }
    let allow = std::env::var("BYEBUT_AM_DISTILL_CALLERS").unwrap_or_default();
    let allow = allow.trim();
    if allow.eq_ignore_ascii_case("none") {
        return;
    }
    if !allow.is_empty() && allow != "*" && allow != "all" {
        let caller = caller.unwrap_or("");
        let ok = allow
            .split(',')
            .map(str::trim)
            .any(|a| !a.is_empty() && (a == "*" || caller.contains(a)));
        if !ok {
            return;
        }
    }

    let domain = format!("adaptive_memory:{}", caller.unwrap_or("rag"));
    let dedup_key = format!("am:{}", am_hash(&domain, &query.to_lowercase()));
    let url = format!("{}/api/v1/battery/record", battery_base_url());
    let body = serde_json::json!({
        "query": query,
        "output": output,
        "domain": domain,
        "confidence": 0.5,
        "source": "adaptive_memory_distill",
        "dedup_key": dedup_key,
        "metadata": {"model": model, "caller": caller},
    });
    tokio::spawn(async move {
        let client = match reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
        {
            Ok(c) => c,
            Err(_) => return,
        };
        let _ = client.post(&url).json(&body).send().await;
    });
}

// ─── Status / observabilidad ─────────────────────────────────────────────

/// Estado del Adaptive Memory para endpoints de observabilidad.
pub fn status_json() -> serde_json::Value {
    let g = state().read().ok();
    let (index_meta, hits, misses, shadow_hits, last_error, built_at) = match &g {
        Some(s) => (
            s.index.as_ref().map(|i| {
                serde_json::json!({
                    "entries": i.entries.len(),
                    "embedded": i.embedded,
                })
            }),
            s.hits,
            s.misses,
            s.shadow_hits,
            s.last_error.clone(),
            s.built_at.clone(),
        ),
        None => (None, 0, 0, 0, None, None),
    };
    let records_total = g.as_ref().map(|s| s.records_total).unwrap_or(0);
    let building = g.as_ref().map(|s| s.building).unwrap_or(false);
    serde_json::json!({
        "mode": format!("{:?}", am_mode()).to_lowercase(),
        "threshold": am_threshold(),
        "min_confidence": am_min_confidence(),
        "index": index_meta,
        "records_total": records_total,
        "building": building,
        "hits": hits,
        "misses": misses,
        "shadow_hits": shadow_hits,
        "last_error": last_error,
        "built_at": built_at,
        "vector_db": vector_db_path().to_string_lossy(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rec(domain: &str, query: &str, output: &str, confidence: f64) -> serde_json::Value {
        serde_json::json!({
            "domain": domain,
            "confidence": confidence,
            "input": {"query": query},
            "expected_output": output,
        })
    }

    #[test]
    fn extract_accepts_text_answer() {
        let v = rec(
            "ops:test",
            "¿Cómo se despliega ByeBut?",
            "Via pm2 + docker",
            0.9,
        );
        let r = extract_record(&v, 0.7, "byebut-remix").unwrap();
        assert_eq!(r.domain, "ops:test");
        assert_eq!(r.output, "Via pm2 + docker");
    }

    #[test]
    fn extract_rejects_selfplay_domain() {
        let v = rec("selfplay:timing", "¿Cuánto tardó?", "120ms", 0.9);
        assert!(extract_record(&v, 0.7, "byebut-remix").is_none());
        let v2 = rec("prediction:feedback:selfplay:timing", "q", "a", 0.9);
        assert!(extract_record(&v2, 0.7, "byebut-remix").is_none());
    }

    #[test]
    fn extract_rejects_non_string_output() {
        let v = serde_json::json!({
            "domain": "agent:X",
            "confidence": 0.9,
            "input": {"query": "tarea del agente"},
            "expected_output": {"status": "success", "result": {}},
        });
        assert!(extract_record(&v, 0.7, "byebut-remix").is_none());
    }

    #[test]
    fn extract_rejects_low_confidence_and_short_query() {
        let v = rec("ops:test", "corta", "respuesta válida", 0.5);
        assert!(extract_record(&v, 0.7, "byebut-remix").is_none());
        let v2 = rec("ops:test", "query suficientemente larga", "respuesta", 0.9);
        assert!(extract_record(&v2, 0.7, "byebut-remix").is_some());
    }

    #[test]
    fn extract_rejects_other_repo() {
        let mut v = rec("ops:test", "query suficientemente larga", "respuesta", 0.9);
        v["repo"] = serde_json::json!("otro-repo");
        assert!(extract_record(&v, 0.7, "byebut-remix").is_none());
    }
}
