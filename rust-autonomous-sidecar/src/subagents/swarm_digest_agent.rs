//! SwarmDigestAgent — síntesis de learnings/outcomes recientes del swarm.
//!
//! Cierra el eslabón que faltaba del loop learn→plan→execute→learn:
//! la battery acumula records atómicos (1 task = 1 record) y el
//! `rag_inject_context` ya inyecta few-shot por query en cada task,
//! pero NADIE destila el CONJUNTO en conocimiento de orden superior
//! ("el dominio X está caliente", "el pair Y no converge", "hay pocos
//! records verificados"). Este agente corre periódico (scheduler o
//! manual) y produce ese digest.
//!
//! Determinista — NO usa LLM. Toda la evidencia es filesystem:
//!
//! - `.agents/training/canonical/self_generated/*.jsonl` — records
//!   nuevos desde el watermark persistido en
//!   `.agents/data/swarm-digest-state.json` (conteo de líneas por
//!   archivo; append-only ⇒ las líneas nuevas son las no vistas).
//! - `reports/duo-loop-*.json` — duos completados en la ventana.
//! - `reports/capability-ledger.json` — si es fresco (<24h).
//!
//! Output:
//! - `reports/swarm-digest-<UTCts>.json` — snapshot histórico.
//! - `.agents/data/swarm-digest.json` — siempre el último (lo leen
//!   humanos y otros agentes).
//! - El `result` devuelto pasa por `battery_hook::maybe_record` →
//!   POST :8087 `/battery/record` → aterriza en el canonical jsonl →
//!   `canonical_rag` lo recarga por fingerprint → `rag_inject_context`
//!   lo inyecta como few-shot en tasks futuros relacionados. El digest
//!   SE ALIMENTA A SÍ MISMO: la próxima corrida ve su propio record.
//!
//! Parámetros del task:
//! - `lookback_hours` (default 24, clamp 1..=720): ventana para duo
//!   reports y capability-ledger. Los jsonl usan watermark, no ventana.
//! - `top_keywords` (default 12, clamp 1..=30).
//! - `include_duo` (bool, default true), `include_ledger` (bool,
//!   default true).
//! - `write_report` (bool, default true), `update_state` (bool,
//!   default true — false = dry-run de agregación sin mover watermark).
//! - `max_new_records` (default 5000, clamp 100..=5000): cap de líneas
//!   nuevas leídas por archivo para evitar un catch-up gigante.

use super::workspace_registry::task_root;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Instant;

const STATE_REL: &str = ".agents/data/swarm-digest-state.json";
const LATEST_REL: &str = ".agents/data/swarm-digest.json";
const REPORTS_DIR: &str = "reports";
const CANONICAL_REL: &str = ".agents/training/canonical/self_generated";
const FEEDBACK_REL: &str = ".agents/data/rag_feedback.jsonl";
/// Cota de bytes leídos por archivo por corrida. La battery canonica
/// supera los 600MB (battery_inbox ~111MB, prediction_feedback ~94MB) —
/// leer cada archivo entero cada hora explicaba los timeouts de 120s del
/// scheduler swarm-digest. Con watermark por byte-offset solo se toca el
/// delta append-only, acotado por este tope.
const MAX_READ_BYTES: u64 = 8 * 1024 * 1024;
const MIN_NEW_RECORDS_PER_FILE: usize = 100;
const MAX_NEW_RECORDS_PER_FILE: usize = 5_000;

const STOPWORDS: &[&str] = &[
    // ES
    "para", "como", "pero", "sus", "una", "uno", "unos", "unas", "con", "del", "las", "los",
    "por", "que", "esta", "este", "esto", "estos", "estas", "entre", "sobre", "desde", "hasta",
    "donde", "cuando", "quien", "cual", "cuales", "hacer", "tiene", "tienen", "está", "están",
    "más", "muy", "sin", "sea", "ser", "fue", "son", "han", "hay", "todo", "toda", "todos",
    "todas", "otro", "otra", "otros", "otras", "mismo", "misma", "también", "porque", "aunque",
    "siempre", "nunca", "ahora", "después", "antes", "cada", "dentro", "fuera", "contra",
    "hacia", "mediante", "según", "mientras", "durante", "mediante", "the", "and", "for", "with",
    "that", "this", "from", "are", "was", "were", "been", "have", "has", "had", "not", "all",
    "any", "can", "will", "would", "should", "could", "into", "over", "under", "again", "then",
    "than", "when", "where", "which", "while", "what", "your", "you", "our", "out", "off", "per",
    "via", "etc", "json", "true", "false", "null", "some", "none", "task", "result", "error",
    "agent", "agent_name", "success", "parameters", "response", "content", "string", "number",
];

fn param_usize(task: &Task, name: &str, default: usize) -> usize {
    task.parameters
        .get(name)
        .and_then(|v| v.as_u64())
        .map(|v| v as usize)
        .unwrap_or(default)
}

fn bounded_max_new_records(value: usize) -> usize {
    value.clamp(MIN_NEW_RECORDS_PER_FILE, MAX_NEW_RECORDS_PER_FILE)
}

fn param_bool(task: &Task, name: &str, default: bool) -> bool {
    task.parameters
        .get(name)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

fn param_f64(task: &Task, name: &str, default: f64) -> f64 {
    task.parameters
        .get(name)
        .and_then(|v| v.as_f64())
        .unwrap_or(default)
}

// ─── State (watermark por archivo) ─────────────────────────────────────

fn load_state(path: &Path) -> HashMap<String, u64> {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return HashMap::new();
    };
    let Ok(v) = serde_json::from_str::<Value>(&raw) else {
        return HashMap::new();
    };
    v.get("files")
        .and_then(|f| f.as_object())
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| v.as_u64().map(|n| (k.clone(), n)))
                .collect()
        })
        .unwrap_or_default()
}

fn save_state(path: &Path, files: &HashMap<String, u64>, extra: Value) {
    let mut state = serde_json::Map::new();
    state.insert("updated_at".to_string(), json!(chrono::Utc::now().to_rfc3339()));
    state.insert("files".to_string(), json!(files));
    if let Value::Object(m) = extra {
        for (k, v) in m {
            state.insert(k, v);
        }
    }
    let _ = std::fs::create_dir_all(path.parent().unwrap_or(Path::new(".")));
    let _ = std::fs::write(path, serde_json::to_string_pretty(&Value::Object(state)).unwrap_or_default());
}

// ─── Lectura de records nuevos ─────────────────────────────────────────

/// Devuelve (records_nuevos_parseados, byte_offset_nuevo).
/// Append-only: se leen solo los bytes [seen_bytes..] — nunca el archivo
/// entero. `seen_bytes` es un watermark de BYTE OFFSET (el state viejo
/// guardaba line-counts: valores menores que el tamaño real → la primera
/// corrida post-migración re-escanea acotado por MAX_READ_BYTES/max_new y
/// el offset queda correcto desde ahí).
/// Si el archivo encogió (rotación), resetea a 0. Si la lectura se corta
/// por MAX_READ_BYTES o max_new, el offset solo avanza hasta la última
/// línea completa consumida — la próxima corrida continúa donde quedó.
fn read_new_lines(path: &Path, seen_bytes: u64, max_new: usize) -> (Vec<Value>, u64) {
    use std::io::{Read, Seek, SeekFrom};
    let Ok(meta) = std::fs::metadata(path) else {
        return (Vec::new(), seen_bytes);
    };
    let file_len = meta.len();
    let offset = if file_len < seen_bytes { 0 } else { seen_bytes };
    let Ok(mut f) = std::fs::File::open(path) else {
        return (Vec::new(), offset);
    };
    if f.seek(SeekFrom::Start(offset)).is_err() {
        return (Vec::new(), offset);
    }
    let mut buf = Vec::new();
    if f.by_ref().take(MAX_READ_BYTES).read_to_end(&mut buf).is_err() {
        return (Vec::new(), offset);
    }
    let reached_eof = offset + buf.len() as u64 >= file_len;
    // Sin EOF: el último segmento puede ser una línea parcial — solo se
    // consumen bytes hasta el último '\n' completo.
    let usable = if reached_eof {
        buf.len()
    } else {
        match buf.iter().rposition(|&b| b == b'\n') {
            Some(i) => i + 1,
            None => 0,
        }
    };
    let mut parsed = Vec::new();
    let mut consumed = 0usize;
    for line in buf[..usable].split(|&b| b == b'\n') {
        let line_len = line.len() + 1; // + '\n'
        if line.iter().all(|b| b.is_ascii_whitespace()) {
            consumed += line_len;
            continue;
        }
        if parsed.len() >= max_new {
            break;
        }
        if let Ok(s) = std::str::from_utf8(line) {
            if let Ok(v) = serde_json::from_str::<Value>(s) {
                parsed.push(v);
            }
        }
        consumed += line_len;
    }
    (parsed, offset + consumed as u64)
}

fn record_domain(rec: &Value) -> String {
    rec.get("domain")
        .and_then(|v| v.as_str())
        .map(String::from)
        .or_else(|| {
            rec.pointer("/metadata/type")
                .and_then(|v| v.as_str())
                .map(String::from)
        })
        .unwrap_or_else(|| "unknown".to_string())
}

fn record_agent(rec: &Value) -> Option<String> {
    rec.pointer("/metadata/agent")
        .and_then(|v| v.as_str())
        .map(String::from)
        .or_else(|| {
            rec.get("source")
                .and_then(|v| v.as_str())
                .and_then(|s| s.strip_prefix("agent:").map(String::from))
                .or_else(|| {
                    rec.get("source")
                        .and_then(|v| v.as_str())
                        .and_then(|s| s.strip_prefix("verified:agent:").map(String::from))
                })
        })
}

fn record_text_for_keywords(rec: &Value) -> String {
    let mut s = String::new();
    for key in ["query", "input", "prompt"] {
        if let Some(v) = rec.get(key).and_then(|v| v.as_str()) {
            s.push_str(v);
            s.push(' ');
        }
    }
    // output puede ser string u objeto — serializar acotado.
    if let Some(v) = rec.get("output") {
        let rendered = match v {
            Value::String(s) => s.clone(),
            other => serde_json::to_string(other).unwrap_or_default(),
        };
        s.push_str(&rendered.chars().take(2000).collect::<String>());
    }
    s
}

fn is_verified(rec: &Value) -> bool {
    rec.get("source")
        .and_then(|v| v.as_str())
        .map(|s| s.starts_with("verified:"))
        .unwrap_or(false)
        || rec
            .pointer("/metadata/verification")
            .and_then(|v| v.as_str())
            .map(|v| v == "objective")
            .unwrap_or(false)
}

// ─── Keywords ──────────────────────────────────────────────────────────

fn top_keywords(records: &[Value], top_n: usize) -> Vec<(String, u64)> {
    let stop: std::collections::HashSet<&str> = STOPWORDS.iter().copied().collect();
    let mut counts: HashMap<String, u64> = HashMap::new();
    for rec in records {
        for tok in record_text_for_keywords(rec)
            .to_lowercase()
            .split(|c: char| !c.is_alphanumeric())
            .filter(|t| t.len() >= 4 && !stop.contains(t))
        {
            *counts.entry(tok.to_string()).or_default() += 1;
        }
    }
    let mut v: Vec<(String, u64)> = counts.into_iter().collect();
    v.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    v.truncate(top_n);
    v
}

// ─── Duo reports ───────────────────────────────────────────────────────

fn collect_duo_reports(dir: &Path, lookback_hours: f64, cap: usize) -> Vec<Value> {
    let cutoff = std::time::SystemTime::now()
        - std::time::Duration::from_secs_f64((lookback_hours * 3600.0).max(0.0));
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.starts_with("duo-loop-") && n.ends_with(".json"))
                .unwrap_or(false)
        })
        .filter(|p| {
            std::fs::metadata(p)
                .and_then(|m| m.modified())
                .map(|t| t >= cutoff)
                .unwrap_or(false)
        })
        .collect();
    files.sort_by_key(|p| {
        std::fs::metadata(p)
            .and_then(|m| m.modified())
            .ok()
    });
    files.truncate(cap);
    files
        .iter()
        .filter_map(|p| std::fs::read_to_string(p).ok())
        .filter_map(|s| serde_json::from_str::<Value>(&s).ok())
        .collect()
}

fn duo_summary(duos: &[Value]) -> Value {
    let mut total = 0u64;
    let mut converged = 0u64;
    let mut approved = 0u64;
    let mut failed = 0u64;
    let mut verdicts: HashMap<String, u64> = HashMap::new();
    for d in duos {
        total += 1;
        let status = d.get("status").and_then(|v| v.as_str()).unwrap_or("");
        if status == "failed" {
            failed += 1;
        }
        let result = d.pointer("/response/result");
        if let Some(r) = result {
            if r.get("converged").and_then(|v| v.as_bool()).unwrap_or(false) {
                converged += 1;
            }
            if let Some(v) = r.get("final_verdict").and_then(|v| v.as_str()) {
                *verdicts.entry(v.to_string()).or_default() += 1;
                if v == "approve" {
                    approved += 1;
                }
            }
        }
    }
    json!({
        "total": total,
        "converged": converged,
        "approved": approved,
        "failed": failed,
        "converged_rate": if total > 0 { converged as f64 / total as f64 } else { 0.0 },
        "verdicts": verdicts,
    })
}

// ─── Recomendaciones heurísticas ───────────────────────────────────────

fn build_recommendations(
    domains: &HashMap<String, u64>,
    agents: &HashMap<String, u64>,
    verified_ratio: f64,
    duo: &Value,
    new_total: u64,
) -> Vec<String> {
    let mut recs: Vec<String> = Vec::new();
    if new_total == 0 {
        recs.push("Sin records nuevos en la ventana — el swarm estuvo idle o battery_hook no disparó; verificar :8084 up y BYEBUT_BATTERY_HOOK".to_string());
        return recs;
    }
    if let Some((dom, n)) = domains.iter().max_by_key(|(_, n)| *n) {
        if *n as f64 / new_total as f64 > 0.4 && *n >= 5 {
            recs.push(format!(
                "Dominio '{dom}' concentra {n}/{new_total} records nuevos — priorizar missions en esa área para explotar el momentum de conocimiento"
            ));
        }
    }
    if let Some((agent, n)) = agents.iter().max_by_key(|(_, n)| *n) {
        if *n >= 10 {
            recs.push(format!(
                "'{agent}' generó {n} records — candidato a verifier dedicado si aún no tiene one"
            ));
        }
    }
    if verified_ratio < 0.25 && new_total >= 20 {
        recs.push(format!(
            "Solo {:.0}% de records nuevos son verified — el BatteryVerifier no alcanza el volumen; considerar bajar BATTERY_VERIFIER_INTERVAL_SECS o agregar verifiers por dominio",
            verified_ratio * 100.0
        ));
    }
    let duo_failed = duo.get("failed").and_then(|v| v.as_u64()).unwrap_or(0);
    let duo_total = duo.get("total").and_then(|v| v.as_u64()).unwrap_or(0);
    if duo_total >= 3 && duo_failed * 2 > duo_total {
        recs.push(format!(
            "{}/{} duos fallaron en la ventana — revisar pairs/timeout del duo-loop antes de seguir iterando",
            duo_failed, duo_total
        ));
    }
    if recs.is_empty() {
        recs.push("Aprendizaje distribuido sin concentraciones — mantener schedulers actuales".to_string());
    }
    recs
}

/// Resume `.agents/data/rag_feedback.jsonl` — el endpoint
/// `/api/v1/subagents/feedback` appendea ahí y HOY no tiene consumidor
/// (auditoría 2026-12-20: dead-end). El digest lo vuelve visible:
/// volumen, rating promedio y notas recientes para que el loop
/// learn→plan sepa si el feedback explícito existe o está seco.
fn feedback_summary(path: &Path) -> Value {
    let Ok(content) = std::fs::read_to_string(path) else {
        return json!({"records": 0, "present": false});
    };
    let lines: Vec<&str> = content.lines().filter(|l| !l.trim().is_empty()).collect();
    let total = lines.len();
    let mut ratings = 0u64;
    let mut rating_sum = 0f64;
    let mut agents: HashMap<String, u64> = HashMap::new();
    let mut recent: Vec<Value> = Vec::new();
    for line in lines.iter().rev().take(500) {
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        if let Some(r) = v.get("rating").and_then(|x| x.as_f64()) {
            ratings += 1;
            rating_sum += r;
        }
        if let Some(a) = v.get("agent").and_then(|x| x.as_str()) {
            *agents.entry(a.to_string()).or_default() += 1;
        }
        if recent.len() < 5 {
            recent.push(json!({
                "ts": v.get("ts").cloned().unwrap_or(Value::Null),
                "agent": v.get("agent").cloned().unwrap_or(Value::Null),
                "rating": v.get("rating").cloned().unwrap_or(Value::Null),
                "note": v.get("note").cloned().unwrap_or(Value::Null),
            }));
        }
    }
    json!({
        "present": true,
        "records": total,
        "avg_rating": if ratings > 0 { Some(rating_sum / ratings as f64) } else { None },
        "top_agents": agents.iter().take(5)
            .map(|(k, v)| json!({"agent": k, "records": v})).collect::<Vec<_>>(),
        "recent": recent,
    })
}

// ─── Agent ─────────────────────────────────────────────────────────────

#[derive(Clone)]
pub struct SwarmDigestAgent;

#[async_trait]
impl Subagent for SwarmDigestAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = Instant::now();
        let workspace = task_root(task);
        let lookback_hours = param_f64(task, "lookback_hours", 24.0).clamp(1.0, 720.0);
        let top_n = param_usize(task, "top_keywords", 12).clamp(1, 30);
        let include_duo = param_bool(task, "include_duo", true);
        let include_ledger = param_bool(task, "include_ledger", true);
        let write_report = param_bool(task, "write_report", true);
        let update_state = param_bool(task, "update_state", true);
        let max_new = bounded_max_new_records(param_usize(
            task,
            "max_new_records",
            MAX_NEW_RECORDS_PER_FILE,
        ));

        // ── 1) Records nuevos del canonical battery ──
        let canonical_dir = workspace.join(CANONICAL_REL);
        let state_path = workspace.join(STATE_REL);
        let seen = load_state(&state_path);
        let mut all_new: Vec<Value> = Vec::new();
        let mut per_file_lines: HashMap<String, u64> = HashMap::new();
        let mut files_scanned = 0usize;

        if let Ok(entries) = std::fs::read_dir(&canonical_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                let is_jsonl = path
                    .extension()
                    .map(|e| e == "jsonl")
                    .unwrap_or(false);
                if !is_jsonl {
                    continue;
                }
                files_scanned += 1;
                let rel = path
                    .strip_prefix(&workspace)
                    .map(|p| p.to_string_lossy().replace('\\', "/"))
                    .unwrap_or_else(|_| path.to_string_lossy().to_string());
                let prior = seen.get(&rel).copied().unwrap_or(0);
                let (new_recs, new_offset) = read_new_lines(&path, prior, max_new);
                all_new.extend(new_recs);
                per_file_lines.insert(rel, new_offset);
            }
        }

        // ── 2) Agregación ──
        let new_total = all_new.len() as u64;
        let mut domains: HashMap<String, u64> = HashMap::new();
        let mut agents: HashMap<String, u64> = HashMap::new();
        let mut verified = 0u64;
        let mut by_file: HashMap<String, u64> = HashMap::new();
        for rec in &all_new {
            let dom = record_domain(rec);
            *domains.entry(dom).or_default() += 1;
            if let Some(a) = record_agent(rec) {
                *agents.entry(a).or_default() += 1;
            }
            if is_verified(rec) {
                verified += 1;
            }
            // archivo de origen si viene en metadata.source_file
            if let Some(f) = rec
                .pointer("/metadata/source_file")
                .and_then(|v| v.as_str())
            {
                *by_file.entry(f.to_string()).or_default() += 1;
            }
        }
        let verified_ratio = if new_total > 0 {
            verified as f64 / new_total as f64
        } else {
            0.0
        };
        let keywords = top_keywords(&all_new, top_n);

        // ── 3) Duos recientes ──
        let duo = if include_duo {
            let reports_dir = workspace.join(REPORTS_DIR);
            duo_summary(&collect_duo_reports(&reports_dir, lookback_hours, 50))
        } else {
            json!({"total": 0})
        };

        // ── 4) Capability ledger (si fresco) ──
        let ledger = if include_ledger {
            let p = workspace.join(REPORTS_DIR).join("capability-ledger.json");
            std::fs::read_to_string(&p)
                .ok()
                .and_then(|s| serde_json::from_str::<Value>(&s).ok())
                .filter(|_v| {
                    // frescura por mtime del archivo
                    std::fs::metadata(&p)
                        .and_then(|m| m.modified())
                        .map(|t| {
                            std::time::SystemTime::now()
                                .duration_since(t)
                                .map(|d| d.as_secs_f64() < 86400.0)
                                .unwrap_or(false)
                        })
                        .unwrap_or(false)
                })
                .map(|v| {
                    json!({
                        "fresh": true,
                        "top_capability": v.get("top").cloned().unwrap_or(Value::Null),
                    })
                })
                .unwrap_or_else(|| json!({"fresh": false}))
        } else {
            json!({"fresh": false})
        };

        let mut recommendations = build_recommendations(
            &domains,
            &agents,
            verified_ratio,
            &duo,
            new_total,
        );
        // Feedback explícito (rag_feedback.jsonl): si está vacío el loop
        // de feedback humano/agente no captura señales — los ratings no
        // están alimentando nada. Si el promedio es bajo, el swarm
        // debería priorizar calidad sobre volumen.
        let feedback = feedback_summary(&workspace.join(FEEDBACK_REL));
        let fb_records = feedback.get("records").and_then(|v| v.as_u64()).unwrap_or(0);
        if fb_records == 0 {
            recommendations.push(
                "rag_feedback.jsonl vacío — el endpoint /api/v1/subagents/feedback no recibe señales; cablear useFeedbackLoop o declinar feedback_collection"
                    .to_string(),
            );
        } else if let Some(avg) = feedback.get("avg_rating").and_then(|v| v.as_f64()) {
            if avg < 3.0 {
                recommendations.push(format!(
                    "Feedback promedio {:.1}/5 en {} records — priorizar fixes de calidad sobre features nuevas",
                    avg, fb_records
                ));
            }
        }

        let result = json!({
            "kind": "swarm_digest",
            "generated_at": chrono::Utc::now().to_rfc3339(),
            "window": {
                "lookback_hours": lookback_hours,
                "watermark_mode": "per-file byte offsets",
            },
            "canonical": {
                "files_scanned": files_scanned,
                "new_records": new_total,
                "verified_records": verified,
                "verified_ratio": verified_ratio,
                "top_domains": domains
                    .iter()
                    .take(10)
                    .map(|(k, v)| json!({"domain": k, "records": v}))
                    .collect::<Vec<_>>(),
                "top_agents": agents
                    .iter()
                    .take(10)
                    .map(|(k, v)| json!({"agent": k, "records": v}))
                    .collect::<Vec<_>>(),
                "top_keywords": keywords.iter().map(|(k, v)| json!({"term": k, "count": v})).collect::<Vec<_>>(),
                "by_file": by_file,
            },
            "duo": duo,
            "capability_ledger": ledger,
            "feedback": feedback,
            "recommendations": recommendations,
            "artifacts": {
                "latest": LATEST_REL,
                "state": STATE_REL,
            },
        });

        // ── 5) Persistencia ──
        if update_state {
            // Solo avanzar watermark de archivos que realmente leímos.
            let mut new_seen = seen.clone();
            for (rel, total) in &per_file_lines {
                new_seen.insert(rel.clone(), *total);
            }
            save_state(
                &state_path,
                &new_seen,
                json!({
                    "last_run": chrono::Utc::now().to_rfc3339(),
                    "last_new_records": new_total,
                }),
            );
        }
        if write_report {
            let reports_dir = workspace.join(REPORTS_DIR);
            let _ = std::fs::create_dir_all(&reports_dir);
            let ts = chrono::Utc::now().format("%Y-%m-%dT%H-%M-%SZ").to_string();
            let snap = reports_dir.join(format!("swarm-digest-{ts}.json"));
            let _ = std::fs::write(
                &snap,
                serde_json::to_string_pretty(&result).unwrap_or_default(),
            );
            let latest = workspace.join(LATEST_REL);
            if let Some(parent) = latest.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            let _ = std::fs::write(
                &latest,
                serde_json::to_string_pretty(&result).unwrap_or_default(),
            );
        }

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "SwarmDigestAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "swarm_digest".to_string(),
            "knowledge_digest".to_string(),
            "learnings_digest".to_string(),
            "swarm_learning".to_string(),
            "meta_learning_digest".to_string(),
            "battery_synthesis".to_string(),
            "learning_trends".to_string(),
            // Compat con rust-sidecar (:8080) y callers que aún rutan por
            // capability gate: el digest es quien consume
            // rag_feedback.jsonl (endpoint /api/v1/subagents/feedback).
            "feedback_collection".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        55
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_record_limit_is_bounded_per_file() {
        assert_eq!(bounded_max_new_records(0), MIN_NEW_RECORDS_PER_FILE);
        assert_eq!(
            bounded_max_new_records(MAX_NEW_RECORDS_PER_FILE),
            MAX_NEW_RECORDS_PER_FILE
        );
        assert_eq!(
            bounded_max_new_records(usize::MAX),
            MAX_NEW_RECORDS_PER_FILE
        );
    }

}
