//! Persistent semantic index store — SQLite + f32 BLOBs.
//!
//! Persiste los embeddings del `CanonicalDataset` para que el índice
//! semántico del RAG sobreviva restarts y se reconstruya de forma
//! incremental (solo ejemplos nuevos por hash). Sin ANN: la búsqueda
//! kNN corre en memoria sobre los vectores cargados — a ~140K ejemplos
//! el costo por query es aceptable en CPU.
//!
//! Feature-gated: el módulo solo compila con `sqlite` (default).

use rusqlite::{params, Connection};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Store de vectores persistente. `conn` va en Mutex porque rusqlite
/// es síncrono y el crate es async — los callers mantienen los locks
/// cortos (carga/inserts batch, nunca durante I/O de red).
pub struct SemanticStore {
    conn: Mutex<Connection>,
}

impl SemanticStore {
    /// Abre (o crea) la DB en `path`. Crea el directorio padre si falta.
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent)
                    .map_err(|e| format!("create_dir_all {}: {e}", parent.display()))?;
            }
        }
        let conn = Connection::open(path)
            .map_err(|e| format!("sqlite open {}: {e}", path.display()))?;
        // journal_mode devuelve una fila → query_row, no execute.
        conn.query_row("PRAGMA journal_mode=WAL", [], |_| Ok(()))
            .map_err(|e| format!("pragma journal_mode: {e}"))?;
        conn.execute("PRAGMA synchronous=NORMAL", [])
            .map_err(|e| format!("pragma synchronous: {e}"))?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS meta(
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS embeddings(
                example_hash TEXT PRIMARY KEY,
                model TEXT NOT NULL,
                dim INTEGER NOT NULL,
                vec BLOB NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_embeddings_model
                ON embeddings(model);",
        )
        .map_err(|e| format!("schema init: {e}"))?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    /// Path por defecto: `BYEBUT_RAG_VECTOR_DB` si está seteada; si no,
    /// `.agents/data/rag_embeddings.sqlite` resuelto como el dataset
    /// canónico (cwd primero, después workspace root vía CARGO_MANIFEST_DIR).
    pub fn open_default() -> Result<Self, String> {
        if let Ok(custom) = std::env::var("BYEBUT_RAG_VECTOR_DB") {
            let p = custom.trim();
            if !p.is_empty() {
                return Self::open(Path::new(p));
            }
        }
        let rel = Path::new(".agents")
            .join("data")
            .join("rag_embeddings.sqlite");
        let cwd_path = std::env::current_dir()
            .map_err(|e| format!("cwd: {e}"))?
            .join(&rel);
        if cwd_path.exists() || cwd_path.parent().is_some_and(|p| p.is_dir()) {
            return Self::open(&cwd_path);
        }
        // Fallback: raíz del workspace (rust-shared-modules/..).
        let manifest = std::env::var("CARGO_MANIFEST_DIR")
            .map_err(|e| format!("CARGO_MANIFEST_DIR: {e}"))?;
        let root = PathBuf::from(manifest).join("..");
        Self::open(&root.join(rel))
    }

    /// Hash estable de un ejemplo: blake3 hex de `domain\0query`.
    /// Mismo dominio+query → mismo hash → comparte vector (dedup).
    pub fn example_hash(domain: &str, query: &str) -> String {
        let mut hasher = blake3::Hasher::new();
        hasher.update(domain.as_bytes());
        hasher.update(&[0u8]);
        hasher.update(query.as_bytes());
        hasher.finalize().to_hex().to_string()
    }

    /// Garantiza que el store corresponde a `model`: si la meta guardada
    /// difiere (o no existe), borra todos los vectores y fija el modelo.
    /// Un cambio de modelo de embeddings invalida los vectores — no
    /// tiene sentido mezclarlos en el mismo índice.
    pub fn ensure_model(&self, model: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let stored: Option<String> = conn
            .query_row(
                "SELECT value FROM meta WHERE key = 'model'",
                [],
                |row| row.get(0),
            )
            .ok();
        if stored.as_deref() == Some(model) {
            return Ok(());
        }
        conn.execute("DELETE FROM embeddings", [])
            .map_err(|e| format!("wipe embeddings: {e}"))?;
        conn.execute(
            "INSERT OR REPLACE INTO meta(key, value) VALUES('model', ?1)",
            params![model],
        )
        .map_err(|e| format!("set model meta: {e}"))?;
        Ok(())
    }

    /// Carga todos los vectores del `model` como `hash → Vec<f32>`.
    /// Decodifica el BLOB como f32 little-endian. Filas con vec vacío
    /// se saltan (nunca se persisten, pero defensivo).
    pub fn load_all(&self, model: &str) -> Result<HashMap<String, Vec<f32>>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn
            .prepare("SELECT example_hash, vec FROM embeddings WHERE model = ?1")
            .map_err(|e| format!("prepare load_all: {e}"))?;
        let rows = stmt
            .query_map(params![model], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, Vec<u8>>(1)?))
            })
            .map_err(|e| format!("query load_all: {e}"))?;
        let mut out = HashMap::new();
        for row in rows {
            let (hash, bytes) = row.map_err(|e| format!("row load_all: {e}"))?;
            if bytes.is_empty() || bytes.len() % 4 != 0 {
                continue;
            }
            let vec: Vec<f32> = bytes
                .chunks_exact(4)
                .map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]))
                .collect();
            out.insert(hash, vec);
        }
        Ok(out)
    }

    /// Inserta un batch de vectores en una transacción.
    /// `dim` queda persistido por fila para validación/debug.
    pub fn insert_batch(
        &self,
        model: &str,
        dim: usize,
        items: &[(String, Vec<f32>)],
    ) -> Result<(), String> {
        if items.is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .unchecked_transaction()
            .map_err(|e| format!("begin tx: {e}"))?;
        for (hash, vec) in items {
            if vec.len() != dim {
                return Err(format!(
                    "dim mismatch: expected {dim}, got {} for hash {hash}",
                    vec.len()
                ));
            }
            let bytes: Vec<u8> = vec.iter().flat_map(|f| f.to_le_bytes()).collect();
            tx.execute(
                "INSERT OR REPLACE INTO embeddings(example_hash, model, dim, vec)
                 VALUES(?1, ?2, ?3, ?4)",
                params![hash, model, dim as i64, bytes],
            )
            .map_err(|e| format!("insert {hash}: {e}"))?;
        }
        tx.commit().map_err(|e| format!("commit: {e}"))?;
        Ok(())
    }

    /// Cantidad de vector persistidos para `model`.
    pub fn count(&self, model: &str) -> usize {
        let conn = match self.conn.lock() {
            Ok(c) => c,
            Err(_) => return 0,
        };
        conn.query_row(
            "SELECT COUNT(*) FROM embeddings WHERE model = ?1",
            params![model],
            |row| row.get::<_, i64>(0),
        )
        .map(|n| n.max(0) as usize)
        .unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn example_hash_deterministic() {
        let h1 = SemanticStore::example_hash("business", "pricing tiers");
        let h2 = SemanticStore::example_hash("business", "pricing tiers");
        let h3 = SemanticStore::example_hash("business", "pricing tier");
        assert_eq!(h1, h2);
        assert_ne!(h1, h3);
        assert_eq!(h1.len(), 64); // blake3 hex = 32 bytes → 64 chars
    }

    #[test]
    fn insert_load_all_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let store = SemanticStore::open(&dir.path().join("v.sqlite")).unwrap();
        store.ensure_model("test-model").unwrap();
        store
            .insert_batch(
                "test-model",
                3,
                &[
                    ("h1".to_string(), vec![1.0, 2.0, 3.0]),
                    ("h2".to_string(), vec![-0.5, 0.25, 2.0]),
                ],
            )
            .unwrap();
        let all = store.load_all("test-model").unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!(all["h1"], vec![1.0, 2.0, 3.0]);
        assert_eq!(store.count("test-model"), 2);
        // Modelo distinto → ensure_model wipea y load_all vacío.
        store.ensure_model("other-model").unwrap();
        assert!(store.load_all("test-model").unwrap().is_empty());
    }
}
