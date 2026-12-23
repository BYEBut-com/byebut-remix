//! Oracle: `code_hackernews` — pulso de discourse tech en Hacker News
//! (Algolia HN API, gratis sin key).
//!
//! Endpoint: `hn.algolia.com/api/v1/search?query={topic}&tags=story`
//! con `numericFilters=created_at_i>X,created_at_i<Y` y `hitsPerPage=0`
//! → `nbHits` = total exacto de stories que matchean en la ventana.
//!
//! Scalar: **cantidad de stories sobre {topic} creadas en la ventana
//! predict→resolve**. A diferencia de los oráculos delta, acá la ventana
//! es explícita (created_at_i), así que:
//!   - predict: cuenta stories del topic en los últimos 7d
//!     (reference_value) + features de volumen.
//!   - resolve_at = now + 7d. meta guarda `predict_ts` (unix).
//!   - resolve: nbHits de stories con created_at_i en (predict_ts, now].
//! DomainType::SoftwareEngineering — qué temas explotan en la
//! conversación dev global (señal para tech radar y contenido).
//!
//! Config: `BYEBUT_ORACLE_HACKERNEWS_ENABLED`, `BYEBUT_HN_TOPICS`
//! ("rust,typescript,ai,llm"), `BYEBUT_HN_WINDOW_SECS` (604800),
//! `BYEBUT_HN_MIN_INTERVAL_SECS` (21600 — 6h, Algolia aguanta).

use std::collections::HashMap;

use crate::api::oracles::{
    env_i64, env_opt_u64, env_string, http_get_json, warn_skip, Oracle, PendingOutcome,
    PredictionSpec,
};
use crate::prediction_modules::domain_type::DomainType;

const HN_ALGOLIA: &str = "https://hn.algolia.com/api/v1/search";

pub struct CodeHackernews;

fn window_secs() -> i64 {
    env_i64("BYEBUT_HN_WINDOW_SECS", 604800)
}

fn topics() -> Vec<String> {
    env_string("BYEBUT_HN_TOPICS", "rust,typescript,ai,llm")
        .split(',')
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty())
        .collect()
}

/// nbHits de stories del topic creadas en (from_ts, to_ts] unix.
async fn count_stories(topic: &str, from_ts: i64, to_ts: i64) -> Result<f64, String> {
    let url = format!(
        "{}?query={}&tags=story&hitsPerPage=0&numericFilters=created_at_i%3E{},created_at_i%3C={}",
        HN_ALGOLIA,
        urlencoding(topic),
        from_ts,
        to_ts
    );
    let body = http_get_json(&url).await?;
    Ok(body
        .get("nbHits")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0))
}

fn urlencoding(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c.to_string()
            } else {
                format!("%{:02X}", c as u32)
            }
        })
        .collect()
}

#[async_trait::async_trait]
impl Oracle for CodeHackernews {
    fn id(&self) -> &'static str {
        "code_hackernews"
    }

    fn domain(&self) -> DomainType {
        DomainType::SoftwareEngineering
    }

    fn env_key(&self) -> &'static str {
        "HACKERNEWS"
    }

    fn delay_secs(&self) -> i64 {
        window_secs()
    }

    fn min_create_interval_secs(&self) -> Option<u64> {
        Some(env_opt_u64("BYEBUT_HN_MIN_INTERVAL_SECS").unwrap_or(21600))
    }

    async fn predict(&self) -> Vec<PredictionSpec> {
        let win = window_secs();
        let now = chrono::Utc::now().timestamp();
        let win_start = now - win;
        let mut specs = Vec::new();
        for topic in topics() {
            // Baseline: stories de los últimos 7d (o la ventana configurada).
            let count_7d = match count_stories(&topic, win_start, now).await {
                Ok(c) => c,
                Err(e) => {
                    warn_skip(self.id(), &format!("hn count {}", topic), &e);
                    continue;
                }
            };
            // Contexto: volumen de los últimos 30d para features.
            let count_30d = count_stories(&topic, now - 30 * 86400, now)
                .await
                .unwrap_or(count_7d);

            let mut features = HashMap::new();
            features.insert("stories_window".to_string(), count_7d);
            features.insert("stories_30d".to_string(), count_30d);
            features.insert("window_days".to_string(), (win / 86400) as f64);
            features.insert("daily_rate".to_string(), count_7d / (win as f64 / 86400.0));

            let mut meta = HashMap::new();
            meta.insert("topic".to_string(), topic.clone());
            meta.insert("predict_ts".to_string(), now.to_string());

            specs.push(PredictionSpec {
                key: format!("hn_{}", topic.replace(' ', "_")),
                reference_value: count_7d,
                features,
                meta,
                resolve_at: Some(chrono::Utc::now() + chrono::Duration::seconds(win)),
            });
        }
        specs
    }

    async fn resolve(&self, pending: &PendingOutcome) -> Result<f64, String> {
        let topic = pending
            .meta
            .get("topic")
            .cloned()
            .ok_or("hackernews: missing meta.topic")?;
        let predict_ts: i64 = pending
            .meta
            .get("predict_ts")
            .and_then(|s| s.parse().ok())
            .ok_or("hackernews: missing meta.predict_ts")?;
        let now = chrono::Utc::now().timestamp();
        // Stories creadas DESPUÉS del predict (ventana predict→resolve).
        count_stories(&topic, predict_ts, now).await
    }

    fn scalar_prediction(&self, _pending: &PendingOutcome) -> Option<f64> {
        // El scalar es count de la ventana predict→resolve (minutos),
        // pero reference_value es count_7d — espacios distintos, no hay
        // baseline de persistencia honesto. Baseline "cero stories".
        Some(0.0)
    }
}
