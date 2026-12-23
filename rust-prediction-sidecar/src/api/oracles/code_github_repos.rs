//! Oracle: `code_github_repos` — crecimiento de métricas de repos de
//! GitHub (API REST pública, sin key — 60 req/hora por IP, alcanza
//! porque la cadencia es diaria).
//!
//! Endpoint: `api.github.com/repos/{owner}/{name}`
//! → `stargazers_count`, `forks_count`, `open_issues_count`,
//!   `subscribers_count`, `size`.
//!
//! Scalar: **delta de stargazers en la ventana predict→resolve**
//! (`actual = stars_now - stars_at_predict`). Mismo patrón delta que
//! `code_crates_downloads`: contadores acumulados → el label honesto
//! es el crecimiento, no el total.
//!   - predict: 1 spec por repo. reference_value = stargazers_count;
//!     features: stars, forks, open_issues, subscribers, size.
//!   - resolve_at = now + 7d.
//!   - resolve: re-fetch → actual = stars_now - reference_value.
//! DomainType::SoftwareEngineering — pulso del ecosistema: qué repos
//! atraen contribuidores (señal para tech radar / selección de stack).
//!
//! Config: `BYEBUT_ORACLE_GITHUB_ENABLED`, `BYEBUT_GITHUB_REPOS`
//! ("rust-lang/rust,tokio-rs/tokio,vercel/next.js,facebook/react"),
//! `BYEBUT_GITHUB_WINDOW_SECS` (604800), `BYEBUT_GITHUB_MIN_INTERVAL_SECS`
//! (86400), `BYEBUT_GITHUB_TOKEN` (opcional — sube rate limit a 5000/h).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const GITHUB_API: &str = "https://api.github.com";

pub struct CodeGithubRepos;

fn window_secs() -> i64 {
    env_i64("BYEBUT_GITHUB_WINDOW_SECS", 604800)
}

fn repos() -> Vec<String> {
    env_string(
        "BYEBUT_GITHUB_REPOS",
        "rust-lang/rust,tokio-rs/tokio,vercel/next.js,facebook/react",
    )
    .split(',')
    .map(|s| s.trim().to_string())
    .filter(|s| !s.is_empty())
    .collect()
}

/// GET repo → métricas. Soporta `BYEBUT_GITHUB_TOKEN` opcional.
pub async fn fetch_repo(full_name: &str) -> Result<(f64, f64, f64, f64), String> {
    let url = format!("{}/repos/{}", GITHUB_API, full_name);
    // http_get_json no permite headers custom → reqwest directo solo
    // cuando hay token; sin token el client compartido alcanza.
    let body = if let Ok(token) = std::env::var("BYEBUT_GITHUB_TOKEN") {
        let token = token.trim().to_string();
        if token.is_empty() {
            http_get_json(&url).await?
        } else {
            let client = reqwest::Client::builder()
                .timeout(std::time::Duration::from_millis(10_000))
                .user_agent("byebut-prediction-sidecar/0.1 (outcome-oracles)")
                .build()
                .map_err(|e| e.to_string())?;
            let resp = client
                .get(&url)
                .header("Authorization", format!("Bearer {}", token))
                .header("Accept", "application/vnd.github+json")
                .send()
                .await
                .map_err(|e| format!("github net: {}", e))?;
            let status = resp.status();
            let text = resp.text().await.map_err(|e| e.to_string())?;
            if !status.is_success() {
                return Err(format!("github http {} — {:.200}", status, text));
            }
            serde_json::from_str(&text).map_err(|e| format!("github json: {}", e))?
        }
    } else {
        http_get_json(&url).await?
    };
    let get = |k: &str| body.get(k).and_then(|v| v.as_f64()).unwrap_or(0.0);
    Ok((
        get("stargazers_count"),
        get("forks_count"),
        get("open_issues_count"),
        get("subscribers_count"),
    ))
}

#[async_trait::async_trait]
impl Oracle for CodeGithubRepos {
    fn id(&self) -> &'static str {
        "code_github_repos"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "GITHUB"
    }

    fn delay_secs(&self) -> i64 {
        window_secs()
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_GITHUB_MIN_INTERVAL_SECS").unwrap_or(86400))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let win = window_secs();
        let mut specs = Vec::new();
        for repo in repos() {
            let (stars, forks, issues, subs) = match fetch_repo(&repo).await {
                Ok(m) => m,
                Err(e) => {
                    warn_skip(self.id(), &format!("github fetch {}", repo), &e);
                    continue;
                }
            };
            let mut features = HashMap::new();
            features.insert("stars".to_string(), stars);
            features.insert("forks".to_string(), forks);
            features.insert("open_issues".to_string(), issues);
            features.insert("subscribers".to_string(), subs);
            features.insert("window_days".to_string(), (win / 86400) as f64);
            features.insert("stars_per_day".to_string(), stars / 3650.0); // orden de magnitud

            let mut meta = HashMap::new();
            meta.insert("repo".to_string(), repo.clone());

            specs.push(PredictionSpec {
                key: format!("gh_{}", repo.replace('/', "_")),
                reference_value: stars,
                features,
                meta,
                resolve_at: Some(chrono::Utc::now() + chrono::Duration::seconds(win)),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let repo = pending
            .meta
            .get("repo")
            .cloned()
            .ok_or("github: missing meta.repo")?;
        let (stars_now, _, _, _) = fetch_repo(&repo).await?;
        // actual = delta de stars en la ventana (contadores acumulados).
        Ok((stars_now - pending.reference_value).max(0.0))
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // El scalar es el delta de stars en la ventana: baseline 0.
        Some(0.0)
    }
}
