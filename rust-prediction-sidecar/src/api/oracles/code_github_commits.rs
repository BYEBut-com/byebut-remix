//! Oracle: `code_github_commits` — commits semanales por repo
//! (GitHub `stats/commit_activity`, API pública, sin key — 60 req/h).
//!
//! Endpoint: `api.github.com/repos/{owner}/{name}/stats/commit_activity`
//! → array de 52 semanas `[{days:[7], total, week}]` donde `week` es el
//! unix timestamp del lunes UTC. La ÚLTIMA entrada es la semana en curso
//! (parcial) — las demás están completas.
//!
//! Scalar: **commits totales en la semana target** (f64).
//!   - predict: target = PRÓXIMA semana completa (la que arranca el
//!     lunes siguiente al actual). reference_value = total de la última
//!     semana completa (W-1).
//!   - features: total W-1, media de últimas 4 semanas completas,
//!     std, ritmo diario.
//!   - resolve_at = lunes siguiente al fin de target + 1d (cuando la
//!     semana target ya figura como completa en la API).
//!   - resolve: re-fetch → busca `week == target_week` → total.
//! DomainType::SoftwareEngineering.
//!
//! Config: `BYEBUT_ORACLE_GH_COMMITS_ENABLED`, `BYEBUT_GH_COMMITS_REPOS`
//! (default mismos 4 que code_github_repos), `BYEBUT_GH_COMMITS_MIN_INTERVAL_SECS`
//! (86400).

use std::collections::HashMap;

use chrono::{Datelike, Duration, TimeZone, Utc};

use crate::api::oracles::{
    env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const GITHUB_API: &str = "https://api.github.com";

pub struct CodeGithubCommits;

fn repos() -> Vec<String> {
    env_string(
        "BYEBUT_GH_COMMITS_REPOS",
        "rust-lang/rust,tokio-rs/tokio,vercel/next.js,facebook/react",
    )
    .split(',')
    .map(|s| s.trim().to_string())
    .filter(|s| !s.is_empty())
    .collect()
}

/// Parsea commit_activity → Vec<(week_unix, total)> ordenado asc.
pub fn parse_weeks(body: &serde_json::Value) -> Result<Vec<(i64, f64)>, String> {
    let arr = body
        .as_array()
        .ok_or_else(|| "commit_activity: not an array".to_string())?;
    let mut out = Vec::new();
    for w in arr {
        let week = w.get("week").and_then(|v| v.as_i64()).unwrap_or(0);
        let total = w.get("total").and_then(|v| v.as_f64()).unwrap_or(-1.0);
        if week > 0 && total >= 0.0 {
            out.push((week, total));
        }
    }
    out.sort_by_key(|(w, _)| *w);
    Ok(out)
}

/// Lunes 00:00 UTC de la semana que contiene `d`.
fn week_start(d: chrono::NaiveDate) -> chrono::NaiveDate {
    // weekday(): Mon=0..Sun=6 en chrono Datelike::weekday → num_days_from_monday
    d - Duration::days(d.weekday().num_days_from_monday() as i64)
}

#[async_trait::async_trait]
impl Oracle for CodeGithubCommits {
    fn id(&self) -> &'static str {
        "code_github_commits"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "GH_COMMITS"
    }

    fn delay_secs(&self) -> i64 {
        14 * 86400
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_GH_COMMITS_MIN_INTERVAL_SECS").unwrap_or(86400))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let now = Utc::now();
        let today = now.date_naive();
        let cur_week_start = week_start(today);
        // Target = semana siguiente a la en curso (la más lejana completa predecible).
        let target_start = cur_week_start + Duration::days(7);
        let target_unix = target_start
            .and_hms_opt(0, 0, 0)
            .map(|d| Utc.from_utc_datetime(&d).timestamp())
            .unwrap_or(0);
        // resolve: cuando target + 7d ya es historia → +1d buffer.
        let resolve_at = (target_start + Duration::days(8))
            .and_hms_opt(0, 0, 0)
            .map(|d| Utc.from_utc_datetime(&d));

        let mut specs = Vec::new();
        for repo in repos() {
            let url = format!("{}/repos/{}/stats/commit_activity", GITHUB_API, repo);
            let body = match http_get_json(&url).await {
                Ok(b) => b,
                Err(e) => {
                    warn_skip(self.id(), &format!("commit_activity {}", repo), &e);
                    continue;
                }
            };
            let weeks = match parse_weeks(&body) {
                Ok(w) => w,
                Err(e) => {
                    warn_skip(self.id(), &format!("parse {}", repo), &e);
                    continue;
                }
            };
            // Semanas completas: todas menos la última (en curso).
            let complete: Vec<(i64, f64)> = weeks[..weeks.len().saturating_sub(1)].to_vec();
            if complete.is_empty() {
                continue;
            }
            let last_complete_total = complete.last().map(|(_, t)| *t).unwrap_or(0.0);
            let last4: Vec<f64> = complete.iter().rev().take(4).map(|(_, t)| *t).collect();
            let mean4 = last4.iter().sum::<f64>() / last4.len() as f64;
            let std4 = if last4.len() > 1 {
                (last4.iter().map(|v| (v - mean4).powi(2)).sum::<f64>() / last4.len() as f64).sqrt()
            } else {
                0.0
            };

            let mut features = HashMap::new();
            features.insert("last_complete_week_commits".to_string(), last_complete_total);
            features.insert("mean_4w".to_string(), mean4);
            features.insert("std_4w".to_string(), std4);
            features.insert("commits_per_day".to_string(), mean4 / 7.0);

            let mut meta = HashMap::new();
            meta.insert("repo".to_string(), repo.clone());
            meta.insert("target_week".to_string(), target_unix.to_string());

            specs.push(PredictionSpec {
                key: format!("commits_{}", repo.replace('/', "_")),
                reference_value: last_complete_total,
                features,
                meta,
                resolve_at,
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let repo = pending
            .meta
            .get("repo")
            .cloned()
            .ok_or("gh_commits: missing meta.repo")?;
        let target_week: i64 = pending
            .meta
            .get("target_week")
            .and_then(|s| s.parse().ok())
            .ok_or("gh_commits: missing/bad meta.target_week")?;
        let url = format!("{}/repos/{}/stats/commit_activity", GITHUB_API, repo);
        let body = http_get_json(&url).await?;
        let weeks = parse_weeks(&body)?;
        weeks
            .iter()
            .find(|(w, _)| *w == target_week)
            .map(|(_, t)| *t)
            .ok_or_else(|| format!("gh_commits: week {} aún no publicada para {}", target_week, repo))
    }

    fn scalar_prediction(&self, pending: &PendingOutcome) -> Option<f64> {
        // Commits de la semana: baseline = total de la última semana.
        Some(pending.reference_value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;
    use serde_json::json;

    #[test]
    fn parses_weeks_sorted() {
        let body = json!([
            {"days":[0,0,0,0,0,0,0],"total":3,"week":1765000000},
            {"days":[1,1,1,1,1,1,1],"total":7,"week":1765600000}
        ]);
        let w = parse_weeks(&body).unwrap();
        assert_eq!(w.len(), 2);
        assert_eq!(w[0].1, 3.0);
        assert_eq!(w[1].1, 7.0);
    }

    #[test]
    fn week_start_is_monday() {
        // 2026-12-09 es miércoles → lunes = 2026-12-07
        let d = NaiveDate::from_ymd_opt(2026, 12, 9).unwrap();
        let ws = week_start(d);
        assert_eq!(ws, NaiveDate::from_ymd_opt(2026, 12, 7).unwrap());
        assert_eq!(ws.weekday().num_days_from_monday(), 0);
    }
}
