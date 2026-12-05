//! Quantum Speculative Engine - wrapper del canónico de producción.
//!
//! La copia original del lab era semánticamente idéntica a
//! `byebut_sidecar::modules::quantum_speculative_engine` (el canónico expuesto
//! en producción, 868 líneas rustfmt vs 801 del lab). Se reemplaza por un
//! re-export para mantener una sola fuente de verdad.

pub use byebut_sidecar::modules::quantum_speculative_engine::*;

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use std::collections::HashMap;

    #[tokio::test]
    async fn test_cross_vertical_simulation() {
        let engine = QuantumSpeculativeEngine::new();

        let results = engine
            .simulate_cross_vertical(
                vec!["blockchain".to_string(), "wellness".to_string()],
                ChangeType::ModuleAdded,
                "Test change",
            )
            .await
            .unwrap();

        assert_eq!(results.len(), 2);
    }

    #[tokio::test]
    async fn test_timeline_branching() {
        let engine = QuantumSpeculativeEngine::new();

        let timeline = engine
            .create_timeline("timeline-1", "Main", "state1".to_string(), None)
            .await
            .unwrap();
        assert_eq!(timeline.timeline_id, "timeline-1");

        let branch = engine
            .create_branch("branch-1", "timeline-1", "timeline-2", "point-1", "test")
            .await
            .unwrap();
        assert_eq!(branch.from_timeline_id, "timeline-1");
    }

    #[tokio::test]
    async fn test_multi_dimensional_selection() {
        let engine = QuantumSpeculativeEngine::new();

        let dimension = Dimension {
            dimension_id: "dim-1".to_string(),
            name: "Test Dimension".to_string(),
            description: "Test".to_string(),
            metrics: {
                let mut m = HashMap::new();
                m.insert("performance".to_string(), 0.9);
                m
            },
            created_at: Utc::now(),
        };

        engine.add_dimension(dimension).await.unwrap();

        let criteria = SelectionCriteria {
            criteria_id: "crit-1".to_string(),
            metric_name: "performance".to_string(),
            weight: 1.0,
            min_value: None,
            max_value: None,
            preferred_value: Some(1.0),
        };

        engine.add_criteria(criteria).await.unwrap();

        let event = engine.select_optimal_dimension().await.unwrap();
        assert_eq!(event.selected_dimension_id, "dim-1");
    }

    #[tokio::test]
    async fn test_zero_copy_transitions() {
        let engine = QuantumSpeculativeEngine::new();

        let transition = engine.transition("dim-1", "dim-2", true).await.unwrap();
        assert!(transition.zero_copy);
    }

    #[tokio::test]
    async fn test_phase_resonance() {
        let engine = QuantumSpeculativeEngine::new();

        let frequency = ResonanceFrequency {
            frequency_id: "freq-1".to_string(),
            dimension: "dim-1".to_string(),
            frequency_hz: 440.0,
            phase_offset: 0.0,
            amplitude: 1.0,
            quality_factor: 100.0,
        };

        engine.add_frequency(frequency).await.unwrap();

        let event = engine.achieve_resonance("freq-1").await.unwrap();
        assert!(event.resonance_achieved);
    }
}
