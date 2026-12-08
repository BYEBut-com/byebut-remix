//! Tests para Precision Scaling en PlanningAgent
//!
//! Verifica que la clasificación de criticality funcione correctamente
//! y que cada precision level use el método de descomposición correcto.

#[cfg(test)]
mod tests {
    use crate::subagents::planning_agent::{PlanningAgent, PlanningPrecision, PlanningRequest};

    #[test]
    fn test_classify_criticality_fullllm() {
        let agent = PlanningAgent::new();

        // Goals críticos deben usar FullLLM
        let critical_goals = vec![
            "Fix security vulnerability in auth",
            "Deploy to production environment",
            "Audit payment processing system",
            "Migrate database schema",
        ];

        for goal in critical_goals {
            let precision = agent.classify_criticality(goal);
            assert_eq!(
                precision,
                PlanningPrecision::FullLLM,
                "Goal '{}' should be FullLLM but got {:?}",
                goal,
                precision
            );
        }
    }

    #[test]
    fn test_classify_criticality_template() {
        let agent = PlanningAgent::new();

        // Goals estándar deben usar Template
        let standard_goals = vec![
            "Implement new feature for dashboard",
            "Refactor authentication module",
            "Add new endpoint for user profile",
            "Optimize performance of API",
        ];

        for goal in standard_goals {
            let precision = agent.classify_criticality(goal);
            assert_eq!(
                precision,
                PlanningPrecision::Template,
                "Goal '{}' should be Template but got {:?}",
                goal,
                precision
            );
        }
    }

    #[test]
    fn test_classify_criticality_heuristic() {
        let agent = PlanningAgent::new();

        // Goals triviales deben usar Heuristic
        let trivial_goals = vec![
            "Update README documentation",
            "Format code according to style guide",
            "Add comments to function",
            "Rename variable for clarity",
        ];

        for goal in trivial_goals {
            let precision = agent.classify_criticality(goal);
            assert_eq!(
                precision,
                PlanningPrecision::Heuristic,
                "Goal '{}' should be Heuristic but got {:?}",
                goal,
                precision
            );
        }
    }

    #[test]
    fn test_heuristic_decomposition() {
        let agent = PlanningAgent::new();

        // Heuristic debe generar steps simples
        let goal = "Update README documentation";
        let steps = agent.decompose_goal_heuristic(goal, "general");

        assert!(!steps.is_empty(), "Heuristic should generate at least one step");
        assert_eq!(steps.len(), 1, "Heuristic should generate exactly one step");
        assert_eq!(
            steps[0].assigned_agent,
            "WorkspaceWriterAgent",
            "Doc goal should use WorkspaceWriterAgent"
        );
        assert!(
            steps[0].estimated_duration_hours < 1.0,
            "Heuristic steps should be fast (< 1 hour)"
        );
    }

    #[test]
    fn test_fullllm_fallback_to_template() {
        let agent = PlanningAgent::new();

        // Fallback debe usar template si no hay LLM
        let goal = "Fix security vulnerability";
        let steps = agent.fallback_decompose(goal, "security");

        assert!(!steps.is_empty(), "Fallback should generate steps");
        // Fallback usa decompose_goal_fast o decompose_goal_nocode
        // Debe tener más de 1 step (analizar + implementar + verificar)
        assert!(steps.len() >= 2, "Fallback should generate at least 2 steps");
    }

    #[tokio::test]
    async fn test_generate_plan_with_precision_scaling() {
        let agent = PlanningAgent::new();

        // Test critical goal (FullLLM)
        let critical_request = PlanningRequest {
            goal: "Fix security vulnerability in auth".to_string(),
            domain: Some("security".to_string()),
            context: None,
            constraints: None,
        };

        let critical_plan = agent.generate_plan(&critical_request).await;
        assert!(!critical_plan.steps.is_empty(), "Critical plan should have steps");

        // Test trivial goal (Heuristic)
        let trivial_request = PlanningRequest {
            goal: "Update README documentation".to_string(),
            domain: Some("general".to_string()),
            context: None,
            constraints: None,
        };

        let trivial_plan = agent.generate_plan(&trivial_request).await;
        assert!(!trivial_plan.steps.is_empty(), "Trivial plan should have steps");
        assert!(
            trivial_plan.total_estimated_duration_hours < 1.0,
            "Trivial plan should be fast (< 1 hour)"
        );
    }

    #[test]
    fn test_precision_distribution() {
        let agent = PlanningAgent::new();

        let test_goals = vec![
            ("Fix security bug", PlanningPrecision::FullLLM),
            ("Deploy to prod", PlanningPrecision::FullLLM),
            ("Add new feature", PlanningPrecision::Template),
            ("Refactor code", PlanningPrecision::Template),
            ("Update docs", PlanningPrecision::Heuristic),
            ("Format code", PlanningPrecision::Heuristic),
        ];

        for (goal, expected) in test_goals {
            let actual = agent.classify_criticality(goal);
            assert_eq!(
                actual, expected,
                "Goal '{}' should be {:?} but got {:?}",
                goal, expected, actual
            );
        }
    }
}
