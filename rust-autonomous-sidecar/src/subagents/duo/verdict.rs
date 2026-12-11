//! Judge determinista del DuoOrchestrator.
//!
//! Cada verifier produce un `Assessment` con una `Signal`:
//! - `Pass` — evidencia positiva chequeable (`passed:true`, `verdict:"approve"`,
//!   `approved:true`, `valid:true`, issues vacíos con señal de éxito).
//! - `Fail` — evidencia negativa (`passed:false`, `verdict:"changes requested"`,
//!   issues/violations/errors/findings no vacíos, `approved:false`).
//! - `Error` — el verifier no pudo ejecutarse (agente caído, sidecar
//!   unreachable, wall_budget). Infra, no evidencia sobre la propuesta.
//! - `Inconclusive` — éxito pero sin señal chequeable (resultado
//!   informativo sin pass/fail). No aprueba ni objeta por sí solo.
//!
//! `judge` combina las signals en un `Verdict`:
//! - `Reject` — TODOS los verifiers en Error (no hay con qué verificar).
//! - `Revise` — hay al menos un Fail, o ningún Pass (sin evidencia
//!   positiva no se aprueba nunca).
//! - `Approve` — ≥1 Pass, cero Fail. Los Inconclusive/Error conviven
//!   como `warnings` visibles en el trace — no bloquean pero quedan
//!   registrados (un verifier mudo no es evidencia, pero tampoco es
//!   evidencia en contra).

use serde_json::Value;

use crate::subagents::SubagentResult;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Signal {
    Pass,
    Fail,
    Error,
    Inconclusive,
}

#[derive(Debug, Clone)]
pub struct Assessment {
    pub agent: String,
    pub signal: Signal,
    /// Strings legibles de por qué falla (o nota de inconcluso/error).
    pub objections: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verdict {
    Approve,
    Revise,
    Reject,
}

#[derive(Debug, Clone)]
pub struct JudgeOutcome {
    pub verdict: Verdict,
    /// Objeciones para el proposer en la próxima ronda (o para el humano
    /// si se agotaron las rondas). Vacío en Approve/Reject.
    pub objections: Vec<String>,
    /// Warnings no bloqueantes (verifiers mudos/caídos) — van al trace.
    pub warnings: Vec<String>,
}

// Substrings de veredicto negativo/positivo en outputs LLM y estructurados.
const FAIL_WORDS: &[&str] = &[
    "reject", "fail", "changes", "revise", "comment", "concern", "issue",
    "block", "needs", "unsafe", "vulnerab", "error",
];
const PASS_WORDS: &[&str] = &["approve", "pass", "ok", "clean", "verified", "accept", "lgtm"];

/// Claves de array cuyo contenido no vacío es evidencia de fallo.
const FAIL_ARRAY_KEYS: &[&str] = &["issues", "violations", "errors", "findings", "problems"];

/// Máximo de objeciones por verifier y largo por string.
const MAX_OBJECTIONS_PER_VERIFIER: usize = 8;
const MAX_OBJECTION_CHARS: usize = 400;

fn truncate(s: &str) -> String {
    if s.chars().count() <= MAX_OBJECTION_CHARS {
        s.to_string()
    } else {
        let cut: String = s.chars().take(MAX_OBJECTION_CHARS).collect();
        format!("{cut}…[truncated]")
    }
}

/// Texto legible de un item de issues/violations/findings (string u objeto).
fn item_text(v: &Value) -> String {
    match v {
        Value::String(s) => truncate(s),
        Value::Object(m) => {
            let mut parts: Vec<String> = Vec::new();
            for key in ["severity", "file", "path", "line", "rule", "check"] {
                if let Some(s) = m.get(key).and_then(|x| x.as_str()) {
                    parts.push(s.to_string());
                }
            }
            for key in ["text", "description", "message", "title", "summary"] {
                if let Some(s) = m.get(key).and_then(|x| x.as_str()) {
                    parts.push(s.to_string());
                    break;
                }
            }
            if parts.is_empty() {
                truncate(&v.to_string())
            } else {
                truncate(&parts.join(" — "))
            }
        }
        other => truncate(&other.to_string()),
    }
}

/// ¿El string de veredicto contiene alguna de las palabras (case-insensitive)?
fn contains_any(haystack: &str, needles: &[&str]) -> bool {
    let h = haystack.to_lowercase();
    needles.iter().any(|n| h.contains(n))
}

/// Clasifica UN resultado de verifier.
pub fn assess(agent: &str, res: &SubagentResult) -> Assessment {
    if !res.success {
        let why = res
            .error
            .clone()
            .unwrap_or_else(|| "verifier execution failed".to_string());
        return Assessment {
            agent: agent.to_string(),
            signal: Signal::Error,
            objections: vec![truncate(&format!("{agent} no pudo verificar: {why}"))],
        };
    }

    let Value::Object(m) = &res.result else {
        return Assessment {
            agent: agent.to_string(),
            signal: Signal::Inconclusive,
            objections: vec![truncate(&format!(
                "{agent} devolvió resultado no estructurado"
            ))],
        };
    };

    let mut fail_signals: Vec<String> = Vec::new();
    let mut pass_signals = 0usize;

    // ── Señales booleanas estructuradas ──────────────────────────────
    for key in ["passed", "all_passed"] {
        match m.get(key) {
            Some(Value::Bool(false)) => fail_signals.push(format!("{key}=false")),
            Some(Value::Bool(true)) => pass_signals += 1,
            _ => {}
        }
    }
    match m.get("approved") {
        Some(Value::Bool(false)) => fail_signals.push("approved=false".to_string()),
        Some(Value::Bool(true)) => pass_signals += 1,
        _ => {}
    }
    match m.get("valid") {
        Some(Value::Bool(false)) => fail_signals.push("valid=false".to_string()),
        Some(Value::Bool(true)) => pass_signals += 1,
        _ => {}
    }

    // ── Veredicto textual (LLM o estructurado) ───────────────────────
    for key in ["verdict", "decision", "status"] {
        if let Some(v) = m.get(key) {
            let text = match v {
                Value::String(s) => s.clone(),
                Value::Object(_) => v.to_string(),
                _ => continue,
            };
            let t = text.to_lowercase();
            // "changes_requested" / "request_changes" también es fail.
            let normalized = t.replace(['_', ' ', '-'], "");
            if FAIL_WORDS.iter().any(|w| normalized.contains(w)) {
                fail_signals.push(format!("{key}: {}", truncate(&text)));
            } else if PASS_WORDS.iter().any(|w| normalized.contains(w)) {
                pass_signals += 1;
            }
        }
    }

    // ── Arrays de hallazgos ──────────────────────────────────────────
    for key in FAIL_ARRAY_KEYS {
        if let Some(Value::Array(items)) = m.get(*key) {
            if !items.is_empty() {
                fail_signals.push(format!("{key}: {} item(s)", items.len()));
                for item in items.iter().take(MAX_OBJECTIONS_PER_VERIFIER) {
                    fail_signals.push(item_text(item));
                }
            }
        }
    }

    // Output de error en runners de test (passed puede faltar en algunos).
    if let Some(out) = m.get("output").and_then(|v| v.as_str()) {
        let tail: String = out
            .lines()
            .rev()
            .take(3)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join("\n");
        if fail_signals.is_empty()
            && pass_signals == 0
            && contains_any(&tail.to_lowercase(), &["failed", "error["])
        {
            fail_signals.push(truncate(&format!("output tail: {tail}")));
        }
    }

    // ── Señales por agente sin veredicto genérico ────────────────────
    // ChronosAgent devuelve {report:{conflicts:{conflicts_detected,...}}}
    // — nunca emite passed/verdict, así que sin este mapeo era siempre
    // Inconclusive y el par plan-verify no podía converger (ningún
    // verifier producía Pass). Semántica del par: "factibilidad de build
    // (DAG/conflictos CHRONOS)" — conflictos de deps detectados = Fail
    // con severidades como objeciones; workspace sano = Pass.
    if agent == "ChronosAgent" && fail_signals.is_empty() {
        if let Some(report) = m.get("report") {
            let detected = report
                .pointer("/conflicts/conflicts_detected")
                .and_then(|v| v.as_u64())
                .unwrap_or(0);
            if detected > 0 {
                fail_signals.push(format!("chronos conflicts_detected={detected}"));
                if let Some(conflicts) = report
                    .pointer("/conflicts/conflicts")
                    .and_then(|v| v.as_array())
                {
                    for c in conflicts.iter().take(MAX_OBJECTIONS_PER_VERIFIER) {
                        fail_signals.push(item_text(c));
                    }
                }
            } else {
                pass_signals += 1;
            }
        }
    }

    // ── Señales por agente sin veredicto genérico (cont.) ────────────
    // DebtTrackerAgent devuelve {diana_report, scan_empty} — nunca emite
    // passed/verdict. En analysis-duo su rol es contrastar la evidencia
    // de deuda del proposer: `scan_empty:true` significa que el
    // target_path citado no existe o no tiene archivos escaneables —
    // evidencia en contra → Fail. Un scan con items NO es pass/fail
    // sobre la propuesta (mide el repo, no el análisis) → Inconclusive.
    if agent == "DebtTrackerAgent" && fail_signals.is_empty() {
        if m.get("scan_empty").and_then(|v| v.as_bool()) == Some(true) {
            fail_signals.push(
                "debt scan vacío: target_path sin items escaneables".to_string(),
            );
        }
    }

    // ── Señales por agente sin veredicto genérico (cont.) ────────────
    // WiringAuditAgent proxea GET /api/v1/wiring-audit y devuelve el
    // JSON crudo ({data:{...}}) sin passed/verdict → siempre
    // Inconclusive. En security-duo su rol es verificar que el sistema
    // auditado no tenga wiring roto: `frontend_calls_missing_backend>0`
    // o `env_vars_missing>0` = endpoints que el frontend llama y no
    // existen / env vars referenciadas y no definidas → Fail con los
    // conteos como objeción. Ambos en 0 con `data` presente = auditoría
    // corrió y no hay gaps críticos → Pass. Secciones que no son
    // "summary" no traen esos campos → sigue Inconclusive (honesto).
    // El endpoint devuelve los contadores bajo `summary` (audit completo)
    // o bajo `data` (cuando el caller pide ?section=summary).
    if agent == "WiringAuditAgent" && fail_signals.is_empty() {
        let summary = m
            .get("summary")
            .or_else(|| m.get("data"))
            .and_then(|v| v.as_object());
        if let Some(data) = summary {
            let missing_backend = data
                .get("frontend_calls_missing_backend")
                .and_then(|v| v.as_u64());
            let env_missing = data
                .get("env_vars_missing")
                .and_then(|v| v.as_u64());
            if let (Some(mb), Some(em)) = (missing_backend, env_missing) {
                if mb > 0 || em > 0 {
                    fail_signals.push(format!(
                        "wiring audit: frontend_calls_missing_backend={mb}, env_vars_missing={em}"
                    ));
                } else {
                    pass_signals += 1;
                }
            }
        }
    }

    let signal = if !fail_signals.is_empty() {
        Signal::Fail
    } else if pass_signals > 0 {
        Signal::Pass
    } else {
        Signal::Inconclusive
    };

    Assessment {
        agent: agent.to_string(),
        signal,
        objections: fail_signals,
    }
}

/// Combina las evaluaciones de todos los verifiers de una ronda.
pub fn judge(assessments: &[Assessment]) -> JudgeOutcome {
    if assessments.is_empty() {
        return JudgeOutcome {
            verdict: Verdict::Reject,
            objections: vec!["DUO: la ronda no tuvo verifiers".to_string()],
            warnings: Vec::new(),
        };
    }

    let all_error = assessments
        .iter()
        .all(|a| a.signal == Signal::Error);
    if all_error {
        return JudgeOutcome {
            verdict: Verdict::Reject,
            objections: assessments
                .iter()
                .flat_map(|a| a.objections.clone())
                .collect(),
            warnings: Vec::new(),
        };
    }

    let fails: Vec<&Assessment> = assessments
        .iter()
        .filter(|a| a.signal == Signal::Fail)
        .collect();
    if !fails.is_empty() {
        let mut objections: Vec<String> = fails
            .iter()
            .flat_map(|a| {
                a.objections
                    .iter()
                    .map(|o| format!("[{}] {}", a.agent, o))
                    .collect::<Vec<_>>()
            })
            .collect();
        objections.truncate(20);
        return JudgeOutcome {
            verdict: Verdict::Revise,
            objections,
            warnings: Vec::new(),
        };
    }

    let passes = assessments
        .iter()
        .filter(|a| a.signal == Signal::Pass)
        .count();

    // Warnings: verifiers que no aportaron señal positiva.
    let mut warnings: Vec<String> = assessments
        .iter()
        .filter(|a| a.signal != Signal::Pass)
        .map(|a| {
            let kind = match a.signal {
                Signal::Error => "no disponible",
                Signal::Inconclusive => "sin señal chequeable",
                _ => unreachable!(),
            };
            format!("[{}] {}", a.agent, kind)
        })
        .collect();
    warnings.truncate(10);

    if passes == 0 {
        // Ni un Pass: aprobar sin evidencia positiva está prohibido.
        return JudgeOutcome {
            verdict: Verdict::Revise,
            objections: vec![
                "Ningún verifier produjo señal positiva — el dúo no puede aprobar sin evidencia"
                    .to_string(),
            ],
            warnings,
        };
    }

    JudgeOutcome {
        verdict: Verdict::Approve,
        objections: Vec::new(),
        warnings,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::subagents::SubagentResult;

    fn res(success: bool, result: Value, error: Option<&str>) -> SubagentResult {
        SubagentResult {
            task_id: "t".into(),
            agent_name: "V".into(),
            success,
            result,
            execution_time_ms: 1,
            error: error.map(String::from),
        }
    }

    #[test]
    fn passed_false_is_fail_with_output() {
        let a = assess(
            "UnitTestAgent",
            &res(
                true,
                serde_json::json!({"passed": false, "output": "test foo FAILED"}),
                None,
            ),
        );
        assert_eq!(a.signal, Signal::Fail);
        assert!(!a.objections.is_empty());
    }

    #[test]
    fn verdict_changes_requested_is_fail() {
        let a = assess(
            "DiffReviewAgent",
            &res(
                true,
                serde_json::json!({"verdict": "changes requested", "issues": [{"severity":"high","text":"sql injection"}]}),
                None,
            ),
        );
        assert_eq!(a.signal, Signal::Fail);
    }

    #[test]
    fn approve_with_empty_issues_is_pass() {
        let a = assess(
            "DiffReviewAgent",
            &res(
                true,
                serde_json::json!({"verdict": "approve", "issues": []}),
                None,
            ),
        );
        assert_eq!(a.signal, Signal::Pass);
    }

    #[test]
    fn verifier_error_is_error_not_fail() {
        let a = assess("UnitTestAgent", &res(false, Value::Null, Some("connection refused")));
        assert_eq!(a.signal, Signal::Error);
    }

    #[test]
    fn inconclusive_result() {
        let a = assess("RepoInspectorAgent", &res(true, serde_json::json!({"matches": []}), None));
        assert_eq!(a.signal, Signal::Inconclusive);
    }

    #[test]
    fn judge_needs_positive_signal() {
        let inc = Assessment { agent: "A".into(), signal: Signal::Inconclusive, objections: vec![] };
        let out = judge(&[inc]);
        assert_eq!(out.verdict, Verdict::Revise);
    }

    #[test]
    fn judge_approve_with_warning() {
        let pass = Assessment { agent: "A".into(), signal: Signal::Pass, objections: vec![] };
        let inc = Assessment { agent: "B".into(), signal: Signal::Inconclusive, objections: vec![] };
        let out = judge(&[pass, inc]);
        assert_eq!(out.verdict, Verdict::Approve);
        assert_eq!(out.warnings.len(), 1);
    }

    #[test]
    fn judge_reject_when_all_error() {
        let e1 = Assessment { agent: "A".into(), signal: Signal::Error, objections: vec!["down".into()] };
        let e2 = Assessment { agent: "B".into(), signal: Signal::Error, objections: vec!["down".into()] };
        assert_eq!(judge(&[e1, e2]).verdict, Verdict::Reject);
    }

    #[test]
    fn chronos_conflicts_fail_clean_passes() {
        // Sin este mapeo ChronosAgent era siempre Inconclusive → el par
        // plan-verify nunca podía juntar un Pass.
        let dirty = res(
            true,
            serde_json::json!({
                "report": {
                    "conflicts": {
                        "conflicts_detected": 2,
                        "conflicts": [
                            {"severity": "high", "package": "serde", "message": "version conflict"}
                        ]
                    }
                }
            }),
            None,
        );
        let a = assess("ChronosAgent", &dirty);
        assert_eq!(a.signal, Signal::Fail);
        assert!(a.objections.iter().any(|o| o.contains("conflicts_detected=2")));

        let clean = res(
            true,
            serde_json::json!({
                "report": {"conflicts": {"conflicts_detected": 0, "conflicts": []}}
            }),
            None,
        );
        assert_eq!(assess("ChronosAgent", &clean).signal, Signal::Pass);

        // Sin report → sigue Inconclusive (no inventa señal).
        let empty = res(true, serde_json::json!({"mode": "plan_build"}), None);
        assert_eq!(assess("ChronosAgent", &empty).signal, Signal::Inconclusive);
    }

    #[test]
    fn debt_tracker_empty_scan_fails_clean_scan_inconclusive() {
        // scan_empty = el target citado no existe → evidencia en contra.
        let empty = res(
            true,
            serde_json::json!({"scan_empty": true, "diana_report": {"total_scanned_items": 0}}),
            None,
        );
        let a = assess("DebtTrackerAgent", &empty);
        assert_eq!(a.signal, Signal::Fail);

        // Scan con items no es pass/fail sobre la propuesta → Inconclusive.
        let clean = res(
            true,
            serde_json::json!({"scan_empty": false, "diana_report": {"total_scanned_items": 42}}),
            None,
        );
        assert_eq!(assess("DebtTrackerAgent", &clean).signal, Signal::Inconclusive);
    }

    #[test]
    fn wiring_audit_summary_maps_clean_pass_broken_fail() {
        // Respuesta real de GET /api/v1/wiring-audit?section=summary.
        let clean = res(
            true,
            serde_json::json!({
                "generated_at": "2026-12-11T00:48:11Z",
                "section": "summary",
                "data": {
                    "frontend_calls_missing_backend": 0,
                    "env_vars_missing": 0,
                    "express_routes_uncalled_by_frontend": 14
                }
            }),
            None,
        );
        assert_eq!(assess("WiringAuditAgent", &clean).signal, Signal::Pass);

        let broken = res(
            true,
            serde_json::json!({
                "data": {"frontend_calls_missing_backend": 3, "env_vars_missing": 1}
            }),
            None,
        );
        let a = assess("WiringAuditAgent", &broken);
        assert_eq!(a.signal, Signal::Fail);
        assert!(a.objections.iter().any(|o| o.contains("missing_backend=3")));

        // Sección sin campos de summary → sigue Inconclusive.
        let other = res(
            true,
            serde_json::json!({"section": "frontend", "data": {"calls": []}}),
            None,
        );
        assert_eq!(assess("WiringAuditAgent", &other).signal, Signal::Inconclusive);

        // Audit completo (sin ?section=) → contadores bajo `summary`.
        let full = res(
            true,
            serde_json::json!({
                "generated_at": "2026-12-11T01:00:36Z",
                "summary": {
                    "frontend_calls_missing_backend": 0,
                    "env_vars_missing": 0
                },
                "express_routes": []
            }),
            None,
        );
        assert_eq!(assess("WiringAuditAgent", &full).signal, Signal::Pass);
    }

    #[test]
    fn judge_revise_on_any_fail() {
        let pass = Assessment { agent: "A".into(), signal: Signal::Pass, objections: vec![] };
        let fail = Assessment { agent: "B".into(), signal: Signal::Fail, objections: vec!["tests failed".into()] };
        let out = judge(&[pass, fail]);
        assert_eq!(out.verdict, Verdict::Revise);
        assert!(out.objections[0].contains("tests failed"));
    }
}
