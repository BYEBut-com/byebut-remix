//! Oracle: `code_gharchive_pulse` — pulso HORARIO de eventos públicos
//! de TODO GitHub (GH Archive dumps, sin key).
//!
//! Endpoint: `data.gharchive.org/{YYYY-MM-DD}-{H}.json.gz`
//! → gzip de JSON-lines: un evento GitHub público por línea
//!   (`{"id":"...","type":"PushEvent","actor":{...},...}`).
//!   Archivos horarios desde 2011-03. Tamaño ~3-50MB según hora.
//!
//! Scalar: **cantidad total de eventos públicos en la hora target**
//! (f64). El archivo tarda ~1-2h en publicarse → se predice la hora
//! siguiente al último archivo confiable.
//!   - predict en T: prueba horas T-2h, T-3h, T-4h hasta encontrar el
//!     archivo publicado más reciente → cuenta sus eventos =
//!     reference_value. target_hour = ref_hour + 1h.
//!   - features: total_ref, push_ref (PushEvent = código escrito),
//!     pr_ref (PullRequest*), hour_utc, day_of_week.
//!   - resolve_at = fin de target_hour + 3h buffer de publicación.
//!   - resolve: baja el archivo de target_hour → cuenta líneas/tipos.
//! Dominio: SoftwareEngineering — el pulso global de "se está
//! escribiendo código en GitHub ahora". Ground truth masivo y gratis.
//!
//! BANDA DE RED honesta: ~2 archivos/hora (~7-100MB/h según volumen).
//! Apagar con `BYEBUT_ORACLE_GHARCHIVE_ENABLED=off` si molesta.
//!
//! Config: `BYEBUT_GHARCHIVE_BASE` (default https://data.gharchive.org),
//! `BYEBUT_GHARCHIVE_MIN_INTERVAL_SECS` (3600), lag probes T-2..T-5h.

use std::collections::HashMap;
use std::io::{BufRead, BufReader};

use chrono::{DateTime, Datelike, Duration, Timelike, Utc};

use crate::api::oracles::{
    env_opt_u64, env_string, http_get_bytes, meta_get, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const DEFAULT_BASE: &str = "https://data.gharchive.org";
/// Cuántas horas hacia atrás sondear para hallar el último archivo publicado.
const PROBE_HOURS: i64 = 5;

pub struct CodeGharchivePulse;

fn base() -> String {
    env_string("BYEBUT_GHARCHIVE_BASE", DEFAULT_BASE)
}

/// URL del dump horario. `hour` = DateTime ya truncado a la hora.
pub fn dump_url(hour: chrono::DateTime<Utc>) -> String {
    format!(
        "{}/{}-{}.json.gz",
        base(),
        hour.format("%Y-%m-%d"),
        hour.format("%H")
    )
}

/// Cuenta eventos por tipo desde bytes gzip JSON-lines.
/// Devuelve (total, pushes, pull_requests). Fail-soft por línea:
/// una línea rota no aborta el conteo.
pub fn count_events_gz(bytes: &[u8]) -> Result<(u64, u64, u64), String> {
    let decoder = flate2::read::GzDecoder::new(bytes);
    let reader = BufReader::new(decoder);
    let mut total = 0u64;
    let mut pushes = 0u64;
    let mut prs = 0u64;
    for line in reader.lines() {
        let line = match line {
            Ok(l) => l,
            Err(_) => break, // stream corrupto → cortar, conservar conteo parcial
        };
        if line.len() < 10 {
            continue;
        }
        // "type" es campo top-level y temprano en el JSON; buscar la
        // clave exacta `"type":"X"` — los payloads anidados de GH
        // Archive no usan esa forma para eventos.
        if let Some(pos) = line.find("\"type\":\"") {
            let rest = &line[pos + 8..];
            if let Some(end) = rest.find('"') {
                let ev_type = &rest[..end];
                total += 1;
                match ev_type {
                    "PushEvent" => pushes += 1,
                    "PullRequestEvent" | "PullRequestReviewEvent"
                    | "PullRequestReviewCommentEvent" => prs += 1,
                    _ => {}
                }
            }
        }
    }
    Ok((total, pushes, prs))
}

/// Última hora truncada disponible hacia atrás desde `now`.
/// Devuelve (hour, counts) del primer archivo que responde 200.
async fn latest_published(now: chrono::DateTime<Utc>) -> Option<(chrono::DateTime<Utc>, (u64, u64, u64))> {
    for h in 2..=PROBE_HOURS {
        let hour = (now - Duration::hours(h))
            .with_minute(0)
            .and_then(|d| d.with_second(0))
            .and_then(|d| d.with_nanosecond(0))
            .unwrap_or(now - Duration::hours(h));
        let url = dump_url(hour);
        match http_get_bytes(&url).await {
            Ok(bytes) => match count_events_gz(&bytes) {
                Ok(counts) if counts.0 > 0 => return Some((hour, counts)),
                Ok(_) => continue, // archivo vacío → probar hora anterior
                Err(e) => {
                    warn_skip("code_gharchive_pulse", "gz parse", &e);
                    continue;
                }
            },
            Err(_) => continue, // 404 = aún no publicado → hora anterior
        }
    }
    None
}

#[async_trait::async_trait]
impl Oracle for CodeGharchivePulse {
    fn id(&self) -> &'static str {
        "code_gharchive_pulse"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "GHARCHIVE"
    }

    fn delay_secs(&self) -> i64 {
        6 * 3600
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_GHARCHIVE_MIN_INTERVAL_SECS").unwrap_or(3600))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let now = Utc::now();
        let Some((ref_hour, (total, pushes, prs))) = latest_published(now).await else {
            warn_skip(self.id(), "latest hour probe", "no published file in probe window");
            return Vec::new();
        };
        let target_hour = ref_hour + Duration::hours(1);

        let mut features = HashMap::new();
        features.insert("ref_total_events".to_string(), total as f64);
        features.insert("ref_push_events".to_string(), pushes as f64);
        features.insert("ref_pr_events".to_string(), prs as f64);
        features.insert("hour_utc".to_string(), target_hour.hour() as f64);
        features.insert("day_of_week".to_string(), target_hour.weekday().num_days_from_monday() as f64);

        let mut meta = HashMap::new();
        meta.insert("ref_hour".to_string(), ref_hour.to_rfc3339());
        meta.insert("target_hour".to_string(), target_hour.to_rfc3339());

        vec![PredictionSpec {
            key: "global_events_1h".to_string(),
            reference_value: total as f64,
            features,
            meta,
            // Fin de target_hour + 3h de buffer de publicación.
            resolve_at: Some(target_hour + Duration::hours(3)),
        }]
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let target_s = meta_get(pending, "target_hour").ok_or("gharchive: missing meta.target_hour")?;
        let target = DateTime::parse_from_rfc3339(target_s)
            .map(|d| d.with_timezone(&Utc))
            .map_err(|e| format!("gharchive: bad target_hour: {}", e))?;
        let url = dump_url(target);
        let bytes = http_get_bytes(&url)
            .await
            .map_err(|e| format!("gharchive fetch {}: {}", url, e))?;
        let (total, _, _) = count_events_gz(&bytes)?;
        Ok(total as f64)
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Eventos de la hora: baseline = total de la hora previa.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::GzEncoder;
    use flate2::Compression;
    use std::io::Write;

    fn gz_of(lines: &[&str]) -> Vec<u8> {
        let mut enc = GzEncoder::new(Vec::new(), Compression::fast());
        for l in lines {
            enc.write_all(l.as_bytes()).unwrap();
            enc.write_all(b"\n").unwrap();
        }
        enc.finish().unwrap()
    }

    #[test]
    fn counts_event_types() {
        let bytes = gz_of(&[
            r#"{"id":"1","type":"PushEvent","actor":{"login":"a"}}"#,
            r#"{"id":"2","type":"PullRequestEvent","actor":{"login":"b"}}"#,
            r#"{"id":"3","type":"IssuesEvent","actor":{"login":"c"}}"#,
            r#"{"id":"4","type":"PushEvent","actor":{"login":"d"}}"#,
            r#"{"id":"5","type":"PullRequestReviewEvent","actor":{"login":"e"}}"#,
        ]);
        let (total, pushes, prs) = count_events_gz(&bytes).unwrap();
        assert_eq!(total, 5);
        assert_eq!(pushes, 2);
        assert_eq!(prs, 2);
    }

    #[test]
    fn skips_malformed_lines() {
        let bytes = gz_of(&[
            "not json at all",
            r#"{"id":"1","type":"WatchEvent"}"#,
            "{broken",
        ]);
        let (total, _, _) = count_events_gz(&bytes).unwrap();
        assert_eq!(total, 1);
    }

    #[test]
    fn builds_dump_url() {
        let h = Utc.with_ymd_and_hms(2026, 12, 8, 20, 0, 0).unwrap();
        assert_eq!(dump_url(h), "https://data.gharchive.org/2026-12-08-20.json.gz");
    }

    use chrono::TimeZone;
}
