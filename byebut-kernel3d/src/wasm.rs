//! WASM bindings for byebut-kernel3d — exposes the proprietary geometry kernel
//! to JavaScript/TypeScript in the browser (zero GPU, zero GPL, 100% CPU).
//!
//! Usage in JS:
//! ```js
//! import init, { evaluate_and_export_wasm } from './byebut-kernel3d.js';
//! await init();
//! const result = evaluate_and_export_wasm(JSON.stringify(req));
//! ```

use crate::geometry::PrimitiveSpec;
use crate::{evaluate_and_export, evaluate_quote_only, KernelRequest, QuoteRequest};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct WasmKernelResult {
    evaluation: String, // JSON-serialized KernelEvaluation
    bytes: Vec<u8>,
}

#[wasm_bindgen]
impl WasmKernelResult {
    #[wasm_bindgen(getter)]
    pub fn evaluation(&self) -> String {
        self.evaluation.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn bytes(&self) -> Vec<u8> {
        self.bytes.clone()
    }
}

/// Evaluates a parametric request and returns geometry + metrics + export bytes.
/// Input: JSON string of KernelRequest.
/// Output: WasmKernelResult with evaluation (JSON) and bytes (Vec<u8>).
#[wasm_bindgen]
pub fn evaluate_and_export_wasm(req_json: String) -> Result<WasmKernelResult, JsValue> {
    let req: KernelRequest = serde_json::from_str(&req_json)
        .map_err(|e| JsValue::from_str(&format!("invalid request JSON: {e}")))?;

    let artifact = evaluate_and_export(&req).map_err(|e| JsValue::from_str(&e))?;

    let evaluation_json = serde_json::to_string(&artifact.evaluation)
        .map_err(|e| JsValue::from_str(&format!("failed to serialize evaluation: {e}")))?;

    Ok(WasmKernelResult {
        evaluation: evaluation_json,
        bytes: artifact.bytes,
    })
}

/// Evaluates only metrics + DFM + quote (no export bytes).
/// Input: JSON string with { name, primitive, quote }.
/// Output: JSON string of KernelEvaluation.
#[wasm_bindgen]
pub fn evaluate_quote_only_wasm(req_json: String) -> Result<String, JsValue> {
    let raw: serde_json::Value = serde_json::from_str(&req_json)
        .map_err(|e| JsValue::from_str(&format!("invalid request JSON: {e}")))?;

    let name = raw["name"]
        .as_str()
        .ok_or_else(|| JsValue::from_str("missing 'name' field"))?;

    let primitive: PrimitiveSpec = serde_json::from_value(raw["primitive"].clone())
        .map_err(|e| JsValue::from_str(&format!("invalid 'primitive': {e}")))?;

    let quote: QuoteRequest = serde_json::from_value(raw["quote"].clone())
        .map_err(|e| JsValue::from_str(&format!("invalid 'quote': {e}")))?;

    let evaluation = evaluate_quote_only(name, &primitive, &quote)
        .map_err(|e| JsValue::from_str(&e))?;

    serde_json::to_string(&evaluation)
        .map_err(|e| JsValue::from_str(&format!("failed to serialize evaluation: {e}")))
}

/// WASM initialization hook (called automatically by generated .js glue).
#[wasm_bindgen(start)]
pub fn start() {
    web_sys::console::log_1(&"byebut-kernel3d WASM initialized (LicenseRef-ByeBut-Commercial)".into());
}
