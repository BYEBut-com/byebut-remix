//! Strategy Registry — ciclo de vida de estrategias de ensemble.
//!
//! Las `StrategyCandidate` que produce `combination_search` no se adoptan
//! solas: pasan por un lifecycle auditado
//!
//!   candidate → validated → promoted → retired
//!
//! - `candidate`: el searcher la reportó; evidencia cruda adjunta.
//! - `validated`: superó el robustness bootstrap (win_rate ≥ 0.6 sobre
//!   mundos perturbados con residuos reales).
//! - `promoted`: superó TODOS los gates de promoción (folds ≥60%, mejora
//!   ≥5% vs baselines, robustness ≥60%, evidencia presente). Solo una
//!   estrategia `promoted` puede inyectar override de métodos/pesos en el
//!   `EnsembleForecaster` (vía `set_strategy_override`, llamado desde la
//!   capa API — este módulo no conoce el forecaster, sin ciclos).
//! - `retired`: salida del lifecycle con razón obligatoria (drift, decay,
//!   reemplazo por estrategia mejor).
//!
//! Persistencia: `.agents/state/strategies.json` — sobrevive restarts.
//! Cada transición queda en `transitions[]` con timestamp + razón:
//! audit trail completo de por qué una estrategia gobierna un dominio.
//!
//! Honestidad: la promoción NO verifica que los datos subyacentes sean
//! "measured" vs "synthetic" — eso es responsabilidad del pipeline de
//! datos (battery legitimacy + self-play medido). El registry registra
//! `evidence_class` declarado por el caller para trazabilidad.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

use chrono::Utc;
use serde::{Deserialize, Serialize};

// ============================================================================
// TIPOS
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum StrategyState {
    Candidate,
    Validated,
    Promoted,
    Retired,
}

impl StrategyState {
    pub fn as_str(&self) -> &'static str {
        match self {
            StrategyState::Candidate => "candidate",
            StrategyState::Validated => "validated",
            StrategyState::Promoted => "promoted",
            StrategyState::Retired => "retired",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateTransition {
    pub from: String,
    pub to: String,
    pub at: String,
    pub reason: String,
}

/// Estrategia registrada con su evidencia y ciclo de vida.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrategyEntry {
    pub strategy_id: String,
    /// Dominio en formato `{:?}` de DomainType ("Technology", ...).
    pub domain: String,
    /// Dimensión de outcome para la que aplica la estrategia
    /// ("impact", "lcoe_usd_mwh", ...). None = estrategia legacy
    /// pre-refactor (aplica a todo el dominio).
    #[serde(default)]
    pub dimension: Option<String>,
    pub methods: Vec<String>,
    /// Pesos aprendidos por replay Hedge walk-forward (suma ~1.0).
    #[serde(default)]
    pub weights: HashMap<String, f64>,
    pub state: StrategyState,
    /// Snapshot de la evidencia del último search que la reportó:
    /// walkforward_score, deltas, folds, robustness, eligible_for_promotion.
    #[serde(default)]
    pub evidence: serde_json::Value,
    /// Clase de evidencia declarada por el caller ("measured_history",
    /// "synthetic", "unverified"). No la verifica el registry — la exige
    /// el gate de promoción si `require_measured_evidence` está activo.
    #[serde(default)]
    pub evidence_class: String,
    pub transitions: Vec<StateTransition>,
    pub created_at: String,
    pub updated_at: String,
    pub promoted_at: Option<String>,
    pub retired_reason: Option<String>,
}

// ============================================================================
// STORE
// ============================================================================

fn store_path() -> PathBuf {
    // Override por env: tests pueden aislar el store; ops puede reubicarlo.
    if let Ok(p) = std::env::var("BYEBUT_STRATEGIES_STORE") {
        if !p.trim().is_empty() {
            return PathBuf::from(p);
        }
    }
    // En tests unitarios NUNCA escribir el store de producción —
    // `cargo test` llegó a contaminar strategies.json con ~65 entries
    // `test_*` (23 quedaron promoted e inyectaban overrides falsos).
    #[cfg(test)]
    {
        return std::env::temp_dir().join(format!(
            "byebut_strategies_test_{}.json",
            std::process::id()
        ));
    }
    #[cfg(not(test))]
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(".agents")
        .join("state")
        .join("strategies.json")
}

fn registry() -> &'static Mutex<HashMap<String, StrategyEntry>> {
    static REG: OnceLock<Mutex<HashMap<String, StrategyEntry>>> = OnceLock::new();
    REG.get_or_init(|| {
        let map: HashMap<String, StrategyEntry> = store_path()
            .parent()
            .and_then(|_| std::fs::read_to_string(store_path()).ok())
            .and_then(|c| serde_json::from_str(&c).ok())
            .unwrap_or_default();
        Mutex::new(map)
    })
}

fn save() {
    let path = store_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(guard) = registry().lock() {
        if let Ok(json) = serde_json::to_string_pretty(&*guard) {
            let _ = std::fs::write(&path, json);
        }
    }
}

fn now() -> String {
    Utc::now().to_rfc3339()
}

// ============================================================================
// API PÚBLICA
// ============================================================================

/// Upsert de un candidato reportado por el searcher. NUNCA degrada el
/// estado: si la estrategia ya está validated/promoted/retired, solo
/// refresca `evidence` y `updated_at` (el lifecycle es monotónico hacia
/// arriba; retired es terminal salvo re-validación explícita futura).
pub fn upsert_candidate(
    strategy_id: &str,
    domain: &str,
    dimension: Option<&str>,
    methods: Vec<String>,
    weights: HashMap<String, f64>,
    evidence: serde_json::Value,
    evidence_class: &str,
) {
    // Candidatos con métodos o ids sintéticos (smoke_*/test_*) nunca
    // entran al registry — un smoke run del ensemble o un test no es
    // una estrategia productiva.
    if crate::prediction_modules::learning_engine::is_synthetic_method_id(strategy_id)
        || methods
            .iter()
            .any(|m| crate::prediction_modules::learning_engine::is_synthetic_method_id(m))
    {
        return;
    }
    let mut reg = match registry().lock() {
        Ok(r) => r,
        Err(_) => return,
    };
    let entry = reg
        .entry(strategy_id.to_string())
        .or_insert_with(|| StrategyEntry {
            strategy_id: strategy_id.to_string(),
            domain: domain.to_string(),
            dimension: dimension.map(|d| d.to_string()),
            methods: methods.clone(),
            weights: weights.clone(),
            state: StrategyState::Candidate,
            evidence: serde_json::Value::Null,
            evidence_class: evidence_class.to_string(),
            transitions: vec![StateTransition {
                from: "none".to_string(),
                to: "candidate".to_string(),
                at: now(),
                reason: "reported_by_combination_search".to_string(),
            }],
            created_at: now(),
            updated_at: now(),
            promoted_at: None,
            retired_reason: None,
        });
    entry.domain = domain.to_string();
    entry.dimension = dimension.map(|d| d.to_string());
    entry.methods = methods;
    entry.weights = weights;
    entry.evidence = evidence;
    entry.evidence_class = evidence_class.to_string();
    entry.updated_at = now();
    drop(reg);
    save();
}

/// Lista todas las estrategias (ordenadas por dominio, luego estado).
pub fn list() -> Vec<StrategyEntry> {
    match registry().lock() {
        Ok(reg) => {
            let mut v: Vec<StrategyEntry> = reg.values().cloned().collect();
            v.sort_by(|a, b| {
                a.domain
                    .cmp(&b.domain)
                    .then(a.strategy_id.cmp(&b.strategy_id))
            });
            v
        }
        Err(_) => Vec::new(),
    }
}

/// Obtiene una estrategia por id.
pub fn get(strategy_id: &str) -> Option<StrategyEntry> {
    registry()
        .lock()
        .ok()
        .and_then(|reg| reg.get(strategy_id).cloned())
}

/// Transición de estado con audit trail. Devuelve error si la transición
/// no es válida según el lifecycle.
pub fn transition(
    strategy_id: &str,
    to: StrategyState,
    reason: &str,
) -> Result<StrategyEntry, String> {
    let mut reg = registry()
        .lock()
        .map_err(|_| "registry poisoned".to_string())?;
    let entry = reg
        .get_mut(strategy_id)
        .ok_or_else(|| format!("strategy '{}' not found", strategy_id))?;

    let from = entry.state;
    let valid = matches!(
        (from, to),
        (StrategyState::Candidate, StrategyState::Validated)
            | (StrategyState::Candidate, StrategyState::Promoted)
            | (StrategyState::Validated, StrategyState::Promoted)
            | (StrategyState::Promoted, StrategyState::Retired)
            | (StrategyState::Validated, StrategyState::Retired)
            | (StrategyState::Candidate, StrategyState::Retired)
    );
    if !valid {
        return Err(format!(
            "invalid transition {} → {}",
            from.as_str(),
            to.as_str()
        ));
    }

    if to == StrategyState::Retired && reason.trim().is_empty() {
        return Err("retired requires a non-empty reason".to_string());
    }

    entry.transitions.push(StateTransition {
        from: from.as_str().to_string(),
        to: to.as_str().to_string(),
        at: now(),
        reason: reason.to_string(),
    });
    entry.state = to;
    entry.updated_at = now();
    if to == StrategyState::Promoted {
        entry.promoted_at = Some(now());
    }
    if to == StrategyState::Retired {
        entry.retired_reason = Some(reason.to_string());
    }
    let snapshot = entry.clone();
    drop(reg);
    save();
    Ok(snapshot)
}

/// Gates de promoción. Devuelve Ok(()) si la estrategia puede pasar a
/// `promoted`. Todos los umbrales son los del plan Fase 3:
///   - folds ganados ≥ 60% (vs current Y vs uniform — eligible_for_promotion
///     del searcher ya los computa)
///   - mejora MAE ≥ 5% (idem, delta_pct)
///   - robustness win_rate ≥ 0.6 sobre mundos perturbados
///   - evidence_class != "synthetic" si se exige measured (config:
///     `BYEBUT_STRATEGY_REQUIRE_MEASURED=1` — default off porque hoy el
///     histórico mezcla smoke tests; activarlo cuando el pipeline de
///     datos esté limpio)
pub fn promotion_gates(entry: &StrategyEntry) -> Result<(), String> {
    if !matches!(
        entry.state,
        StrategyState::Candidate | StrategyState::Validated
    ) {
        return Err(format!(
            "state '{}' cannot be promoted (must be candidate|validated)",
            entry.state.as_str()
        ));
    }

    let ev = &entry.evidence;
    let eligible = ev
        .get("eligible_for_promotion")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    if !eligible {
        return Err(
            "evidence.eligible_for_promotion is false — no gana ≥60% folds o no mejora ≥5%"
                .to_string(),
        );
    }

    // Robustness: si el search corrió con robustness_rounds>0 el reporte
    // trae el bloque; sin él no hay evidencia anti-overfit → no promueve.
    let win_rate = ev.pointer("/robustness/win_rate").and_then(|v| v.as_f64());
    match win_rate {
        Some(wr) if wr >= 0.6 => {}
        Some(wr) => {
            return Err(format!(
                "robustness win_rate {:.2} < 0.60 — la estrategia no aguanta mundos perturbados",
                wr
            ))
        }
        None => {
            return Err(
                "no robustness evidence — corré combination-search con robustness_rounds>0 primero"
                    .to_string(),
            )
        }
    }

    // WFE gate (OPT-IN, default OFF — recomendación, no habilitado por
    // defecto): `BYEBUT_STRATEGY_REQUIRE_WFE=1` exige evidencia de
    // walk-forward efficiency ≥ `BYEBUT_STRATEGY_WFE_MIN` (default 0.6).
    // OFF porque aún no hay distribución histórica de WFE en producción;
    // activarlo cuando `walkforward_efficiency` tenga datos suficientes
    // (ver docs/WALKFORWARD_IMPROVEMENTS.md). Fail-closed si está ON y la
    // evidencia no trae el campo (búsquedas viejas sin la métrica).
    let require_wfe = std::env::var("BYEBUT_STRATEGY_REQUIRE_WFE")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "1" | "on" | "true" | "yes"
            )
        })
        .unwrap_or(false);
    if require_wfe {
        let wfe_min = std::env::var("BYEBUT_STRATEGY_WFE_MIN")
            .ok()
            .and_then(|v| v.trim().parse::<f64>().ok())
            .filter(|f| f.is_finite())
            .unwrap_or(0.6);
        match ev.get("walkforward_efficiency").and_then(|v| v.as_f64()) {
            Some(w) if w >= wfe_min => {}
            other => {
                return Err(format!(
                    "walkforward_efficiency {:?} < {:.2} — WFE insuficiente (BYEBUT_STRATEGY_REQUIRE_WFE=1)",
                    other, wfe_min
                ))
            }
        }
    }

    if std::env::var("BYEBUT_STRATEGY_REQUIRE_MEASURED")
        .map(|v| {
            matches!(
                v.trim().to_lowercase().as_str(),
                "1" | "on" | "true" | "yes"
            )
        })
        .unwrap_or(false)
        && entry.evidence_class == "synthetic"
    {
        return Err(
            "evidence_class is synthetic and BYEBUT_STRATEGY_REQUIRE_MEASURED=1".to_string(),
        );
    }

    Ok(())
}

/// Estrategias actualmente `promoted` — el forecaster las aplica como
/// override. Devuelve (override_key, methods, weights) donde override_key
/// es `"{domain}"` para entradas legacy sin dimensión o
/// `"{domain}:{dimension}"` para las per-dim del searcher — es la key
/// exacta que `EnsembleForecaster::set_strategy_override` espera.
pub fn promoted_overrides() -> Vec<(String, Vec<String>, HashMap<String, f64>)> {
    match registry().lock() {
        Ok(reg) => {
            let mut entries: Vec<&StrategyEntry> = reg
                .values()
                .filter(|e| e.state == StrategyState::Promoted)
                .collect();
            // promoted_at asc → si dos promovidas comparten override_key
            // (mismo dominio:dim), la más reciente queda ÚLTIMA y gana el
            // collect del caller (determinístico, antes dependía del orden
            // de iteración del HashMap).
            entries.sort_by(|a, b| {
                a.promoted_at
                    .cmp(&b.promoted_at)
                    .then(a.strategy_id.cmp(&b.strategy_id))
            });
            entries
                .into_iter()
                .map(|e| {
                    let key = match &e.dimension {
                        Some(d) if !d.is_empty() => format!("{}:{}", e.domain, d),
                        _ => e.domain.clone(),
                    };
                    (key, e.methods.clone(), e.weights.clone())
                })
                .collect()
        }
        Err(_) => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn evidence_ok() -> serde_json::Value {
        serde_json::json!({
            "eligible_for_promotion": true,
            "walkforward_score": 0.01,
            "robustness": { "win_rate": 0.8, "rounds": 25 }
        })
    }

    #[test]
    fn lifecycle_candidate_to_promoted_to_retired() {
        let sid = format!("reg_{}", uuid::Uuid::new_v4());
        upsert_candidate(
            &sid,
            "TestDomain",
            Some("impact"),
            vec!["m1".into()],
            Default::default(),
            evidence_ok(),
            "history_replay",
        );
        let e = get(&sid).unwrap();
        assert_eq!(e.state, StrategyState::Candidate);

        // Gates pasan con evidencia ok.
        promotion_gates(&e).unwrap();

        transition(&sid, StrategyState::Promoted, "test").unwrap();
        let e = get(&sid).unwrap();
        assert_eq!(e.state, StrategyState::Promoted);
        assert!(e.promoted_at.is_some());
        assert_eq!(e.transitions.len(), 2);

        // promoted → retired válido; retire sin reason falla.
        assert!(transition(&sid, StrategyState::Retired, "").is_err());
        transition(&sid, StrategyState::Retired, "drift severo").unwrap();
        assert_eq!(get(&sid).unwrap().state, StrategyState::Retired);

        // Transición inválida: retired → promoted.
        assert!(transition(&sid, StrategyState::Promoted, "x").is_err());
    }

    #[test]
    fn promotion_gates_reject_without_robustness() {
        let sid = format!("reg_{}", uuid::Uuid::new_v4());
        let ev = serde_json::json!({ "eligible_for_promotion": true });
        upsert_candidate(
            &sid,
            "TestDomain",
            Some("impact"),
            vec!["m1".into()],
            Default::default(),
            ev,
            "history_replay",
        );
        let e = get(&sid).unwrap();
        assert!(promotion_gates(&e).is_err());
    }

    #[test]
    fn upsert_never_downgrades_state() {
        let sid = format!("reg_{}", uuid::Uuid::new_v4());
        upsert_candidate(
            &sid,
            "TestDomain",
            Some("impact"),
            vec!["m1".into()],
            Default::default(),
            evidence_ok(),
            "history_replay",
        );
        transition(&sid, StrategyState::Promoted, "test").unwrap();
        // Un nuevo search reporta la misma strategy_id → sigue promoted.
        upsert_candidate(
            &sid,
            "TestDomain",
            Some("impact"),
            vec!["m2".into()],
            Default::default(),
            serde_json::json!({}),
            "history_replay",
        );
        let e = get(&sid).unwrap();
        assert_eq!(e.state, StrategyState::Promoted);
        assert_eq!(e.evidence, serde_json::json!({})); // evidence sí se refresca
    }

    #[test]
    fn synthetic_methods_never_enter_registry() {
        // Regresión: smoke_ensemble/test runs contaminaron strategies.json
        // con 88 entries (23 promoted con overrides falsos).
        let sid = format!("reg_{}", uuid::Uuid::new_v4());
        upsert_candidate(
            &sid,
            "Technology",
            Some("impact"),
            vec!["ensemble".into(), "smoke_good".into()],
            Default::default(),
            evidence_ok(),
            "history_replay",
        );
        assert!(get(&sid).is_none());

        let sid2 = format!("test_{}", uuid::Uuid::new_v4());
        upsert_candidate(
            &sid2,
            "TestDomain",
            Some("impact"),
            vec!["m1".into()],
            Default::default(),
            evidence_ok(),
            "history_replay",
        );
        assert!(get(&sid2).is_none());
    }
}
