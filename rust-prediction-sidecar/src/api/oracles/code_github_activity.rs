//! Oracle: `code_github_activity` — pulso diario de eventos públicos
//! por repo (GitHub `/repos/{o}/{n}/events`, API pública sin key).
//!
//! Endpoint: `api.github.com/repos/{owner}/{name}/events?per_page=100&page=N&since={ISO}`
//! → array de eventos `{type, created_at, ...}` (PushEvent,
//!   PullRequestEvent, IssuesEvent, IssueCommentEvent, CreateEvent,
//!   WatchEvent, ForkEvent, ReleaseEvent...).
//!
//! Scalar: **cantidad de eventos en la ventana de 24h** (f64).
//!   - predict en T: ventana trailing [T-24h, T] → conteo por tipo.
//!     reference_value = total de la ventana. target window = [T, T+24h]
//!     guardada en meta (win_start_iso/win_end_iso).
//!   - resolve_at = T + 24h + 2h buffer.
//!   - resolve: pagina `/events?since=win_start` hasta agotar la
//!     ventana o cap 10 páginas (1000 eventos) → cuenta los que caen
//!     en [win_start, win_end].
//! CAP honesto: si un repo supera 1000 eventos/24h el conteo queda
//! truncado — igual para predict y resolve, el sesgo es simétrico.
//! DomainType::SoftwareEngineering.
//!
//! Config: `BYEBUT_ORACLE_GH_ACTIVITY_ENABLED`,
//! `BYEBUT_GH_ACTIVITY_REPOS` (default mismos 4 que code_github_repos),
//! `BYEBUT_GH_ACTIVITY_MIN_INTERVAL_SECS` (43200),
//! `BYEBUT_GITHUB_TOKEN` (opcional — mismo header que code_github_repos;
//! acá SÍ importa: /events es de los endpoints más caros del rate limit).

use std::collections::HashMap;

use chrono::{DateTime, Duration, Utc};

use crate::api::oracles::{
    env_opt_u64, env_string, http_get_json, meta_get, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const GITHUB_API: &str = "https://api.github.com";
const MAX_PAGES: u32 = 10;
const PAGE_SIZE: u32 = 100;

pub struct CodeGithubActivity;

fn repos() -> Vec<String> {
    env_string(
        "BYEBUT_GH_ACTIVITY_REPOS",
        "rust-lang/rust,tokio-rs/tokio,vercel/next.js,facebook/react",
    )
    .split(',')
    .map(|s| s.trim().to_string())
    .filter(|s| !s.is_empty())
    .collect()
}

/// Parsea array de eventos → timestamps created_at (UTC).
pub fn parse_event_times(body: &serde_json::Value) -> Vec<DateTime<Utc>> {
    body.as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|e| {
                    e.get("created_at")
                        .and_then(|c| c.as_str())
                        .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
                        .map(|d| d.with_timezone(&Utc))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// Cuenta eventos con created_at dentro de [start, end].
fn count_in_window(times: &[DateTime<Utc>], start: DateTime<Utc>, end: DateTime<Utc>) -> f64 {
    times
        .iter()
        .filter(|t| **t >= start && **t <= end)
        .count() as f64
}

/// GET /events paginado desde `since` hasta agotar páginas o cap.
/// Devuelve todos los created_at encontrados (los eventos vienen
/// reverse-chronológicos — se corta cuando un evento es más viejo que
/// `floor` si se provee).
async fn fetch_events_since(
    repo: &str,
    since: DateTime<Utc>,
    floor: Option<DateTime<Utc>>,
) -> Result<Vec<DateTime<Utc>>, String> {
    let mut all = Vec::new();
    for page in 1..=MAX_PAGES {
        let url = format!(
            "{}/repos/{}/events?per_page={}&page={}&since={}",
            GITHUB_API,
            repo,
            PAGE_SIZE,
            page,
            since.format("%Y-%m-%dT%H:%M:%SZ")
        );
        let body = http_get_json(&url).await?;
        let times = parse_event_times(&body);
        if times.is_empty() {
            break;
        }
        let mut older_than_floor = false;
        for t in &times {
            if let Some(f) = floor {
                if *t < f {
                    older_than_floor = true;
                }
            }
            all.push(*t);
        }
        if older_than_floor || times.len() < PAGE_SIZE as usize {
            break;
        }
    }
    Ok(all)
}

#[async_trait::async_trait]
impl Oracle for CodeGithubActivity {
    fn id(&self) -> &'static str {
        "code_github_activity"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "GH_ACTIVITY"
    }

    fn delay_secs(&self) -> i64 {
        26 * 3600 // ventana 24h + 2h buffer
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_GH_ACTIVITY_MIN_INTERVAL_SECS").unwrap_or(43200))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let now = Utc::now();
        let win_start = now - Duration::hours(24);
        let mut specs = Vec::new();
        for repo in repos() {
            let times = match fetch_events_since(&repo, win_start, None).await {
                Ok(t) => t,
                Err(e) => {
                    warn_skip(self.id(), &format!("events {}", repo), &e);
                    continue;
                }
            };
            let count = count_in_window(&times, win_start, now);
            if count <= 0.0 {
                continue; // repo sin actividad → sin señal
            }
            let mut features = HashMap::new();
            features.insert("events_24h".to_string(), count);
            features.insert("events_per_hour".to_string(), count / 24.0);

            let mut meta = HashMap::new();
            meta.insert("repo".to_string(), repo.clone());
            meta.insert("win_start_iso".to_string(), win_start.to_rfc3339());
            // La ventana a predecir empieza en `now` y dura 24h.
            meta.insert("win_end_iso".to_string(), (now + Duration::hours(24)).to_rfc3339());
            meta.insert("predict_at".to_string(), now.to_rfc3339());

            specs.push(PredictionSpec {
                key: format!("activity_{}", repo.replace('/', "_")),
                reference_value: count,
                features,
                meta,
                resolve_at: Some(now + Duration::hours(26)),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let repo = pending
            .meta
            .get("repo")
            .cloned()
            .ok_or("gh_activity: missing meta.repo")?;
        let win_start_s = meta_get(pending, "win_end_iso")
            .ok_or("gh_activity: missing meta.win_end_iso")?;
        // La ventana a medir es [predict_at, predict_at+24h] =
        // [win_end_iso - 24h, win_end_iso]. Reconstruir desde predict_at.
        let predict_at_s = meta_get(pending, "predict_at")
            .ok_or("gh_activity: missing meta.predict_at")?;
        let win_start = DateTime::parse_from_rfc3339(predict_at_s)
            .map(|d| d.with_timezone(&Utc))
            .map_err(|e| format!("gh_activity: bad predict_at: {}", e))?;
        let win_end = DateTime::parse_from_rfc3339(win_start_s)
            .map(|d| d.with_timezone(&Utc))
            .map_err(|e| format!("gh_activity: bad win_end_iso: {}", e))?;
        let times = fetch_events_since(&repo, win_start, Some(win_start - Duration::hours(1))).await?;
        Ok(count_in_window(&times, win_start, win_end))
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Eventos en la ventana: baseline = total de la ventana previa.
        Some(pending.reference_value)
    }
}
