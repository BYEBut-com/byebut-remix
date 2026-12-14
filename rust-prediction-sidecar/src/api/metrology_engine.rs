//! Motor de conformidad metrológica — metrología pura, sin naming de producto.
//!
//! Implementa las reglas de decisión usadas en calibración de instrumentos:
//!
//! - `ilac_g8_simple_acceptance`: E_n por punto (ILAC G8 / OIML R-76).
//!   `E_n = (x_referencia − x_Instrumento) / sqrt(U_ref² + U_inst²)` donde
//!   U son incertidumbres EXPANDIDAS (k=2). Conforme si |E_n| ≤ 1.
//! - `oiml_r76_guard_band`: banda de seguridad. Conforme si
//!   `|error| + g ≤ tolerancia` con `g = factor × U_combinada`.
//!   Factor default 0.83 (práctica EURAMET cg-18 para ~95%); configurable
//!   por evento vía `guard_band_factor`.
//! - `simple_tolerance`: |error| ≤ tolerancia, sin incertidumbre.
//!   Modo laxo — el resultado se marca `decision_rule` para que el
//!   verificador sepa que no se consideró incertidumbre.
//!
//! Convención de error: `error = valor_medido − valor_referencia`
//! (indicación del instrumento menos patrón de referencia).
//!
//! Veredicto agregado (honesto, nunca inventa):
//!   - todos los puntos pasan            → Conforme
//!   - algún punto falla                 → NoConforme
//!   - mezcla pasa + no_evaluable         → ConformeConObservaciones
//!   - todos no_evaluable                → NoEvaluable

use serde_json::{json, Value};

// ============================================================================
// TIPOS
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DecisionRule {
    IlacG8,
    OimlR76GuardBand,
    SimpleTolerance,
}

impl DecisionRule {
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "ilac_g8_simple_acceptance" | "ilac_g8" => Some(Self::IlacG8),
            "oiml_r76_guard_band" | "guard_band" => Some(Self::OimlR76GuardBand),
            "simple_tolerance" => Some(Self::SimpleTolerance),
            _ => None,
        }
    }
    pub fn as_str(self) -> &'static str {
        match self {
            Self::IlacG8 => "ilac_g8_simple_acceptance",
            Self::OimlR76GuardBand => "oiml_r76_guard_band",
            Self::SimpleTolerance => "simple_tolerance",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PointStatus {
    Pass,
    Fail,
    NotEvaluable,
}

impl PointStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pass => "pass",
            Self::Fail => "fail",
            Self::NotEvaluable => "not_evaluable",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verdict {
    Conforme,
    ConformeConObservaciones,
    NoConforme,
    NoEvaluable,
}

impl Verdict {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Conforme => "conforme",
            Self::ConformeConObservaciones => "conforme_con_observaciones",
            Self::NoConforme => "no_conforme",
            Self::NoEvaluable => "no_evaluable",
        }
    }
}

/// Punto de calibración de entrada (valores opcionales: la ausencia de
/// datos es información — produce `not_evaluable`, nunca un pase inventado).
#[derive(Debug, Clone, Default)]
pub struct CalPointIn {
    pub nominal: Option<f64>,
    pub unit: String,
    pub reference_value: Option<f64>,
    pub u_ref: Option<f64>, // incertidumbre expandida del patrón (k=2)
    pub measured_value: Option<f64>,
    pub u_inst: Option<f64>, // incertidumbre expandida del instrumento (k=2)
    pub tolerance: Option<f64>, // error máximo admisible (MPE), en unidad del punto
}

#[derive(Debug, Clone)]
pub struct PointResult {
    pub nominal: Option<f64>,
    pub unit: String,
    pub reference_value: Option<f64>,
    pub measured_value: Option<f64>,
    pub error: Option<f64>,
    pub u_ref: Option<f64>,
    pub u_inst: Option<f64>,
    pub u_combined: Option<f64>,
    pub en: Option<f64>,
    pub tolerance: Option<f64>,
    pub guard_band: Option<f64>,
    pub status: PointStatus,
    pub reason: String,
}

impl PointResult {
    pub fn to_json(&self) -> Value {
        json!({
            "nominal": self.nominal,
            "unit": self.unit,
            "reference_value": self.reference_value,
            "measured_value": self.measured_value,
            "error": self.error,
            "u_ref": self.u_ref,
            "u_inst": self.u_inst,
            "u_combined": self.u_combined,
            "en": self.en,
            "tolerance": self.tolerance,
            "guard_band": self.guard_band,
            "status": self.status.as_str(),
            "reason": self.reason,
        })
    }
}

// ============================================================================
// MOTOR
// ============================================================================

/// Evalúa un punto según la regla de decisión. `tolerance_default` es la
/// tolerancia del evento (se usa si el punto no trae la suya).
/// `guard_factor` aplica solo a OimlR76GuardBand.
pub fn evaluate_point(
    p: &CalPointIn,
    rule: DecisionRule,
    tolerance_default: Option<f64>,
    guard_factor: f64,
) -> PointResult {
    let tolerance = p.tolerance.or(tolerance_default);
    let error = match (p.measured_value, p.reference_value) {
        (Some(m), Some(r)) => Some(m - r),
        _ => None,
    };
    let u_combined = match (p.u_ref, p.u_inst) {
        (Some(ur), Some(ui)) if ur >= 0.0 && ui >= 0.0 => Some((ur * ur + ui * ui).sqrt()),
        _ => None,
    };

    let base = PointResult {
        nominal: p.nominal,
        unit: p.unit.clone(),
        reference_value: p.reference_value,
        measured_value: p.measured_value,
        error,
        u_ref: p.u_ref,
        u_inst: p.u_inst,
        u_combined,
        en: None,
        tolerance,
        guard_band: None,
        status: PointStatus::NotEvaluable,
        reason: String::new(),
    };

    let missing = |base: PointResult, what: &str| PointResult {
        reason: format!("missing {}", what),
        ..base
    };

    match rule {
        DecisionRule::IlacG8 => {
            let Some(u) = base.u_combined else {
                return missing(base, "u_ref/u_inst (incertidumbres expandidas)");
            };
            if u <= 0.0 {
                return missing(base, "u_combined > 0");
            }
            if base.error.is_none() {
                return missing(base, "measured_value/reference_value");
            }
            // ILAC G8: E_n = (x_ref − x_med) / U_combinada; |E_n| ≤ 1 conforme.
            let en = (base.reference_value.unwrap() - base.measured_value.unwrap()) / u;
            let pass = en.abs() <= 1.0;
            PointResult {
                en: Some(en),
                status: if pass { PointStatus::Pass } else { PointStatus::Fail },
                reason: format!("|E_n|={:.4} vs límite 1.0", en.abs()),
                ..base
            }
        }
        DecisionRule::OimlR76GuardBand => {
            let Some(tol) = tolerance else {
                return missing(base, "tolerance (MPE)");
            };
            let Some(u) = base.u_combined else {
                return missing(base, "u_ref/u_inst (incertidumbres expandidas)");
            };
            let Some(err) = base.error else {
                return missing(base, "measured_value/reference_value");
            };
            let g = guard_factor * u;
            // Aceptación solo si |error| + g ≤ tolerancia (banda de seguridad).
            let pass = err.abs() + g <= tol;
            PointResult {
                guard_band: Some(g),
                status: if pass { PointStatus::Pass } else { PointStatus::Fail },
                reason: format!(
                    "|error|={:.6} + g={:.6} vs tolerancia {:.6}",
                    err.abs(),
                    g,
                    tol
                ),
                ..base
            }
        }
        DecisionRule::SimpleTolerance => {
            let Some(tol) = tolerance else {
                return missing(base, "tolerance (MPE)");
            };
            let Some(err) = base.error else {
                return missing(base, "measured_value/reference_value");
            };
            let pass = err.abs() <= tol;
            PointResult {
                status: if pass { PointStatus::Pass } else { PointStatus::Fail },
                reason: format!("|error|={:.6} vs tolerancia {:.6} (sin incertidumbre)", err.abs(), tol),
                ..base
            }
        }
    }
}

/// Agrega resultados de puntos en un veredicto de certificado.
pub fn aggregate_verdict(results: &[PointResult]) -> Verdict {
    if results.is_empty() {
        return Verdict::NoEvaluable;
    }
    let any_fail = results.iter().any(|r| r.status == PointStatus::Fail);
    if any_fail {
        return Verdict::NoConforme;
    }
    let all_pass = results.iter().all(|r| r.status == PointStatus::Pass);
    if all_pass {
        return Verdict::Conforme;
    }
    let any_pass = results.iter().any(|r| r.status == PointStatus::Pass);
    if any_pass {
        Verdict::ConformeConObservaciones
    } else {
        Verdict::NoEvaluable
    }
}

// ============================================================================
// CANONICAL JSON — forma determinística para hash/reproducibilidad
// ============================================================================
//
// Ordena las claves de objetos recursivamente (orden de code points) y
// serializa compacto. NO es JCS RFC 8785 estricto (la serialización de
// números difiere en edge cases ECMAScript), pero es determinística dentro
// de nuestro sistema: mismo Value → mismos bytes → mismo sha256. Si en el
// futuro se necesita interoperabilidad JCS estricta, se cambia el
// serializer y los hashes históricos quedan intactos (cada certificado
// declara su `schema`).

pub fn canonicalize(v: &Value) -> String {
    let mut out = String::new();
    write_canonical(v, &mut out);
    out
}

fn write_canonical(v: &Value, out: &mut String) {
    match v {
        Value::Null => out.push_str("null"),
        Value::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
        Value::Number(n) => out.push_str(&n.to_string()),
        Value::String(s) => out.push_str(&serde_json::to_string(s).unwrap_or_default()),
        Value::Array(arr) => {
            out.push('[');
            for (i, item) in arr.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                write_canonical(item, out);
            }
            out.push(']');
        }
        Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            out.push('{');
            for (i, k) in keys.iter().enumerate() {
                if i > 0 {
                    out.push(',');
                }
                out.push_str(&serde_json::to_string(k).unwrap_or_default());
                out.push(':');
                write_canonical(&map[*k], out);
            }
            out.push('}');
        }
    }
}

/// sha256 hex del JSON canónico de `v` — el "hash del certificado".
pub fn canonical_hash(v: &Value) -> String {
    use sha2::{Digest, Sha256};
    let bytes = canonicalize(v);
    format!("{:x}", Sha256::digest(bytes.as_bytes()))
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    fn pt(measured: f64, reference: f64, u_ref: f64, u_inst: f64) -> CalPointIn {
        CalPointIn {
            nominal: Some(reference),
            unit: "g".to_string(),
            reference_value: Some(reference),
            u_ref: Some(u_ref),
            measured_value: Some(measured),
            u_inst: Some(u_inst),
            tolerance: None,
            ..Default::default()
        }
    }

    #[test]
    fn en_conforme() {
        // error = 100.012 − 100.003 = 0.009; U = sqrt(0.010² + 0.008²) = 0.0128
        // E_n = (100.003 − 100.012)/0.0128 ≈ −0.703 → |E_n| < 1 → pass
        let r = evaluate_point(&pt(100.012, 100.003, 0.010, 0.008), DecisionRule::IlacG8, None, 0.83);
        assert_eq!(r.status, PointStatus::Pass);
        let en = r.en.unwrap();
        assert!((en.abs() - 0.703).abs() < 0.01, "en={}", en);
    }

    #[test]
    fn en_no_conforme() {
        // error grande: E_n ≈ −4.7 → fail
        let r = evaluate_point(&pt(100.06, 100.003, 0.010, 0.008), DecisionRule::IlacG8, None, 0.83);
        assert_eq!(r.status, PointStatus::Fail);
    }

    #[test]
    fn en_sin_incertidumbre_es_no_evaluable() {
        let mut p = pt(100.01, 100.003, 0.010, 0.008);
        p.u_inst = None;
        let r = evaluate_point(&p, DecisionRule::IlacG8, None, 0.83);
        assert_eq!(r.status, PointStatus::NotEvaluable);
    }

    #[test]
    fn guard_band_bloquea_borde() {
        // tolerancia 0.010, error 0.008, U=0.0128 → g=0.0106 → 0.008+0.0106 > 0.010 → fail
        // (con simple_tolerance pasaría: 0.008 ≤ 0.010)
        let mut p = pt(100.011, 100.003, 0.010, 0.008);
        p.tolerance = Some(0.010);
        let r_gb = evaluate_point(&p, DecisionRule::OimlR76GuardBand, None, 0.83);
        assert_eq!(r_gb.status, PointStatus::Fail);
        let r_st = evaluate_point(&p, DecisionRule::SimpleTolerance, None, 0.83);
        assert_eq!(r_st.status, PointStatus::Pass);
    }

    #[test]
    fn guard_band_factor_cero_equivale_simple() {
        let mut p = pt(100.011, 100.003, 0.010, 0.008);
        p.tolerance = Some(0.010);
        let r = evaluate_point(&p, DecisionRule::OimlR76GuardBand, None, 0.0);
        assert_eq!(r.status, PointStatus::Pass);
    }

    #[test]
    fn veredicto_agregado() {
        let mk = |s: PointStatus| PointResult {
            nominal: None, unit: "g".into(), reference_value: None,
            measured_value: None, error: None, u_ref: None, u_inst: None,
            u_combined: None, en: None, tolerance: None, guard_band: None,
            status: s, reason: String::new(),
        };
        assert_eq!(aggregate_verdict(&[mk(PointStatus::Pass), mk(PointStatus::Pass)]), Verdict::Conforme);
        assert_eq!(aggregate_verdict(&[mk(PointStatus::Pass), mk(PointStatus::Fail)]), Verdict::NoConforme);
        assert_eq!(aggregate_verdict(&[mk(PointStatus::Pass), mk(PointStatus::NotEvaluable)]), Verdict::ConformeConObservaciones);
        assert_eq!(aggregate_verdict(&[mk(PointStatus::NotEvaluable)]), Verdict::NoEvaluable);
        assert_eq!(aggregate_verdict(&[]), Verdict::NoEvaluable);
    }

    #[test]
    fn canonical_hash_determinista() {
        // Mismo contenido, distinto orden de claves → mismo hash.
        let a = json!({"b": 1, "a": {"y": [1, 2], "x": "hola"}});
        let b = json!({"a": {"x": "hola", "y": [1, 2]}, "b": 1});
        assert_eq!(canonicalize(&a), canonicalize(&b));
        assert_eq!(canonical_hash(&a), canonical_hash(&b));
        // Distinto contenido → distinto hash.
        let c = json!({"b": 2, "a": {"y": [1, 2], "x": "hola"}});
        assert_ne!(canonical_hash(&a), canonical_hash(&c));
    }

    #[test]
    fn canonicalize_orden_keys() {
        let v = json!({"z": 1, "a": {"d": 4, "c": 3}});
        assert_eq!(canonicalize(&v), r#"{"a":{"c":3,"d":4},"z":1}"#);
    }
}
