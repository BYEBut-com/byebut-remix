//! Autonomous Learning & Feedback Loop

pub mod feedback;
pub mod metrics;
pub mod autonomous_learning_engine;

pub use feedback::FeedbackLoop;
pub use metrics::{AgentPerformance, ExecutionMetrics, LearningMetrics, MetricsCollector};
pub use autonomous_learning_engine::{
    AgentPerfPrediction, AutonomousLearningEngine, PredictionBridge,
};
