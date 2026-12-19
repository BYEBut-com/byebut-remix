//! Atribución — ventanas de toque, holdout determinista y ROI de canje.
//!
//! Todo puro: el caller pasa eventos ya persistidos; acá se decide
//! qué toque "gana" la conversión y si un usuario cae en el grupo
//! de control (holdout) de forma determinista y auditable.

use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};

/// Ventana de atribución en días (click/QR discovery y activación).
pub const ATTRIBUTION_WINDOW_DAYS: i64 = 7;

/// Un toque de campaña (impression/click/qr_scan) con su timestamp en
/// segundos Unix — el caller convierte desde `event_ts`.
#[derive(Debug, Clone)]
pub struct Touch {
    pub variant_id: Option<String>,
    pub channel: String,
    pub ts_unix: i64,
    pub is_holdout: bool,
}

/// Decide si un toque es atribuible a una conversión ocurrida en `conv_ts`.
/// Regla: el toque debe estar dentro de los 7 días anteriores a la
/// conversión (first-touch para discovery, last-touch para activación
/// lo decide el caller ordenando los toques).
pub fn within_window(touch_ts: i64, conv_ts: i64) -> bool {
    let delta = conv_ts - touch_ts;
    delta >= 0 && delta <= ATTRIBUTION_WINDOW_DAYS * 86_400
}

/// First-touch: el toque más viejo dentro de la ventana (awareness).
pub fn first_touch<'a>(touches: &'a [Touch], conv_ts: i64) -> Option<&'a Touch> {
    touches
        .iter()
        .filter(|t| within_window(t.ts_unix, conv_ts))
        .min_by_key(|t| t.ts_unix)
}

/// Last-touch: el toque más reciente dentro de la ventana (activación).
pub fn last_touch<'a>(touches: &'a [Touch], conv_ts: i64) -> Option<&'a Touch> {
    touches
        .iter()
        .filter(|t| within_window(t.ts_unix, conv_ts))
        .max_by_key(|t| t.ts_unix)
}

/// Asignación determinista de holdout: mismo anon_user_hash + campaign_id
/// → mismo resultado siempre (auditable y consistente entre reinicios).
/// `holdout_pct` en 0..=100.
pub fn is_holdout(campaign_id: &str, anon_user_hash: &str, holdout_pct: f64) -> bool {
    if holdout_pct <= 0.0 {
        return false;
    }
    if holdout_pct >= 100.0 {
        return true;
    }
    let mut h = DefaultHasher::new();
    campaign_id.hash(&mut h);
    anon_user_hash.hash(&mut h);
    // Hashear una segunda vez con separador para evitar concatenación ambigua.
    "holdout".hash(&mut h);
    let bucket = (h.finish() % 10_000) as f64 / 100.0; // 0.00..99.99
    bucket < holdout_pct
}

/// ROI de un canje/partner: (conversiones × LTV estimado) − valor del
/// intercambio. Negativo = el canje costó más de lo que trajo.
pub fn barter_roi(conversions: u64, ltv_usd: f64, barter_value_usd: f64) -> f64 {
    conversions as f64 * ltv_usd - barter_value_usd
}

/// Comparación holdout vs expuesto para una métrica de conversión.
/// Devuelve (tasa_holdout, tasa_expuesto, lift_relativo).
/// lift > 0 = la campaña genera conversiones incrementales reales.
pub fn holdout_lift(conversions_holdout: u64, users_holdout: u64, conversions_exp: u64, users_exp: u64) -> Option<(f64, f64, f64)> {
    if users_holdout == 0 || users_exp == 0 {
        return None;
    }
    let t_h = conversions_holdout as f64 / users_holdout as f64;
    let t_e = conversions_exp as f64 / users_exp as f64;
    let lift = if t_h > 0.0 { t_e / t_h - 1.0 } else { f64::NAN };
    Some((t_h, t_e, lift))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(ts: i64) -> Touch {
        Touch {
            variant_id: Some("v1".into()),
            channel: "email".into(),
            ts_unix: ts,
            is_holdout: false,
        }
    }

    #[test]
    fn ventana_7_dias() {
        let conv = 1_000_000i64;
        assert!(within_window(conv - 86_399, conv));
        assert!(within_window(conv - 7 * 86_400, conv));
        assert!(!within_window(conv - 7 * 86_400 - 1, conv));
        assert!(!within_window(conv + 10, conv)); // toque después de conversión
    }

    #[test]
    fn first_y_last_touch() {
        let conv = 10 * 86_400i64;
        let touches = vec![touch(conv - 6 * 86_400), touch(conv - 86_400), touch(conv - 20 * 86_400)];
        assert_eq!(first_touch(&touches, conv).unwrap().ts_unix, conv - 6 * 86_400);
        assert_eq!(last_touch(&touches, conv).unwrap().ts_unix, conv - 86_400);
    }

    #[test]
    fn holdout_determinista() {
        assert_eq!(is_holdout("c1", "u1", 5.0), is_holdout("c1", "u1", 5.0));
        assert!(!is_holdout("c1", "u1", 0.0));
        assert!(is_holdout("c1", "u1", 100.0));
        // ~5% de usuarios debería caer en holdout con pct=5
        let n_holdout = (0..1000)
            .filter(|i| is_holdout("c1", &format!("user{}", i), 5.0))
            .count();
        assert!(n_holdout > 20 && n_holdout < 120, "holdout rate raro: {}", n_holdout);
    }

    #[test]
    fn roi_barter() {
        assert_eq!(barter_roi(10, 50.0, 300.0), 200.0);
        assert!(barter_roi(0, 50.0, 300.0) < 0.0);
    }

    #[test]
    fn lift_holdout() {
        let (t_h, _t_e, lift) = holdout_lift(5, 100, 30, 100).unwrap();
        assert!((t_h - 0.05).abs() < 1e-9);
        assert!(lift > 0.0);
        assert!(holdout_lift(0, 0, 0, 0).is_none());
    }
}
