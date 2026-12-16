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
}

impl OutcomeStream {
    pub fn as_str(&self) -> &'static str {
        match self {
            OutcomeStream::BusinessOracle => "business_oracle",
            OutcomeStream::ViabilityOracle => "viability_oracle",
            OutcomeStream::DevOutcome => "dev_outcome",
            OutcomeStream::SelfPlay => "self_play",
        }
    }

    pub fn code(&self) -> f64 {
        match self {
            OutcomeStream::BusinessOracle => 1.0,
            OutcomeStream::ViabilityOracle => 2.0,
            OutcomeStream::DevOutcome => 3.0,
            OutcomeStream::SelfPlay => 4.0,
        }
    }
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
}
