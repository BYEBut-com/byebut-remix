//! Canonical FTS5 — backend SQLite opcional del RAG canónico de producción.
//!
//! `canonical_rag.rs::CanonicalDataset` carga `.agents/training/canonical/**/*.jsonl`
//! entero en RAM (~200MB, ~140K+ ejemplos) y hace matching brute-force
//! O(n×términos) por query. Este módulo materializa el MISMO corpus en
//! SQLite FTS5: `CanonicalDataset` puede operar en dos modos —
//! `Memory` (histórico) y `Fts` (este índice) — detrás del flag
//! `BYEBUT_CANONICAL_FTS` (`on|off|auto`, default `auto`).
//!
//! Schema:
//!   examples(id PK, file, domain, query, body, source, ts, dedup_key,
//!            confidence)
//!   examples_fts USING fts5(query, body, domain, content='examples',
//!                           content_rowid='id') + triggers de sync.
//!
//! External-content (no standalone) para no duplicar el texto del corpus:
//! FTS5 guarda solo el índice y lee query/body/domain de `examples` por
//! rowid. Los 3 triggers estándar mantienen el índice sincronizado en
//! INSERT/DELETE/UPDATE — necesario porque el rebuild incremental borra y
//! reinserta filas por archivo.
//!
//! PARSER COMPARTIDO: el parseo JSONL→example NO se duplica acá — usa
//! `canonical_rag::parse_record_line` (pub(crate)) igual que el loader
//! memory. Una sola verdad para los 3 schemas, filtros repo/golden/
//! battery_inbox, harvests legacy y campos dedup_key/confidence/source/ts.
//!
//! Docs `doc:` (markdown canónico de `load_repo`): se indexan como
//! pseudo-ejemplos con `source='doc'` y `file=<relpath>` — paridad total
//! con el corpus memory (ver `rebuild_docs`).

use rusqlite::{params, Connection};

use crate::common::provenance::Provenance;
use std::fs;
use std::io::{Seek, SeekFrom};
use std::path::Path;
use std::time::UNIX_EPOCH;

/// Ejemplo recuperado del índice FTS.
#[derive(Debug, Clone)]
pub struct FtsHit {
    pub id: i64,
    pub file: String,
    pub domain: String,
    pub query: String,
    pub body: String,
    pub source: String,
    pub ts: String,
    pub dedup_key: Option<String>,
    /// Confianza del record origen [0,1] — columna agregada al integrar
    /// el backend (el prototipo no la persistía; 0.0 en DBs viejas).
    pub confidence: f64,
    /// bm25 de FTS5 (menor = mejor; se expone -score para legibilidad).
    pub score: f64,
    /// Linaje del record (alloys G3, FASE 4e) — columna `provenance`
    /// JSON; `None` en rows indexadas antes de la migración.
    pub provenance: Option<Provenance>,
}

impl FtsHit {
    /// Reconstruye el `CanonicalExample` equivalente al del corpus memory
    /// (mismo shape: domain, source_file, query, output, dedup_key,
    /// confidence, source, provenance). `body` ES el `output` del ejemplo.
    /// Rows viejas sin provenance → origin = `source` (mínimo honesto).
    pub fn into_example(self) -> crate::llm::canonical_rag::CanonicalExample {
        let provenance = self
            .provenance
            .unwrap_or_else(|| Provenance::new(self.source.clone()));
        crate::llm::canonical_rag::CanonicalExample {
            domain: self.domain,
            source_file: self.file,
            query: self.query,
            output: self.body,
            dedup_key: self.dedup_key,
            confidence: self.confidence,
            source: self.source,
            provenance,
        }
    }
}

/// Stats de un rebuild (para benchmark y logging).
#[derive(Debug, Default, Clone)]
pub struct RebuildStats {
    pub files_seen: usize,
    pub files_skipped: usize,
    pub files_reindexed: usize,
    pub files_appended: usize,
    pub lines_parsed: usize,
    pub lines_inserted: usize,
    pub lines_skipped_schema: usize,
    pub elapsed_ms: u128,
}

/// Índice FTS del corpus canónico. `Connection` sync — el bench es
/// single-threaded; si se integra a un server async hay que envolverla
/// en Mutex como hace `SemanticStore`.
pub struct CanonicalFtsIndex {
    conn: Connection,
}

/// Lo mínimo que el índice necesita de cada record — sale del parser
/// compartido `canonical_rag::parse_record_line` (CanonicalExample + ts)
/// y se serializa a columnas SQLite. `confidence` se agregó al integrar
/// el backend: CanonicalExample la transporta y retrieve debe devolverla.
#[derive(Debug)]
struct IndexRow {
    /// `source_file` del CanonicalExample (basename para JSONL, relpath
    /// para docs) — lo que se devuelve al caller.
    file: String,
    /// Rel path del archivo dentro del corpus canónico — clave de
    /// borrado preciso en `sync_file` (file=basename no alcanza para
    /// subdirectorios con basenames repetidos).
    path: String,
    domain: String,
    query: String,
    body: String,
    source: String,
    ts: String,
    dedup_key: Option<String>,
    confidence: f64,
    /// Provenance serializada a JSON (columna TEXT nullable).
    provenance: Option<String>,
}

impl CanonicalFtsIndex {
    /// Abre (o crea) la DB en `path`. Crea directorio padre si falta.
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("create_dir_all {}: {e}", parent.display()))?;
            }
        }
        let conn =
            Connection::open(path).map_err(|e| format!("sqlite open {}: {e}", path.display()))?;
        // La DB es COMPARTIDA entre sidecars (autonomous + prediction +
        // benches): sin busy_timeout un rebuild concurrente falla con
        // "database is locked" en vez de esperar el commit del otro.
        // 60s: el parseo de un JSONL grande ocurre DENTRO del BEGIN
        // IMMEDIATE (por archivo) y puede tardar varios segundos.
        conn.execute_batch("PRAGMA busy_timeout=60000")
            .map_err(|e| format!("pragma busy_timeout: {e}"))?;
        conn.query_row("PRAGMA journal_mode=WAL", [], |_| Ok(()))
            .map_err(|e| format!("pragma journal_mode: {e}"))?;
        conn.execute("PRAGMA synchronous=NORMAL", [])
            .map_err(|e| format!("pragma synchronous: {e}"))?;
        // synchronous=NORMAL + WAL: el índice es reconstruible, la
        // durabilidad extrema no justifica el costo de escritura.
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS examples(
                id INTEGER PRIMARY KEY,
                file TEXT NOT NULL,
                domain TEXT NOT NULL,
                query TEXT NOT NULL,
                body TEXT NOT NULL,
                source TEXT NOT NULL,
                ts TEXT NOT NULL,
                dedup_key TEXT,
                confidence REAL NOT NULL DEFAULT 0,
                path TEXT NOT NULL DEFAULT '',
                provenance TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_examples_file ON examples(file);
            CREATE VIRTUAL TABLE IF NOT EXISTS examples_fts USING fts5(
                query, body, domain,
                content='examples', content_rowid='id'
            );
            CREATE TABLE IF NOT EXISTS files(
                path TEXT PRIMARY KEY,
                size INTEGER NOT NULL,
                offset INTEGER NOT NULL,
                mtime REAL NOT NULL,
                indexed_rows INTEGER NOT NULL
            );",
        )
        .map_err(|e| format!("schema init: {e}"))?;
        Self::migrate(&conn)?;
        Self::install_triggers(&conn)?;
        Ok(Self { conn })
    }

    /// Migración mínima: DBs creadas por el prototipo no tienen la
    /// columna `confidence` (el external-content FTS no la indexa, así
    /// que un ALTER TABLE no requiere rebuild del índice FTS).
    fn migrate(conn: &Connection) -> Result<(), String> {
        let has_confidence = conn
            .prepare("PRAGMA table_info(examples)")
            .and_then(|mut s| {
                s.query_map([], |r| r.get::<_, String>(1))
                    .map(|rows| rows.flatten().any(|name| name == "confidence"))
            })
            .map_err(|e| format!("pragma table_info: {e}"))?;
        if !has_confidence {
            conn.execute(
                "ALTER TABLE examples ADD COLUMN confidence REAL NOT NULL DEFAULT 0",
                [],
            )
            .map_err(|e| format!("migrate confidence: {e}"))?;
        }
        // `path` = rel path del JSONL — necesario para DELETE preciso
        // por archivo (examples.file guarda el BASENAME por paridad con
        // CanonicalExample.source_file y no alcanza para archivos en
        // subdirectorios con nombres repetidos).
        let has_path = conn
            .prepare("PRAGMA table_info(examples)")
            .and_then(|mut s| {
                s.query_map([], |r| r.get::<_, String>(1))
                    .map(|rows| rows.flatten().any(|name| name == "path"))
            })
            .map_err(|e| format!("pragma table_info path: {e}"))?;
        if !has_path {
            conn.execute(
                "ALTER TABLE examples ADD COLUMN path TEXT NOT NULL DEFAULT ''",
                [],
            )
            .map_err(|e| format!("migrate path: {e}"))?;
        }
        // `provenance` (alloys G3, FASE 4e): JSON del linaje — nullable,
        // filas viejas quedan NULL (provenance desconocida, honesto).
        // No indexada por FTS → ALTER no requiere rebuild.
        let has_provenance = conn
            .prepare("PRAGMA table_info(examples)")
            .and_then(|mut s| {
                s.query_map([], |r| r.get::<_, String>(1))
                    .map(|rows| rows.flatten().any(|name| name == "provenance"))
            })
            .map_err(|e| format!("pragma table_info provenance: {e}"))?;
        if !has_provenance {
            conn.execute("ALTER TABLE examples ADD COLUMN provenance TEXT", [])
                .map_err(|e| format!("migrate provenance: {e}"))?;
        }
        // user_version=2: schema con `confidence` + `path`. Las filas
        // viejas no tienen path poblado (el DELETE por archivo no las
        // alcanza) — se fuerza UN reindex completo para corregir
        // posibles duplicados del bug basename/rel y poblar ambos
        // campos. Costo único; los syncs por archivo mantienen todo
        // fresco después.
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap_or(0);
        if version < 2 {
            // Primero la marca, después el wipe: si otro proceso abre la
            // DB en el medio ve version=2 y no repite el borrado (su
            // rebuild repuebla lo que falte — los syncs por archivo son
            // idempotentes y están serializados por BEGIN IMMEDIATE).
            conn.execute_batch("PRAGMA user_version=2")
                .map_err(|e| format!("migrate user_version: {e}"))?;
            conn.execute_batch("DELETE FROM examples; DELETE FROM files;")
                .map_err(|e| format!("migrate wipe: {e}"))?;
        }
        // user_version=3: `parse_record_line` ahora filtra records
        // `domain:"selfplay*"` (señal de métricas, no conocimiento —
        // ~120K rows de ruido indexadas antes del filtro). Las filas
        // viejas no se alcanzan por sync incremental (mismo size+mtime
        // → skip) — wipe único para reindexar con el parser nuevo.
        // Mismo patrón marca→wipe que user_version=2.
        if version < 3 {
            conn.execute_batch("PRAGMA user_version=3")
                .map_err(|e| format!("migrate user_version=3: {e}"))?;
            conn.execute_batch("DELETE FROM examples; DELETE FROM files;")
                .map_err(|e| format!("migrate wipe v3: {e}"))?;
        }
        // user_version=4: los extracts del harvest legacy de GitHub no son
        // conocimiento sintetizado y deben salir también del índice persistido.
        if version < 4 {
            conn.execute_batch("PRAGMA user_version=4")
                .map_err(|e| format!("migrate user_version=4: {e}"))?;
            conn.execute_batch("DELETE FROM examples; DELETE FROM files;")
                .map_err(|e| format!("migrate wipe v4: {e}"))?;
        }
        // user_version=5: `parse_record_line` ahora excluye dominios
        // `prediction:*` (feedback/telemetría, no conocimiento), records
        // `source=verified:session_observer` (turnos de sesión) y
        // non-answers del curriculum (`is_non_answer`). Mismo motivo que
        // v3: filas viejas indexadas con el parser anterior sobreviven al
        // sync incremental (size+mtime sin cambios → skip).
        if version < 5 {
            conn.execute_batch("PRAGMA user_version=5")
                .map_err(|e| format!("migrate user_version=5: {e}"))?;
            conn.execute_batch("DELETE FROM examples; DELETE FROM files;")
                .map_err(|e| format!("migrate wipe v5: {e}"))?;
        }
        Ok(())
    }

    /// Triggers de sync external-content. Idempotentes: DROP+CREATE.
    /// Sin esto, DELETE/UPDATE sobre `examples` dejaría el índice FTS
    /// apuntando a filas fantasma (corrupt-index silencioso).
    fn install_triggers(conn: &Connection) -> Result<(), String> {
        conn.execute_batch(
            "DROP TRIGGER IF EXISTS examples_ai;
             DROP TRIGGER IF EXISTS examples_ad;
             DROP TRIGGER IF EXISTS examples_au;
             CREATE TRIGGER examples_ai AFTER INSERT ON examples BEGIN
                 INSERT INTO examples_fts(rowid, query, body, domain)
                 VALUES (new.id, new.query, new.body, new.domain);
             END;
             CREATE TRIGGER examples_ad AFTER DELETE ON examples BEGIN
                 INSERT INTO examples_fts(examples_fts, rowid, query, body, domain)
                 VALUES('delete', old.id, old.query, old.body, old.domain);
             END;
             CREATE TRIGGER examples_au AFTER UPDATE ON examples BEGIN
                 INSERT INTO examples_fts(examples_fts, rowid, query, body, domain)
                 VALUES('delete', old.id, old.query, old.body, old.domain);
                 INSERT INTO examples_fts(rowid, query, body, domain)
                 VALUES (new.id, new.query, new.body, new.domain);
             END;",
        )
        .map_err(|e| format!("triggers init: {e}"))
    }

    /// Path por defecto: `BYEBUT_CANONICAL_FTS_DB` si está seteada; si no,
    /// `.agents/data/canonical_fts.sqlite` — mismo dir state que
    /// `rag_embeddings.sqlite` (SemanticStore::open_default).
    pub fn open_default() -> Result<Self, String> {
        if let Ok(custom) = std::env::var("BYEBUT_CANONICAL_FTS_DB") {
            let p = custom.trim();
            if !p.is_empty() {
                return Self::open(Path::new(p));
            }
        }
        // cwd → ancestros → CARGO_MANIFEST_DIR (ver agents_data_path).
        let path = crate::llm::canonical_rag::agents_data_path("canonical_fts.sqlite").ok_or_else(
            || {
                "no se encontró .agents/data/canonical_fts.sqlite desde cwd ni ancestros"
                    .to_string()
            },
        )?;
        Self::open(&path)
    }

    /// Rebuild INCREMENTAL del índice sobre `canonical_dir`.
    ///
    /// Por archivo JSONL:
    /// - sin cambios (size+mtime) → skip;
    /// - achicado o rewrite mismo-tamaño → borra sus rows y reparsea todo;
    /// - creció → parsea solo el tail nuevo desde el último offset
    ///   (mismo patrón append-only que `battery.rs::DedupIndex`).
    ///
    /// Fail-open por archivo: un JSONL ilegible se saltea con warn, no
    /// tira abajo el rebuild entero.
    pub fn rebuild(&self, canonical_dir: impl AsRef<Path>) -> Result<RebuildStats, String> {
        let started = std::time::Instant::now();
        let root = crate::llm::canonical_rag::resolve_canonical_root(canonical_dir.as_ref())?;
        let mut files = Vec::new();
        crate::llm::canonical_rag::collect_jsonl(&root, &mut files)?;
        files.sort();

        // Mismos filtros de ingestión que el loader memory — ahora son
        // literalmente los mismos helpers pub(crate) de canonical_rag
        // (parser compartido, sin drift posible).
        let local_repo = crate::learning::repo_tag();
        let golden_queries = crate::llm::canonical_rag::load_golden_queries(&root);
        let mut stats = RebuildStats::default();
        for file in &files {
            let file_name = file
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or_default();
            if !crate::llm::canonical_rag::rag_include_jsonl(file_name) {
                continue;
            }
            stats.files_seen += 1;
            let rel = file
                .strip_prefix(&root)
                .unwrap_or(file.as_path())
                .to_string_lossy()
                .replace('\\', "/");
            match self.sync_file(file, &rel, &root, &local_repo, &golden_queries, &mut stats) {
                Ok(FileSync::Skipped) => stats.files_skipped += 1,
                Ok(FileSync::Appended) => stats.files_appended += 1,
                Ok(FileSync::Reindexed) => stats.files_reindexed += 1,
                Err(e) => {
                    // Fail-open: log y seguir con el próximo archivo.
                    eprintln!("canonical_fts: skip {}: {e}", file.display());
                }
            }
        }
        stats.elapsed_ms = started.elapsed().as_millis();
        Ok(stats)
    }

    /// Wipe total + rebuild — para benchmark de indexing full y para
    /// recuperarse de drift del índice incremental.
    pub fn rebuild_full(&self, canonical_dir: impl AsRef<Path>) -> Result<RebuildStats, String> {
        self.conn
            .execute_batch("DELETE FROM examples; DELETE FROM files;")
            .map_err(|e| format!("wipe: {e}"))?;
        self.rebuild(canonical_dir)
    }

    /// Decide skip/append/reindex para UN archivo y ejecuta la acción.
    /// Devuelve la acción tomada (para stats del benchmark).
    ///
    /// Todo el decide+parseo+escritura corre dentro de UN
// @debt(id="debt-a4497b47ae1142f7", rank=20, roi=0.4)
// @debt(id="debt-a4497b47ae1142f7", rank=20, roi=0.4)
// @debt(id="debt-a4497b47ae1142f7", rank=20, roi=0.4)
// @debt(id="debt-979c459d0997c04a", rank=20, roi=0.4)
// @debt(id="debt-979c459d0997c04a", rank=20, roi=0.4)
// @debt(id="debt-979c459d0997c04a", rank=19, roi=0.4)
// @debt(id="debt-979c459d0997c04a", rank=19, roi=0.4)
// @debt(id="debt-979c459d0997c04a", rank=28, roi=0.4)
    /// `BEGIN IMMEDIATE`: la DB es compartida por varios sidecars y sin
    /// el lock de escritura dos rebuilds concurrentes leerían el mismo
    /// `stored` viejo y duplicarían rows del tail append-only.
    fn sync_file(
        &self,
        path: &Path,
        rel: &str,
        root: &Path,
        local_repo: &str,
        golden_queries: &std::collections::HashSet<String>,
        stats: &mut RebuildStats,
    ) -> Result<FileSync, String> {
        self.conn
            .execute_batch("BEGIN IMMEDIATE")
            .map_err(|e| format!("begin immediate {rel}: {e}"))?;
        let result = self.sync_file_inner(path, rel, root, local_repo, golden_queries, stats);
        match result {
            Ok(v) => {
                self.conn
                    .execute_batch("COMMIT")
                    .map_err(|e| format!("commit {rel}: {e}"))?;
                Ok(v)
            }
            Err(e) => {
                let _ = self.conn.execute_batch("ROLLBACK");
                Err(e)
            }
        }
    }

    /// Cuerpo de `sync_file` — asume la tx IMMEDIATE ya abierta.
    fn sync_file_inner(
        &self,
        path: &Path,
        rel: &str,
        root: &Path,
        local_repo: &str,
        golden_queries: &std::collections::HashSet<String>,
        stats: &mut RebuildStats,
    ) -> Result<FileSync, String> {
        let meta = fs::metadata(path).map_err(|e| format!("metadata: {e}"))?;
        let size = meta.len() as i64;
        let mtime = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs_f64())
            .unwrap_or(0.0);

        let stored: Option<(i64, i64, f64)> = self
            .conn
            .query_row(
                "SELECT size, offset, mtime FROM files WHERE path = ?1",
                params![rel],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .ok();

        // Skip: mismo tamaño y mismo mtime → nada cambió.
        if let Some((s, _o, m)) = stored {
            if s == size && (m - mtime).abs() < 0.001 {
                return Ok(FileSync::Skipped);
            }
        }

        // Append-only si creció desde el offset indexado; si no, reindex
        // completo del archivo (truncado o rewrite). `offset` son BYTES
        // consumidos hasta el último '\n'; `size` es el tamaño total —
        // si size <= offset no hay nada nuevo que parsear.
        // stored = (size, offset, mtime); acá solo interesa el offset.
        let offset = stored.map(|(_, o, _)| o).unwrap_or(0);
        let (from_offset, wipe_first) = if offset > 0 && size > offset {
            // Creció: parsear solo el tail nuevo.
            (offset, false)
        } else {
            // Nuevo, truncado o rewrite → borrar rows viejas y reparsear.
            (0i64, true)
        };

        if wipe_first {
            // DELETE por `path` (rel): `file` guarda el BASENAME por
            // paridad con source_file y no identifica unívocamente a
            // archivos en subdirectorios. El trigger 'delete' del FTS
            // mantiene examples_fts consistente.
            self.conn
                .execute("DELETE FROM examples WHERE path = ?1", params![rel])
                .map_err(|e| format!("delete rows {rel}: {e}"))?;
        }

        let file_name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| rel.to_string());
        let rows = self.parse_file(
            path,
            from_offset,
            root,
            local_repo,
            golden_queries,
            &file_name,
            stats,
        )?;
        let parsed = rows.len() as i64;

        // Rows + files row atómicas dentro de la tx IMMEDIATE del caller
        // — si el proceso muere a la mitad, el archivo queda como estaba
        // y el próximo rebuild lo reintenta entero.
        {
            let mut stmt = self
                .conn
                .prepare(
                    "INSERT INTO examples(file, domain, query, body, source, ts, dedup_key, confidence, path, provenance)
                     VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                )
                .map_err(|e| format!("prepare insert: {e}"))?;
            for r in &rows {
                stmt.execute(params![
                    r.file,
                    r.domain,
                    r.query,
                    r.body,
                    r.source,
                    r.ts,
                    r.dedup_key,
                    r.confidence,
                    r.path,
                    r.provenance
                ])
                .map_err(|e| format!("insert row: {e}"))?;
            }
        }
        let new_rows = if wipe_first {
            parsed
        } else {
            // Append: sumamos a las rows ya indexadas del archivo.
            let prev: i64 = self
                .conn
                .query_row(
                    "SELECT indexed_rows FROM files WHERE path = ?1",
                    params![rel],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            prev + parsed
        };
        // offset = bytes consumidos (último '\n' incluido). Si el tail
        // terminó en línea parcial, queda para el próximo sync.
        let consumed = self.last_consumed_offset(path, from_offset)?;
        self.conn
            .execute(
                "INSERT INTO files(path, size, offset, mtime, indexed_rows)
             VALUES(?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(path) DO UPDATE SET
               size=excluded.size, offset=excluded.offset,
               mtime=excluded.mtime, indexed_rows=excluded.indexed_rows",
                params![rel, size, consumed, mtime, new_rows],
            )
            .map_err(|e| format!("upsert files {rel}: {e}"))?;

        stats.lines_parsed += rows.len();
        stats.lines_inserted += rows.len();
        Ok(if wipe_first {
            FileSync::Reindexed
        } else {
            FileSync::Appended
        })
    }

    /// Parsea un archivo JSONL desde `from_offset` hasta el último '\n'
    /// completo. Devuelve las rows indexables (mismos filtros que
    /// canonical_rag). Fail-open por línea: JSON inválido se omite.
    fn parse_file(
        &self,
        path: &Path,
        from_offset: i64,
        root: &Path,
        local_repo: &str,
        golden_queries: &std::collections::HashSet<String>,
        file_name: &str,
        stats: &mut RebuildStats,
    ) -> Result<Vec<IndexRow>, String> {
        // `path` = rel path dentro del corpus — clave de borrado
        // preciso (ver IndexRow::path). Mismo cómputo que `rel` en
        // sync_file_inner.
        let rel_path = path
            .strip_prefix(root)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/");
        use std::io::Read;
        let mut f = fs::File::open(path).map_err(|e| format!("open {}: {e}", path.display()))?;
        if from_offset > 0 {
            f.seek(SeekFrom::Start(from_offset as u64))
                .map_err(|e| format!("seek {}: {e}", path.display()))?;
        }
        let mut buf = Vec::new();
        f.read_to_end(&mut buf)
            .map_err(|e| format!("read {}: {e}", path.display()))?;
        // Solo líneas completas: si el writer está a mitad de append, el
        // remanente sin '\n' queda para el próximo sync (offset lo refleja).
        let Some(last_nl) = buf.iter().rposition(|b| *b == b'\n') else {
            return Ok(Vec::new());
        };
        let text = std::str::from_utf8(&buf[..=last_nl])
            .map_err(|e| format!("utf8 {}: {e}", path.display()))?;
        let mut rows = Vec::new();
        for line in text.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            stats.lines_parsed += 1;
            // Parser compartido con el loader memory (canonical_rag):
            // mismos 3 schemas, mismos filtros repo/golden/inbox.
            let Some(parsed) = crate::llm::canonical_rag::parse_record_line(
                line,
                file_name,
                local_repo,
                golden_queries,
            ) else {
                stats.lines_skipped_schema += 1;
                continue;
            };
            let ex = parsed.example;
            rows.push(IndexRow {
                file: ex.source_file,
                path: rel_path.clone(),
                domain: ex.domain,
                query: ex.query,
                body: ex.output,
                source: ex.source,
                ts: parsed.ts,
                dedup_key: ex.dedup_key,
                confidence: ex.confidence,
                provenance: serde_json::to_string(&ex.provenance).ok(),
            });
        }
        Ok(rows)
    }

    /// Offset (bytes desde inicio del archivo) hasta el último '\n'
    /// completo visto al parsear. Se usa como `files.offset`.
    fn last_consumed_offset(&self, path: &Path, from_offset: i64) -> Result<i64, String> {
        use std::io::Read;
        let mut f = fs::File::open(path).map_err(|e| format!("open {}: {e}", path.display()))?;
        if from_offset > 0 {
            f.seek(SeekFrom::Start(from_offset as u64))
                .map_err(|e| format!("seek {}: {e}", path.display()))?;
        }
        let mut buf = Vec::new();
        f.read_to_end(&mut buf)
            .map_err(|e| format!("read {}: {e}", path.display()))?;
        Ok(match buf.iter().rposition(|b| *b == b'\n') {
            Some(i) => from_offset + i as i64 + 1,
            None => from_offset,
        })
    }

    /// Retrieve por FTS5: `MATCH` con términos OR + ranking bm25.
    /// Devuelve hasta `k` hits ordenados por relevancia (bm25 asc).
    pub fn retrieve(&self, query: &str, k: usize) -> Result<Vec<FtsHit>, String> {
        let Some(matched) = build_match_query(query) else {
            return Ok(Vec::new());
        };
        self.retrieve_match(&matched, k)
    }

    /// Igual que `retrieve` pero con una query MATCH ya construida —
    /// lo usa `CanonicalDataset` para pasar los términos EXPANDIDOS
    /// (glosario ES↔EN) y así tener paridad de recall con el keyword
    /// scorer del corpus memory.
    pub fn retrieve_match(&self, matched: &str, k: usize) -> Result<Vec<FtsHit>, String> {
        self.retrieve_match_filtered(matched, k, &[])
    }

    /// Retrieve FTS5 con filtro NATIVO por prefijos de dominio en SQL `WHERE`
    /// (case-insensitive). Evita que dominios chicos (`vertical:*`,
    /// `innovations`, `style:byebut`) queden tapados fuera del LIMIT global.
    pub fn retrieve_match_filtered(
        &self,
        matched: &str,
        k: usize,
        domain_prefixes: &[String],
    ) -> Result<Vec<FtsHit>, String> {
        let cleaned: Vec<String> = domain_prefixes
            .iter()
            .map(|p| {
                p.trim()
                    .to_lowercase()
                    .replace('\\', "\\\\")
                    .replace('%', "\\%")
                    .replace('_', "\\_")
            })
            .filter(|p| !p.is_empty())
            .collect();

        let (sql, patterns): (String, Vec<String>) = if cleaned.is_empty() {
            (
                "SELECT e.id, e.file, e.domain, e.query, e.body, e.source, e.ts, e.dedup_key, e.confidence, e.provenance,
                        bm25(examples_fts) AS rank
                 FROM examples_fts
                 JOIN examples e ON e.id = examples_fts.rowid
                 WHERE examples_fts MATCH ?1
                 ORDER BY rank
                 LIMIT ?2"
                    .to_string(),
                Vec::new(),
            )
        } else {
            let mut clauses = Vec::with_capacity(cleaned.len());
            let mut pats = Vec::with_capacity(cleaned.len());
            for (i, p) in cleaned.iter().enumerate() {
                clauses.push(format!("LOWER(e.domain) LIKE ?{} ESCAPE '\\'", i + 2));
                pats.push(format!("{p}%"));
            }
            let limit_param = cleaned.len() + 2;
            (
                format!(
                    "SELECT e.id, e.file, e.domain, e.query, e.body, e.source, e.ts, e.dedup_key, e.confidence, e.provenance,
                            bm25(examples_fts) AS rank
                     FROM examples_fts
                     JOIN examples e ON e.id = examples_fts.rowid
                     WHERE examples_fts MATCH ?1 AND ({})
                     ORDER BY rank
                     LIMIT ?{}",
                    clauses.join(" OR "),
                    limit_param
                ),
                pats,
            )
        };

        let mut stmt = self
            .conn
            .prepare(&sql)
            .map_err(|e| format!("prepare retrieve_filtered: {e}"))?;

        let mut bind_vals: Vec<rusqlite::types::Value> = Vec::with_capacity(patterns.len() + 2);
        bind_vals.push(rusqlite::types::Value::Text(matched.to_string()));
        for pat in patterns {
            bind_vals.push(rusqlite::types::Value::Text(pat));
        }
        bind_vals.push(rusqlite::types::Value::Integer(k as i64));

        let rows = stmt
            .query_map(rusqlite::params_from_iter(bind_vals), |r| {
                Ok(FtsHit {
                    id: r.get(0)?,
                    file: r.get(1)?,
                    domain: r.get(2)?,
                    query: r.get(3)?,
                    body: r.get(4)?,
                    source: r.get(5)?,
                    ts: r.get(6)?,
                    dedup_key: r.get(7)?,
                    confidence: r.get(8)?,
                    provenance: r
                        .get::<_, Option<String>>(9)?
                        .and_then(|j| serde_json::from_str::<Provenance>(&j).ok()),
                    score: -r.get::<_, f64>(10)?, // bm25 es negativo; invertimos para "mayor=mejor"
                })
            })
            .map_err(|e| format!("query retrieve_filtered: {e}"))?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r.map_err(|e| format!("row retrieve_filtered: {e}"))?);
        }
        Ok(out)
    }

    /// Conteo rápido de filas por prefijo de dominio (case-insensitive) —
    /// usado por el Oráculo y observabilidad de cobertura.
    pub fn count_by_domain_prefix(&self, prefix: &str) -> Result<usize, String> {
        let escaped = prefix
            .trim()
            .to_lowercase()
            .replace('\\', "\\\\")
            .replace('%', "\\%")
            .replace('_', "\\_");
        let pat = format!("{escaped}%");
        let count: i64 = self
            .conn
            .query_row(
                "SELECT COUNT(*) FROM examples WHERE LOWER(domain) LIKE ?1 ESCAPE '\\'",
                params![pat],
                |r| r.get(0),
            )
            .map_err(|e| format!("count_by_domain_prefix: {e}"))?;
        Ok(count.max(0) as usize)
    }

    /// Fetch por PK — lo usa el retrieve híbrido FTS para materializar
    /// los top-P candidatos semánticos (posiciones del índice de
    /// embeddings → rowid → fila completa).
    pub fn fetch_by_ids(&self, ids: &[i64]) -> Result<Vec<FtsHit>, String> {
        if ids.is_empty() {
            return Ok(Vec::new());
        }
        let placeholders = ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
        let sql = format!(
            "SELECT e.id, e.file, e.domain, e.query, e.body, e.source, e.ts, e.dedup_key, e.confidence, e.provenance, 0.0
             FROM examples e WHERE e.id IN ({placeholders})"
        );
        let mut stmt = self
            .conn
            .prepare(&sql)
            .map_err(|e| format!("prepare fetch_by_ids: {e}"))?;
        let rows = stmt
            .query_map(rusqlite::params_from_iter(ids.iter()), |r| {
                Ok(FtsHit {
                    id: r.get(0)?,
                    file: r.get(1)?,
                    domain: r.get(2)?,
                    query: r.get(3)?,
                    body: r.get(4)?,
                    source: r.get(5)?,
                    ts: r.get(6)?,
                    dedup_key: r.get(7)?,
                    confidence: r.get(8)?,
                    provenance: r
                        .get::<_, Option<String>>(9)?
                        .and_then(|j| serde_json::from_str::<Provenance>(&j).ok()),
                    score: r.get(10)?,
                })
            })
            .map_err(|e| format!("query fetch_by_ids: {e}"))?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r.map_err(|e| format!("row fetch_by_ids: {e}"))?);
        }
        Ok(out)
    }

    /// `id`s de todos los ejemplos en orden de rowid — el MISMO orden
    /// que usa `domain_query_pairs` (ORDER BY id) y por lo tanto el orden
    /// posicional de los vectores del índice semántico. Posición i del
    /// índice semántico ↔ `rowids[i]`.
    pub fn rowids(&self) -> Result<Vec<i64>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT id FROM examples ORDER BY id")
            .map_err(|e| format!("prepare rowids: {e}"))?;
        let rows = stmt
            .query_map([], |r| r.get::<_, i64>(0))
            .map_err(|e| format!("query rowids: {e}"))?;
        let mut out = Vec::new();
        for r in rows {
            out.push(r.map_err(|e| format!("row rowids: {e}"))?);
        }
        Ok(out)
    }

    /// `(domain, query)` de TODO el corpus en orden `id` — insumo del
    /// rebuild del índice semántico en modo FTS (los vectores quedan
    /// posicionalmente alineados a este orden, igual que en memory se
    /// alinean a `examples`).
    pub fn domain_query_pairs(&self) -> Result<Vec<(String, String)>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT domain, query FROM examples ORDER BY id")
            .map_err(|e| format!("prepare domain_query_pairs: {e}"))?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| format!("query domain_query_pairs: {e}"))?;
        let mut out = Vec::with_capacity(140_000);
        for r in rows {
            out.push(r.map_err(|e| format!("row domain_query_pairs: {e}"))?);
        }
        Ok(out)
    }

    /// Indexa los docs markdown canónicos como pseudo-ejemplos
    /// (`source='doc'`, `file=<relpath>`, domain `doc:<rel>`) — paridad
    /// con `CanonicalDataset::load_docs` del corpus memory. Sync
    /// incremental por archivo (size+mtime en `files` con prefijo
    /// `doc:`); un doc que cambia se borra y re-chunkea entero.
    pub fn rebuild_docs(&self, repo_root: impl AsRef<Path>) -> Result<RebuildStats, String> {
        let started = std::time::Instant::now();
        let root = repo_root.as_ref();
        let mut stats = RebuildStats::default();
        for rel in crate::llm::canonical_rag::canonical_doc_relpaths() {
            let path = root.join(&rel);
            let Ok(content) = fs::read_to_string(&path) else {
                continue; // doc ausente: igual que load_docs memory
            };
            stats.files_seen += 1;
            let files_key = format!("doc:{rel}");
            let meta =
                fs::metadata(&path).map_err(|e| format!("metadata {}: {e}", path.display()))?;
            let size = meta.len() as i64;
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs_f64())
                .unwrap_or(0.0);
            // BEGIN IMMEDIATE ANTES del check `stored`: la DB es
            // compartida y dos rebuild_docs concurrentes duplicarían
            // chunks si la lectura de files quedara fuera de la tx
            // (mismo patrón que sync_file).
            self.conn
                .execute_batch("BEGIN IMMEDIATE")
                .map_err(|e| format!("begin immediate doc {rel}: {e}"))?;
            let stored: Option<(i64, f64)> = self
                .conn
                .query_row(
                    "SELECT size, mtime FROM files WHERE path = ?1",
                    params![files_key],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .ok();
            if let Some((s, m)) = stored {
                if s == size && (m - mtime).abs() < 0.001 {
                    stats.files_skipped += 1;
                    let _ = self.conn.execute_batch("COMMIT");
                    continue;
                }
            }
            let doc_result = (|| -> Result<(), String> {
                // Cambio o doc nuevo → borrar sus rows y re-indexar.
                // `file` guarda el relpath (source_file del
                // CanonicalExample); `source='doc'` desambigua de un
                // hipotético jsonl homónimo.
                self.conn
                    .execute(
                        "DELETE FROM examples WHERE path = ?1 AND source = 'doc'",
                        params![rel],
                    )
                    .map_err(|e| format!("delete doc rows {rel}: {e}"))?;
                let examples = crate::llm::canonical_rag::chunk_markdown_doc(&rel, &content);
                let parsed = examples.len() as i64;
                {
                    let mut stmt = self
                        .conn
                        .prepare(
                            "INSERT INTO examples(file, domain, query, body, source, ts, dedup_key, confidence, path, provenance)
                             VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                        )
                        .map_err(|e| format!("prepare insert doc: {e}"))?;
                    for ex in &examples {
                        stmt.execute(params![
                            ex.source_file,
                            ex.domain,
                            ex.query,
                            ex.output,
                            ex.source,
                            "",
                            ex.dedup_key,
                            ex.confidence,
                            rel,
                            serde_json::to_string(&ex.provenance).ok(),
                        ])
                        .map_err(|e| format!("insert doc row: {e}"))?;
                    }
                }
                self.conn
                    .execute(
                        "INSERT INTO files(path, size, offset, mtime, indexed_rows)
                         VALUES(?1, ?2, 0, ?3, ?4)
                         ON CONFLICT(path) DO UPDATE SET
                           size=excluded.size, offset=0, mtime=excluded.mtime,
                           indexed_rows=excluded.indexed_rows",
                        params![files_key, size, mtime, parsed],
                    )
                    .map_err(|e| format!("upsert files doc {rel}: {e}"))?;
                stats.lines_inserted += examples.len();
                Ok(())
            })();
            match doc_result {
                Ok(()) => {
                    self.conn
                        .execute_batch("COMMIT")
                        .map_err(|e| format!("commit doc {rel}: {e}"))?;
                    stats.files_reindexed += 1;
                }
                Err(e) => {
                    let _ = self.conn.execute_batch("ROLLBACK");
                    return Err(e);
                }
            }
        }
        stats.elapsed_ms = started.elapsed().as_millis();
        Ok(stats)
    }

    /// Conteo de ejemplos indexados (JSONL + docs `doc:`) — equivalente
    /// a `CanonicalDataset::len()` en modo FTS.
    pub fn count_examples(&self) -> usize {
        self.conn
            .query_row("SELECT COUNT(*) FROM examples", [], |r| r.get::<_, i64>(0))
            .unwrap_or(0)
            .max(0) as usize
    }

    /// Conteos rápidos para el benchmark.
    pub fn stats(&self) -> (usize, usize) {
        let examples = self
            .conn
            .query_row("SELECT COUNT(*) FROM examples", [], |r| r.get::<_, i64>(0))
            .unwrap_or(0);
        let fts_rows = self
            .conn
            .query_row("SELECT COUNT(*) FROM examples_fts", [], |r| {
                r.get::<_, i64>(0)
            })
            .unwrap_or(0);
        (examples.max(0) as usize, fts_rows.max(0) as usize)
    }
}

enum FileSync {
    Skipped,
    Appended,
    Reindexed,
}

// ─── Helpers ───────────────────────────────────────────────────────────
//
// `resolve_canonical_dir`, `collect_jsonl`, `load_golden_queries`,
// `rag_include_inbox`, `parse_record_line` y `chunk_markdown_doc` viven
// en `canonical_rag.rs` como pub(crate) — UNA sola implementación de
// ingestión para ambos backends (memory y FTS).

/// Construye una query FTS5 MATCH desde una query MATCH ya armada con
/// términos arbitrarios (p.ej. los expandidos por el glosario ES↔EN
/// del keyword scorer). Escapa comillas, ordena, dedup y une con OR —
/// equivalente al matching por solapamiento del retrieve memory.
///
/// Devuelve None si no quedan términos útiles → retrieve vacío.
pub(crate) fn match_query_from_terms(terms: &std::collections::HashSet<String>) -> Option<String> {
    let mut terms: Vec<String> = terms
        .iter()
        .map(|t| t.replace('"', " ")) // comillas rompen la sintaxis FTS5
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .take(32) // cap defensivo: queries gigantes no explotan el MATCH
        .collect();
    terms.sort();
    terms.dedup();
    if terms.is_empty() {
        return None;
    }
    Some(
        terms
            .iter()
            .map(|t| format!("\"{t}\""))
            .collect::<Vec<_>>()
            .join(" OR "),
    )
}

/// Construye una query FTS5 MATCH desde texto libre (camino del bench —
/// sin expansión de glosario; el backend de producción usa
/// `match_query_from_terms` con los términos ya expandidos).
///
/// Tokeniza a palabras alfanuméricas (len >= 3, mismo piso que el
/// tokenizer de canonical_rag) y delega el armado en
/// `match_query_from_terms`.
fn build_match_query(query: &str) -> Option<String> {
    const STOPWORDS: &[&str] = &[
        "para", "con", "los", "las", "del", "una", "uno", "por", "como", "mas", "the", "and",
        "for", "with", "that", "this", "from", "are", "was",
    ];
    let terms: std::collections::HashSet<String> = query
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.chars().count() > 3 && !STOPWORDS.contains(w))
        .map(str::to_string)
        .collect();
    match_query_from_terms(&terms)
}
