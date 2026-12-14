//! Spike Fase 0 — benchmark DataFusion/Arrow in-memory vs baseline naive.
//!
//! Dataset sintético con la shape de `prediction_records` (~300K filas,
//! volumen real del sistema). Mide latencia de queries analíticas.
//!
//! Uso: cargo run --release --bin bench [--rows N]

use std::collections::HashMap;
use std::env;
use std::time::Instant;

use rust_analytics_engine::engine::{self, PredictionRow, TABLE_NAME};

const DOMAINS: &[&str] = &[
    "Finance", "Environment", "EnergySystems", "Health", "Agro", "Technology",
    "Monetization", "Strategy", "SoftwareEngineering", "Economics", "Sustainability",
    "Education", "WorkCareer", "Transportation", "Legal", "Safety", "Sports",
    "Entertainment", "PoliticsCivics", "MaterialsEngineering", "CurrentTechnology",
    "Business", "Retail", "Hospitality", "Logistics",
];
const METHODS: &[&str] = &[
    "global_stats", "recent_ema", "math_bayes", "math_trend", "domain_stats",
    "ml_v1", "energy_backend", "ensemble",
];

struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }
    fn f64(&mut self) -> f64 {
        (self.next() % 1_000_000) as f64 / 1_000_000.0
    }
    fn below(&mut self, n: usize) -> usize {
        (self.next() % n as u64) as usize
    }
}

fn gen_rows(n: usize) -> Vec<PredictionRow> {
    let mut rng = Rng(0x9E3779B97F4A7C15);
    let now = 1_767_000_000i64; // ~2026-01
    let span = 90 * 86_400i64;
    (0..n)
        .map(|_| PredictionRow {
            domain: DOMAINS[rng.below(DOMAINS.len())].to_string(),
            method_id: METHODS[rng.below(METHODS.len())].to_string(),
            predicted_impact: rng.f64() * 100.0,
            confidence_pct: rng.f64() * 100.0,
            cost: rng.f64() * 50.0,
            ts: now - rng.below(span as usize) as i64,
        })
        .collect()
}

fn naive_q1(rows: &[PredictionRow]) -> HashMap<String, (u64, f64)> {
    let mut m: HashMap<String, (u64, f64)> = HashMap::new();
    for r in rows {
        let e = m.entry(r.domain.clone()).or_default();
        e.0 += 1;
        e.1 += r.confidence_pct;
    }
    m
}

fn naive_q3(rows: &[PredictionRow]) -> HashMap<(String, String), u64> {
    let mut m: HashMap<(String, String), u64> = HashMap::new();
    for r in rows {
        *m.entry((r.domain.clone(), r.method_id.clone())).or_default() += 1;
    }
    m
}

async fn timed(ctx: &datafusion::prelude::SessionContext, sql: &str, runs: usize) -> (f64, usize) {
    // warmup
    let _ = ctx.sql(sql).await.unwrap().collect().await.unwrap();
    let mut best = f64::INFINITY;
    let mut rows_out = 0usize;
    for _ in 0..runs {
        let t = Instant::now();
        let batches = ctx.sql(sql).await.unwrap().collect().await.unwrap();
        let ms = t.elapsed().as_secs_f64() * 1000.0;
        best = best.min(ms);
        rows_out = batches.iter().map(|b| b.num_rows()).sum();
    }
    (best, rows_out)
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = env::args().collect();
    let n = args
        .iter()
        .position(|a| a == "--rows")
        .and_then(|i| args.get(i + 1))
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(300_000);

    println!("== rust-analytics-engine spike ==");
    println!("rows: {n}");

    let t = Instant::now();
    let rows = gen_rows(n);
    println!("gen:        {:>8.1} ms", t.elapsed().as_secs_f64() * 1000.0);

    let approx_mb = (n * 56) as f64 / 1_048_576.0;
    println!("dataset ~{approx_mb:.0} MB (lógico)");

    // ---- Baseline naive (single-pass HashMap) ----
    let t = Instant::now();
    let q1 = naive_q1(&rows);
    println!("naive Q1:   {:>8.1} ms  ({} grupos)", t.elapsed().as_secs_f64() * 1000.0, q1.len());
    let t = Instant::now();
    let q3 = naive_q3(&rows);
    println!("naive Q3:   {:>8.1} ms  ({} grupos)", t.elapsed().as_secs_f64() * 1000.0, q3.len());

    // ---- DataFusion in-memory ----
    let t = Instant::now();
    let ctx = engine::session_with_table(&rows).await?;
    println!("memtable:   {:>8.1} ms  (arrow columnar en RAM)", t.elapsed().as_secs_f64() * 1000.0);

    let cutoff = 1_767_000_000i64 - 30 * 86_400;
    let queries = [
        (
            "Q1 group-by domain avg(conf)",
            format!("SELECT domain, COUNT(*) c, AVG(confidence_pct) avg_conf FROM {TABLE_NAME} GROUP BY domain"),
        ),
        (
            "Q2 sum(impact) últimos 30d por método",
            format!("SELECT method_id, SUM(predicted_impact) s, AVG(cost) avg_cost FROM {TABLE_NAME} WHERE ts >= {cutoff} GROUP BY method_id"),
        ),
        (
            "Q3 group-by domain+method",
            format!("SELECT domain, method_id, COUNT(*) c FROM {TABLE_NAME} GROUP BY domain, method_id"),
        ),
        (
            "Q4 filtro+group (conf>50, 30d)",
            format!("SELECT domain, COUNT(*) c FROM {TABLE_NAME} WHERE ts >= {cutoff} AND confidence_pct > 50 GROUP BY domain"),
        ),
    ];

    for (name, sql) in &queries {
        let (ms, out_rows) = timed(&ctx, sql, 5).await;
        println!("DF {name}: {:>8.1} ms  ({out_rows} rows out)", ms);
    }

    Ok(())
}
