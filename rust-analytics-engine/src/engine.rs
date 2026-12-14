//! Núcleo del motor analítico en memoria.
//!
//! Patrón: dataset columnar (Apache Arrow) servido por DataFusion en RAM.
//! Equivalente open-source del patrón "in-memory column store" de SAP HANA,
//! aplicado a la telemetría caliente del swarm (predictions, agent_perf,
//! oracle outcomes) en vez de a un ERP.

use std::io::{BufRead, BufReader};
use std::path::Path;
use std::sync::Arc;

use arrow::array::{
    ArrayRef, BooleanArray, Float64Array, Int64Array, RecordBatch, StringArray,
};
use arrow::datatypes::{DataType, Field, Schema};
use datafusion::datasource::MemTable;
use datafusion::error::Result as DFResult;
use datafusion::prelude::SessionContext;
use serde_json::Value;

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

/// Record de ejecución de predicción — shape real de
/// `.agents/state/prediction_execution_records.jsonl`.
#[derive(Clone, Debug)]
pub struct ExecRecord {
    pub prediction_id: String,
    pub domain: String,
    pub method_id: String,
    pub predicted_impact: f64,
    pub actual_impact: f64,
    pub predicted_cost: f64,
    pub actual_cost: f64,
    pub predicted_time_hours: f64,
    pub actual_time_hours: f64,
    pub confidence_pct: f64,
    pub was_successful: bool,
    /// epoch seconds (parsed from executed_at RFC3339)
    pub ts: i64,
}

pub const TABLE_NAME: &str = "preds";
pub const EXEC_TABLE_NAME: &str = "prediction_exec";
const CHUNK: usize = 65_536;

// ---------------------------------------------------------------------------
// Synthetic PredictionRow (spike bench)
// ---------------------------------------------------------------------------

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

pub fn record_batches(rows: &[PredictionRow]) -> Vec<RecordBatch> {
    rows.chunks(CHUNK)
        .map(|chunk| {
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
            RecordBatch::try_new(Arc::new(schema()), vec![domain, method, impact, conf, cost, ts])
                .expect("record batch shape mismatch")
        })
        .collect()
}

/// Registra el dataset sintético como tabla `preds` en un SessionContext nuevo.
pub async fn session_with_table(rows: &[PredictionRow]) -> DFResult<SessionContext> {
    let batches = record_batches(rows);
    let table = MemTable::try_new(Arc::new(schema()), vec![batches])?;
    let ctx = SessionContext::new();
    ctx.register_table(TABLE_NAME, Arc::new(table))?;
    Ok(ctx)
}

// ---------------------------------------------------------------------------
// ExecRecord — prediction_execution_records.jsonl real
// ---------------------------------------------------------------------------

pub fn exec_schema() -> Schema {
    Schema::new(vec![
        Field::new("prediction_id", DataType::Utf8, false),
        Field::new("domain", DataType::Utf8, false),
        Field::new("method_id", DataType::Utf8, false),
        Field::new("predicted_impact", DataType::Float64, false),
        Field::new("actual_impact", DataType::Float64, false),
        Field::new("predicted_cost", DataType::Float64, false),
        Field::new("actual_cost", DataType::Float64, false),
        Field::new("predicted_time_hours", DataType::Float64, false),
        Field::new("actual_time_hours", DataType::Float64, false),
        Field::new("confidence_pct", DataType::Float64, false),
        Field::new("was_successful", DataType::Boolean, false),
        Field::new("ts", DataType::Int64, false),
    ])
}

fn f64_field(v: &Value, key: &str) -> f64 {
    v.get(key).and_then(|x| x.as_f64()).unwrap_or(0.0)
}

fn str_field(v: &Value, key: &str) -> String {
    v.get(key)
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string()
}

fn ts_field(v: &Value) -> i64 {
    let s = match v.get("executed_at").and_then(|x| x.as_str()) {
        Some(s) => s,
        None => return 0,
    };
    chrono::DateTime::parse_from_rfc3339(s)
        .map(|d| d.timestamp())
        .unwrap_or(0)
}

/// Parsea una línea JSONL → ExecRecord. None si no es objeto o falla.
pub fn parse_exec_line(line: &str) -> Option<ExecRecord> {
    let v: Value = serde_json::from_str(line).ok()?;
    if !v.is_object() {
        return None;
    }
    Some(ExecRecord {
        prediction_id: str_field(&v, "prediction_id"),
        domain: str_field(&v, "domain"),
        method_id: str_field(&v, "method_id"),
        predicted_impact: f64_field(&v, "predicted_impact"),
        actual_impact: f64_field(&v, "actual_impact"),
        predicted_cost: f64_field(&v, "predicted_cost"),
        actual_cost: f64_field(&v, "actual_cost"),
        predicted_time_hours: f64_field(&v, "predicted_time_hours"),
        actual_time_hours: f64_field(&v, "actual_time_hours"),
        confidence_pct: f64_field(&v, "confidence_pct"),
        was_successful: v.get("was_successful").and_then(|x| x.as_bool()).unwrap_or(false),
        ts: ts_field(&v),
    })
}

/// Lee un JSONL completo (streaming) → Vec<ExecRecord>.
/// Devuelve (records, líneas malformadas).
pub fn load_exec_jsonl(path: &Path) -> std::io::Result<(Vec<ExecRecord>, u64)> {
    let file = std::fs::File::open(path)?;
    let reader = BufReader::with_capacity(1 << 20, file);
    let mut out = Vec::new();
    let mut bad = 0u64;
    for line in reader.lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        match parse_exec_line(&line) {
            Some(r) => out.push(r),
            None => bad += 1,
        }
    }
    Ok((out, bad))
}

pub fn exec_record_batches(records: &[ExecRecord]) -> Vec<RecordBatch> {
    let schema = Arc::new(exec_schema());
    records
        .chunks(CHUNK)
        .map(|chunk| {
            let cols: Vec<ArrayRef> = vec![
                Arc::new(StringArray::from_iter_values(
                    chunk.iter().map(|r| r.prediction_id.as_str()),
                )),
                Arc::new(StringArray::from_iter_values(
                    chunk.iter().map(|r| r.domain.as_str()),
                )),
                Arc::new(StringArray::from_iter_values(
                    chunk.iter().map(|r| r.method_id.as_str()),
                )),
                Arc::new(Float64Array::from(
                    chunk.iter().map(|r| r.predicted_impact).collect::<Vec<_>>(),
                )),
                Arc::new(Float64Array::from(
                    chunk.iter().map(|r| r.actual_impact).collect::<Vec<_>>(),
                )),
                Arc::new(Float64Array::from(
                    chunk.iter().map(|r| r.predicted_cost).collect::<Vec<_>>(),
                )),
                Arc::new(Float64Array::from(
                    chunk.iter().map(|r| r.actual_cost).collect::<Vec<_>>(),
                )),
                Arc::new(Float64Array::from(
                    chunk.iter().map(|r| r.predicted_time_hours).collect::<Vec<_>>(),
                )),
                Arc::new(Float64Array::from(
                    chunk.iter().map(|r| r.actual_time_hours).collect::<Vec<_>>(),
                )),
                Arc::new(Float64Array::from(
                    chunk.iter().map(|r| r.confidence_pct).collect::<Vec<_>>(),
                )),
                Arc::new(BooleanArray::from(
                    chunk.iter().map(|r| r.was_successful).collect::<Vec<_>>(),
                )),
                Arc::new(Int64Array::from(
                    chunk.iter().map(|r| r.ts).collect::<Vec<_>>(),
                )),
            ];
            RecordBatch::try_new(schema.clone(), cols).expect("exec batch shape mismatch")
        })
        .collect()
}

/// SessionContext con la tabla `prediction_exec` cargada.
pub async fn session_with_exec(records: &[ExecRecord]) -> DFResult<SessionContext> {
    let batches = exec_record_batches(records);
    let table = MemTable::try_new(Arc::new(exec_schema()), vec![batches])?;
    let ctx = SessionContext::new();
    ctx.register_table(EXEC_TABLE_NAME, Arc::new(table))?;
    Ok(ctx)
}

// ---------------------------------------------------------------------------
// RecordBatch → JSON (para el endpoint /query)
// ---------------------------------------------------------------------------

use arrow::array::{Array, BooleanArray as BoolArr, Float64Array as F64Arr, Int64Array as I64Arr, StringArray as StrArr};

fn array_to_json(array: &dyn Array, row: usize) -> serde_json::Value {
    if array.is_null(row) {
        return serde_json::Value::Null;
    }
    if let Some(a) = array.as_any().downcast_ref::<StrArr>() {
        return serde_json::Value::String(a.value(row).to_string());
    }
    if let Some(a) = array.as_any().downcast_ref::<F64Arr>() {
        return serde_json::json!(a.value(row));
    }
    if let Some(a) = array.as_any().downcast_ref::<I64Arr>() {
        return serde_json::json!(a.value(row));
    }
    if let Some(a) = array.as_any().downcast_ref::<BoolArr>() {
        return serde_json::Value::Bool(a.value(row));
    }
    serde_json::Value::String(
        arrow::util::display::array_value_to_string(array, row).unwrap_or_default(),
    )
}

/// Convierte los batches resultado de una query a JSON:
/// {"columns":[...], "rows":[{col:val,...}], "row_count":N}
pub fn batches_to_json(batches: &[RecordBatch]) -> serde_json::Value {
    let mut columns: Vec<String> = Vec::new();
    let mut rows: Vec<serde_json::Value> = Vec::new();
    for b in batches {
        if columns.is_empty() {
            columns = b
                .schema()
                .fields()
                .iter()
                .map(|f| f.name().clone())
                .collect();
        }
        for i in 0..b.num_rows() {
            let mut obj = serde_json::Map::with_capacity(columns.len());
            for (j, name) in columns.iter().enumerate() {
                obj.insert(name.clone(), array_to_json(b.column(j).as_ref(), i));
            }
            rows.push(serde_json::Value::Object(obj));
        }
    }
    serde_json::json!({
        "columns": columns,
        "rows": rows,
        "row_count": rows.len(),
    })
}
