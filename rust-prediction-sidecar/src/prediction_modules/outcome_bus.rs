//! OutcomeBus — Contrato común para emitir outcomes hacia `learning_engine`.
//!
//! Unifica la construcción de `PredictionExecutionRecord` desde los 4 streams
//! (`BusinessOracle`, `ViabilityOracle`, `DevOutcome`, `SelfPlay`) preservando
//! `source_stream` en atribución (`method_id` + `features["source_stream_code"]`)
//! sin fusionar grids de predicción con métricas de negocio.

use std::collections::{BTreeMap, HashMap};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::api::domain_predictors::learning_engine_shared;
use crate::prediction_modules::domain_type::DomainType;
use crate::prediction_modules::learning_engine::{
    EnsembleMember, OutcomePair, PredictionExecutionRecord,
};

/// Stream de origen de un outcome resuelto.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OutcomeStream {
    BusinessOracle,
    ViabilityOracle,
    DevOutcome,
    SelfPlay,
    /// Escenarios de simulación (`/api/v1/simulations/*/outcome`) — sus
    /// records llegaban con `method_id:"ensemble"` pelado y contaminaban
    /// las stats del ensemble real.
    Simulation,
    /// Feedback genérico (`/learning/feedback`, `/learning/feedback-scalar`)
    /// — el caller declara `method_id` propio; solo se estampa el código
    /// de stream, sin prefijar method_id (no es un productor conocido).
    External,
    /// Niche Probe — outcomes de series scrapeadas on-demand
    /// (`/api/v1/niche/*`): el "actual" se obtiene re-scrapeando la
    /// misma fuente, no de una API de ground truth ni de reporte humano.
    NicheProbe,
}

impl OutcomeStream {
    pub fn as_str(&self) -> &'static str {
        match self {
            OutcomeStream::BusinessOracle => "business_oracle",
            OutcomeStream::ViabilityOracle => "viability_oracle",
            OutcomeStream::DevOutcome => "dev_outcome",
            OutcomeStream::SelfPlay => "self_play",
            OutcomeStream::Simulation => "simulation",
            OutcomeStream::External => "external",
            OutcomeStream::NicheProbe => "niche_probe",
        }
    }

    pub fn code(&self) -> f64 {
        match self {
            OutcomeStream::BusinessOracle => 1.0,
            OutcomeStream::ViabilityOracle => 2.0,
            OutcomeStream::DevOutcome => 3.0,
            OutcomeStream::SelfPlay => 4.0,
            OutcomeStream::Simulation => 5.0,
            OutcomeStream::External => 6.0,
            OutcomeStream::NicheProbe => 7.0,
        }
    }

    /// Si el stream es un productor conocido, el `method_id` del record se
    /// prefija con `<stream>:` para atribución (salvo que ya lo tenga).
    /// `External` no prefija: el method_id es el claim del caller.
    fn prefixes_method_id(&self) -> bool {
        !matches!(self, OutcomeStream::External)
    }

    /// Inverso de `code()`: stream por `features["source_stream_code"]`.
    pub fn from_code(code: f64) -> Option<OutcomeStream> {
        OutcomeStream::all().into_iter().find(|s| s.code() == code)
    }

    /// Inverso de `as_str()`: stream por prefijo de `method_id`.
    pub fn from_prefix(prefix: &str) -> Option<OutcomeStream> {
        OutcomeStream::all().into_iter().find(|s| s.as_str() == prefix)
    }

    fn all() -> [OutcomeStream; 7] {
        [
            OutcomeStream::BusinessOracle,
            OutcomeStream::ViabilityOracle,
            OutcomeStream::DevOutcome,
            OutcomeStream::SelfPlay,
            OutcomeStream::Simulation,
            OutcomeStream::External,
            OutcomeStream::NicheProbe,
        ]
    }
}

/// ¿El method_id ya lleva prefijo de algún stream conocido?
/// (`business_oracle:x`, `dev_outcome:ensemble@oracle`, ...)
fn has_stream_prefix(method_id: &str) -> bool {
    OutcomeStream::all()
        .iter()
        .any(|s| method_id.starts_with(&format!("{}:", s.as_str())))
}

/// Envelope común para despachar cualquier outcome al `learning_engine`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutcomeEnvelope {
    pub source_stream: OutcomeStream,
    pub prediction_id: Uuid,
    pub domain: DomainType,
    pub predicted_impact: f64,
    pub actual_impact: f64,
    pub predicted_cost: f64,
    pub actual_cost: f64,
    pub predicted_time_hours: f64,
    pub actual_time_hours: f64,
    pub confidence_pct: f64,
    pub was_successful: bool,
    pub executed_at: DateTime<Utc>,
    pub method_id: Option<String>,
    pub features: HashMap<String, f64>,
    pub ensemble_members: Vec<EnsembleMember>,
    pub outcomes: BTreeMap<String, OutcomePair>,
}

impl OutcomeEnvelope {
    /// Convierte el envelope en `PredictionExecutionRecord` preservando `source_stream`
    /// en `method_id` y `features["source_stream_code"]`.
    pub fn to_execution_record(self) -> PredictionExecutionRecord {
        let stream_prefix = self.source_stream.as_str();
        let attributed_method_id = match self.method_id {
            Some(m) if !m.is_empty() => {
                if m.starts_with(stream_prefix) {
                    Some(m)
                } else {
                    Some(format!("{}:{}", stream_prefix, m))
                }
            }
            _ => Some(stream_prefix.to_string()),
        };

        let mut features = self.features;
        features.insert("source_stream_code".to_string(), self.source_stream.code());

        let mut record = PredictionExecutionRecord {
            prediction_id: self.prediction_id,
            domain: self.domain,
            predicted_impact: self.predicted_impact,
            actual_impact: self.actual_impact,
            predicted_cost: self.predicted_cost,
            actual_cost: self.actual_cost,
            predicted_time_hours: self.predicted_time_hours,
            actual_time_hours: self.actual_time_hours,
            confidence_pct: self.confidence_pct,
            was_successful: self.was_successful,
            executed_at: self.executed_at,
            method_id: attributed_method_id,
            features,
            ensemble_members: self.ensemble_members,
            outcomes: BTreeMap::new(),
        };

        for (dim, pair) in self.outcomes {
            record.set_outcome(&dim, pair.predicted, pair.actual);
        }

        record
    }
}

/// Confirmación estructurada del despacho de un outcome.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OutcomeDispatchAck {
    pub prediction_id: Uuid,
    pub source_stream: OutcomeStream,
    pub domain: DomainType,
    pub was_successful: bool,
    pub dispatched_at: DateTime<Utc>,
}

/// Despacha un `OutcomeEnvelope` al `learning_engine_shared()` y devuelve confirmación.
pub fn dispatch_outcome(envelope: OutcomeEnvelope) -> OutcomeDispatchAck {
    let ack = OutcomeDispatchAck {
        prediction_id: envelope.prediction_id,
        source_stream: envelope.source_stream,
        domain: envelope.domain,
        was_successful: envelope.was_successful,
        dispatched_at: Utc::now(),
    };
    let record = envelope.to_execution_record();
    learning_engine_shared().record_execution(record);
    ack
}

/// Estampa la atribución de stream sobre un record ya construido:
/// `features["source_stream_code"]` (si falta) y prefijo `<stream>:` en
/// `method_id` cuando el stream es productor conocido y el method_id no
/// tiene ya prefijo de stream. Pura — testeable sin tocar el engine.
pub(crate) fn stamp_attribution(stream: OutcomeStream, record: &mut PredictionExecutionRecord) {
    record
        .features
        .entry("source_stream_code".to_string())
        .or_insert(stream.code());

    if stream.prefixes_method_id() && !has_stream_prefix_opt(record.method_id.as_deref()) {
        record.method_id = Some(match record.method_id.take() {
            Some(m) if !m.is_empty() => format!("{}:{}", stream.as_str(), m),
            _ => stream.as_str().to_string(),
        });
    }
}

/// Punto único de ingesta para records que NO vienen de un `OutcomeEnvelope`
/// (simulations, feedback genérico). Estampa la atribución de stream
/// (`source_stream_code` + prefijo de `method_id` si el stream es productor
/// conocido) y despacha al `learning_engine_shared()`.
pub fn dispatch_record(
    stream: OutcomeStream,
    mut record: PredictionExecutionRecord,
) -> OutcomeDispatchAck {
    let ack = OutcomeDispatchAck {
        prediction_id: record.prediction_id,
        source_stream: stream,
        domain: record.domain,
        was_successful: record.was_successful,
        dispatched_at: Utc::now(),
    };

    stamp_attribution(stream, &mut record);
    learning_engine_shared().record_execution(record);
    ack
}

fn has_stream_prefix_opt(method_id: Option<&str>) -> bool {
    method_id.map(has_stream_prefix).unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_envelope(stream: OutcomeStream, method_id: Option<&str>) -> OutcomeEnvelope {
        let mut outcomes = BTreeMap::new();
        outcomes.insert(
            "mrr_usd".to_string(),
            OutcomePair {
                predicted: 1200.0,
                actual: 1250.0,
            },
        );
        OutcomeEnvelope {
            source_stream: stream,
            prediction_id: Uuid::new_v4(),
            domain: DomainType::Monetization,
            predicted_impact: 1200.0,
            actual_impact: 1250.0,
            predicted_cost: 0.0,
            actual_cost: 0.0,
            predicted_time_hours: 0.0,
            actual_time_hours: 0.0,
            confidence_pct: 82.0,
            was_successful: true,
            executed_at: Utc::now(),
            method_id: method_id.map(str::to_string),
            features: HashMap::new(),
            ensemble_members: Vec::new(),
            outcomes,
        }
    }

    #[test]
    fn to_execution_record_preserves_stream_attribution_for_all_streams() {
        let cases = [
            (OutcomeStream::BusinessOracle, "manual", "business_oracle:manual", 1.0),
            (OutcomeStream::ViabilityOracle, "viability_oracle:xgb", "viability_oracle:xgb", 2.0),
            (OutcomeStream::DevOutcome, "ensemble@github", "dev_outcome:ensemble@github", 3.0),
            (OutcomeStream::SelfPlay, "timing_stats", "self_play:timing_stats", 4.0),
        ];

        for (stream, input_method, expected_method, expected_code) in cases {
            let env = sample_envelope(stream, Some(input_method));
            let rec = env.to_execution_record();
            assert_eq!(rec.method_id.as_deref(), Some(expected_method));
            assert_eq!(rec.features.get("source_stream_code"), Some(&expected_code));
            assert!(rec.outcomes.contains_key("mrr_usd"));
        }
    }

    #[test]
    fn to_execution_record_handles_empty_or_none_method_id() {
        let rec_none = sample_envelope(OutcomeStream::BusinessOracle, None).to_execution_record();
        assert_eq!(rec_none.method_id.as_deref(), Some("business_oracle"));

        let rec_empty = sample_envelope(OutcomeStream::SelfPlay, Some("")).to_execution_record();
        assert_eq!(rec_empty.method_id.as_deref(), Some("self_play"));
    }

    fn sample_record(method_id: Option<&str>) -> PredictionExecutionRecord {
        let mut outcomes = BTreeMap::new();
        outcomes.insert(
            "mrr_usd".to_string(),
            OutcomePair {
                predicted: 1.0,
                actual: 1.0,
            },
        );
        PredictionExecutionRecord {
            prediction_id: Uuid::new_v4(),
            domain: DomainType::Monetization,
            predicted_impact: 1.0,
            actual_impact: 1.0,
            predicted_cost: 0.0,
            actual_cost: 0.0,
            predicted_time_hours: 0.0,
            actual_time_hours: 0.0,
            confidence_pct: 50.0,
            was_successful: true,
            executed_at: Utc::now(),
            method_id: method_id.map(str::to_string),
            features: HashMap::new(),
            ensemble_members: Vec::new(),
            outcomes,
        }
    }

    #[test]
    fn stamp_attribution_simulation_prefixes_ensemble_method() {
        // Caso real: simulations.rs mandaba method_id "ensemble" pelado →
        // contaminaba las stats del ensemble real.
        let mut rec = sample_record(Some("ensemble"));
        stamp_attribution(OutcomeStream::Simulation, &mut rec);
        assert_eq!(rec.method_id.as_deref(), Some("simulation:ensemble"));
        assert_eq!(rec.features.get("source_stream_code"), Some(&5.0));
    }

    #[test]
    fn stamp_attribution_external_keeps_caller_method_id() {
        let mut rec = sample_record(Some("stats_ema"));
        stamp_attribution(OutcomeStream::External, &mut rec);
        assert_eq!(rec.method_id.as_deref(), Some("stats_ema"));
        assert_eq!(rec.features.get("source_stream_code"), Some(&6.0));
    }

    #[test]
    fn stamp_attribution_does_not_double_prefix_or_clobber_code() {
        let mut rec = sample_record(Some("dev_outcome:ensemble@github"));
        rec.features
            .insert("source_stream_code".to_string(), 3.0);
        stamp_attribution(OutcomeStream::DevOutcome, &mut rec);
        assert_eq!(rec.method_id.as_deref(), Some("dev_outcome:ensemble@github"));
        assert_eq!(rec.features.get("source_stream_code"), Some(&3.0));

        let mut rec2 = sample_record(None);
        stamp_attribution(OutcomeStream::SelfPlay, &mut rec2);
        assert_eq!(rec2.method_id.as_deref(), Some("self_play"));
    }

    #[test]
    fn has_stream_prefix_detects_known_prefixes() {
        assert!(has_stream_prefix("business_oracle:manual"));
        assert!(has_stream_prefix("dev_outcome:ensemble@github"));
        assert!(has_stream_prefix("simulation:ensemble"));
        assert!(has_stream_prefix("external:x"));
        assert!(!has_stream_prefix("ensemble"));
        assert!(!has_stream_prefix("scalar_feedback"));
        assert!(!has_stream_prefix("business_oraclex:y")); // sin ':' boundary
    }
}
