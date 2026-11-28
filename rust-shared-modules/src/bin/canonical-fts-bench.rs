//! canonical-fts-bench — benchmark comparativo del índice FTS5 del corpus
//! canónico vs el retrieve keyword en RAM de `CanonicalDataset`.
//!
//! Mide:
//!   1. Tiempo de `CanonicalDataset::load()` (baseline actual).
//!   2. Tiempo de `CanonicalFtsIndex::rebuild()` (indexación SQLite FTS5,
//!      incremental por archivo — la primera corrida es full).
//!   3. Latencia por query de `ds.retrieve()` vs `fts.retrieve()` sobre
//!      las queries de `.agents/eval/rag_golden.jsonl`.
//!   4. Hit-rate burdo: cuántas queries con `expect_any` devuelven al
//!      menos un top-5 cuyo domain+query contiene algún término esperado
//!      (misma heurística que `rag_golden_eval` de canonical_rag).
//!
//! Uso:
//!   cargo run -p rust-shared-modules --bin canonical-fts-bench
//!   cargo run -p rust-shared-modules --bin canonical-fts-bench -- --fresh
//!   BYEBUT_CANONICAL_FTS_DB=/tmp/x.sqlite cargo run ... -- --skip-rebuild
//!
//! `--fresh` borra la DB antes de indexar (mide indexing FULL).
//! `--skip-rebuild` usa la DB existente (solo benchmark de queries).

use rust_shared_modules::llm::canonical_fts::CanonicalFtsIndex;
use rust_shared_modules::llm::canonical_rag::CanonicalDataset;
use std::path::{Path, PathBuf};
use std::time::Instant;

fn workspace_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..")
}

fn percentile(sorted: &[u128], p: f64) -> u128 {
    if sorted.is_empty() {
        return 0;
    }
    let idx = ((sorted.len() - 1) as f64 * p).round() as usize;
    sorted[idx.min(sorted.len() - 1)]
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let fresh = args.iter().any(|a| a == "--fresh");
    let skip_rebuild = args.iter().any(|a| a == "--skip-rebuild");

    let root = workspace_root();
    let canonical_dir = root.join(".agents/training/canonical");
    let golden_path = root.join(".agents/eval/rag_golden.jsonl");

    println!("== canonical-fts-bench ==");
    println!("workspace: {}", root.display());
    println!("corpus:    {}", canonical_dir.display());

    // ── 1. Baseline: CanonicalDataset::load() ──────────────────────────
    let t = Instant::now();
    let ds = match CanonicalDataset::load(&canonical_dir) {
        Ok(d) => d,
        Err(e) => {
            eprintln!("ERROR cargando CanonicalDataset: {e}");
            std::process::exit(1);
        }
    };
    let load_ms = t.elapsed().as_millis();
    println!("\n[1] CanonicalDataset::load(): {}ms — {} ejemplos", load_ms, ds.len());

    // ── 2. Índice FTS5 ────────────────────────────────────────────────
    let index = match CanonicalFtsIndex::open_default() {
        Ok(i) => i,
        Err(e) => {
            eprintln!("ERROR abriendo índice FTS: {e}");
            std::process::exit(1);
        }
    };
    if fresh {
        let t = Instant::now();
        if let Err(e) = index.rebuild_full(&canonical_dir) {
            eprintln!("ERROR rebuild_full: {e}");
            std::process::exit(1);
        }
        println!("[2] rebuild_full (--fresh): {}ms", t.elapsed().as_millis());
    }
    if !skip_rebuild {
        let t = Instant::now();
        match index.rebuild(&canonical_dir) {
            Ok(s) => {
                let (ex, fts) = index.stats();
                println!(
                    "[2] rebuild(): {}ms | files seen={} skipped={} reindexed={} appended={} | rows parsed={} inserted={} skipped_schema={} | DB: {} examples / {} fts",
                    t.elapsed().as_millis(),
                    s.files_seen, s.files_skipped, s.files_reindexed,
                    s.files_appended, s.lines_parsed, s.lines_inserted,
                    s.lines_skipped_schema, ex, fts
                );
            }
            Err(e) => {
                eprintln!("ERROR rebuild: {e}");
                std::process::exit(1);
            }
        }
    } else {
        let (ex, fts) = index.stats();
        println!("[2] --skip-rebuild: DB existente | {} examples / {} fts", ex, fts);
    }

    // Tamaño del archivo DB en disco (misma resolución que open_default).
    let db_path = std::env::var("BYEBUT_CANONICAL_FTS_DB")
        .ok()
        .filter(|p| !p.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| root.join(".agents/data/canonical_fts.sqlite"));
    for suffix in ["", "-wal", "-shm"] {
        let p = if suffix.is_empty() {
            db_path.clone()
        } else {
            PathBuf::from(format!("{}{}", db_path.display(), suffix))
        };
        if let Ok(m) = std::fs::metadata(&p) {
            println!("    DB{}: {:.1} MB", suffix, m.len() as f64 / 1e6);
        }
    }

    // ── 3+4. Benchmark de queries sobre el golden set ─────────────────
    let Ok(raw) = std::fs::read_to_string(&golden_path) else {
        eprintln!("ERROR leyendo golden set: {}", golden_path.display());
        std::process::exit(1);
    };

    let mut kw_lat = Vec::new();
    let mut fts_lat = Vec::new();
    let mut kw_first = true;
    let (mut total, mut kw_hits, mut fts_hits, mut abstain) = (0usize, 0usize, 0usize, 0usize);

    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let Ok(rec) = serde_json::from_str::<serde_json::Value>(line) else {
            continue;
        };
        let query = rec["query"].as_str().unwrap_or("");
        if query.is_empty() {
            continue;
        }
        let expect: Vec<String> = rec["expect_any"]
            .as_array()
            .map(|a| {
                a.iter()
                    .filter_map(|v| v.as_str().map(str::to_lowercase))
                    .collect()
            })
            .unwrap_or_default();
        if expect.is_empty() {
            abstain += 1;
            continue; // queries de abstención: solo cuentan para latencia
        }
        total += 1;

        // Keyword path — el primer retrieve incluye ensure_doc_terms
        // (tokenize de todo el corpus); lo marcamos aparte.
        let t = Instant::now();
        let kw = ds.retrieve(query, 5);
        let kw_ms = t.elapsed().as_millis();
        if kw_first {
            println!("    (primer retrieve keyword incluye build de doc_terms: {}ms)", kw_ms);
            kw_first = false;
        }
        kw_lat.push(kw_ms);
        let kw_hit = kw.iter().any(|ex| {
            let hay = format!("{} {}", ex.domain, ex.query).to_lowercase();
            expect.iter().any(|e| hay.contains(e.as_str()))
        });
        if kw_hit {
            kw_hits += 1;
        }

        // FTS path
        let t = Instant::now();
        let fts = index.retrieve(query, 5).unwrap_or_default();
        let fts_ms = t.elapsed().as_millis();
        fts_lat.push(fts_ms);
        let fts_hit = fts.iter().any(|h| {
            let hay = format!("{} {}", h.domain, h.query).to_lowercase();
            expect.iter().any(|e| hay.contains(e.as_str()))
        });
        if fts_hit {
            fts_hits += 1;
        }

        if !kw_hit || !fts_hit {
            println!(
                "    {} {:?}\n      kw_hit={} fts_hit={} | kw_top={:?} fts_top={:?}",
                if kw_hit { "HIT " } else { "MISS" },
                query,
                kw_hit,
                fts_hit,
                kw.first().map(|e| &e.domain),
                fts.first().map(|h| &h.domain),
            );
        }
    }

    kw_lat.sort();
    fts_lat.sort();
    let kw_rate = if total > 0 { kw_hits as f64 / total as f64 } else { 0.0 };
    let fts_rate = if total > 0 { fts_hits as f64 / total as f64 } else { 0.0 };

    println!("\n== RESULTADOS ==");
    println!("queries evaluadas: {} (abstención: {})", total, abstain);
    println!("hit-rate keyword:  {}/{} = {:.2}", kw_hits, total, kw_rate);
    println!("hit-rate FTS5:     {}/{} = {:.2}", fts_hits, total, fts_rate);
    println!(
        "latencia keyword:  avg={:.1}ms p50={}ms p95={}ms max={}ms",
        kw_lat.iter().sum::<u128>() as f64 / kw_lat.len().max(1) as f64,
        percentile(&kw_lat, 0.50),
        percentile(&kw_lat, 0.95),
        kw_lat.last().copied().unwrap_or(0),
    );
    println!(
        "latencia FTS5:     avg={:.2}ms p50={}ms p95={}ms max={}ms",
        fts_lat.iter().sum::<u128>() as f64 / fts_lat.len().max(1) as f64,
        percentile(&fts_lat, 0.50),
        percentile(&fts_lat, 0.95),
        fts_lat.last().copied().unwrap_or(0),
    );
    println!(
        "speedup retrieve: {:.0}x (avg)",
        (kw_lat.iter().sum::<u128>() as f64 / kw_lat.len().max(1) as f64)
            / (fts_lat.iter().sum::<u128>() as f64 / fts_lat.len().max(1) as f64).max(0.001)
    );
}
