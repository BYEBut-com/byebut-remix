//! Learning battery — medidor y grifo compartido del knowledge flywheel.
//!
//! Analogía: la "batería de Rick" — cada sidecar/agente enchufa su trabajo
//! exitoso al dataset canónico (`.agents/training/canonical/self_generated/`)
//! y el `CanonicalDataset::load_repo` del RAG lo consume en inferencia.
//!
//! Reglas heredadas de MANIFEST.md:
//! - Formato SFT: {task_id, domain, input.query, expected_output}.
//! - NUNCA aceptar outputs con `"simulated": true` o "[SIMULATED]".
//! - Escritura append-only, una línea JSON por registro.
//! - Dedup por `input.query` normalizada (case-insensitive) y/o
//!   `metadata.dedup_key` dentro del archivo destino.

use serde::Serialize;
use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

/// Directorio canónico de datasets, resoluble por env o por ubicación del crate.
pub fn canonical_root() -> PathBuf {
    if let Ok(dir) = std::env::var("BYEBUT_CANONICAL_DIR") {
        let p = PathBuf::from(dir.trim());
        if !p.as_os_str().is_empty() {
            return p;
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("training")
        .join("canonical")
}

/// Un ejemplo de aprendizaje listo para persistir.
#[derive(Debug, Clone)]
pub struct BatteryEntry {
    /// Archivo destino dentro de `self_generated/` (se sanitiza a `.jsonl`).
    pub file: String,
    /// Dominio SFT (p.ej. "research:interpretation", "prediction:feedback:code").
    pub domain: String,
    /// Query/pregunta en lenguaje natural (>= 10 chars recomendado).
    pub query: String,
    /// Output esperado: string u objeto JSON (se serializa tal cual).
    pub output: serde_json::Value,
    /// Confianza declarada [0,1]. 0.9+ solo para ground truth verificado.
    pub confidence: f64,
    /// Productor: "automated" | "feedback" | "verified" | "agent:<name>".
    pub source: String,
    /// Clave de dedup alternativa (p.ej. prediction_id). Si está, también se
    /// escribe en metadata.dedup_key.
    pub dedup_key: Option<String>,
    /// Metadata extra (type, model, sources_retrieved, ...).
    pub metadata: serde_json::Value,
}

impl BatteryEntry {
    pub fn new(file: &str, domain: &str, query: &str, output: serde_json::Value) -> Self {
        Self {
            file: file.to_string(),
            domain: domain.to_string(),
            query: query.to_string(),
            output,
            confidence: 0.5,
            source: "automated".to_string(),
            dedup_key: None,
            metadata: serde_json::json!({}),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct RecordOutcome {
    pub task_id: String,
    /// Path absoluto del archivo escrito.
    pub file: String,
    /// true si ya existía un registro equivalente (no se duplicó).
    pub deduplicated: bool,
    /// Líneas totales del archivo destino tras la operación.
    pub file_records: usize,
}

/// Recorder del flywheel: append JSONL validado + dedup.
pub struct BatteryRecorder {
    root: PathBuf,
}

impl BatteryRecorder {
    /// Recorder sobre el directorio canónico por defecto
    /// (`BYEBUT_CANONICAL_DIR` o `<workspace>/.agents/training/canonical`).
    pub fn new() -> Self {
        Self {
            root: canonical_root(),
        }
    }

    pub fn with_root(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    /// Valida el nombre de archivo y lo confina a `self_generated/`.
    fn target_path(&self, file: &str) -> Result<PathBuf, String> {
        let sanitized: String = file
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.') {
                    c
                } else {
                    '_'
                }
            })
            .collect();
        let name = if sanitized.ends_with(".jsonl") {
            sanitized
        } else {
            format!("{}.jsonl", sanitized)
        };
        if name == ".jsonl" || name.trim_matches('.').is_empty() {
            return Err("file name inválido".into());
        }
        Ok(self.root.join("self_generated").join(name))
    }

    /// Rechaza outputs simulados (regla dura del dataset canónico).
    fn validate(&self, entry: &BatteryEntry) -> Result<(), String> {
        if entry.query.trim().is_empty() {
            return Err("query vacía".into());
        }
        if entry.output.is_null()
            || entry
                .output
                .as_str()
                .map(|s| s.trim().is_empty())
                .unwrap_or(false)
        {
            return Err("output vacío".into());
        }
        let serialized = serde_json::to_string(&entry.output).unwrap_or_default();
        if serialized.contains("\"simulated\":true")
            || serialized.contains("\"simulated\": true")
            || serialized.contains("[SIMULATED]")
        {
            return Err("output rechazado: marcador [SIMULATED] / simulated:true".into());
        }
        Ok(())
    }

    /// ¿Ya existe un registro equivalente en el archivo destino?
    /// Compara `input.query` (o `prompt` legacy) normalizada y
    /// `metadata.dedup_key` si la entrada la trae.
    fn is_duplicate(path: &Path, entry: &BatteryEntry) -> bool {
        let Ok(content) = fs::read_to_string(path) else {
            return false;
        };
        let q = entry.query.trim().to_lowercase();
        let dk = entry.dedup_key.as_deref().map(|s| s.trim().to_string());
        content.lines().any(|line| {
            let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                return false;
            };
            if let Some(dk) = &dk {
                let existing = v
                    .pointer("/metadata/dedup_key")
                    .and_then(|x| x.as_str())
                    .map(|s| s == dk);
                if existing == Some(true) {
                    return true;
                }
            }
            let existing_q = v
                .pointer("/input/query")
                .or_else(|| v.get("prompt"))
                .and_then(|x| x.as_str())
                .map(|s| s.trim().to_lowercase());
            existing_q.as_deref() == Some(q.as_str())
        })
    }

    /// Persiste un ejemplo SFT. Devuelve outcome con flag `deduplicated`.
    pub fn record(&self, entry: &BatteryEntry) -> Result<RecordOutcome, String> {
        self.validate(entry)?;
        let path = self.target_path(&entry.file)?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("mkdir {}: {}", parent.display(), e))?;
        }

        if Self::is_duplicate(&path, entry) {
            let file_records = fs::read_to_string(&path)
                .map(|c| c.lines().filter(|l| !l.trim().is_empty()).count())
                .unwrap_or(0);
            return Ok(RecordOutcome {
                task_id: String::new(),
                file: path.display().to_string(),
                deduplicated: true,
                file_records,
            });
        }

        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let task_id = format!("bat_{nanos}");

        let mut metadata = match &entry.metadata {
            serde_json::Value::Object(m) => m.clone(),
            serde_json::Value::Null => serde_json::Map::new(),
            other => {
                let mut m = serde_json::Map::new();
                m.insert("extra".into(), other.clone());
                m
            }
        };
        metadata
            .entry("recorded_at".to_string())
            .or_insert_with(|| {
                serde_json::Value::String(chrono::Utc::now().to_rfc3339())
            });
        if let Some(dk) = &entry.dedup_key {
            metadata
                .entry("dedup_key".to_string())
                .or_insert_with(|| serde_json::Value::String(dk.clone()));
        }

        let record = serde_json::json!({
            "task_id": task_id,
            "domain": entry.domain,
            "input": { "query": entry.query.trim() },
            "expected_output": entry.output,
            "confidence": entry.confidence.clamp(0.0, 1.0),
            "source": entry.source,
            "metadata": serde_json::Value::Object(metadata),
        });

        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
            .map_err(|e| format!("open {}: {}", path.display(), e))?;
        writeln!(
            file,
            "{}",
            serde_json::to_string(&record).map_err(|e| e.to_string())?
        )
        .map_err(|e| format!("write {}: {}", path.display(), e))?;

        let file_records = fs::read_to_string(&path)
            .map(|c| c.lines().filter(|l| !l.trim().is_empty()).count())
            .unwrap_or(1);

        Ok(RecordOutcome {
            task_id,
            file: path.display().to_string(),
            deduplicated: false,
            file_records,
        })
    }
}

impl Default for BatteryRecorder {
    fn default() -> Self {
        Self::new()
    }
}

// ─── Stats: el medidor de la batería ─────────────────────────────────────────

#[derive(Debug, Clone, Serialize)]
pub struct FileBatteryStats {
    /// Path relativo al directorio canónico.
    pub file: String,
    pub records: u64,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct BatteryStats {
    pub canonical_dir: String,
    /// Líneas JSON totales en todos los *.jsonl del árbol canónico.
    pub total_records: u64,
    /// Subconjunto con formato SFT recuperable por CanonicalDataset.
    pub sft_records: u64,
    /// Bytes totales de los archivos escaneados.
    pub generated_bytes: u64,
    /// Registros con metadata.recorded_at en las últimas 24h.
    pub last_24h_records: u64,
    /// recorded_at más reciente observado (RFC3339).
    pub newest_recorded_at: Option<String>,
    /// Conteo por dominio SFT (top-level `domain`).
    pub by_domain: BTreeMap<String, u64>,
    /// Conteo por productor (top-level `source`, default "unknown").
    pub by_source: BTreeMap<String, u64>,
    /// Desglose por archivo.
    pub files: Vec<FileBatteryStats>,
}

impl BatteryStats {
    /// Escanea `root` recursivamente (todos los *.jsonl del canónico).
    pub fn collect(root: impl AsRef<Path>) -> Self {
        let root = root.as_ref();
        let mut stats = BatteryStats {
            canonical_dir: root.display().to_string(),
            total_records: 0,
            sft_records: 0,
            generated_bytes: 0,
            last_24h_records: 0,
            newest_recorded_at: None,
            by_domain: BTreeMap::new(),
            by_source: BTreeMap::new(),
            files: Vec::new(),
        };

        let cutoff = chrono::Utc::now() - chrono::Duration::hours(24);
        let mut newest_ts: Option<chrono::DateTime<chrono::Utc>> = None;

        for entry in WalkDir::new(root).into_iter().filter_map(|e| e.ok()) {
            let path = entry.path();
            if !path.is_file() || path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
                continue;
            }
            let Ok(content) = fs::read_to_string(path) else {
                continue;
            };
            let bytes = content.len() as u64;
            stats.generated_bytes += bytes;

            let rel = path
                .strip_prefix(root)
                .unwrap_or(path)
                .display()
                .to_string();
            let mut file_records = 0u64;

            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                file_records += 1;
                stats.total_records += 1;

                let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                    continue;
                };

                // SFT check: input.query no vacío + expected_output presente.
                let is_sft = v
                    .pointer("/input/query")
                    .and_then(|q| q.as_str())
                    .map(|q| !q.trim().is_empty())
                    .unwrap_or(false)
                    && v.get("expected_output").map(|o| !o.is_null()).unwrap_or(false);
                if is_sft {
                    stats.sft_records += 1;
                }

                let domain = v
                    .get("domain")
                    .and_then(|d| d.as_str())
                    .unwrap_or("unknown")
                    .to_string();
                *stats.by_domain.entry(domain).or_insert(0) += 1;

                let source = v
                    .get("source")
                    .or_else(|| v.pointer("/metadata/source"))
                    .and_then(|s| s.as_str())
                    .unwrap_or("unknown")
                    .to_string();
                *stats.by_source.entry(source).or_insert(0) += 1;

                if let Some(ts_str) = v
                    .pointer("/metadata/recorded_at")
                    .or_else(|| v.pointer("/metadata/timestamp"))
                    .and_then(|t| t.as_str())
                {
                    if let Ok(ts) = chrono::DateTime::parse_from_rfc3339(ts_str) {
                        let ts_utc = ts.with_timezone(&chrono::Utc);
                        if ts_utc > cutoff {
                            stats.last_24h_records += 1;
                        }
                        if newest_ts.map(|n| ts_utc > n).unwrap_or(true) {
                            newest_ts = Some(ts_utc);
                        }
                    }
                }
            }

            if file_records > 0 {
                stats.files.push(FileBatteryStats {
                    file: rel,
                    records: file_records,
                    bytes,
                });
            }
        }

        stats.files.sort_by(|a, b| b.records.cmp(&a.records));
        stats.newest_recorded_at = newest_ts.map(|t| t.to_rfc3339());
        stats
    }

    /// Stats sobre el directorio canónico por defecto.
    pub fn collect_default() -> Self {
        Self::collect(canonical_root())
    }
}

// ─── Quality gate ────────────────────────────────────────────────────────────
// Cruza records de la batería contra ground truth verificado (feedback real) para
// responder: ¿el aprendizaje declarado realmente se apoya en outcomes, o es solo
// confianza auto-declarada? Reporte de solo lectura — no muta el dataset.

/// Una fila del reporte de calidad por dominio.
#[derive(Debug, Clone, serde::Serialize)]
pub struct DomainQuality {
    pub domain: String,
    /// Records totales en la batería para este dominio.
    pub records: usize,
    /// Records con `confidence >= 0.7` — elegibles para fine-tune.
    pub high_confidence: usize,
    /// Confidence promedio declarado por los productores.
    pub avg_confidence: f64,
    /// Sources distintos que produjeron records en este dominio.
    pub sources: Vec<String>,
    /// Records de este dominio que provienen de feedback verificado
    /// (`source` contiene "feedback" o el archivo es prediction_feedback.jsonl).
    pub verified_records: usize,
}

/// Reporte global del quality gate.
#[derive(Debug, Clone, serde::Serialize)]
pub struct QualityReport {
    pub generated_at: String,
    /// Records totales escaneados (todas las fuentes self_generated).
    pub total_records: usize,
    /// Domains con al menos un record verificado por outcome real.
    pub verified_domains: usize,
    /// Domains totales con records.
    pub total_domains: usize,
    /// Ratio verified_domains / total_domains — "¿cuánto del dataset tiene
    /// respaldo de ground truth?". 0.0 = todo auto-declarado, 1.0 = todo verificado.
    pub verified_ratio: f64,
    /// Records elegibles para fine-tune (confidence >= 0.7).
    pub fine_tune_eligible: usize,
    pub by_domain: Vec<DomainQuality>,
}

/// Confianza mínima para considerar un record "elegible para fine-tune".
pub const FINE_TUNE_CONFIDENCE_THRESHOLD: f64 = 0.7;

/// Extrae `domain`, `confidence` y `source`/`file` de una línea JSONL.
/// Tolera los dos shapes canónicos: `{domain, confidence, source}` plano y
/// metadata anidada.
fn quality_fields(line: &serde_json::Value) -> (Option<String>, Option<f64>, Option<String>, bool) {
    let domain = line
        .get("domain")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let confidence = line
        .get("confidence")
        .and_then(|v| v.as_f64());
    let meta_source = line
        .get("metadata")
        .and_then(|m| m.get("source"))
        .and_then(|v| v.as_str());
    let source = line
        .get("source")
        .and_then(|v| v.as_str())
        .or(meta_source)
        .map(|s| s.to_string());
    let verified = source
        .as_deref()
        .map(|s| s.contains("feedback") || s.contains("verified"))
        .unwrap_or(false);
    (domain, confidence, source, verified)
}

/// Construye el reporte de calidad sobre `root` (directorio canónico).
pub fn quality_report(root: &Path) -> QualityReport {
    let self_gen = root.join("self_generated");
    let mut by_domain: std::collections::BTreeMap<String, DomainQuality> =
        std::collections::BTreeMap::new();
    let mut total_records = 0usize;

    if let Ok(entries) = std::fs::read_dir(&self_gen) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
                continue;
            }
            let is_feedback_file = path
                .file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.contains("feedback"))
                .unwrap_or(false);
            let Ok(content) = std::fs::read_to_string(&path) else {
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
                total_records += 1;
                let (domain, confidence, source, verified_flag) = quality_fields(&v);
                let verified = verified_flag || is_feedback_file;
                let domain = domain.unwrap_or_else(|| "unknown".to_string());
                let conf = confidence.unwrap_or(0.0);
                let entry = by_domain.entry(domain.clone()).or_insert_with(|| DomainQuality {
                    domain,
                    records: 0,
                    high_confidence: 0,
                    avg_confidence: 0.0,
                    sources: Vec::new(),
                    verified_records: 0,
                });
                entry.records += 1;
                if conf >= FINE_TUNE_CONFIDENCE_THRESHOLD {
                    entry.high_confidence += 1;
                }
                entry.avg_confidence += conf;
                if verified {
                    entry.verified_records += 1;
                }
                if let Some(src) = source {
                    if !entry.sources.contains(&src) {
                        entry.sources.push(src);
                    }
                }
            }
        }
    }

    let mut fine_tune_eligible = 0usize;
    let mut verified_domains = 0usize;
    let mut domains: Vec<DomainQuality> = by_domain.into_values().collect();
    for d in &mut domains {
        if d.records > 0 {
            d.avg_confidence /= d.records as f64;
        }
        d.sources.sort();
        if d.verified_records > 0 {
            verified_domains += 1;
        }
        fine_tune_eligible += d.high_confidence;
    }
    // Orden: más records primero (los dominios con más masa crítica arriba).
    domains.sort_by(|a, b| b.records.cmp(&a.records));

    let total_domains = domains.len();
    QualityReport {
        generated_at: chrono::Utc::now().to_rfc3339(),
        total_records,
        verified_domains,
        total_domains,
        verified_ratio: if total_domains > 0 {
            verified_domains as f64 / total_domains as f64
        } else {
            0.0
        },
        fine_tune_eligible,
        by_domain: domains,
    }
}

/// Reporte sobre el directorio canónico por defecto.
pub fn quality_report_default() -> QualityReport {
    quality_report(&canonical_root())
}

/// Exporta el subset "fine-tune ready": todos los records de `self_generated/`
/// con `confidence >= min_confidence`, en el formato JSONL canónico original.
/// Es el filtro que separa datos con respaldo (ground truth / benchmarks) del
/// destilado LLM de baja confianza — el insumo del training set SFT.
pub fn export_finetune_set(root: &Path, min_confidence: f64) -> Vec<serde_json::Value> {
    let self_gen = root.join("self_generated");
    let mut out = Vec::new();
    let Ok(entries) = std::fs::read_dir(&self_gen) else {
        return out;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
            continue;
        }
        let Ok(content) = std::fs::read_to_string(&path) else {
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
            let (_, confidence, _, _) = quality_fields(&v);
            if confidence.unwrap_or(0.0) >= min_confidence {
                out.push(v);
            }
        }
    }
    out
}

/// Progreso hacia masa crítica de fine-tune: records elegibles vs. target.
/// Devuelve `(elegibles, target, pct)` donde pct = elegibles/target (>=1.0 = listo).
pub fn finetune_progress(root: &Path, target: usize) -> (usize, usize, f64) {
    let eligible = export_finetune_set(root, FINE_TUNE_CONFIDENCE_THRESHOLD).len();
    let pct = if target > 0 {
        eligible as f64 / target as f64
    } else {
        0.0
    };
    (eligible, target, pct)
}

/// Progreso sobre el directorio canónico por defecto.
pub fn finetune_progress_default(target: usize) -> (usize, usize, f64) {
    finetune_progress(&canonical_root(), target)
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp_root() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "battery_test_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        ));
        fs::create_dir_all(dir.join("self_generated")).unwrap();
        dir
    }

    #[test]
    fn record_writes_sft_line() {
        let root = tmp_root();
        let rec = BatteryRecorder::with_root(&root);
        let mut e = BatteryEntry::new(
            "test.jsonl",
            "test:domain",
            "¿Cómo funciona el flywheel de aprendizaje?",
            serde_json::json!({"answer": "append-only"}),
        );
        e.confidence = 0.9;
        e.source = "verified".into();
        let out = rec.record(&e).unwrap();
        assert!(!out.deduplicated);
        assert!(out.task_id.starts_with("bat_"));

        let content = fs::read_to_string(root.join("self_generated/test.jsonl")).unwrap();
        let v: serde_json::Value = serde_json::from_str(content.lines().next().unwrap()).unwrap();
        assert_eq!(v["domain"], "test:domain");
        assert_eq!(v["input"]["query"], e.query);
        assert_eq!(v["confidence"], 0.9);
        assert_eq!(v["source"], "verified");
        assert!(v["metadata"]["recorded_at"].is_string());
    }

    #[test]
    fn record_dedups_by_query_and_key() {
        let root = tmp_root();
        let rec = BatteryRecorder::with_root(&root);
        let mut e = BatteryEntry::new(
            "dedup.jsonl",
            "d",
            "Query única de prueba para dedup",
            serde_json::json!("x"),
        );
        e.dedup_key = Some("pred-123".into());
        assert!(!rec.record(&e).unwrap().deduplicated);
        // Misma query, distinta key → dedup por query.
        let mut e2 = e.clone();
        e2.dedup_key = Some("pred-456".into());
        assert!(rec.record(&e2).unwrap().deduplicated);
        // Misma key, query distinta → dedup por key.
        let mut e3 = BatteryEntry::new(
            "dedup.jsonl",
            "d",
            "Otra query completamente diferente",
            serde_json::json!("y"),
        );
        e3.dedup_key = Some("pred-123".into());
        assert!(rec.record(&e3).unwrap().deduplicated);
    }

    #[test]
    fn record_rejects_simulated() {
        let root = tmp_root();
        let rec = BatteryRecorder::with_root(&root);
        let e = BatteryEntry::new(
            "bad.jsonl",
            "d",
            "Query de prueba simulada",
            serde_json::json!({"simulated": true}),
        );
        assert!(rec.record(&e).is_err());
    }

    #[test]
    fn stats_counts_files_domains_sources() {
        let root = tmp_root();
        let rec = BatteryRecorder::with_root(&root);
        let mut e = BatteryEntry::new(
            "a.jsonl",
            "dom:a",
            "Primera query de stats",
            serde_json::json!("out"),
        );
        e.source = "agent:x".into();
        rec.record(&e).unwrap();
        rec.record(&BatteryEntry::new(
            "b.jsonl",
            "dom:b",
            "Segunda query de stats",
            serde_json::json!("out2"),
        ))
        .unwrap();

        let stats = BatteryStats::collect(&root);
        assert_eq!(stats.total_records, 2);
        assert_eq!(stats.sft_records, 2);
        assert_eq!(stats.by_domain.get("dom:a"), Some(&1));
        assert_eq!(stats.by_domain.get("dom:b"), Some(&1));
        assert_eq!(stats.by_source.get("agent:x"), Some(&1));
        assert_eq!(stats.files.len(), 2);
        assert!(stats.newest_recorded_at.is_some());
        assert_eq!(stats.last_24h_records, 2);
    }

    #[test]
    fn quality_report_counts_verified_and_fine_tune() {
        let root = tmp_root();
        let sg = root.join("self_generated");
        fs::create_dir_all(&sg).unwrap();
        // Un record auto-declarado (agent) + uno de feedback verificado.
        fs::write(
            sg.join("agent_results.jsonl"),
            concat!(
                r#"{"domain":"agent:X","confidence":0.6,"source":"agent:x","input":{"query":"q1"},"expected_output":"o"}"#,
                "\n",
                r#"{"domain":"agent:X","confidence":0.9,"source":"agent:x","input":{"query":"q2"},"expected_output":"o"}"#,
                "\n"
            ),
        )
        .unwrap();
        fs::write(
            sg.join("prediction_feedback.jsonl"),
            r#"{"domain":"prediction:feedback","confidence":0.8,"source":"feedback","input":{"query":"q3"},"expected_output":"o"}"#,
        )
        .unwrap();

        let report = quality_report(&root);
        assert_eq!(report.total_records, 3);
        assert_eq!(report.total_domains, 2);
        assert_eq!(report.verified_domains, 1);
        assert!((report.verified_ratio - 0.5).abs() < 1e-9);
        // agent:X tiene 1 high-confidence (0.9) + prediction:feedback tiene 1 (0.8).
        assert_eq!(report.fine_tune_eligible, 2);
        let ax = report
            .by_domain
            .iter()
            .find(|d| d.domain == "agent:X")
            .unwrap();
        assert_eq!(ax.records, 2);
        assert_eq!(ax.verified_records, 0);
        assert!((ax.avg_confidence - 0.75).abs() < 1e-9);
        let fb = report
            .by_domain
            .iter()
            .find(|d| d.domain == "prediction:feedback")
            .unwrap();
        assert_eq!(fb.verified_records, 1);
    }

    #[test]
    fn export_finetune_set_filters_by_confidence() {
        let root = tmp_root();
        let sg = root.join("self_generated");
        fs::create_dir_all(&sg).unwrap();
        fs::write(
            sg.join("mixed.jsonl"),
            concat!(
                r#"{"domain":"d","confidence":0.9,"source":"verified","input":{"query":"high"},"expected_output":"o"}"#,
                "\n",
                r#"{"domain":"d","confidence":0.4,"source":"automated","input":{"query":"low"},"expected_output":"o"}"#,
                "\n",
                "linea invalida {no json}\n"
            ),
        )
        .unwrap();

        let all = export_finetune_set(&root, 0.0);
        assert_eq!(all.len(), 2);
        let ready = export_finetune_set(&root, FINE_TUNE_CONFIDENCE_THRESHOLD);
        assert_eq!(ready.len(), 1);
        assert_eq!(ready[0]["confidence"], 0.9);

        let (eligible, target, pct) = finetune_progress(&root, 2);
        assert_eq!(eligible, 1);
        assert_eq!(target, 2);
        assert!((pct - 0.5).abs() < 1e-9);
    }
}
