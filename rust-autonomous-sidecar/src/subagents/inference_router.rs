//! Inference Triad — router de tipos de inferencia (Fase 4).
//!
//! Spec: docs/INFERENCE_TRIAD_SPEC.md
//!
//! Tipos: deductive (reglas/hechos verificables) → maquinaria directa;
//! inductive (estadística/tendencia) → prediction-backed; abductive
//! (explicación causal) → dúo proposer↔verifier.
//!
//! Opt-in — CERO regresión sobre tasks existentes:
//!  - `task_type` con prefijo `infer_` fuerza el tipo
//!    (`infer_deductive` | `infer_inductive` | `infer_abductive`)
//!  - `parameters.infer_classify == true` auto-clasifica desde
//!    `parameters.goal` / `task` / `description` / `instruction`
//!
//! Abductive inyecta `parameters.duo` (par `plan-verify` por default,
//! overridable con `parameters.inference_pair`) — el intercept de
//! `execute()` lo toma y corre el debate. Nunca pisa un `duo` ya puesto.
//!
//! Métricas: contadores atómicos expuestos vía `metrics_snapshot()` y
//! `prometheus_metrics()` para /metrics.

use std::sync::atomic::{AtomicU64, Ordering};

use super::Task;

/// Tipo de inferencia (spec §Fase 1 — mismos valores que beliefs).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InferenceType {
    Deductive,
    Inductive,
    Abductive,
}

impl InferenceType {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Deductive => "deductive",
            Self::Inductive => "inductive",
            Self::Abductive => "abductive",
        }
    }
}

/// Maquinaria destino según el tipo (spec §Fase 4).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Machinery {
    /// Routing normal por keywords — el agente determinista de siempre.
    DirectAgent,
    /// Mismo routing + tag `prediction_consult` (el path async ya
    /// consulta PredictionBridge/PredictionClient).
    PredictionBacked,
    /// Debate proposer↔verifier vía `parameters.duo`.
    DuoPair,
}

impl Machinery {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::DirectAgent => "direct_agent",
            Self::PredictionBacked => "prediction_backed",
            Self::DuoPair => "duo_pair",
        }
    }
}

#[derive(Debug, Clone)]
pub struct InferenceRoute {
    pub inference_type: InferenceType,
    pub machinery: Machinery,
    pub confidence: f64,
    /// "forced" (infer_*), "rules" (infer_classify) — para métricas.
    pub source: &'static str,
}

// ─── Métricas (atomics — /metrics las expone) ────────────────────────

static DECISIONS: [AtomicU64; 3] = [
    AtomicU64::new(0), // deductive
    AtomicU64::new(0), // inductive
    AtomicU64::new(0), // abductive
];
static DUO_INJECTIONS: AtomicU64 = AtomicU64::new(0);
static ROUTED_TASKS: AtomicU64 = AtomicU64::new(0);

fn record_decision(inference_type: InferenceType, duo_injected: bool) {
    let idx = match inference_type {
        InferenceType::Deductive => 0,
        InferenceType::Inductive => 1,
        InferenceType::Abductive => 2,
    };
    DECISIONS[idx].fetch_add(1, Ordering::Relaxed);
    ROUTED_TASKS.fetch_add(1, Ordering::Relaxed);
    if duo_injected {
        DUO_INJECTIONS.fetch_add(1, Ordering::Relaxed);
    }
}

/// Snapshot JSON para endpoints de estado.
pub fn metrics_snapshot() -> serde_json::Value {
    serde_json::json!({
        "inference_router": {
            "decisions": {
                "deductive": DECISIONS[0].load(Ordering::Relaxed),
                "inductive": DECISIONS[1].load(Ordering::Relaxed),
                "abductive": DECISIONS[2].load(Ordering::Relaxed),
            },
            "routed_tasks": ROUTED_TASKS.load(Ordering::Relaxed),
            "duo_injections": DUO_INJECTIONS.load(Ordering::Relaxed),
        }
    })
}

/// Filas para el render Prometheus de /metrics.
pub fn prometheus_metrics() -> Vec<(&'static str, &'static str, f64)> {
    vec![
        (
            "byebut_inference_router_decisions_total",
            "Decisiones del inference router por tipo (deductive/inductive/abductive)",
            (DECISIONS[0].load(Ordering::Relaxed)
                + DECISIONS[1].load(Ordering::Relaxed)
                + DECISIONS[2].load(Ordering::Relaxed)) as f64,
        ),
        (
            "byebut_inference_router_duo_injections_total",
            "Veces que el router inyectó parameters.duo para abductive",
            DUO_INJECTIONS.load(Ordering::Relaxed) as f64,
        ),
    ]
}

// ─── Clasificador determinista ────────────────────────────────────────

fn count_matches(text: &str, needles: &[&str]) -> usize {
    let lower = text.to_lowercase();
    needles.iter().filter(|n| lower.contains(*n)).count()
}

const ABDUCTIVE_NEEDLES: &[&str] = &[
    "por que", "causa", "causó", "porque", "debido a", "root cause",
    "why did", "why does", "explain", "explica", "diagnos", "postmortem",
];
const DEDUCTIVE_NEEDLES: &[&str] = &[
    "cumple", "cumplimiento", "norma", "regulación", "certifica", "verifica",
    "compliance", "regulation", "legal", "shall", "must ", "obligatorio",
    "conform", "audit", "checklist", "policy",
];
const INDUCTIVE_NEEDLES: &[&str] = &[
    "probabilidad", "tasa", "trend", "forecast", "pronóstico", "correlación",
    "predict", "predicción", "estadístic", "average", "promedio", "tendencia",
    "growth", "increase", "forecast", "estimate", "estima",
];

/// Clasifica texto libre → (tipo, confidence). Default inductive (0.3).
pub fn classify(text: &str) -> (InferenceType, f64) {
    let t = text.trim();
    if t.is_empty() {
        return (InferenceType::Inductive, 0.2);
    }
    let ab = count_matches(t, ABDUCTIVE_NEEDLES);
    let de = count_matches(t, DEDUCTIVE_NEEDLES);
    let ind = count_matches(t, INDUCTIVE_NEEDLES);
    let (winner, score) = [(InferenceType::Abductive, ab), (InferenceType::Deductive, de), (InferenceType::Inductive, ind)]
        .into_iter()
        .max_by_key(|(_, n)| *n)
        .unwrap();
    if score == 0 {
        return (InferenceType::Inductive, 0.3);
    }
    // Confidence por evidencia: 1 needle=0.55, 2=0.7, 3+=0.85
    let confidence = match score {
        1 => 0.55,
        2 => 0.7,
        _ => 0.85,
    };
    (winner, confidence)
}

fn machinery_for(inference_type: InferenceType) -> Machinery {
    match inference_type {
        InferenceType::Deductive => Machinery::DirectAgent,
        InferenceType::Inductive => Machinery::PredictionBacked,
        InferenceType::Abductive => Machinery::DuoPair,
    }
}

/// Par duo por defecto para abductive: plan-verify (PlanningAgent
/// propone, RepoInspector+Chronos verifican contra código/build real).
/// `parameters.inference_pair` lo overridea.
const DEFAULT_ABDUCTIVE_PAIR: &str = "plan-verify";

// ─── Router ───────────────────────────────────────────────────────────

/// Decide si el task lleva routing de inferencia. `None` = intacto.
pub fn route(task: &Task) -> Option<InferenceRoute> {
    let normalized = task.task_type.to_ascii_lowercase();

    // infer_* namespaced — tipo forzado por el task_type.
    for (suffix, inference_type) in [
        ("infer_deductive", InferenceType::Deductive),
        ("infer_inductive", InferenceType::Inductive),
        ("infer_abductive", InferenceType::Abductive),
    ] {
        if normalized == suffix || normalized.starts_with(&format!("{suffix}_")) {
            return Some(InferenceRoute {
                inference_type,
                machinery: machinery_for(inference_type),
                confidence: 1.0,
                source: "forced",
            });
        }
    }

    // Auto-clasificación opt-in.
    let wants_classify = task
        .parameters
        .get("infer_classify")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    if !wants_classify {
        return None;
    }

    let text = ["goal", "task", "description", "instruction"]
        .iter()
        .filter_map(|k| task.parameters.get(*k))
        .filter_map(|v| v.as_str())
        .collect::<Vec<_>>()
        .join("\n");
    let (inference_type, confidence) = classify(&text);
    Some(InferenceRoute {
        inference_type,
        machinery: machinery_for(inference_type),
        confidence,
        source: "rules",
    })
}

/// Aplica el routing: devuelve `Some(Task)` mutado si había decisión,
/// `None` si el task sigue el flujo normal. Registra métricas.
///
/// Efectos sobre el task clonado:
///  - `parameters.inference_type` = "deductive"|"inductive"|"abductive"
///  - `parameters.inference_router` = {machinery, confidence, source}
///  - Abductive + DuoPair: `parameters.duo` = {pair, inference:"abductive"}
///    (solo si no había duo — un duo explícito siempre gana)
///  - Inductive + PredictionBacked: `parameters.prediction_consult` = true
pub fn apply(task: &Task) -> Option<Task> {
    let route = route(task)?;
    let mut routed = task.clone();
    let duo_injected = route.machinery == Machinery::DuoPair
        && !routed.parameters.contains_key("duo");

    routed.parameters.insert(
        "inference_type".to_string(),
        serde_json::Value::String(route.inference_type.as_str().to_string()),
    );
    routed.parameters.insert(
        "inference_router".to_string(),
        serde_json::json!({
            "machinery": route.machinery.as_str(),
            "confidence": route.confidence,
            "source": route.source,
        }),
    );

    match route.machinery {
        Machinery::DuoPair if duo_injected => {
            let pair = routed
                .parameters
                .get("inference_pair")
                .and_then(|v| v.as_str())
                .unwrap_or(DEFAULT_ABDUCTIVE_PAIR);
            routed.parameters.insert(
                "duo".to_string(),
                serde_json::json!({ "pair": pair, "inference": "abductive" }),
            );
        }
        Machinery::PredictionBacked => {
            routed
                .parameters
                .insert("prediction_consult".to_string(), serde_json::Value::Bool(true));
        }
        _ => {}
    }

    record_decision(route.inference_type, duo_injected);
    Some(routed)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn task(task_type: &str, params: &[(&str, serde_json::Value)]) -> Task {
        Task {
            task_id: "t1".to_string(),
            task_type: task_type.to_string(),
            parameters: params
                .iter()
                .map(|(k, v)| (k.to_string(), v.clone()))
                .collect(),
            context: None,
            required_capability: None,
            agent_name: None,
        }
    }

    #[test]
    fn classify_abductive_causal() {
        let (t, _) = classify("¿Por qué cayó el deploy? root cause del incidente");
        assert_eq!(t, InferenceType::Abductive);
    }

    #[test]
    fn classify_deductive_norm() {
        let (t, _) = classify("Verificar cumplimiento de la norma ISO 27001, audit checklist");
        assert_eq!(t, InferenceType::Deductive);
    }

    #[test]
    fn classify_inductive_stats() {
        let (t, _) = classify("Forecast del trend de crecimiento, correlación estadística");
        assert_eq!(t, InferenceType::Inductive);
    }

    #[test]
    fn classify_default_inductive() {
        let (t, c) = classify("hola mundo");
        assert_eq!(t, InferenceType::Inductive);
        assert!(c < 0.5);
    }

    #[test]
    fn route_forced_infer_types() {
        let r = route(&task("infer_abductive", &[])).unwrap();
        assert_eq!(r.inference_type, InferenceType::Abductive);
        assert_eq!(r.machinery, Machinery::DuoPair);
        assert_eq!(r.source, "forced");
    }

    #[test]
    fn route_opt_in_only() {
        // Sin infer_* ni infer_classify → None (no regresión).
        assert!(route(&task("code_analysis", &[])).is_none());
        // infer_classify sin texto → classify de string vacío → inductive.
        let r = route(&task("analysis", &[("infer_classify", serde_json::json!(true))])).unwrap();
        assert_eq!(r.inference_type, InferenceType::Inductive);
    }

    #[test]
    fn apply_injects_duo_for_abductive() {
        let applied = apply(&task("infer_abductive", &[])).unwrap();
        let duo = applied.parameters.get("duo").unwrap();
        assert_eq!(duo["pair"], "plan-verify");
        assert_eq!(applied.parameters["inference_type"], "abductive");
    }

    #[test]
    fn apply_respects_existing_duo() {
        let t = task(
            "infer_abductive",
            &[("duo", serde_json::json!({"pair": "security-duo"}))],
        );
        let applied = apply(&t).unwrap();
        assert_eq!(applied.parameters["duo"]["pair"], "security-duo");
    }

    #[test]
    fn apply_inductive_tags_prediction_consult() {
        let applied = apply(&task("infer_inductive", &[])).unwrap();
        assert_eq!(
            applied.parameters.get("prediction_consult"),
            Some(&serde_json::Value::Bool(true))
        );
        assert!(applied.parameters.get("duo").is_none());
    }
}
