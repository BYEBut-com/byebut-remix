//! JSONL compactor — reduce archivos JSONL append-only del learning
//! battery fusionando duplicados y (opcionalmente) archivando records
//! viejos.
//!
//! ## Semántica de dedup (réplica de `battery.rs`)
//!
//! Idéntica al índice `DedupIndex` de `crate::learning::battery`:
//! - **Repo**: `record_repo(v)` — `repo` top-level → `/metadata/repo` →
//!   `DEFAULT_REPO`. Dos records de repos distintos NUNCA son duplicados.
//! - **Query**: `/input/query` (o `prompt` legacy top-level), normalizada
//!   con trim + lowercase; queries vacías no aportan clave.
//! - **Dedup key**: `/metadata/dedup_key` verbatim (sin trim), igual que
//!   `DedupIndex::index_record`.
//! - **OR, no AND**: dos records son duplicados si comparten la query
//!   normalizada O el dedup_key (mismo repo). La transitividad se resuelve
//!   con union-find: si A~B por query y B~C por dedup_key, A/B/C son la
//!   misma clase.
//! - **Last wins**: en cada clase de duplicados sobrevive la ÚLTIMA línea
//!   del archivo (append-only ⇒ la más fresca). Ojo: difiere de
//!   `BatteryRecorder` (que conserva la primera y descarta las siguientes
//!   en escritura); acá compactamos hacia atrás.
//!
//! ## Líneas inválidas
//!
//! Las líneas que no parsean como JSON se PRESERVAN en el output (con
//! warning en el reporte). Nunca se pierde data silenciosamente — el
//! reader canónico ya las skipea, pero borrarlas sería deuda escondida.
//!
//! ## ⚠️ Operación OFFLINE / manual
//!
//! El compactador NO es safe para correr en caliente: aunque cada línea
//! de salida se emite con UNA sola `write_all` (una write syscall por
//! línea, mismo cuidado que `BatteryRecorder::append` para no corromper
//! con writers intercalados), el archivo se reemplaza por rename — un
//! writer que abra el path entre la lectura y el rename escribe al
//! archivo viejo que queda huérfano. **Correr siempre con los writers
//! pausados** (sidecars detenidos o ventana de mantenimiento).

use serde_json::Value;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, Write};
use std::path::{Path, PathBuf};

use super::battery::record_repo;

/// Opciones de compactación.
#[derive(Debug, Clone, Default)]
pub struct CompactOptions {
    /// Solo reportar, no escribir nada.
    pub dry_run: bool,
    /// Reemplazar el archivo original (con backup `.bak`).
    /// Si es false y no hay `output`, escribe `<file>.compacted.jsonl`.
    pub in_place: bool,
    /// Mover records con `recorded_at` más viejo que N días a
    /// `archive/<stem>.<yyyy-mm>.jsonl` (junto al archivo original).
    pub older_than_days: Option<i64>,
    /// Path de salida explícito (solo para el archivo principal; el
    /// archive siempre va a `<dir>/archive/`). Ignorado si `in_place`.
    pub output: Option<PathBuf>,
}

/// Reporte de una compactación.
#[derive(Debug, Clone, Default)]
pub struct CompactReport {
    /// Líneas no vacías leídas del archivo original.
    pub lines_read: usize,
    /// Líneas preservadas en el output principal.
    pub lines_kept: usize,
    /// Duplicados eliminados por dedup (last-wins).
    pub duplicates_removed: usize,
    /// Líneas inválidas (JSON corrupto) preservadas en el output.
    pub invalid_lines: usize,
    /// Records archivados por `older_than_days`.
    pub archived_lines: usize,
    /// Bytes del archivo original.
    pub bytes_before: u64,
    /// Bytes del output principal (sin contar archive).
    pub bytes_after: u64,
    /// Bytes escritos en archivos de archive.
    pub archive_bytes: u64,
    /// % de reducción del archivo principal (0.0–100.0).
    pub reduction_pct: f64,
    /// Rutas escritas (vacío en dry-run).
    pub written_files: Vec<PathBuf>,
}

// ─── Dedup keys (réplica de DedupIndex) ──────────────────────────────────────

/// Mismo hash que `battery::dedup_hash` (privado allá): repo + tag byte
/// ('q' query / 'k' dedup_key) + valor, con `DefaultHasher`.
fn dedup_hash(repo: &str, tag: u8, value: &str) -> u64 {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    repo.hash(&mut h);
    tag.hash(&mut h);
    value.hash(&mut h);
    h.finish()
}

/// Claves de dedup de un record parseado — misma semántica que
/// `DedupIndex::index_record`: query normalizada (trim+lowercase de
/// `/input/query` o `prompt` legacy) y `metadata.dedup_key` verbatim.
/// Devuelve vacío si el record no tiene ninguna clave (nunca deduplica).
fn record_keys(v: &Value) -> Vec<u64> {
    let repo = record_repo(v);
    let mut keys = Vec::with_capacity(2);
    if let Some(q) = v
        .pointer("/input/query")
        .or_else(|| v.get("prompt"))
        .and_then(|x| x.as_str())
    {
        let q = q.trim().to_lowercase();
        if !q.is_empty() {
            keys.push(dedup_hash(&repo, b'q', &q));
        }
    }
    if let Some(dk) = v
        .pointer("/metadata/dedup_key")
        .and_then(|x| x.as_str())
    {
        keys.push(dedup_hash(&repo, b'k', dk));
    }
    keys
}

/// Timestamp del record para `--older-than`: `metadata.recorded_at` →
/// `recorded_at` → `executed_at` (top-level o en metadata). RFC3339.
fn record_timestamp(v: &Value) -> Option<chrono::DateTime<chrono::Utc>> {
    let raw = v
        .pointer("/metadata/recorded_at")
        .or_else(|| v.get("recorded_at"))
        .or_else(|| v.get("executed_at"))
        .or_else(|| v.pointer("/metadata/executed_at"))
        .and_then(|x| x.as_str())?;
    chrono::DateTime::parse_from_rfc3339(raw)
        .map(|d| d.with_timezone(&chrono::Utc))
        .ok()
}

// ─── Union-find para clases de duplicados (semántica OR transitiva) ─────────

struct UnionFind {
    parent: Vec<usize>,
}

impl UnionFind {
    fn new(n: usize) -> Self {
        Self {
            parent: (0..n).collect(),
        }
    }
    fn find(&mut self, mut x: usize) -> usize {
        while self.parent[x] != x {
            self.parent[x] = self.parent[self.parent[x]];
            x = self.parent[x];
        }
        x
    }
    fn union(&mut self, a: usize, b: usize) {
        let ra = self.find(a);
        let rb = self.find(b);
        if ra != rb {
            self.parent[rb] = ra;
        }
    }
}

struct LineRecord {
    /// Línea cruda SIN el '\n' final (se preserva byte a byte).
    raw: Vec<u8>,
    /// Parseada OK y con al menos una clave de dedup.
    indexable: bool,
    keys: Vec<u64>,
    /// Parseada OK (aunque no tenga claves).
    valid: bool,
    recorded_at: Option<chrono::DateTime<chrono::Utc>>,
}

// ─── API pública ─────────────────────────────────────────────────────────────

/// Compacta `path` según `opts`. Ver docs del módulo para semántica y
/// caveats de seguridad (operación offline).
pub fn compact(path: &Path, opts: &CompactOptions) -> io::Result<CompactReport> {
    let bytes_before = fs::metadata(path)?.len();

    // 1. Lectura + parseo streaming (una línea por vez, raw preservado).
    let file = File::open(path)?;
    let mut reader = BufReader::with_capacity(1 << 20, file);
    let mut records: Vec<LineRecord> = Vec::new();
    let mut buf = Vec::with_capacity(8192);
    loop {
        buf.clear();
        let n = reader.read_until(b'\n', &mut buf)?;
        if n == 0 {
            break;
        }
        // Quitar '\n' final y '\r' de CRLF si lo hubiera.
        while matches!(buf.last(), Some(b'\n') | Some(b'\r')) {
            buf.pop();
        }
        if buf.iter().all(|b| b.is_ascii_whitespace()) {
            continue; // línea vacía: no es record ni deuda (battery las skipea)
        }
        let parsed = std::str::from_utf8(&buf)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(s).ok());
        match parsed {
            Some(v) => {
                let keys = record_keys(&v);
                let indexable = !keys.is_empty();
                let recorded_at = record_timestamp(&v);
                records.push(LineRecord {
                    raw: buf.clone(),
                    indexable,
                    keys,
                    valid: true,
                    recorded_at,
                });
            }
            None => records.push(LineRecord {
                raw: buf.clone(),
                indexable: false,
                keys: Vec::new(),
                valid: false,
                recorded_at: None,
            }),
        }
    }

    let lines_read = records.len();
    let invalid_lines = records.iter().filter(|r| !r.valid).count();

    // 2. Dedup last-wins: union-find sobre records indexables; en cada
    //    clase sobrevive la de MAYOR posición (última línea del archivo).
    let n = records.len();
    let mut uf = UnionFind::new(n);
    let mut seen: HashMap<u64, usize> = HashMap::with_capacity(n * 2);
    for (i, r) in records.iter().enumerate() {
        if !r.indexable {
            continue;
        }
        for &k in &r.keys {
            if let Some(&j) = seen.get(&k) {
                uf.union(i, j);
            } else {
                seen.insert(k, i);
            }
        }
    }
    // Sobreviviente por clase = mayor índice dentro de la clase.
    let mut best: HashMap<usize, usize> = HashMap::new();
    for i in 0..n {
        if !records[i].indexable {
            continue;
        }
        let root = uf.find(i);
        best.entry(root)
            .and_modify(|b| {
                if i > *b {
                    *b = i;
                }
            })
            .or_insert(i);
    }
    let survivors: std::collections::HashSet<usize> =
        best.values().copied().collect();

    // 3. Partición por edad (si se pidió): los records con timestamp más
    //    viejo que el cutoff van a archive; sin timestamp parseable o
    //    timestamp futuro quedan en el principal (conservador).
    let cutoff = opts.older_than_days.map(|d| {
        chrono::Utc::now() - chrono::Duration::days(d.max(0))
    });
    let mut main_idx: Vec<usize> = Vec::with_capacity(n);
    let mut archive_idx: Vec<usize> = Vec::new();
    for (i, r) in records.iter().enumerate() {
        // Records no indexables (JSON inválido o sin claves de dedup)
        // siempre sobreviven; los indexables solo si son el last-wins
        // de su clase.
        let survives = !r.indexable || survivors.contains(&i);
        if !survives {
            continue;
        }
        let old = match (cutoff, r.recorded_at) {
            (Some(c), Some(ts)) => ts < c,
            _ => false,
        };
        if old {
            archive_idx.push(i);
        } else {
            main_idx.push(i);
        }
    }
    let duplicates_removed = records
        .iter()
        .enumerate()
        .filter(|(i, r)| r.indexable && !survivors.contains(i))
        .count();

    // 4. Reporte (siempre, dry-run incluido).
    let bytes_after: u64 = main_idx
        .iter()
        .map(|&i| records[i].raw.len() as u64 + 1)
        .sum();
    let archive_bytes: u64 = archive_idx
        .iter()
        .map(|&i| records[i].raw.len() as u64 + 1)
        .sum();
    let reduction_pct = if bytes_before > 0 {
        ((bytes_before as f64 - bytes_after as f64) / bytes_before as f64 * 100.0)
            .max(0.0)
    } else {
        0.0
    };
    let mut report = CompactReport {
        lines_read,
        lines_kept: main_idx.len(),
        duplicates_removed,
        invalid_lines,
        archived_lines: archive_idx.len(),
        bytes_before,
        bytes_after,
        archive_bytes,
        reduction_pct,
        written_files: Vec::new(),
    };

    if opts.dry_run {
        return Ok(report);
    }

    // 5. Escritura: una write syscall por línea (raw + '\n' en un solo
    //    write_all), mismo patrón que BatteryRecorder::append.
    let dir = path
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."));
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("compacted");

    let main_target: PathBuf = if opts.in_place {
        // Temporal en el mismo dir → rename atómico-ish sobre el original.
        dir.join(format!("{}.compact-tmp", path.file_name().unwrap_or_default().to_string_lossy()))
    } else if let Some(o) = &opts.output {
        o.clone()
    } else {
        dir.join(format!("{}.compacted.jsonl", stem))
    };

    write_lines(&main_target, &records, &main_idx)?;
    report.written_files.push(main_target.clone());

    // Archive: agrupar por mes del recorded_at (fallback: mes actual).
    if !archive_idx.is_empty() {
        let archive_dir = dir.join("archive");
        fs::create_dir_all(&archive_dir)?;
        let mut buckets: HashMap<String, Vec<usize>> = HashMap::new();
        for &i in &archive_idx {
            let month = records[i]
                .recorded_at
                .map(|t| t.format("%Y-%m").to_string())
                .unwrap_or_else(|| chrono::Utc::now().format("%Y-%m").to_string());
            buckets.entry(month).or_default().push(i);
        }
        for (month, idxs) in buckets {
            let apath = archive_dir.join(format!("{}.{}.jsonl", stem, month));
            write_lines(&apath, &records, &idxs)?;
            report.written_files.push(apath);
        }
    }

    // 6... in-place: backup .bak + rename del tmp sobre el original.
    if opts.in_place {
        // "foo.jsonl" → "foo.jsonl.bak" (backup junto al original).
        let mut s = path.as_os_str().to_os_string();
        s.push(".bak");
        let bak = PathBuf::from(s);
        if bak.exists() {
            fs::remove_file(&bak)?;
        }
        fs::rename(path, &bak)?;
        fs::rename(&main_target, path)?;
        report.written_files.retain(|p| p != &main_target);
        report.written_files.push(path.to_path_buf());
    }

    Ok(report)
}

/// Escribe los records seleccionados, una línea por write syscall.
fn write_lines(
    target: &Path,
    records: &[LineRecord],
    idxs: &[usize],
) -> io::Result<()> {
    let mut out = File::create(target)?;
    // Buffer manual por línea: cada write_all emite una sola write
    // syscall con la línea completa + '\n' (nunca JSON y newline en
    // writes separados — evita el bug "}{" de interleaving).
    let mut line = Vec::with_capacity(2048);
    for &i in idxs {
        line.clear();
        line.extend_from_slice(&records[i].raw);
        line.push(b'\n');
        out.write_all(&line)?;
    }
    out.flush()
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn write_jsonl(dir: &Path, name: &str, lines: &[&str]) -> PathBuf {
        let p = dir.join(name);
        let mut f = File::create(&p).unwrap();
        for l in lines {
            writeln!(f, "{}", l).unwrap();
        }
        p
    }

    fn rec(query: &str, dk: &str, extra: &str) -> String {
        format!(
            r#"{{"task_id":"t","domain":"d","input":{{"query":"{}"}},"expected_output":"v1{}","metadata":{{"dedup_key":"{}"}}}}"#,
            query, extra, dk
        )
    }

    #[test]
    fn dedup_by_query_keeps_last() {
        let dir = tempfile::tempdir().unwrap();
        // A y C comparten query; B tiene dedup_key de A pero query distinta.
        let a = rec("Same Query?", "k-a", "");
        let b = rec("Otra query", "k-a", ""); // dup de A por dedup_key
        let c = rec("  same query? ", "k-c", "-NEW"); // dup de A por query (trim+lower)
        let p = write_jsonl(dir.path(), "t.jsonl", &[&a, &b, &c]);

        let report = compact(&p, &CompactOptions::default()).unwrap();
        assert_eq!(report.lines_read, 3);
        assert_eq!(report.duplicates_removed, 2);
        assert_eq!(report.lines_kept, 1);

        // En dry-run no se escribe; forzar output explícito.
        let out = dir.path().join("out.jsonl");
        let report = compact(
            &p,
            &CompactOptions {
                output: Some(out.clone()),
                ..Default::default()
            },
        )
        .unwrap();
        let content = fs::read_to_string(&out).unwrap();
        let kept: Vec<&str> = content.lines().collect();
        assert_eq!(kept.len(), 1);
        assert!(kept[0].contains("v1-NEW"), "debe quedar la última versión");
        assert_eq!(report.bytes_before, fs::metadata(&p).unwrap().len());
        assert!(report.reduction_pct > 0.0);
    }

    #[test]
    fn dedup_key_alone_triggers_dup() {
        let dir = tempfile::tempdir().unwrap();
        // Queries distintas, mismo dedup_key → duplicados (semántica OR).
        let a = rec("query uno", "shared-key", "");
        let b = rec("query dos", "shared-key", "-v2");
        let p = write_jsonl(dir.path(), "t.jsonl", &[&a, &b]);
        let report = compact(&p, &CompactOptions::default()).unwrap();
        assert_eq!(report.duplicates_removed, 1);
        assert_eq!(report.lines_kept, 1);
    }

    #[test]
    fn different_repo_never_dedups() {
        let dir = tempfile::tempdir().unwrap();
        let a = format!(
            r#"{{"repo":"repo-a","input":{{"query":"same"}},"metadata":{{"dedup_key":"k"}}}}"#
        );
        let b = format!(
            r#"{{"repo":"repo-b","input":{{"query":"same"}},"metadata":{{"dedup_key":"k"}}}}"#
        );
        let p = write_jsonl(dir.path(), "t.jsonl", &[&a, &b]);
        let report = compact(&p, &CompactOptions::default()).unwrap();
        assert_eq!(report.duplicates_removed, 0);
        assert_eq!(report.lines_kept, 2);
    }

    #[test]
    fn records_without_keys_always_kept() {
        let dir = tempfile::tempdir().unwrap();
        // Sin input.query ni metadata.dedup_key → no indexable → siempre queda.
        let a = r#"{"task_id":"x","domain":"d"}"#;
        let b = r#"{"prediction_id":"p1","domain":"d"}"#;
        let p = write_jsonl(dir.path(), "t.jsonl", &[a, b, a, b]);
        let report = compact(&p, &CompactOptions::default()).unwrap();
        assert_eq!(report.duplicates_removed, 0);
        assert_eq!(report.lines_kept, 4);
    }

    #[test]
    fn invalid_lines_preserved() {
        let dir = tempfile::tempdir().unwrap();
        let good = rec("q", "k", "");
        let p = write_jsonl(
            dir.path(),
            "t.jsonl",
            &[&good, "{corrupt line!!!", &good],
        );
        let out = dir.path().join("out.jsonl");
        let report = compact(
            &p,
            &CompactOptions {
                output: Some(out.clone()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(report.invalid_lines, 1);
        assert_eq!(report.duplicates_removed, 1);
        let content = fs::read_to_string(&out).unwrap();
        assert!(content.contains("{corrupt line!!!"));
        assert_eq!(content.lines().count(), 2); // corrupt + última versión buena
    }

    #[test]
    fn in_place_creates_bak() {
        let dir = tempfile::tempdir().unwrap();
        let a = rec("q1", "k1", "");
        let b = rec("q1", "k1", "-new");
        let p = write_jsonl(dir.path(), "t.jsonl", &[&a, &b]);
        compact(
            &p,
            &CompactOptions {
                in_place: true,
                ..Default::default()
            },
        )
        .unwrap();
        let content = fs::read_to_string(&p).unwrap();
        assert_eq!(content.lines().count(), 1);
        assert!(content.contains("v1-new"));
        let bak = dir.path().join("t.jsonl.bak");
        assert!(bak.exists());
        assert_eq!(fs::read_to_string(&bak).unwrap().lines().count(), 2);
    }

    #[test]
    fn older_than_archives_old_records() {
        let dir = tempfile::tempdir().unwrap();
        let old = r#"{"input":{"query":"old q"},"metadata":{"dedup_key":"ok","recorded_at":"2020-01-01T00:00:00Z"}}"#;
        let new = r#"{"input":{"query":"new q"},"metadata":{"dedup_key":"nk","recorded_at":"2999-01-01T00:00:00Z"}}"#;
        let p = write_jsonl(dir.path(), "t.jsonl", &[old, new]);
        let out = dir.path().join("out.jsonl");
        let report = compact(
            &p,
            &CompactOptions {
                output: Some(out.clone()),
                older_than_days: Some(30),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(report.archived_lines, 1);
        assert_eq!(report.lines_kept, 1);
        let archives: Vec<_> = fs::read_dir(dir.path().join("archive"))
            .unwrap()
            .collect();
        assert_eq!(archives.len(), 1);
        let arch = fs::read_to_string(archives[0].as_ref().unwrap().path()).unwrap();
        assert!(arch.contains("old q"));
    }
}
