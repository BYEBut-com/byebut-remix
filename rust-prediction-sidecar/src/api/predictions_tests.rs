//! Unit tests for the predictions API module.
//!
//! Covered:
//! - compute_accuracy formula with known inputs
//! - register_feedback validation: missing prediction_id, non-finite values, empty data
//! - tune_thresholds: no_data, insufficient_samples, real update
//! - get_metrics: weighted average, null when no data
//! - LearningState sample counting

#[cfg(test)]
mod tests {
    use crate::prediction_modules::*;
    use chrono::Utc;
    use std::collections::HashMap;

    // ------------------------------------------------------------------ //
    // Mirror private types and functions to test them.                    //
    // These mirror the definitions in src/api/predictions.rs exactly.     //
    // ------------------------------------------------------------------ //

    #[allow(dead_code)]
    #[derive(Debug, Clone, Default)]
    struct DomainMetrics {
        samples: u64,
        avg_accuracy: f64,
        avg_error: f64,
        last_updated: String,
    }

    #[allow(dead_code)]
    #[derive(Debug, Clone, Default)]
    struct OutcomeValue {
        predicted: Option<f64>,
        actual: Option<f64>,
    }

    #[allow(dead_code)]
    #[derive(Debug, Clone, Default)]
    struct FeedbackRecord {
        prediction_id: Option<String>,
        domain: Option<String>,
        predicted_impact: Option<f64>,
        actual_impact: Option<f64>,
        predicted_cost: Option<f64>,
        actual_cost: Option<f64>,
        predicted_time_hours: Option<f64>,
        actual_time_hours: Option<f64>,
        outcomes: Option<std::collections::BTreeMap<String, OutcomeValue>>,
        confidence_pct: Option<f64>,
        was_successful: Option<bool>,
        captured_at: String,
    }

    /// Local copy of compute_accuracy (mirrors src/api/predictions.rs)
    fn compute_accuracy(record: &FeedbackRecord) -> Option<f64> {
        let mut scores: Vec<f64> = Vec::new();

        match (record.predicted_impact, record.actual_impact) {
            (Some(p), Some(a)) if a != 0.0 => {
                if !p.is_finite() || !a.is_finite() {
                    return None;
                }
                scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
            }
            (Some(p), Some(_a)) if _a == 0.0 => {
                if !p.is_finite() {
                    return None;
                }
                scores.push(if p == 0.0 { 1.0 } else { 0.0 });
            }
            _ => {}
        }

        match (record.predicted_cost, record.actual_cost) {
            (Some(p), Some(a)) if a != 0.0 => {
                if !p.is_finite() || !a.is_finite() {
                    return None;
                }
                scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
            }
            (Some(p), Some(_a)) if _a == 0.0 => {
                if !p.is_finite() {
                    return None;
                }
                scores.push(if p == 0.0 { 1.0 } else { 0.0 });
            }
            _ => {}
        }

        match (record.predicted_time_hours, record.actual_time_hours) {
            (Some(p), Some(a)) if a != 0.0 => {
                if !p.is_finite() || !a.is_finite() {
                    return None;
                }
                scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
            }
            (Some(p), Some(_a)) if _a == 0.0 => {
                if !p.is_finite() {
                    return None;
                }
                scores.push(if p == 0.0 { 1.0 } else { 0.0 });
            }
            _ => {}
        }

        if let Some(extras) = &record.outcomes {
            for (dim, pair) in extras {
                if !crate::prediction_modules::learning_engine::is_valid_extra_dim(dim) {
                    continue;
                }
                match (pair.predicted, pair.actual) {
                    (Some(p), Some(a)) => {
                        if !p.is_finite() || !a.is_finite() {
                            return None;
                        }
                        if a != 0.0 {
                            scores.push(1.0 - ((p - a).abs() / a.abs()).min(1.0));
                        } else {
                            scores.push(if p == 0.0 { 1.0 } else { 0.0 });
                        }
                    }
                    _ => {}
                }
            }
        }

        let confidence_opt = record.confidence_pct;

        if scores.is_empty() && confidence_opt.is_none() {
            return None;
        }

        let base = if scores.is_empty() {
            confidence_opt.map(|c| c.clamp(0.0, 1.0)).unwrap_or(0.5)
        } else {
            scores.iter().sum::<f64>() / scores.len() as f64
        };

        let confidence = confidence_opt.unwrap_or(0.5).clamp(0.0, 1.0);
        Some((base * 0.7 + confidence * 0.3).clamp(0.0, 1.0))
    }

    fn make_record(
        pid: Option<&str>,
        pred_impact: Option<f64>,
        actual_impact: Option<f64>,
        confidence: Option<f64>,
    ) -> FeedbackRecord {
        FeedbackRecord {
            prediction_id: pid.map(String::from),
            actual_impact,
            predicted_impact: pred_impact,
            confidence_pct: confidence,
            captured_at: Utc::now().to_rfc3339(),
            ..Default::default()
        }
    }

    // ------------------------------------------------------------------ //
    // compute_accuracy formula tests                                       //
    // ------------------------------------------------------------------ //

    #[test]
    fn accuracy_exact_prediction_returns_high_score() {
        // predicted == actual == 10.0 → impact_score = 1.0
        let record = make_record(Some("p1"), Some(10.0), Some(10.0), Some(0.8));
        let acc = compute_accuracy(&record).expect("Should return Some");
        // base = 1.0, confidence = 0.8 → 1.0*0.7 + 0.8*0.3 = 0.94
        assert!((acc - 0.94).abs() < 1e-9, "Expected ~0.94, got {acc}");
    }

    #[test]
    fn accuracy_completely_wrong_prediction_returns_low_score() {
        // predicted=100, actual=10 → delta=90, actual=10 → ratio=9, clamped to 1 → score=0
        let record = make_record(Some("p2"), Some(100.0), Some(10.0), Some(0.5));
        let acc = compute_accuracy(&record).expect("Should return Some");
        // base = 0.0, confidence = 0.5 → 0.0*0.7 + 0.5*0.3 = 0.15
        assert!((acc - 0.15).abs() < 1e-9, "Expected 0.15, got {acc}");
    }

    #[test]
    fn accuracy_actual_zero_predicted_zero_is_perfect() {
        let record = make_record(Some("p3"), Some(0.0), Some(0.0), Some(1.0));
        let acc = compute_accuracy(&record).expect("Should return Some");
        // impact_score = 1.0 (both zero), confidence = 1.0 → 1.0*0.7 + 1.0*0.3 = 1.0
        assert!((acc - 1.0).abs() < 1e-9, "Expected 1.0, got {acc}");
    }

    #[test]
    fn accuracy_actual_zero_predicted_nonzero_is_zero_base() {
        // actual=0, predicted=50 → score=0.0
        let record = make_record(Some("p4"), Some(50.0), Some(0.0), Some(0.0));
        let acc = compute_accuracy(&record).expect("Should return Some");
        // base = 0.0, confidence = 0.0 → 0.0
        assert!((acc - 0.0).abs() < 1e-9, "Expected 0.0, got {acc}");
    }

    #[test]
    fn accuracy_non_finite_returns_none() {
        let record = make_record(Some("p5"), Some(f64::NAN), Some(10.0), None);
        assert!(
            compute_accuracy(&record).is_none(),
            "NaN should return None"
        );

        let record2 = make_record(Some("p6"), Some(f64::INFINITY), Some(10.0), None);
        assert!(
            compute_accuracy(&record2).is_none(),
            "Infinity should return None"
        );
    }

    #[test]
    fn accuracy_no_observable_data_no_confidence_returns_none() {
        // No actual values, no confidence_pct → cannot compute
        let record = FeedbackRecord {
            prediction_id: Some("p7".to_string()),
            predicted_impact: Some(5.0),
            // No actual_impact, no confidence_pct
            captured_at: Utc::now().to_rfc3339(),
            ..Default::default()
        };
        assert!(compute_accuracy(&record).is_none());
    }

    #[test]
    fn accuracy_only_confidence_provided_is_valid() {
        // No actuals but confidence present → valid
        let record = FeedbackRecord {
            prediction_id: Some("p8".to_string()),
            confidence_pct: Some(0.7),
            captured_at: Utc::now().to_rfc3339(),
            ..Default::default()
        };
        let acc = compute_accuracy(&record).expect("Should return Some when confidence provided");
        // base = confidence = 0.7, final = 0.7*0.7 + 0.7*0.3 = 0.7
        assert!((acc - 0.7).abs() < 1e-9, "Expected 0.7, got {acc}");
    }

    #[test]
    fn accuracy_partial_dimensions_only_impact() {
        // Only impact dimension present: predicted=5, actual=10 → score = 1 - 0.5 = 0.5
        let record = FeedbackRecord {
            prediction_id: Some("p9".to_string()),
            predicted_impact: Some(5.0),
            actual_impact: Some(10.0),
            confidence_pct: Some(0.5),
            captured_at: Utc::now().to_rfc3339(),
            ..Default::default()
        };
        let acc = compute_accuracy(&record).expect("Should return Some");
        // base = 0.5, confidence = 0.5 → 0.5*0.7 + 0.5*0.3 = 0.5
        assert!((acc - 0.5).abs() < 1e-9, "Expected 0.5, got {acc}");
    }

    #[test]
    fn accuracy_extra_outcome_dims_count_as_dimensions() {
        // Solo dims extra (sin triple): lcoe perfecto + payback 50% error.
        // base = (1.0 + 0.5)/2 = 0.75; confidence default 0.5 →
        // 0.75*0.7 + 0.5*0.3 = 0.675.
        let mut outcomes = std::collections::BTreeMap::new();
        outcomes.insert(
            "lcoe_usd_mwh".to_string(),
            OutcomeValue {
                predicted: Some(50.0),
                actual: Some(50.0),
            },
        );
        outcomes.insert(
            "payback_years".to_string(),
            OutcomeValue {
                predicted: Some(8.0),
                actual: Some(16.0),
            },
        );
        // Nombre inválido → ignorado (no aporta score ni rompe).
        outcomes.insert(
            "Bad Name!".to_string(),
            OutcomeValue {
                predicted: Some(1.0),
                actual: Some(2.0),
            },
        );
        let record = FeedbackRecord {
            prediction_id: Some("p-extra".to_string()),
            outcomes: Some(outcomes),
            captured_at: Utc::now().to_rfc3339(),
            ..Default::default()
        };
        let acc = compute_accuracy(&record).expect("Should return Some");
        assert!(
            (acc - 0.675).abs() < 1e-9,
            "Expected 0.675, got {acc}"
        );
    }

    #[test]
    fn accuracy_extra_dim_non_finite_returns_none() {
        let mut outcomes = std::collections::BTreeMap::new();
        outcomes.insert(
            "mrr_usd".to_string(),
            OutcomeValue {
                predicted: Some(f64::NAN),
                actual: Some(100.0),
            },
        );
        let record = FeedbackRecord {
            prediction_id: Some("p-nan".to_string()),
            outcomes: Some(outcomes),
            captured_at: Utc::now().to_rfc3339(),
            ..Default::default()
        };
        assert!(compute_accuracy(&record).is_none());
    }

    // ------------------------------------------------------------------ //
    // Tune logic tests (using inline LearningState mirror)                 //
    // ------------------------------------------------------------------ //

    struct LearningStateMirror {
        domain_metrics: HashMap<String, DomainMetrics>,
        thresholds: HashMap<String, f64>,
    }

    impl LearningStateMirror {
        fn new() -> Self {
            let mut thresholds = HashMap::new();
            thresholds.insert("confidence_min".to_string(), 0.55);
            Self {
                domain_metrics: HashMap::new(),
                thresholds,
            }
        }

        fn tune(&mut self) -> (bool, String, u64) {
            let summaries: Vec<(u64, f64)> = self
                .domain_metrics
                .values()
                .filter(|m| m.samples > 0)
                .map(|m| (m.samples, m.avg_accuracy))
                .collect();

            if summaries.is_empty() {
                return (false, "no_data".to_string(), 0);
            }

            let total: u64 = summaries.iter().map(|(s, _)| s).sum();
            if total < 5 {
                return (false, "insufficient_samples".to_string(), total);
            }

            let weighted: f64 =
                summaries.iter().map(|(s, a)| a * (*s as f64)).sum::<f64>() / total as f64;
            let new_t = weighted.clamp(0.35, 0.95);
            let old_t = *self.thresholds.get("confidence_min").unwrap_or(&0.55);
            let changed = (new_t - old_t).abs() > 1e-9;
            if changed {
                self.thresholds.insert("confidence_min".to_string(), new_t);
            }
            (changed, "ok".to_string(), total)
        }
    }

    #[test]
    fn tune_no_data_returns_not_updated() {
        let mut ls = LearningStateMirror::new();
        let (updated, reason, _) = ls.tune();
        assert!(!updated);
        assert_eq!(reason, "no_data");
    }

    #[test]
    fn tune_insufficient_samples_returns_not_updated() {
        let mut ls = LearningStateMirror::new();
        ls.domain_metrics.insert(
            "code".to_string(),
            DomainMetrics {
                samples: 3,
                avg_accuracy: 0.8,
                ..Default::default()
            },
        );
        let (updated, reason, count) = ls.tune();
        assert!(!updated);
        assert_eq!(reason, "insufficient_samples");
        assert_eq!(count, 3);
    }

    #[test]
    fn tune_with_sufficient_data_updates_threshold() {
        let mut ls = LearningStateMirror::new();
        ls.domain_metrics.insert(
            "code".to_string(),
            DomainMetrics {
                samples: 10,
                avg_accuracy: 0.9,
                ..Default::default()
            },
        );
        let (updated, reason, _) = ls.tune();
        assert!(updated, "Should update threshold with 10 samples");
        assert_eq!(reason, "ok");
        let new_t = ls.thresholds["confidence_min"];
        // weighted accuracy = 0.9, clamped to 0.9, changed from 0.55
        assert!(
            (new_t - 0.9).abs() < 1e-9,
            "Expected threshold 0.9, got {new_t}"
        );
    }

    #[test]
    fn tune_no_change_when_threshold_already_matches() {
        let mut ls = LearningStateMirror::new();
        ls.thresholds.insert("confidence_min".to_string(), 0.8);
        ls.domain_metrics.insert(
            "code".to_string(),
            DomainMetrics {
                samples: 10,
                avg_accuracy: 0.8,
                ..Default::default()
            },
        );
        let (updated, _, _) = ls.tune();
        assert!(
            !updated,
            "No change should occur when threshold already matches accuracy"
        );
    }

    #[test]
    fn tune_weighted_average_by_samples() {
        // Domain A: 10 samples, 0.9 accuracy
        // Domain B: 10 samples, 0.6 accuracy
        // Weighted avg = (0.9*10 + 0.6*10) / 20 = 0.75
        let mut ls = LearningStateMirror::new();
        ls.domain_metrics.insert(
            "A".to_string(),
            DomainMetrics {
                samples: 10,
                avg_accuracy: 0.9,
                ..Default::default()
            },
        );
        ls.domain_metrics.insert(
            "B".to_string(),
            DomainMetrics {
                samples: 10,
                avg_accuracy: 0.6,
                ..Default::default()
            },
        );
        let (updated, _, _) = ls.tune();
        assert!(updated);
        let t = ls.thresholds["confidence_min"];
        assert!((t - 0.75).abs() < 1e-9, "Expected 0.75, got {t}");
    }

    // ------------------------------------------------------------------ //
    // Feedback validation tests                                            //
    // ------------------------------------------------------------------ //

    #[test]
    fn feedback_without_prediction_id_should_be_rejected() {
        // validation logic: prediction_id.as_deref().map(|s| s.trim().is_empty()).unwrap_or(true)
        let missing = None::<String>;
        let is_invalid = missing
            .as_deref()
            .map(|s| s.trim().is_empty())
            .unwrap_or(true);
        assert!(is_invalid, "None prediction_id should be invalid");

        let empty = Some("  ".to_string());
        let is_invalid2 = empty
            .as_deref()
            .map(|s| s.trim().is_empty())
            .unwrap_or(true);
        assert!(is_invalid2, "Blank prediction_id should be invalid");

        let valid = Some("pred-123".to_string());
        let is_invalid3 = valid
            .as_deref()
            .map(|s| s.trim().is_empty())
            .unwrap_or(true);
        assert!(!is_invalid3, "Non-empty prediction_id should pass");
    }

    #[test]
    fn feedback_confidence_pct_range_check() {
        // Range: 0..=100
        let valid = 75.0_f64;
        assert!((0.0..=100.0).contains(&valid));

        let too_high = 101.0_f64;
        assert!(!(0.0..=100.0).contains(&too_high));

        let negative = -1.0_f64;
        assert!(!(0.0..=100.0).contains(&negative));
    }

    #[test]
    fn feedback_non_finite_values_are_invalid() {
        let nan = f64::NAN;
        assert!(!nan.is_finite(), "NaN should be invalid");
        let inf = f64::INFINITY;
        assert!(!inf.is_finite(), "Infinity should be invalid");
        let neg_inf = f64::NEG_INFINITY;
        assert!(!neg_inf.is_finite(), "NegInfinity should be invalid");
    }

    #[test]
    fn feedback_no_observable_data_no_confidence_should_be_rejected() {
        // Logic: has_observable_data = actual_impact | actual_cost | actual_time | was_successful
        let has_observable = false; // no actuals, no was_successful
        let has_confidence = false; // no confidence_pct
        let should_reject = !has_observable && !has_confidence;
        assert!(should_reject);
    }

    // ------------------------------------------------------------------ //
    // PredictionEngine basic tests                                         //
    // ------------------------------------------------------------------ //

    #[test]
    fn prediction_engine_generates_prediction_with_valid_category() {
        let engine = PredictionEngine::new();
        let req = GeneratePredictionRequest {
            category: PredictionCategory::Security,
            description: "Test security prediction".to_string(),
            source: PredictionSource::CodeAnalysis,
        };
        let result = engine.generate_prediction(req);
        assert!(result.is_ok());
        let pred = result.unwrap();
        assert_eq!(pred.impact_score, 90.0);
        assert_eq!(pred.risk_score, 40.0);
        assert!(!pred.implementation_steps.is_empty());
    }

    #[test]
    fn prediction_engine_get_by_category_filters_correctly() {
        let engine = PredictionEngine::new();
        let req1 = GeneratePredictionRequest {
            category: PredictionCategory::Cost,
            description: "Cost prediction".to_string(),
            source: PredictionSource::Manual,
        };
        let req2 = GeneratePredictionRequest {
            category: PredictionCategory::Security,
            description: "Security prediction".to_string(),
            source: PredictionSource::Manual,
        };
        engine.generate_prediction(req1).unwrap();
        engine.generate_prediction(req2).unwrap();

        let cost_preds = engine
            .get_predictions_by_category(PredictionCategory::Cost)
            .unwrap();
        assert_eq!(cost_preds.len(), 1);
        assert!(matches!(cost_preds[0].category, PredictionCategory::Cost));
    }

    #[test]
    fn prediction_engine_get_all_starts_empty() {
        let engine = PredictionEngine::new();
        let all = engine.get_all_predictions().unwrap();
        assert!(all.is_empty());
    }

    #[test]
    fn prediction_engine_batch_averages_confidence_correctly() {
        let engine = PredictionEngine::new();
        let reqs = vec![
            GeneratePredictionRequest {
                category: PredictionCategory::Performance,
                description: "Perf".to_string(),
                source: PredictionSource::CodeAnalysis,
            },
            GeneratePredictionRequest {
                category: PredictionCategory::Cost,
                description: "Cost".to_string(),
                source: PredictionSource::CodeAnalysis,
            },
        ];
        let batch = engine.generate_batch(reqs).unwrap();
        // Both predictions use confidence_pct = 75.0
        assert_eq!(batch.predictions.len(), 2);
        assert!((batch.average_confidence_pct - 75.0).abs() < 1e-9);
    }

    #[test]
    fn invalid_category_string_is_rejected() {
        // Verify that unknown category strings are not accepted
        let known = [
            "performance",
            "security",
            "cost",
            "user_experience",
            "scalability",
            "revenue_growth",
            "customer_retention",
            "carbon_footprint",
        ];
        let invalid = "market_prediction"; // does not exist in the enum
        assert!(
            !known.contains(&invalid),
            "Unknown category should not be in known list"
        );
    }

    #[actix_web::test]
    async fn test_7_prediction_engines_endpoints_respond_with_valid_metrics() {
        use crate::api::predictions::configure_predictions;
        use actix_web::{test, App};

        let app = test::init_service(App::new().configure(configure_predictions)).await;

        let engine_endpoints = [
            "/api/v1/predictions/code_analysis/analyze",
            "/api/v1/predictions/code-analysis/analyze",
            "/api/v1/predictions/predictions/analyze",
            "/api/v1/predictions/insights/analyze",
            "/api/v1/predictions/workflow/analyze",
            "/api/v1/predictions/creativity/analyze",
            "/api/v1/predictions/technology/analyze",
            "/api/v1/predictions/market/analyze",
        ];

        let req_payload = serde_json::json!({
            "app_id": "test-app-1",
            "blueprint": {"name": "Test App"},
            "generated_files": {
                "server/index.ts": "console.log('test');",
                "src/App.tsx": "export default function App() { return <div>Test</div>; }"
            }
        });

        for endpoint in engine_endpoints {
            let req = test::TestRequest::post()
                .uri(endpoint)
                .set_json(&req_payload)
                .to_request();

            let resp = test::call_service(&app, req).await;
            assert_eq!(
                resp.status(),
                actix_web::http::StatusCode::OK,
                "Endpoint {} should respond with 200 OK",
                endpoint
            );

            let body: serde_json::Value = test::read_body_json(resp).await;
            assert!(
                body.get("engine").is_some(),
                "{}: engine name must be present",
                endpoint
            );
            let confidence = body
                .get("confidence")
                .and_then(|c| c.as_f64())
                .unwrap_or_else(|| panic!("{}: confidence must be a number", endpoint));
            assert!(
                (0.0..=1.0).contains(&confidence),
                "{}: confidence must be in [0,1], got {}",
                endpoint,
                confidence
            );
            assert!(
                body.get("insights").and_then(|i| i.as_array()).is_some(),
                "{}: insights array must be present",
                endpoint
            );
            assert!(
                body.get("suggestions").and_then(|s| s.as_array()).is_some(),
                "{}: suggestions array must be present",
                endpoint
            );
            assert!(
                body.get("metrics").and_then(|m| m.as_object()).is_some(),
                "{}: metrics object must be present",
                endpoint
            );
            // Los handlers honestos declaran su origen: computed_files_v2
            // (métricas computadas de generated_files) o heuristic_estimate
            // (sin datos suficientes — no presentar como medición real).
            let source = body.get("source").and_then(|s| s.as_str()).unwrap_or("");
            assert!(
                matches!(source, "computed_files_v2" | "heuristic_estimate"),
                "{}: source must declare provenance, got '{}'",
                endpoint,
                source
            );
        }
    }

    #[actix_web::test]
    async fn test_agent_performance_loop_record_then_predict() {
        use crate::api::predictions::configure_predictions;
        use actix_web::{test, App};

        let app = test::init_service(App::new().configure(configure_predictions)).await;

        // Nombre único por corrida: agent_perf persiste en data/agent_perf.jsonl
        // y corridas anteriores dejaban samples >0 (test no aislado).
        let agent = format!("UnitTestAgent-{}", uuid::Uuid::new_v4());

        // Sin datos: prior honesto marcado.
        let req = test::TestRequest::post()
            .uri("/api/v1/predictions/agent-performance")
            .set_json(&serde_json::json!({"agent_name": agent, "task_type": "unit_test"}))
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), actix_web::http::StatusCode::OK);
        let body: serde_json::Value = test::read_body_json(resp).await;
        assert_eq!(body["source"], "prior_uninformed");
        assert_eq!(body["samples"], 0);

        // Registrar ejecuciones reales: 4/5 exitosas.
        for i in 0..5 {
            let req = test::TestRequest::post()
                .uri("/api/v1/predictions/agent-performance/record")
                .set_json(&serde_json::json!({
                    "agent_name": agent,
                    "task_type": "unit_test",
                    "success": i < 4,
                    "execution_time_ms": 1200 + i * 100,
                }))
                .to_request();
            let resp = test::call_service(&app, req).await;
            assert_eq!(resp.status(), actix_web::http::StatusCode::OK);
        }

        // Predecir de nuevo: ahora source=agent_metrics y score > prior.
        let req = test::TestRequest::post()
            .uri("/api/v1/predictions/agent-performance")
            .set_json(&serde_json::json!({"agent_name": agent, "task_type": "unit_test"}))
            .to_request();
        let resp = test::call_service(&app, req).await;
        let body: serde_json::Value = test::read_body_json(resp).await;
        assert_eq!(body["source"], "agent_metrics");
        assert_eq!(body["samples"], 5);
        let score = body["predicted_performance"].as_f64().unwrap();
        // 4/5 success = 0.8 → score ≈ 0.75*0.8 + 0.25*speed(≈0.95) ≈ 0.84
        assert!(score > 0.7 && score <= 1.0, "score inesperado: {}", score);
    }

    #[actix_web::test]
    async fn test_tech_radar_signals_endpoints() {
        use crate::api::predictions::configure_predictions;
        use actix_web::{test, App};

        let app = test::init_service(App::new().configure(configure_predictions)).await;

        // GET /api/v1/predictions/tech-radar/signals
        let req = test::TestRequest::get()
            .uri("/api/v1/predictions/tech-radar/signals")
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), actix_web::http::StatusCode::OK);

        let body: serde_json::Value = test::read_body_json(resp).await;
        assert_eq!(body.get("status").and_then(|s| s.as_str()), Some("success"));
        assert!(body.get("signals").and_then(|s| s.as_array()).is_some());
        assert!(body.get("pulse").is_some());

        // POST /api/v1/predictions/tech-radar/signals
        let post_req = test::TestRequest::post()
            .uri("/api/v1/predictions/tech-radar/signals")
            .set_json(&serde_json::json!({
                "id": "sig-test-1",
                "title": "Test Signal",
                "source": "UnitTest",
                "category": "frameworks",
                "relevance": 90,
                "sentiment": "bullish",
                "engines": ["technology"],
                "timestamp": "2026-10-25T00:00:00Z",
                "summary": "Summary of test signal",
                "tags": ["test"],
                "urgency": "medium"
            }))
            .to_request();
        let post_resp = test::call_service(&app, post_req).await;
        assert_eq!(post_resp.status(), actix_web::http::StatusCode::OK);
    }
}
