//! Oracle: `space_swpc_kp` — índice Kp planetario (NOAA SWPC, sin key).
//!
//! Endpoint: `services.swpc.noaa.gov/products/noaa-planetary-k-index.json`
//! → array de objetos `{"time_tag":"YYYY-MM-DDTHH:MM:SS","Kp":1.67,...}`
//! (cadencia 3h, valores ya promediados por ventana).
//!
//! Scalar: **valor Kp del próximo período de 3h** (0-9, típico 0-5).
//!   - predict en T: la última fila publicada es el Kp "actual" →
//!     meta.latest_time_tag + features.current_kp; reference_value = Kp actual.
//!   - predicted_impact = Kp esperado para el próximo slot de 3h.
//!   - resolve_at = now + ~3h (default 10800s).
//!   - resolve: re-fetch → primera fila con time_tag > latest_time_tag
//!     → actual = su Kp. Si aún no se publicó → Err (retry próximo ciclo).
//! DomainType::Astronomy.
//!
//! Config: `BYEBUT_ORACLE_SWPC_ENABLED`, `BYEBUT_ORACLE_SWPC_DELAY_SECS`
//! (default 10800), `BYEBUT_ORACLE_SWPC_MIN_INTERVAL_SECS` (default 10800).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, http_get_json, meta_get, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const KP_URL: &str = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";

pub struct SpaceSwpcKp;

/// Una fila Kp parseada.
#[derive(Debug, Clone)]
pub struct KpRow {
    pub time_tag: String,
    pub kp: f64,
}

/// Parsea el array SWPC → filas ordenadas por tiempo (el feed ya viene
/// cronológico, pero se ordena por las dudas).
pub fn parse_kp_rows(body: &serde_json::Value) -> Result<Vec<KpRow>, String> {
    let arr = body.as_array().ok_or("swpc: expected array")?;
    let mut rows = Vec::new();
    for item in arr {
        let time_tag = item
            .get("time_tag")
            .and_then(|t| t.as_str())
            .ok_or("swpc: missing time_tag")?
            .to_string();
        let kp = item
            .get("Kp")
            .and_then(|k| k.as_f64())
            .ok_or("swpc: missing Kp")?;
        rows.push(KpRow { time_tag, kp });
    }
    rows.sort_by(|a, b| a.time_tag.cmp(&b.time_tag));
    if rows.is_empty() {
        return Err("swpc: empty feed".to_string());
    }
    Ok(rows)
}

/// Primera fila estrictamente posterior a `after_time` (string ISO
/// comparable lexicográficamente por ser "YYYY-MM-DDTHH:MM:SS").
pub fn next_kp_after<'a>(rows: &'a [KpRow], after_time: &str) -> Option<&'a KpRow> {
    rows.iter().find(|r| r.time_tag.as_str() > after_time)
}

#[async_trait::async_trait]
impl Oracle for SpaceSwpcKp {
    fn id(&self) -> &'static str {
        "space_swpc_kp"
    }
    fn domain(&self) -> DomainType {
        DomainType::Astronomy
    }
    fn env_key(&self) -> &'static str {
        "SWPC"
    }
    fn delay_secs(&self) -> i64 {
        env_i64("BYEBUT_ORACLE_SWPC_DELAY_SECS", 10800)
    }
    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_ORACLE_SWPC_MIN_INTERVAL_SECS").unwrap_or(10800))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let body = match http_get_json(KP_URL).await {
            Ok(b) => b,
            Err(e) => {
                warn_skip(self.id(), "swpc kp fetch", &e);
                return Vec::new();
            }
        };
        let rows = match parse_kp_rows(&body) {
            Ok(r) => r,
            Err(e) => {
                warn_skip(self.id(), "swpc parse", &e);
                return Vec::new();
            }
        };
        let Some(latest) = rows.last() else {
            return Vec::new();
        };
        let mut features = HashMap::new();
        features.insert("current_kp".to_string(), latest.kp);
        let mut meta = HashMap::new();
        meta.insert("latest_time_tag".to_string(), latest.time_tag.clone());
        vec![PredictionSpec {
            key: "kp_next_3h".to_string(),
            reference_value: latest.kp,
            features,
            meta,
            resolve_at: None,
        }]
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let after = meta_get(pending, "latest_time_tag")
            .ok_or("swpc: missing meta.latest_time_tag")?
            .to_string();
        let body = http_get_json(KP_URL).await?;
        let rows = parse_kp_rows(&body)?;
        next_kp_after(&rows, &after)
            .map(|r| r.kp)
            .ok_or_else(|| format!("swpc: no Kp published after {} yet", after))
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Kp del próximo slot: baseline persistencia = Kp actual.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_swpc_objects() {
        let body = serde_json::json!([
            {"time_tag":"2026-11-19T00:00:00","Kp":1.00,"a_running":4,"station_count":8},
            {"time_tag":"2026-11-19T03:00:00","Kp":2.33,"a_running":7,"station_count":8},
            {"time_tag":"2026-11-19T06:00:00","Kp":0.67,"a_running":3,"station_count":8}
        ]);
        let rows = parse_kp_rows(&body).unwrap();
        assert_eq!(rows.len(), 3);
        assert_eq!(rows[1].kp, 2.33);
    }

    #[test]
    fn finds_next_after() {
        let rows = vec![
            KpRow {
                time_tag: "2026-11-19T00:00:00".into(),
                kp: 1.0,
            },
            KpRow {
                time_tag: "2026-11-19T03:00:00".into(),
                kp: 2.0,
            },
            KpRow {
                time_tag: "2026-11-19T06:00:00".into(),
                kp: 3.0,
            },
        ];
        assert_eq!(next_kp_after(&rows, "2026-11-19T00:00:00").unwrap().kp, 2.0);
        assert!(next_kp_after(&rows, "2026-11-19T06:00:00").is_none());
    }

    #[test]
    fn sorts_out_of_order() {
        let body = serde_json::json!([
            {"time_tag":"2026-11-19T06:00:00","Kp":3.0},
            {"time_tag":"2026-11-19T00:00:00","Kp":1.0}
        ]);
        let rows = parse_kp_rows(&body).unwrap();
        assert_eq!(rows[0].time_tag, "2026-11-19T00:00:00");
    }
}
