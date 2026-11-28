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
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs::{self, OpenOptions};
use std::hash::{Hash, Hasher};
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

// ─── Repo namespacing ────────────────────────────────────────────────────────
//
// El dataset canónico es compartido por todos los repos que usen el stack
// ByeBut (ByeBut Remix, ssgrok-workspace, futuros). Cada record estampa
// `"repo"` top-level para que stats/exports/RAG puedan separar el
// aprendizaje por codebase — un repo nunca contamina el training set de otro.
//
// Regla de compatibilidad: records SIN `repo` (todo el histórico) se tratan
// como `DEFAULT_REPO` — fueron producidos por la infra ByeBut, así que la
// etiqueta es correcta, no una suposición.

/// Repo por defecto del dataset canónico.
pub const DEFAULT_REPO: &str = "byebut-remix";

/// Sanitiza un repo tag: minúsculas, solo `[a-z0-9._-]` (resto → `-`),
/// colapsa separadores repetidos, trim de `-`/`.` en bordes, cap 64 chars.
/// Devuelve `None` si el resultado queda vacío.
pub fn sanitize_repo(raw: &str) -> Option<String> {
    let mut out = String::with_capacity(raw.len().min(64));
    let mut last_dash = false;
    for c in raw.trim().chars().flat_map(char::to_lowercase) {
        let ok = c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-');
        if ok {
            out.push(c);
            last_dash = false;
        } else if !last_dash && !out.is_empty() {
            out.push('-');
            last_dash = true;
        }
        if out.len() >= 64 {
            break;
        }
    }
    let trimmed = out.trim_matches(['-', '.']).to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}

/// Tag del repo local: `BYEBUT_REPO` (sanitizado) o `DEFAULT_REPO`.
/// Es el default de escritura cuando el productor no declara repo y el
/// filtro de lectura para el RAG/dataset de este deployment.
pub fn repo_tag() -> String {
    std::env::var("BYEBUT_REPO")
        .ok()
        .and_then(|v| sanitize_repo(&v))
        .unwrap_or_else(|| DEFAULT_REPO.to_string())
}

/// Repo efectivo de un record JSONL: `repo` top-level → `/metadata/repo`
/// → `DEFAULT_REPO`. Tolera records viejos sin el campo.
pub fn record_repo(v: &serde_json::Value) -> String {
    v.get("repo")
        .and_then(|r| r.as_str())
        .or_else(|| {
            v.pointer("/metadata/repo")
                .and_then(|r| r.as_str())
        })
        .and_then(sanitize_repo)
        .unwrap_or_else(|| DEFAULT_REPO.to_string())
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
    /// Repo del codebase que produjo el ejemplo (namespacing multi-repo).
    /// `None` → `repo_tag()` al persistir (default `byebut-remix`).
    pub repo: Option<String>,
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
            repo: None,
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
}

// ─── Dedup index ─────────────────────────────────────────────────────────────
//
// `record()` se llama por cada ejemplo del flywheel y el archivo destino
// puede pesar >100MB con varios procesos escribiendo en paralelo: la
// versión original releía el JSONL completo hasta 3 veces por append
// (dedup + count_lines), y la variante con rebuild-on-stat-change
// repetía ese scan completo en CADA record porque el mtime cambiaba
// constantemente por writes ajenos (battery_inbox.jsonl ~121MB →
// records de 100-400s y workers actix bloqueados, 2026-11-27).
// El índice es un HashSet de hashes u64 en memoria, keyed por path,
// que se extiende INCREMENTALMENTE: como el dataset es append-only,
// cada sync solo parsea los bytes nuevos desde el último offset
// indexado (el tail puede incluir appends de otros procesos — se
// indexan igual). Full rebuild solo al boot, ante archivo ausente o
// truncamiento/rewrite (size menor o mtime distinto con igual size).
// Es proceso-global porque varios productores hacen
// `BatteryRecorder::new()` por llamada — un índice por instancia no
// compartiría nada entre records. Multi-proceso: cada sidecar mantiene
// el suyo y solo paga O(bytes nuevos) por record. El formato JSONL NO
// cambia: esto es solo una vista de lectura del dedup.

/// Hash determinista de una clave de dedup (repo + tipo + valor).
/// Colisión u64 sobre ~1M de claves: ~1e-8 — un falso positivo solo
/// saltearía un record duplicado-like, nunca corrompe el dataset.
fn dedup_hash(repo: &str, tag: u8, value: &str) -> u64 {
    let mut h = std::collections::hash_map::DefaultHasher::new();
    repo.hash(&mut h);
    tag.hash(&mut h);
    value.hash(&mut h);
    h.finish()
}

/// Índice de dedup de UN archivo JSONL destino.
struct DedupIndex {
    /// Bytes ya indexados: offset hasta el último `'\n'` completo
    /// visto. Como el dataset es append-only, los records nunca se
    /// reescriben — alcanza con escanear el tail nuevo en cada sync.
    /// `None` = archivo ausente o nunca indexado.
    size: Option<u64>,
    mtime: Option<std::time::SystemTime>,
    /// Total de bytes `\n` observados — equivalente a `count_lines`.
    line_count: usize,
    /// Hashes de las claves de dedup (repo-scoped, ver `dedup_hash`).
    keys: HashSet<u64>,
}

impl DedupIndex {
    /// Índice vacío para archivo ausente.
    fn empty() -> Self {
        Self {
            size: None,
            mtime: None,
            line_count: 0,
            keys: HashSet::new(),
        }
    }

    /// Sincroniza el índice con el estado actual del archivo.
    /// Append-only: solo parsea el tail nuevo desde `size` indexado;
    /// full rebuild únicamente en primera observación, archivo
    /// ausente o truncamiento/rewrite detectado por size/mtime.
    fn sync(&mut self, path: &Path) {
        let Ok(meta) = fs::metadata(path) else {
            // Archivo inaccesible: si el índice lo creía presente,
            // reset (mismo fail-open que el read_to_string original).
            if self.size.is_some() {
                *self = Self::empty();
            }
            return;
        };
        let disk = meta.len();
        let mtime = meta.modified().ok();
        match self.size {
            // Primera observación o archivo achicado → scan completo.
            None => *self = Self::build(path),
            Some(prev) if disk < prev => *self = Self::build(path),
            Some(prev) if disk == prev => {
                // Mismo tamaño: solo es seguro si tampoco cambió mtime
                // (un rewrite in-place con igual tamaño invalidaría keys).
                if mtime != self.mtime {
                    *self = Self::build(path);
                }
            }
            Some(prev) => {
                self.scan_tail(path, prev);
                self.mtime = mtime;
            }
        }
    }

    /// Parsea solo las líneas completas nuevas a partir del offset
    /// `from`. El tail puede terminar en una línea parcial (write en
    /// curso de otro proceso): se consume hasta el último `'\n'` y el
    /// remanente se reintenta en el próximo sync. Fail-open: cualquier
    /// error de I/O deja el índice como estaba.
    fn scan_tail(&mut self, path: &Path, from: u64) {
        use std::io::{Read, Seek, SeekFrom};
        let Ok(mut f) = fs::File::open(path) else {
            return;
        };
        if f.seek(SeekFrom::Start(from)).is_err() {
            return;
        }
        let mut buf = Vec::new();
        if (&mut f).read_to_end(&mut buf).is_err() {
            return;
        }
        let Some(last_nl) = buf.iter().rposition(|b| *b == b'\n') else {
            return;
        };
        let consumed = last_nl + 1;
        self.size = Some(from + consumed as u64);
        self.line_count += buf[..consumed]
            .iter()
            .filter(|b| **b == b'\n')
            .count();
        if let Ok(content) = std::str::from_utf8(&buf[..consumed]) {
            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                    continue;
                };
                Self::index_record(&v, &mut self.keys);
            }
        }
    }

    /// Scan completo O(n) — solo corre al boot del proceso o cuando otro
    /// writer movió size/mtime desde el último check.
    fn build(path: &Path) -> Self {
        let Ok(meta) = fs::metadata(path) else {
            return Self::empty();
        };
        let size = Some(meta.len());
        let mtime = meta.modified().ok();
        let Ok(bytes) = fs::read(path) else {
            // Metadata OK pero lectura falla: fail-open con dedup vacío
            // (equivale al `read_to_string` fallido → is_duplicate=false).
            return Self {
                size,
                mtime,
                line_count: 0,
                keys: HashSet::new(),
            };
        };
        let line_count = bytes.iter().filter(|b| **b == b'\n').count();
        let mut keys = HashSet::new();
        // UTF-8 inválido → mismo fail-open que read_to_string original.
        if let Ok(content) = std::str::from_utf8(&bytes) {
            for line in content.lines() {
                let line = line.trim();
                if line.is_empty() {
                    continue;
                }
                let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                    continue;
                };
                Self::index_record(&v, &mut keys);
            }
        }
        Self {
            size,
            mtime,
            line_count,
            keys,
        }
    }

    /// Extrae las claves de dedup de un record JSONL ya parseado —
    /// misma semántica que `line_is_duplicate`: repo vía `record_repo`,
    /// query de `input.query` (o `prompt` legacy) normalizada
    /// (trim+lowercase), y `metadata.dedup_key` verbatim.
    fn index_record(v: &serde_json::Value, keys: &mut HashSet<u64>) {
        let repo = record_repo(v);
        if let Some(q) = v
            .pointer("/input/query")
            .or_else(|| v.get("prompt"))
            .and_then(|x| x.as_str())
        {
            let q = q.trim().to_lowercase();
            if !q.is_empty() {
                keys.insert(dedup_hash(&repo, b'q', &q));
            }
        }
        if let Some(dk) = v
            .pointer("/metadata/dedup_key")
            .and_then(|x| x.as_str())
        {
            keys.insert(dedup_hash(&repo, b'k', dk));
        }
    }

    /// Claves que aportaría `entry` al índice (para update incremental
    /// tras nuestro propio append, sin re-scan).
    fn entry_keys(entry: &BatteryEntry, repo: &str) -> (u64, Option<u64>) {
        let q = entry.query.trim().to_lowercase();
        let q_hash = dedup_hash(repo, b'q', &q);
        // El record escrito estampa `dedup_key` verbatim (sin trim) en
        // metadata — el índice guarda el valor crudo igual que `build`.
        let dk_hash = entry
            .dedup_key
            .as_deref()
            .map(|dk| dedup_hash(repo, b'k', dk));
        (q_hash, dk_hash)
    }

    /// Lookup O(1): replica `line_is_duplicate` — mismo repo Y
    /// (dedup_key igual O query igual). La query siempre cuenta; el
    /// dedup_key solo si la entrada lo trae (trimmed, como el original).
    fn contains(&self, entry: &BatteryEntry, repo: &str) -> bool {
        let (q_hash, _) = Self::entry_keys(entry, repo);
        if self.keys.contains(&q_hash) {
            return true;
        }
        if let Some(dk) = entry.dedup_key.as_deref().map(|s| s.trim()) {
            if self
                .keys
                .contains(&dedup_hash(repo, b'k', dk))
            {
                return true;
            }
        }
        false
    }
}

/// Índices por path absoluto — compartido por todos los `BatteryRecorder`
/// del proceso (los productores recrean el recorder por llamada).
static DEDUP_INDEXES: std::sync::OnceLock<
    std::sync::Mutex<HashMap<PathBuf, DedupIndex>>,
> = std::sync::OnceLock::new();

fn dedup_indexes() -> &'static std::sync::Mutex<HashMap<PathBuf, DedupIndex>> {
    DEDUP_INDEXES.get_or_init(|| std::sync::Mutex::new(HashMap::new()))
}

/// Devuelve (es_duplicado, líneas_totales) leyendo el índice global.
/// Un solo `stat` por record; el scan del archivo es incremental
/// (solo bytes nuevos desde el último offset indexado).
fn dedup_check(path: &Path, entry: &BatteryEntry, repo: &str) -> (bool, usize) {
    let indexes = dedup_indexes();
    let mut map = indexes.lock().unwrap_or_else(|e| e.into_inner());
    let idx = map
        .entry(path.to_path_buf())
        .or_insert_with(DedupIndex::empty);
    idx.sync(path);
    (idx.contains(entry, repo), idx.line_count)
}

impl BatteryRecorder {
    /// Repo que se estampará en el record: `entry.repo` sanitizado o
    /// `repo_tag()` (BYEBUT_REPO → default `byebut-remix`).
    fn entry_repo(entry: &BatteryEntry) -> String {
        entry
            .repo
            .as_deref()
            .and_then(sanitize_repo)
            .unwrap_or_else(repo_tag)
    }

    /// Persiste un ejemplo SFT. Devuelve outcome con flag `deduplicated`.
    pub fn record(&self, entry: &BatteryEntry) -> Result<RecordOutcome, String> {
        self.validate(entry)?;
        let path = self.target_path(&entry.file)?;
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("mkdir {}: {}", parent.display(), e))?;
        }

        let repo = Self::entry_repo(entry);
        let (is_dup, file_records) = dedup_check(&path, entry, &repo);
        if is_dup {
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
            "repo": repo,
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
        // Una sola write syscall por record: writeln! emitia el JSON y el
        // salto de linea en writes separados y dos procesos concurrentes
        // podian intercalar, dejando lineas con concatenados "}{"
        // (146 records corruptos detectados en battery_inbox.jsonl el
        // 2026-11-19).
        let line = format!(
            "{}{}",
            serde_json::to_string(&record).map_err(|e| e.to_string())?,
            char::from(10)
        );
        file.write_all(line.as_bytes())
            .map_err(|e| format!("write {}: {}", path.display(), e))?;

        // El dedup_check de abajo ya sincroniza el índice de forma
        // incremental: el tail escaneado incluye nuestra línea recién
        // escrita (y cualquier append ajeno intercalado).
        let file_records = dedup_check(&path, entry, &repo).1;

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
    /// Conteo por repo (top-level `repo`; records viejos sin el campo
    /// cuentan como `DEFAULT_REPO` = "byebut-remix").
    pub by_repo: BTreeMap<String, u64>,
    /// Desglose por archivo.
    pub files: Vec<FileBatteryStats>,
}

impl BatteryStats {
    /// Escanea `root` recursivamente (todos los *.jsonl del canónico).
    pub fn collect(root: impl AsRef<Path>) -> Self {
        Self::collect_filtered(root, None)
    }

    /// Igual que `collect` pero opcionalmente filtra por repo: solo cuentan
    /// records cuyo `record_repo` == `repo` (records sin `repo` = DEFAULT_REPO).
    /// Con `None` el comportamiento es idéntico a `collect`.
    pub fn collect_filtered(root: impl AsRef<Path>, repo: Option<&str>) -> Self {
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
            by_repo: BTreeMap::new(),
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
                let parsed = serde_json::from_str::<serde_json::Value>(line);
                if let Some(filter) = repo {
                    // Filtrado por repo: solo records parseables del repo
                    // pedido cuentan (los no-parseables se omiten del todo).
                    let keep = parsed
                        .as_ref()
                        .ok()
                        .map(|v| record_repo(v) == filter)
                        .unwrap_or(false);
                    if !keep {
                        continue;
                    }
                }
                file_records += 1;
                stats.total_records += 1;

                let Ok(v) = parsed else {
                    continue;
                };

                *stats
                    .by_repo
                    .entry(record_repo(&v))
                    .or_insert(0) += 1;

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
    /// Distribución por tier de procedencia: `verified`, `agent_reported`,
    /// `llm_distilled`, `other`. Un record sin evidencia objetiva no vale
    /// lo mismo que uno con ground truth — el fine-tune debería pesar
    /// por tier, no solo por confidence.
    pub records_by_tier: std::collections::BTreeMap<String, usize>,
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
    /// Totales globales por tier de procedencia (ver `DomainQuality::records_by_tier`).
    pub by_tier: std::collections::BTreeMap<String, usize>,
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
    let src_is_measured = source
        .as_deref()
        .map(|s| s.contains("measured"))
        .unwrap_or(false);
    let mut verified = source
        .as_deref()
        .map(|s| s.contains("feedback") || s.contains("verified"))
        .unwrap_or(false);
    // Self-play correctness con veredicto pass: el check consultó estado
    // real del sistema (HTTP/TCP/git/JSON) — evidencia objetiva de la misma
    // clase que los verified:agent:*. Solo passed==true promueve: un fail
    // es medición real pero no es un output correcto para SFT.
    if !verified
        && src_is_measured
        && line.pointer("/expected_output/passed").and_then(|v| v.as_bool()) == Some(true)
        && line.pointer("/expected_output/check").is_some()
    {
        verified = true;
    }
    (domain, confidence, source, verified)
}

/// Tier de procedencia de un record para el quality gate.
///
/// - `verified`: ground truth — feedback de outcome real, evidencia
///   objetiva (`verified:*`, `metadata.verification` objective/deterministic)
///   o archivo `*feedback*.jsonl`.
/// - `llm_distilled`: output de un LLM sin verificación (SCRIBE distill,
///   `agent:llm_distilled`, `verification: llm_inferred`).
/// - `agent_reported`: ejecución de subagente auto-reportada (solo éxitos
///   llegan al battery) — útil pero sin verificación externa.
/// - `other`: productores varios (research fast-path, self-play, etc.).
fn provenance_tier(line: &serde_json::Value, verified: bool) -> &'static str {
    if verified {
        return "verified";
    }
    let verification = line
        .pointer("/metadata/verification")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let source = line
        .get("source")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let domain = line
        .get("domain")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    if verification == "llm_inferred" || source.contains("llm") {
        "llm_distilled"
    } else if verification == "self_reported"
        || domain.starts_with("agent:")
        || source.starts_with("agent:")
    {
        "agent_reported"
    } else {
        "other"
    }
}

/// Construye el reporte de calidad sobre `root` (directorio canónico).
pub fn quality_report(root: &Path) -> QualityReport {
    quality_report_repo(root, None)
}

/// Igual que `quality_report` pero filtrando por repo cuando `repo` es
/// `Some` (records sin `repo` cuentan como `DEFAULT_REPO`).
pub fn quality_report_repo(root: &Path, repo: Option<&str>) -> QualityReport {
    let self_gen = root.join("self_generated");
    let mut by_domain: std::collections::BTreeMap<String, DomainQuality> =
        std::collections::BTreeMap::new();
    let mut by_tier: std::collections::BTreeMap<String, usize> =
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
                if let Some(filter) = repo {
                    if record_repo(&v) != filter {
                        continue;
                    }
                }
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
                    records_by_tier: std::collections::BTreeMap::new(),
                });
                entry.records += 1;
                let tier = provenance_tier(&v, verified);
                *entry
                    .records_by_tier
                    .entry(tier.to_string())
                    .or_default() += 1;
                *by_tier.entry(tier.to_string()).or_default() += 1;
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
        by_tier,
        by_domain: domains,
    }
}

/// Reporte sobre el directorio canónico por defecto.
pub fn quality_report_default() -> QualityReport {
    quality_report(&canonical_root())
}

/// Reporte filtrado por repo sobre el directorio canónico por defecto.
pub fn quality_report_repo_default(repo: Option<&str>) -> QualityReport {
    quality_report_repo(&canonical_root(), repo)
}

/// Exporta el subset "fine-tune ready": todos los records de `self_generated/`
/// con `confidence >= min_confidence`, en el formato JSONL canónico original.
/// Es el filtro que separa datos con respaldo (ground truth / benchmarks) del
/// destilado LLM de baja confianza — el insumo del training set SFT.
pub fn export_finetune_set(root: &Path, min_confidence: f64) -> Vec<serde_json::Value> {
    export_finetune_set_repo(root, min_confidence, None)
}

/// Igual que `export_finetune_set` pero solo records del repo indicado
/// (`None` = todos los repos).
pub fn export_finetune_set_repo(
    root: &Path,
    min_confidence: f64,
    repo: Option<&str>,
) -> Vec<serde_json::Value> {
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
            if let Some(filter) = repo {
                if record_repo(&v) != filter {
                    continue;
                }
            }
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
    finetune_progress_repo(root, target, None)
}

/// Igual que `finetune_progress` filtrando por repo (`None` = todos).
pub fn finetune_progress_repo(
    root: &Path,
    target: usize,
    repo: Option<&str>,
) -> (usize, usize, f64) {
    let eligible = export_finetune_set_repo(root, FINE_TUNE_CONFIDENCE_THRESHOLD, repo).len();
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

// ─── SFT Legitimacy ──────────────────────────────────────────────────────────
//
// Estándar "registro SFT legítimo": origen auténtico, sin contaminación de
// benchmarks, formato válido, legal, alineado. `legitimacy_check` aplica las
// reglas duras; `legitimacy_class` clasifica el origen (verified / synthetic /
// self_reported); los formatters producen chatml/alpaca para cualquier trainer.

/// System prompt base para el formato chatml — mismo espíritu que el
/// Modelfile de byebut-mistral (honestidad dura, sin métricas inventadas).
const SFT_SYSTEM_PROMPT: &str = "Sos el asistente local de ByeBut: plataforma de bienestar digital con blockchain L1, predictores y agentes autónomos. Respondé en el idioma del usuario. Sé conciso, técnico y honesto: nunca inventes métricas ni resultados.";

/// Extrae la query de un record canónico. Tolera `input.query`, `query` y
/// `prompt` en raíz.
fn record_query(v: &serde_json::Value) -> Option<String> {
    v.pointer("/input/query")
        .or_else(|| v.get("query"))
        .or_else(|| v.get("prompt"))
        .or_else(|| v.pointer("/input/prompt"))
        .and_then(|q| q.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

/// Extrae el output esperado. Tolera `expected_output`, `output`, `response`.
fn record_output<'a>(v: &'a serde_json::Value) -> Option<&'a serde_json::Value> {
    v.get("expected_output")
        .or_else(|| v.get("output"))
        .or_else(|| v.get("response"))
        .or_else(|| v.pointer("/input/output"))
        .filter(|o| !o.is_null())
}

/// Tokens/frases que delatan contaminación de benchmarks o contenido de examen.
/// Conservador a propósito: palabras genéricas como "test" o "benchmark" a
/// secas NO bloquean (hay dominios legítimos `factcheck:benchmark`, `ops:test-*`).
const BENCHMARK_MARKERS: &[&str] = &[
    "mmlu", "gsm8k", "humaneval", "mbpp", "bigbench", "test split",
    "leaderboard", "exam question", "quiz answer",
];
const BENCHMARK_TOKENS: &[&str] = &["exam", "exams", "examination", "quiz"];

/// Reglas duras de legitimidad SFT. Devuelve `Err(reason)` si el record no
/// debería entrar a un training set, `Ok(())` si pasa el filtro estructural.
/// NO verifica veracidad factual — eso lo da `verified_records` (evidencia
/// objetiva), no este check.
pub fn legitimacy_check(record: &serde_json::Value) -> Result<(), &'static str> {
    let query = record_query(record).ok_or("missing_query")?;
    let qlen = query.chars().count();
    if qlen < 10 {
        return Err("query_too_short");
    }
    if qlen > 4000 {
        return Err("query_too_long");
    }
    let output = record_output(record).ok_or("missing_output")?;

    // Output marcado como simulado (Mock Transparency) — nunca es ground truth.
    if let Some(s) = output.as_str() {
        let l = s.to_lowercase();
        if l.contains("\"simulated\":true") || l.contains("[simulated]") {
            return Err("simulated_output");
        }
    }
    let blob = serde_json::to_string(record).unwrap_or_default().to_lowercase();
    if blob.contains("\"simulated\":true")
        || blob.contains("\"simulated\": true")
        || blob.contains("[simulated]")
        || blob.contains("simulated_actual\":true")
    {
        return Err("simulated_record");
    }

    let (_, confidence, _, _) = quality_fields(record);
    if confidence.unwrap_or(0.0) < 0.4 {
        return Err("low_confidence");
    }

    // Contaminación de benchmarks: markers en query + output serializado.
    let haystack = format!("{} {}", query, serde_json::to_string(output).unwrap_or_default()).to_lowercase();
    if BENCHMARK_MARKERS.iter().any(|m| haystack.contains(m)) {
        return Err("benchmark_contamination");
    }
    let is_bench_token = haystack
        .split(|c: char| !c.is_alphanumeric())
        .any(|t| BENCHMARK_TOKENS.contains(&t));
    if is_bench_token {
        return Err("benchmark_contamination");
    }

    Ok(())
}

/// Clasifica el origen del record: "verified" (evidencia objetiva o archivo
/// feedback), "synthetic" (generadores declarados: selfplay, math2corpus,
/// simulated) o "self_reported" (agentes que reportan su propio trabajo).
pub fn legitimacy_class(record: &serde_json::Value) -> &'static str {
    let (_, _, source, verified) = quality_fields(record);
    if verified {
        return "verified";
    }
    // self-play medido: el "actual" es una duración real cronometrada —
    // clase propia, no synthetic (no es simulado) ni verified (no es
    // evidencia externa, es auto-medición).
    if source.map(|s| s.contains("measured")).unwrap_or(false) {
        return "measured";
    }
    let blob = serde_json::to_string(record).unwrap_or_default().to_lowercase();
    if blob.contains("selfplay")
        || blob.contains("math2corpus")
        || blob.contains("synthetic")
        || blob.contains("simulated")
    {
        return "synthetic";
    }
    let _ = source;
    "self_reported"
}

/// Conversión a formato chatml (OpenAI-style messages): system + user +
/// assistant. `expected_output` no-string se serializa como JSON compacto —
/// los trainers lo aprenden igual.
pub fn format_sft_chatml(record: &serde_json::Value) -> serde_json::Value {
    let query = record_query(record).unwrap_or_default();
    let assistant = match record_output(record) {
        Some(serde_json::Value::String(s)) => s.clone(),
        Some(o) => serde_json::to_string(o).unwrap_or_default(),
        None => String::new(),
    };
    serde_json::json!({
        "messages": [
            {"role": "system", "content": SFT_SYSTEM_PROMPT},
            {"role": "user", "content": query},
            {"role": "assistant", "content": assistant},
        ]
    })
}

/// Conversión a formato alpaca: instruction/input/output — compatible con
/// axolotl, unsloth, LLamafactory y scripts caseros.
pub fn format_sft_alpaca(record: &serde_json::Value) -> serde_json::Value {
    let query = record_query(record).unwrap_or_default();
    let output = match record_output(record) {
        Some(serde_json::Value::String(s)) => s.clone(),
        Some(o) => serde_json::to_string(o).unwrap_or_default(),
        None => String::new(),
    };
    // Si la query es una pregunta corta, va entera en instruction; si es larga,
    // instruction genérica + input con la query (convención alpaca).
    if query.chars().count() <= 200 && !query.contains('\n') {
        serde_json::json!({
            "instruction": query,
            "input": "",
            "output": output,
        })
    } else {
        serde_json::json!({
            "instruction": "Respondé siguiendo las reglas de ByeBut: honestidad estricta, sin métricas inventadas.",
            "input": query,
            "output": output,
        })
    }
}

/// Export SFT: records de `self_generated/` con `confidence >= min_confidence`
/// Y que pasan `legitimacy_check`, convertidos a `format` ("chatml"|"alpaca").
/// Es el insumo directo de un trainer — ya filtrado y en formato correcto.
pub fn export_sft_set(root: &Path, format: &str, min_confidence: f64) -> Vec<serde_json::Value> {
    export_sft_set_repo(root, format, min_confidence, None)
}

/// Igual que `export_sft_set` pero solo records del repo indicado
/// (`None` = todos los repos).
pub fn export_sft_set_repo(
    root: &Path,
    format: &str,
    min_confidence: f64,
    repo: Option<&str>,
) -> Vec<serde_json::Value> {
    export_sft_set_repo_opts(root, format, min_confidence, repo, false)
}

/// Variante con opciones de curación para el dataset de fine-tune:
/// - `exclude_selfplay`: descarta dominios que contienen "selfplay"
///   (`selfplay:*`, `prediction:feedback:selfplay:*`, etc.) — son métricas
///   de performance de agentes, NO conocimiento SFT. Sin este filtro el
///   export está dominado por ~226K records de timing (audit 2026-11-27).
pub fn export_sft_set_repo_opts(
    root: &Path,
    format: &str,
    min_confidence: f64,
    repo: Option<&str>,
    exclude_selfplay: bool,
) -> Vec<serde_json::Value> {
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
            if let Some(filter) = repo {
                if record_repo(&v) != filter {
                    continue;
                }
            }
            if exclude_selfplay {
                let is_selfplay = v
                    .get("domain")
                    .and_then(|d| d.as_str())
                    .map(|d| d.contains("selfplay"))
                    .unwrap_or(false);
                if is_selfplay {
                    continue;
                }
            }
            let (_, confidence, _, _) = quality_fields(&v);
            if confidence.unwrap_or(0.0) < min_confidence {
                continue;
            }
            if legitimacy_check(&v).is_err() {
                continue;
            }
            out.push(match format {
                "alpaca" => format_sft_alpaca(&v),
                _ => format_sft_chatml(&v),
            });
        }
    }
    out
}

/// Reporte de legitimidad sobre TODO el árbol canónico (todos los *.jsonl,
/// no solo self_generated). Solo lectura — responde "¿cuánto del dataset es
/// SFT-legítimo?" con desglose por clase de origen y razones de rechazo.
pub fn legitimacy_report(root: &Path) -> serde_json::Value {
    legitimacy_report_repo(root, None)
}

/// Igual que `legitimacy_report` pero solo records del repo indicado
/// (`None` = todos). El campo `repo` del reporte refleja el filtro.
pub fn legitimacy_report_repo(root: &Path, repo: Option<&str>) -> serde_json::Value {
    fn walk(dir: &Path, files: &mut Vec<std::path::PathBuf>) {
        let Ok(entries) = std::fs::read_dir(dir) else { return };
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                walk(&p, files);
            } else if p.extension().and_then(|e| e.to_str()) == Some("jsonl") {
                files.push(p);
            }
        }
    }

    let mut files = Vec::new();
    walk(root, &mut files);

    let mut total = 0usize;
    let mut legit = 0usize;
    let mut by_class: std::collections::BTreeMap<String, usize> =
        std::collections::BTreeMap::new();
    let mut by_reason: std::collections::BTreeMap<String, usize> =
        std::collections::BTreeMap::new();

    for path in &files {
        let Ok(content) = std::fs::read_to_string(path) else { continue };
        for line in content.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
                continue;
            };
            if let Some(filter) = repo {
                if record_repo(&v) != filter {
                    continue;
                }
            }
            total += 1;
            let class = legitimacy_class(&v).to_string();
            *by_class.entry(class).or_insert(0) += 1;
            match legitimacy_check(&v) {
                Ok(()) => legit += 1,
                Err(reason) => *by_reason.entry(reason.to_string()).or_insert(0) += 1,
            }
        }
    }

    serde_json::json!({
        "generated_at": chrono::Utc::now().to_rfc3339(),
        "root": root.display().to_string(),
        "repo_filter": repo,
        "total_records": total,
        "legit_records": legit,
        "legit_ratio": if total > 0 { legit as f64 / total as f64 } else { 0.0 },
        "by_origin_class": by_class,
        "rejected_by_reason": by_reason,
        "note": "legitimacy_check filtra estructura/calidad/origen; la veracidad factual viene de verified_records (evidencia objetiva), no de este check",
    })
}

/// Reporte sobre el directorio canónico por defecto.
pub fn legitimacy_report_default() -> serde_json::Value {
    legitimacy_report(&canonical_root())
}

/// Reporte filtrado por repo sobre el directorio canónico por defecto.
pub fn legitimacy_report_repo_default(repo: Option<&str>) -> serde_json::Value {
    legitimacy_report_repo(&canonical_root(), repo)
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

    #[test]
    fn quality_report_counts_provenance_tiers() {
        let root = tmp_root();
        let sg = root.join("self_generated");
        fs::create_dir_all(&sg).unwrap();
        fs::write(
            sg.join("tiers.jsonl"),
            concat!(
                // verified: source contiene "verified"
                r#"{"domain":"session:x","confidence":0.8,"source":"verified:session_observer","metadata":{"verification":"deterministic_ground_truth"},"input":{"query":"q1"},"expected_output":"o"}"#,
                "\n",
                // llm_distilled: verification explícita
                r#"{"domain":"session:x","confidence":0.55,"source":"agent:llm_distilled","metadata":{"verification":"llm_inferred"},"input":{"query":"q2"},"expected_output":"o"}"#,
                "\n",
                // agent_reported: dominio agent:* sin evidencia objetiva
                r#"{"domain":"agent:TestAgent","confidence":0.6,"source":"agent:TestAgent","metadata":{"verification":"self_reported"},"input":{"query":"q3"},"expected_output":"o"}"#,
                "\n",
                // other: research sin tier explícito
                r#"{"domain":"research:x","confidence":0.4,"source":"research:fast","input":{"query":"q4"},"expected_output":"o"}"#,
                "\n"
            ),
        )
        .unwrap();

        let report = quality_report(&root);
        assert_eq!(report.by_tier.get("verified"), Some(&1));
        assert_eq!(report.by_tier.get("llm_distilled"), Some(&1));
        assert_eq!(report.by_tier.get("agent_reported"), Some(&1));
        assert_eq!(report.by_tier.get("other"), Some(&1));
        let sx = report
            .by_domain
            .iter()
            .find(|d| d.domain == "session:x")
            .unwrap();
        assert_eq!(sx.records_by_tier.get("verified"), Some(&1));
        assert_eq!(sx.records_by_tier.get("llm_distilled"), Some(&1));
    }

    fn line(domain: &str, conf: f64, source: &str, query: &str, output: &str) -> String {
        serde_json::json!({
            "domain": domain,
            "confidence": conf,
            "source": source,
            "input": {"query": query},
            "expected_output": output,
        })
        .to_string()
    }

    #[test]
    fn legitimacy_classifies_sources() {
        let cls = |source: &str| {
            let v: serde_json::Value = serde_json::from_str(&line(
                "d", 0.9, source, "query de prueba suficientemente larga", "output válido",
            ))
            .unwrap();
            legitimacy_class(&v)
        };
        assert_eq!(cls("verified:agent:X"), "verified");
        assert_eq!(cls("feedback:user"), "verified");
        assert_eq!(cls("selfplay:synthetic"), "synthetic");
        assert_eq!(cls("selfplay:measured"), "measured");
        assert_eq!(cls("math2corpus"), "synthetic");
        assert_eq!(cls("agent:PlanningAgent"), "self_reported");
    }

    #[test]
    fn legitimacy_promotes_correctness_pass_to_verified() {
        // Self-play correctness con passed=true + check = evidencia objetiva
        // (el check consultó HTTP/TCP/git real) → verified.
        let pass: serde_json::Value = serde_json::json!({
            "domain": "selfplay:correctness",
            "confidence": 0.75,
            "source": "selfplay:measured",
            "input": {"query": "Self-play correctness check abc type 'health_status_8087' — verify system invariant"},
            "expected_output": {"check": "health_status_8087", "passed": true, "detail": "http=200"},
        });
        assert_eq!(legitimacy_class(&pass), "verified");
        let (_, _, _, vflag) = quality_fields(&pass);
        assert!(vflag);

        // Un fail es medición real pero no un output correcto → sigue measured.
        let fail: serde_json::Value = serde_json::json!({
            "domain": "selfplay:correctness",
            "confidence": 0.75,
            "source": "selfplay:measured",
            "input": {"query": "Self-play correctness check def type 'redis_port_open' — verify system invariant"},
            "expected_output": {"check": "redis_port_open", "passed": false, "detail": "tcp_6380=false"},
        });
        assert_eq!(legitimacy_class(&fail), "measured");

        // Timing medido (sin check/passed) → measured, no verified.
        let timing: serde_json::Value = serde_json::json!({
            "domain": "selfplay:timing",
            "confidence": 0.7,
            "source": "selfplay:measured",
            "input": {"query": "Self-play measured task ghi type 'git_head_probe' — predicted vs real duration (ms)"},
            "expected_output": {"predicted_ms": 50, "actual_ms": 22},
        });
        assert_eq!(legitimacy_class(&timing), "measured");
    }

    #[test]
    fn legitimacy_check_accepts_clean_record() {
        let v: serde_json::Value = serde_json::from_str(&line(
            "agent:UnitTestAgent",
            0.9,
            "verified:agent:UnitTestAgent",
            "¿Cómo se ejecutan los tests del crate patent-forge?",
            "Se ejecutan con cargo test --manifest-path rust-patent-forge/Cargo.toml",
        ))
        .unwrap();
        assert!(legitimacy_check(&v).is_ok());
        assert_eq!(legitimacy_class(&v), "verified");
    }

    #[test]
    fn legitimacy_check_rejects_simulated_short_and_benchmark() {
        // Output simulado → rechazado.
        let v: serde_json::Value = serde_json::from_str(&line(
            "selfplay:timing", 0.5, "selfplay:synthetic",
            "duración estimada de la tarea número cuarenta y dos",
            "[SIMULATED] duración=123ms",
        ))
        .unwrap();
        assert_eq!(legitimacy_check(&v), Err("simulated_output"));

        // Query corta → rechazada.
        let v: serde_json::Value = serde_json::from_str(&line(
            "d", 0.9, "verified:x", "short", "output válido",
        ))
        .unwrap();
        assert_eq!(legitimacy_check(&v), Err("query_too_short"));

        // Marcador de benchmark → rechazada.
        let v: serde_json::Value = serde_json::from_str(&line(
            "d", 0.9, "verified:x",
            "¿Cuál es la respuesta correcta del benchmark MMLU?",
            "La respuesta del examen es la opción B",
        ))
        .unwrap();
        assert_eq!(legitimacy_check(&v), Err("benchmark_contamination"));

        // Output vacío/ausente → rechazada.
        let v = serde_json::json!({
            "domain": "d", "confidence": 0.9, "source": "verified:x",
            "input": {"query": "query suficientemente larga para pasar"},
        });
        assert_eq!(legitimacy_check(&v), Err("missing_output"));
    }

    #[test]
    fn sft_formatters_produce_valid_shapes() {
        let v: serde_json::Value = serde_json::from_str(&line(
            "agent:X", 0.9, "verified:x",
            "¿Pregunta válida de prueba con longitud?",
            "Respuesta esperada del agente",
        ))
        .unwrap();
        let chat = format_sft_chatml(&v);
        assert_eq!(chat["messages"].as_array().unwrap().len(), 3);
        assert_eq!(chat["messages"][1]["role"], "user");
        assert_eq!(chat["messages"][2]["role"], "assistant");
        let alp = format_sft_alpaca(&v);
        assert!(alp["instruction"].is_string());
        assert_eq!(alp["output"], "Respuesta esperada del agente");
    }

    #[test]
    fn export_sft_set_filters_legitimacy() {
        let root = tmp_root();
        let sg = root.join("self_generated");
        fs::create_dir_all(&sg).unwrap();
        fs::write(
            sg.join("mixed.jsonl"),
            format!(
                "{}\n{}\n{}\n",
                line("agent:X", 0.9, "verified:x", "¿Pregunta válida número uno del test?", "Respuesta A"),
                line("selfplay:timing", 0.9, "selfplay:synthetic", "duración estimada tarea cuarenta y dos", "[SIMULATED] 42ms"),
                line("d", 0.2, "agent:Y", "query de prueba con longitud válida", "x"),
            ),
        )
        .unwrap();
        // min_confidence=0.0 para aislar el filtro de legitimidad.
        let chat = export_sft_set(&root, "chatml", 0.0);
        assert_eq!(chat.len(), 1);
        let report = legitimacy_report(&root);
        assert_eq!(report["total_records"], 3);
        assert_eq!(report["legit_records"], 1);
    }

    // ─── Repo namespacing ────────────────────────────────────────────────

    #[test]
    fn record_stamps_repo_and_dedup_is_repo_scoped() {
        let root = tmp_root();
        let rec = BatteryRecorder::with_root(&root);
        let mut byebut = BatteryEntry::new(
            "repo.jsonl",
            "d",
            "Query compartida entre repos para dedup",
            serde_json::json!("out-a"),
        );
        byebut.repo = Some("byebut-remix".into());
        assert!(!rec.record(&byebut).unwrap().deduplicated);

        // Mismo query, OTRO repo → NO es duplicado (learnings distintos).
        let mut other = BatteryEntry::new(
            "repo.jsonl",
            "d",
            "Query compartida entre repos para dedup",
            serde_json::json!("out-b"),
        );
        other.repo = Some("ssgrok-workspace".into());
        assert!(!rec.record(&other).unwrap().deduplicated);

        // Mismo repo + misma query → dedup normal.
        let mut again = BatteryEntry::new(
            "repo.jsonl",
            "d",
            "Query compartida entre repos para dedup",
            serde_json::json!("out-c"),
        );
        again.repo = Some("ssgrok-workspace".into());
        assert!(rec.record(&again).unwrap().deduplicated);

        // Records sin repo (legacy) cuentan como DEFAULT_REPO: un nuevo
        // record byebut-remix con la misma query deduplica contra ellos.
        let path = root.join("self_generated/repo.jsonl");
        let content = fs::read_to_string(&path).unwrap();
        let repos: Vec<String> = content
            .lines()
            .filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok())
            .map(|v| v["repo"].as_str().unwrap_or("").to_string())
            .collect();
        assert_eq!(repos, vec!["byebut-remix", "ssgrok-workspace"]);
    }

    #[test]
    fn repo_helpers_sanitize_and_default() {
        assert_eq!(sanitize_repo("SS Grok Workspace").as_deref(), Some("ss-grok-workspace"));
        assert_eq!(sanitize_repo("  ").is_none(), true);
        assert_eq!(sanitize_repo("a/b\\c:d").as_deref(), Some("a-b-c-d"));
        // Sin BYEBUT_REPO en test → default.
        std::env::remove_var("BYEBUT_REPO");
        assert_eq!(repo_tag(), DEFAULT_REPO);
        // Record sin repo → DEFAULT_REPO; con metadata.repo → ese.
        let legacy = serde_json::json!({"domain": "d"});
        assert_eq!(record_repo(&legacy), DEFAULT_REPO);
        let tagged = serde_json::json!({"repo": "SSGrok", "metadata": {}});
        assert_eq!(record_repo(&tagged), "ssgrok");
        let meta = serde_json::json!({"metadata": {"repo": "other-repo"}});
        assert_eq!(record_repo(&meta), "other-repo");
    }

    #[test]
    fn stats_and_exports_filter_by_repo() {
        let root = tmp_root();
        let sg = root.join("self_generated");
        fs::create_dir_all(&sg).unwrap();
        let mut e1 = BatteryEntry::new(
            "f.jsonl",
            "d",
            "Query alpha para stats de repo",
            serde_json::json!("o1"),
        );
        e1.confidence = 0.9;
        e1.repo = Some("byebut-remix".into());
        let mut e2 = BatteryEntry::new(
            "f.jsonl",
            "d",
            "Query beta para stats de repo",
            serde_json::json!("o2"),
        );
        e2.confidence = 0.9;
        e2.repo = Some("ssgrok-workspace".into());
        let rec = BatteryRecorder::with_root(&root);
        rec.record(&e1).unwrap();
        rec.record(&e2).unwrap();

        let all = BatteryStats::collect(&root);
        assert_eq!(all.by_repo.get("byebut-remix"), Some(&1));
        assert_eq!(all.by_repo.get("ssgrok-workspace"), Some(&1));

        let only_ssgrok = BatteryStats::collect_filtered(&root, Some("ssgrok-workspace"));
        assert_eq!(only_ssgrok.total_records, 1);
        assert_eq!(only_ssgrok.by_repo.len(), 1);

        let exp_all = export_finetune_set_repo(&root, 0.7, None);
        assert_eq!(exp_all.len(), 2);
        let exp_ssgrok = export_finetune_set_repo(&root, 0.7, Some("ssgrok-workspace"));
        assert_eq!(exp_ssgrok.len(), 1);
        assert_eq!(exp_ssgrok[0]["repo"], "ssgrok-workspace");
        let exp_sft = export_sft_set_repo(&root, "chatml", 0.7, Some("byebut-remix"));
        assert_eq!(exp_sft.len(), 1);
    }
}
