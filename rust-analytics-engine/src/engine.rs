//! Núcleo del motor analítico en memoria.
//!
//! Patrón: dataset columnar (Apache Arrow) servido por DataFusion en RAM.
//! Equivalente open-source del patrón "in-memory column store" de SAP HANA,
//! aplicado a la telemetría caliente del swarm (predictions, agent_perf,
//! oracle outcomes) en vez de a un ERP.

use std::sync::Arc;

use arrow::array::{ArrayRef, Float64Array, Int64Array, RecordBatch, StringArray};
use arrow::datatypes::{DataType, Field, Schema};
use datafusion::datasource::MemTable;
use datafusion::error::Result as DFResult;
use datafusion::prelude::SessionContext;

/// Fila lógica de telemetría predictiva (shape de `prediction_records`).
#[derive(Clone, Debug)]
pub struct PredictionRow {
    pub domain: String,
    pub method_id: String,
    pub predicted_impact: f64,
    pub confidence_pct: f64,
    pub cost: f64,
    /// epoch seconds
    pub ts: i64,
}

pub const TABLE_NAME: &str = "preds";
const CHUNK: usize = 65_536;

pub fn schema() -> Schema {
    Schema::new(vec![
        Field::new("domain", DataType::Utf8, false),
        Field::new("method_id", DataType::Utf8, false),
        Field::new("predicted_impact", DataType::Float64, false),
        Field::new("confidence_pct", DataType::Float64, false),
        Field::new("cost", DataType::Float64, false),
        Field::new("ts", DataType::Int64, false),
    ])
}

/// Convierte filas lógicas a `RecordBatch`es columnares (chunks de 64K).
pub fn record_batches(rows: &[PredictionRow]) -> Vec<RecordBatch> {
    rows.chunks(CHUNK)
        .map(|chunk| {
            let n = chunk.len();
            let domain: ArrayRef = Arc::new(StringArray::from_iter_values(
                chunk.iter().map(|r| r.domain.as_str()),
            ));
            let method: ArrayRef = Arc::new(StringArray::from_iter_values(
                chunk.iter().map(|r| r.method_id.as_str()),
            ));
            let impact: ArrayRef = Arc::new(Float64Array::from(
                chunk.iter().map(|r| r.predicted_impact).collect::<Vec<_>>(),
            ));
            let conf: ArrayRef = Arc::new(Float64Array::from(
                chunk.iter().map(|r| r.confidence_pct).collect::<Vec<_>>(),
            ));
            let cost: ArrayRef = Arc::new(Float64Array::from(
                chunk.iter().map(|r| r.cost).collect::<Vec<_>>(),
            ));
            let ts: ArrayRef = Arc::new(Int64Array::from(
                chunk.iter().map(|r| r.ts).collect::<Vec<_>>(),
            ));
            let _ = n;
            RecordBatch::try_new(Arc::new(schema()), vec![domain, method, impact, conf, cost, ts])
                .expect("record batch shape mismatch")
        })
        .collect()
}

/// Registra el dataset como tabla `preds` en un SessionContext nuevo.
pub async fn session_with_table(rows: &[PredictionRow]) -> DFResult<SessionContext> {
    let batches = record_batches(rows);
    let table = MemTable::try_new(Arc::new(schema()), vec![batches])?;
    let ctx = SessionContext::new();
    ctx.register_table(TABLE_NAME, Arc::new(table))?;
    Ok(ctx)
}
