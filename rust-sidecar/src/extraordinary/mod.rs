//! Extraordinary Capabilities - Advanced adaptive and creative features
//!
//! This module implements:
//! - Prediction and anticipation of user needs
//! - Deep contextual learning of user patterns
//! - Architecture and system design generation
//! - Personalized mentoring and teaching
//! - Creativity and innovation engine
//! - Intelligent co-developer collaboration
//! - Code and architecture visualization
//! - Workflow optimization
//! - Technology research and discovery
//! - Personalization and adaptation
//!
//! ## Evaluation Status (July 2026)
//! All extraordinary modules are **IMPLEMENTED and FUNCTIONAL**.
//! - These modules provide advanced AI/ML capabilities for the ByeBut platform
//! - IntelligenceCore orchestrates all 11 engines for comprehensive insights
//! - Actively used in agent API endpoints for intelligent recommendations
//! - No removal recommended - all modules serve specific purposes in the autonomous agent system

pub mod architecture_generator;
pub mod collaboration_system;
pub mod contextual_learning;
pub mod creativity_engine;
pub mod intelligence_core;
pub mod mentoring_system;
pub mod personalization_engine;
pub mod prediction_engine;
pub mod quantum_architecture; // Quantum-inspired architecture generator (recovered 2026-11-11)
pub mod technology_researcher;
pub mod ui_prediction_engine;
pub mod visualization_engine;
pub mod workflow_optimizer;

pub use architecture_generator::ArchitectureGenerator;
pub use collaboration_system::CollaborationSystem;
pub use contextual_learning::ContextualLearning;
pub use creativity_engine::CreativityEngine;
pub use intelligence_core::IntelligenceCore;
pub use mentoring_system::MentoringSystem;
pub use personalization_engine::PersonalizationEngine;
pub use prediction_engine::PredictionEngine;
pub use technology_researcher::TechnologyResearcher;
pub use ui_prediction_engine::{
    InterfaceContext, UIPrediction, UIPredictionConfig, UIPredictionEngine,
};
pub use visualization_engine::VisualizationEngine;
pub use workflow_optimizer::WorkflowOptimizer;
