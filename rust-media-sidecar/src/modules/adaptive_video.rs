//! Adaptive video profiles applied to the sovereign MP4 renderer.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::sync::{Arc, RwLock};
use uuid::Uuid;

const MAX_RECORDED_JOBS: usize = 50;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptiveVideoConfig {
    pub resolution: String,
    pub quality: String,
    pub fps: u32,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct AdaptiveVideoRequest {
    pub prompt: String,
    pub confidence_score: Option<f64>,
    pub duration_seconds: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptiveVideoResult {
    pub job_id: Uuid,
    pub status: String,
    pub prompt: String,
    pub adapted_config: AdaptiveVideoConfig,
    pub duration_seconds: u64,
    pub adaptation_source: String,
    pub adaptation_reason: String,
    pub created_at: DateTime<Utc>,
    pub execution_time_ms: u64,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdaptiveVideoJobSummary {
    pub job_id: Uuid,
    pub status: String,
    pub adapted_config: AdaptiveVideoConfig,
    pub duration_seconds: u64,
    pub adaptation_source: String,
    pub created_at: DateTime<Utc>,
    pub execution_time_ms: u64,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Default)]
pub struct AdaptiveVideoEngine {
    jobs: Arc<RwLock<VecDeque<AdaptiveVideoJobSummary>>>,
}

impl AdaptiveVideoEngine {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn adapt_config(confidence_score: Option<f64>) -> (AdaptiveVideoConfig, String, String) {
        match confidence_score {
            Some(score) if score >= 0.8 => (
                AdaptiveVideoConfig {
                    resolution: "1920x1080".to_string(),
                    quality: "cinematic".to_string(),
                    fps: 24,
                },
                "client_confidence_score".to_string(),
                "Se aplicó el perfil cinematográfico para el puntaje indicado.".to_string(),
            ),
            Some(score) if score >= 0.6 => (
                AdaptiveVideoConfig {
                    resolution: "1280x720".to_string(),
                    quality: "standard".to_string(),
                    fps: 15,
                },
                "client_confidence_score".to_string(),
                "Se aplicó el perfil estándar para el puntaje indicado.".to_string(),
            ),
            Some(_) => (
                AdaptiveVideoConfig {
                    resolution: "854x480".to_string(),
                    quality: "draft".to_string(),
                    fps: 8,
                },
                "client_confidence_score".to_string(),
                "Se aplicó el perfil de bajo consumo para el puntaje indicado.".to_string(),
            ),
            None => (
                AdaptiveVideoConfig {
                    resolution: "1280x720".to_string(),
                    quality: "standard".to_string(),
                    fps: 15,
                },
                "default_profile".to_string(),
                "No se recibió un puntaje; se aplicó el perfil estándar.".to_string(),
            ),
        }
    }

    pub fn record_job(&self, job: AdaptiveVideoJobSummary) -> Result<(), &'static str> {
        let mut jobs = self
            .jobs
            .write()
            .map_err(|_| "adaptive job registry lock poisoned")?;
        jobs.push_front(job);
        jobs.truncate(MAX_RECORDED_JOBS);
        Ok(())
    }

    pub fn get_jobs(&self) -> Result<Vec<AdaptiveVideoJobSummary>, &'static str> {
        self.jobs
            .read()
            .map(|jobs| jobs.iter().cloned().collect())
            .map_err(|_| "adaptive job registry lock poisoned")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn confidence_thresholds_select_renderer_profiles() {
        let (low, _, _) = AdaptiveVideoEngine::adapt_config(Some(0.59));
        let (standard, _, _) = AdaptiveVideoEngine::adapt_config(Some(0.6));
        let (cinematic, _, _) = AdaptiveVideoEngine::adapt_config(Some(0.8));

        assert_eq!(
            (low.quality.as_str(), low.resolution.as_str(), low.fps),
            ("draft", "854x480", 8)
        );
        assert_eq!(
            (
                standard.quality.as_str(),
                standard.resolution.as_str(),
                standard.fps
            ),
            ("standard", "1280x720", 15)
        );
        assert_eq!(
            (
                cinematic.quality.as_str(),
                cinematic.resolution.as_str(),
                cinematic.fps
            ),
            ("cinematic", "1920x1080", 24)
        );
    }

    #[test]
    fn missing_confidence_uses_standard_without_claiming_prediction() {
        let (config, source, _) = AdaptiveVideoEngine::adapt_config(None);

        assert_eq!(config.quality, "standard");
        assert_eq!(source, "default_profile");
    }

    #[test]
    fn job_history_is_newest_first_and_bounded() {
        let engine = AdaptiveVideoEngine::new();
        for index in 0..MAX_RECORDED_JOBS + 1 {
            engine
                .record_job(AdaptiveVideoJobSummary {
                    job_id: Uuid::new_v4(),
                    status: "completed".to_string(),
                    adapted_config: AdaptiveVideoEngine::adapt_config(None).0,
                    duration_seconds: 1,
                    adaptation_source: index.to_string(),
                    created_at: Utc::now(),
                    execution_time_ms: 1,
                    width: 1280,
                    height: 720,
                })
                .expect("job can be recorded");
        }

        let jobs = engine.get_jobs().expect("job history can be read");
        assert_eq!(jobs.len(), MAX_RECORDED_JOBS);
        assert_eq!(jobs[0].adaptation_source, MAX_RECORDED_JOBS.to_string());
    }
}
