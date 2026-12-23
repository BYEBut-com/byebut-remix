//! Oracle: `code_stackexchange` — crecimiento de preguntas en Stack
//! Exchange (API pública, sin key: 300 req/día; con `BYEBUT_STACKEXCHANGE_KEY`
//! sube a 10k/día).
//!
//! Endpoint: `api.stackexchange.com/2.3/info?site={site}` → `items[0]`
//! con `total_questions`, `questions_per_minute`, `answers_per_minute`,
//! `total_users`, `total_answers` — contadores acumulados de la red.
//!
//! Scalar: **delta de total_questions en la ventana predict→resolve**
//! (`actual = total_questions_now - total_questions_at_predict`). Mismo
//! patrón delta que `code_github_repos`: contadores acumulados → el
//! label honesto es el crecimiento de demanda de conocimiento dev.
//!   - predict: 1 spec por site. reference_value = total_questions.
//!   - resolve_at = now + 7d.
//!   - resolve: re-fetch → actual = delta.
//! DomainType::SoftwareEngineering — qué tan rápido crece la demanda de
//! respuestas (señal para tech radar y para agentes que responden código).
//!
//! Config: `BYEBUT_ORACLE_STACKEXCHANGE_ENABLED`,
//! `BYEBUT_SE_SITES` ("stackoverflow,unix"), `BYEBUT_SE_WINDOW_SECS`
//! (604800), `BYEBUT_SE_MIN_INTERVAL_SECS` (86400),
//! `BYEBUT_STACKEXCHANGE_KEY` (opcional — sube quota).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const SE_API: &str = "https://api.stackexchange.com/2.3";

pub struct CodeStackexchange;

fn window_secs() -> i64 {
    env_i64("BYEBUT_SE_WINDOW_SECS", 604800)
}

fn sites() -> Vec<String> {
    env_string("BYEBUT_SE_SITES", "stackoverflow")
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

/// GET /info?site=X → (total_questions, questions_per_minute,
/// answers_per_minute, total_users, total_answers).
pub async fn fetch_site_stats(site: &str) -> Result<(f64, f64, f64, f64, f64), String> {
    let mut url = format!("{}/info?site={}", SE_API, site);
    if let Ok(key) = std::env::var("BYEBUT_STACKEXCHANGE_KEY") {
        let key = key.trim();
        if !key.is_empty() {
            url.push_str(&format!("&key={}", key));
        }
    }
    let body = http_get_json(&url).await?;
    let item = body
        .get("items")
        .and_then(|i| i.as_array())
        .and_then(|a| a.first())
        .ok_or("stackexchange: empty items")?;
    let get = |k: &str| item.get(k).and_then(|v| v.as_f64()).unwrap_or(0.0);
    Ok((
        get("total_questions"),
        get("questions_per_minute"),
        get("answers_per_minute"),
        get("total_users"),
        get("total_answers"),
    ))
}

#[async_trait::async_trait]
impl Oracle for CodeStackexchange {
    fn id(&self) -> &'static str {
        "code_stackexchange"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "STACKEXCHANGE"
    }

    fn delay_secs(&self) -> i64 {
        window_secs()
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_SE_MIN_INTERVAL_SECS").unwrap_or(86400))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let win = window_secs();
        let mut specs = Vec::new();
        for site in sites() {
            let (total_q, q_per_min, a_per_min, users, answers) =
                match fetch_site_stats(&site).await {
                    Ok(m) => m,
                    Err(e) => {
                        warn_skip(self.id(), &format!("stackexchange fetch {}", site), &e);
                        continue;
                    }
                };
            let mut features = HashMap::new();
            features.insert("total_questions".to_string(), total_q);
            features.insert("questions_per_minute".to_string(), q_per_min);
            features.insert("answers_per_minute".to_string(), a_per_min);
            features.insert("total_users".to_string(), users);
            features.insert("total_answers".to_string(), answers);
            features.insert("window_days".to_string(), (win / 86400) as f64);
            // Ritmo implícito: preguntas/día según el contador de la red.
            features.insert("questions_per_day".to_string(), q_per_min * 1440.0);

            let mut meta = HashMap::new();
            meta.insert("site".to_string(), site.clone());

            specs.push(PredictionSpec {
                key: format!("se_{}", site),
                reference_value: total_q,
                features,
                meta,
                resolve_at: Some(chrono::Utc::now() + chrono::Duration::seconds(win)),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let site = pending
            .meta
            .get("site")
            .cloned()
            .ok_or("stackexchange: missing meta.site")?;
        let (total_q_now, _, _, _, _) = fetch_site_stats(&site).await?;
        // actual = delta de preguntas en la ventana (contadores acumulados).
        Ok((total_q_now - pending.reference_value).max(0.0))
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // El scalar es el delta de preguntas en la ventana: baseline 0.
        Some(0.0)
    }
}
