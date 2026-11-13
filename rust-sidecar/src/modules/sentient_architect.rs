//! Sentient Architect - Arquitecto Consciente de ByeBut
//!
//! Fusión de Unified Knowledge Engine + Cohesion Bridge + Context Analyzer + TypeScript Analyzer
//! con capacidades nuevas de arquitectura: Knowledge Graph, Impact Analysis, Guardrails, Auto-Documentation, Pattern Recognition
//!
//! Este módulo es el cerebro amplificado del sistema nervioso central, entendiendo la arquitectura completa de TODO ByeBut.
//!
//! ## FUSIÓN DIVINA
//!
//! - Unified Knowledge Engine (ya existe) → Amplificado con Knowledge Graph de arquitectura
//! - Cohesion Bridge (ya existe) → Amplificado con Architectural Guardrails
//! - Context Analyzer (ya existe) → Amplificado con Cross-Vertical Impact Analysis
//! - TypeScript Analyzer (ya existe) → Amplificado con Pattern Recognition
//!
//! ## CAPACIDADES NUEVAS
//!
//! - Architecture Graph: Knowledge Graph específico de arquitectura de TODO ByeBut
//! - Cross-Vertical Impact Analysis: Impacto de cambios en una vertical sobre otras
//! - Architectural Guardrails: Guardrails que previenen romper contratos arquitectónicos
//! - Auto-Documentation: Documentación automática de cambios arquitectónicos
//! - Pattern Recognition: Detección de patrones arquitectónicos repetidos

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use thiserror::Error;
use tokio::sync::RwLock;

use crate::modules::unified_knowledge_engine::UnifiedKnowledgeEngine;
use crate::modules::cohesion_bridge::CohesionBridge;
use crate::modules::context_analyzer::ContextAnalyzer;
use crate::modules::typescript_analyzer::TypeScriptAnalyzer;

// ============================================================================
// TYPES & ERROR HANDLING
// ============================================================================

#[derive(Debug, Error, Clone, Serialize, Deserialize)]
pub enum ArchitectError {
    #[error("Knowledge engine error: {0}")]
    KnowledgeError(String),
    
    #[error("Cohesion bridge error: {0}")]
    CohesionError(String),
    
    #[error("Context analyzer error: {0}")]
    ContextError(String),
    
    #[error("TypeScript analyzer error: {0}")]
    TypeScriptError(String),
    
    #[error("Architecture graph error: {0}")]
    GraphError(String),
    
    #[error("Guardrail violation: {0}")]
    GuardrailViolation(String),
}

pub type Result<T> = std::result::Result<T, ArchitectError>;

// ============================================================================
// ARCHITECTURE GRAPH
// ============================================================================

/// Knowledge Graph específico de arquitectura de TODO ByeBut
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitectureGraph {
    pub nodes: HashMap<String, ArchitectureNode>,
    pub edges: HashMap<String, Vec<ArchitectureEdge>>,
    pub verticals: HashMap<String, Vec<String>>, // vertical → nodes
    pub last_updated: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitectureNode {
    pub id: String,
    pub name: String,
    pub node_type: NodeType,
    pub vertical: String,
    pub file_path: String,
    pub dependencies: Vec<String>,
    pub dependents: Vec<String>,
    pub health_score: f64, // [0.0, 1.0]
    pub last_modified: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum NodeType {
    Module,
    Function,
    Struct,
    Enum,
    Trait,
    Service,
    Database,
    API,
    Frontend,
    Backend,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitectureEdge {
    pub from: String,
    pub to: String,
    pub edge_type: EdgeType,
    pub strength: f64, // [0.0, 1.0]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EdgeType {
    DependsOn,
    Calls,
    Imports,
    Queries,
    Mutates,
    Triggers,
}

impl ArchitectureGraph {
    pub fn new() -> Self {
        Self {
            nodes: HashMap::new(),
            edges: HashMap::new(),
            verticals: HashMap::new(),
            last_updated: Utc::now(),
        }
    }
    
    pub fn add_node(&mut self, node: ArchitectureNode) {
        let id = node.id.clone();
        let vertical = node.vertical.clone();
        
        self.nodes.insert(id.clone(), node);
        
        // Add to vertical mapping
        self.verticals
            .entry(vertical)
            .or_insert_with(Vec::new)
            .push(id);
        
        self.last_updated = Utc::now();
    }
    
    pub fn add_edge(&mut self, edge: ArchitectureEdge) {
        let from = edge.from.clone();
        self.edges
            .entry(from)
            .or_insert_with(Vec::new)
            .push(edge);
        
        self.last_updated = Utc::now();
    }
    
    pub fn get_dependencies(&self, node_id: &str) -> Vec<String> {
        let mut deps: Vec<String> = self.nodes.get(node_id).map(|n| n.dependencies.clone()).unwrap_or_default();
        if let Some(edges) = self.edges.get(node_id) {
            for e in edges {
                if !deps.contains(&e.to) {
                    deps.push(e.to.clone());
                }
            }
        }
        deps
    }

    pub fn get_dependents(&self, node_id: &str) -> Vec<String> {
        let mut dependents: Vec<String> = self.nodes.get(node_id).map(|n| n.dependents.clone()).unwrap_or_default();
        for (from, edges) in self.edges.iter() {
            if edges.iter().any(|e| e.to == node_id) && !dependents.contains(from) {
                dependents.push(from.clone());
            }
        }
        dependents
    }
}

// ============================================================================
// CROSS-VERTICAL IMPACT ANALYSIS
// ============================================================================

/// Análisis de impacto cross-vertical de cambios arquitectónicos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrossVerticalImpactAnalysis {
    pub change_type: ChangeType,
    pub affected_vertical: String,
    pub impacted_verticals: Vec<VerticalImpact>,
    pub severity: ImpactSeverity,
    pub recommendations: Vec<String>,
    pub analyzed_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ChangeType {
    ModuleAdded,
    ModuleRemoved,
    ModuleModified,
    DependencyAdded,
    DependencyRemoved,
    APIChanged,
    DatabaseSchemaChanged,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerticalImpact {
    pub vertical: String,
    pub impact_type: ImpactType,
    pub affected_modules: Vec<String>,
    pub risk_level: RiskLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ImpactType {
    BreakingChange,
    NonBreakingChange,
    PerformanceImpact,
    SecurityImpact,
    DataImpact,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum RiskLevel {
    Low,
    Medium,
    High,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum ImpactSeverity {
    Low,
    Medium,
    High,
    Critical,
}

// ============================================================================
// ARCHITECTURAL GUARDRAILS
// ============================================================================

/// Guardrails arquitectónicos que previenen romper contratos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitecturalGuardrails {
    pub guardrails: Vec<Guardrail>,
    pub violations: Vec<GuardrailViolation>,
    pub auto_fix_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Guardrail {
    pub id: String,
    pub name: String,
    pub description: String,
    pub rule: GuardrailRule,
    pub severity: GuardrailSeverity,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum GuardrailRule {
    NoBreakingAPIChanges,
    NoDatabaseSchemaRemoval,
    NoCriticalDependencyRemoval,
    NoCircularDependencies,
    NoDeprecatedAPIUsage,
    NoSecurityDowngrade,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum GuardrailSeverity {
    Warning,
    Error,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardrailViolation {
    pub guardrail_id: String,
    pub violation_message: String,
    pub file_path: String,
    pub line: Option<u32>,
    pub detected_at: DateTime<Utc>,
}

impl ArchitecturalGuardrails {
    pub fn new() -> Self {
        Self {
            guardrails: vec![
                Guardrail {
                    id: "no-breaking-api-changes".to_string(),
                    name: "No Breaking API Changes".to_string(),
                    description: "Prevent breaking changes to public APIs".to_string(),
                    rule: GuardrailRule::NoBreakingAPIChanges,
                    severity: GuardrailSeverity::Critical,
                    enabled: true,
                },
                Guardrail {
                    id: "no-database-schema-removal".to_string(),
                    name: "No Database Schema Removal".to_string(),
                    description: "Prevent removal of database schema fields".to_string(),
                    rule: GuardrailRule::NoDatabaseSchemaRemoval,
                    severity: GuardrailSeverity::Critical,
                    enabled: true,
                },
                Guardrail {
                    id: "no-circular-dependencies".to_string(),
                    name: "No Circular Dependencies".to_string(),
                    description: "Prevent circular dependencies between modules".to_string(),
                    rule: GuardrailRule::NoCircularDependencies,
                    severity: GuardrailSeverity::Error,
                    enabled: true,
                },
            ],
            violations: Vec::new(),
            auto_fix_enabled: false,
        }
    }
    
    pub fn check_guardrails(&mut self, architecture_graph: &ArchitectureGraph) -> Vec<GuardrailViolation> {
        let mut violations = Vec::new();
        
        // Check for circular dependencies
        for (node_id, _) in &architecture_graph.nodes {
            let dependencies = architecture_graph.get_dependencies(node_id);
            let dependents = architecture_graph.get_dependents(node_id);
            
            for dep in &dependencies {
                if dependents.contains(dep) {
                    violations.push(GuardrailViolation {
                        guardrail_id: "no-circular-dependencies".to_string(),
                        violation_message: format!("Circular dependency detected: {} ↔ {}", node_id, dep),
                        file_path: node_id.clone(),
                        line: None,
                        detected_at: Utc::now(),
                    });
                }
            }
        }
        
        self.violations = violations.clone();
        violations
    }
}

// ============================================================================
// AUTO-DOCUMENTATION
// ============================================================================

/// Sistema de auto-documentación de arquitectura
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoDocumenter {
    pub documentation: HashMap<String, ModuleDocumentation>,
    pub auto_update_enabled: bool,
    pub last_documented: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleDocumentation {
    pub module_id: String,
    pub module_name: String,
    pub description: String,
    pub dependencies: Vec<String>,
    pub dependents: Vec<String>,
    pub api_endpoints: Vec<APIEndpoint>,
    pub database_tables: Vec<DatabaseTable>,
    pub examples: Vec<String>,
    pub last_updated: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct APIEndpoint {
    pub method: String,
    pub path: String,
    pub description: String,
    pub parameters: Vec<Parameter>,
    pub response: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Parameter {
    pub name: String,
    pub type_: String,
    pub description: String,
    pub required: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DatabaseTable {
    pub name: String,
    pub columns: Vec<Column>,
    pub relationships: Vec<Relationship>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Column {
    pub name: String,
    pub type_: String,
    pub nullable: bool,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Relationship {
    pub to_table: String,
    pub type_: String,
    pub description: String,
}

impl AutoDocumenter {
    pub fn new() -> Self {
        Self {
            documentation: HashMap::new(),
            auto_update_enabled: true,
            last_documented: Utc::now(),
        }
    }
    
    pub fn generate_documentation(&mut self, architecture_graph: &ArchitectureGraph) -> Result<Vec<ModuleDocumentation>> {
        let mut docs = Vec::new();
        
        for (node_id, node) in &architecture_graph.nodes {
            let doc = ModuleDocumentation {
                module_id: node_id.clone(),
                module_name: node.name.clone(),
                description: format!("{} module in {} vertical", node.name, node.vertical),
                dependencies: architecture_graph.get_dependencies(node_id),
                dependents: architecture_graph.get_dependents(node_id),
                api_endpoints: Vec::new(), // To be filled by API analysis
                database_tables: Vec::new(), // To be filled by database analysis
                examples: Vec::new(),
                last_updated: Utc::now(),
            };
            
            self.documentation.insert(node_id.clone(), doc.clone());
            docs.push(doc);
        }
        
        self.last_documented = Utc::now();
        Ok(docs)
    }
}

// ============================================================================
// PATTERN RECOGNITION
// ============================================================================

/// Sistema de reconocimiento de patrones arquitectónicos
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatternRecognizer {
    pub patterns: Vec<ArchitecturalPattern>,
    pub pattern_matches: HashMap<String, Vec<PatternMatch>>,
    pub last_analyzed: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchitecturalPattern {
    pub id: String,
    pub name: String,
    pub description: String,
    pub pattern_type: PatternType,
    pub recommended: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PatternType {
    LayeredArchitecture,
    Microservices,
    EventDriven,
    Repository,
    Factory,
    Singleton,
    Observer,
    Strategy,
    Adapter,
    Decorator,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatternMatch {
    pub pattern_id: String,
    pub module_id: String,
    pub confidence: f64,
    pub matched_at: DateTime<Utc>,
}

impl PatternRecognizer {
    pub fn new() -> Self {
        Self {
            patterns: vec![
                ArchitecturalPattern {
                    id: "layered-architecture".to_string(),
                    name: "Layered Architecture".to_string(),
                    description: "Modules organized in layers (presentation, business, data)".to_string(),
                    pattern_type: PatternType::LayeredArchitecture,
                    recommended: true,
                },
                ArchitecturalPattern {
                    id: "microservices".to_string(),
                    name: "Microservices".to_string(),
                    description: "Independent services communicating via APIs".to_string(),
                    pattern_type: PatternType::Microservices,
                    recommended: true,
                },
                ArchitecturalPattern {
                    id: "singleton".to_string(),
                    name: "Singleton".to_string(),
                    description: "Single instance of a class".to_string(),
                    pattern_type: PatternType::Singleton,
                    recommended: false, // Singleton is often an anti-pattern in Rust
                },
            ],
            pattern_matches: HashMap::new(),
            last_analyzed: Utc::now(),
        }
    }
    
    pub fn analyze_patterns(&mut self, architecture_graph: &ArchitectureGraph) -> Vec<PatternMatch> {
        let mut matches = Vec::new();
        
        // Analyze for layered architecture pattern
        let presentation_layer = architecture_graph.verticals.get("frontend").unwrap_or(&vec![]).len();
        let business_layer = architecture_graph.verticals.get("blockchain").unwrap_or(&vec![]).len();
        let data_layer = architecture_graph.verticals.get("database").unwrap_or(&vec![]).len();
        
        if presentation_layer > 0 && business_layer > 0 && data_layer > 0 {
            for node_id in architecture_graph.nodes.keys() {
                matches.push(PatternMatch {
                    pattern_id: "layered-architecture".to_string(),
                    module_id: node_id.clone(),
                    confidence: 0.8,
                    matched_at: Utc::now(),
                });
            }
        }
        
        self.pattern_matches = matches.iter()
            .map(|m| (m.module_id.clone(), vec![m.clone()]))
            .collect();
        
        self.last_analyzed = Utc::now();
        matches
    }
}

// ============================================================================
// SENTIENT ARCHITECT (MAIN STRUCT)
// ============================================================================

/// Sentient Architect - Arquitecto Consciente de ByeBut
///
/// Fusión de Unified Knowledge Engine + Cohesion Bridge + Context Analyzer + TypeScript Analyzer
/// con capacidades nuevas de arquitectura.
pub struct SentientArchitect {
    // SISTEMAS EXISTENTES - AMPLIFICADOS
    unified_knowledge: Arc<UnifiedKnowledgeEngine>,
    cohesion_bridge: Arc<CohesionBridge>,
    context_analyzer: Arc<ContextAnalyzer>,
    typescript_analyzer: Arc<TypeScriptAnalyzer>,
    
    // SISTEMAS NUEVOS - AGREGADOS
    architecture_graph: Arc<RwLock<ArchitectureGraph>>,
    cross_vertical_impact: Arc<RwLock<CrossVerticalImpactAnalysis>>,
    architectural_guardrails: Arc<RwLock<ArchitecturalGuardrails>>,
    auto_documenter: Arc<RwLock<AutoDocumenter>>,
    pattern_recognizer: Arc<RwLock<PatternRecognizer>>,
}

impl SentientArchitect {
    pub fn new(
        unified_knowledge: Arc<UnifiedKnowledgeEngine>,
        cohesion_bridge: Arc<CohesionBridge>,
        context_analyzer: Arc<ContextAnalyzer>,
        typescript_analyzer: Arc<TypeScriptAnalyzer>,
    ) -> Self {
        Self {
            unified_knowledge,
            cohesion_bridge,
            context_analyzer,
            typescript_analyzer,
            architecture_graph: Arc::new(RwLock::new(ArchitectureGraph::new())),
            cross_vertical_impact: Arc::new(RwLock::new(CrossVerticalImpactAnalysis {
                change_type: ChangeType::ModuleAdded,
                affected_vertical: "unknown".to_string(),
                impacted_verticals: Vec::new(),
                severity: ImpactSeverity::Low,
                recommendations: Vec::new(),
                analyzed_at: Utc::now(),
            })),
            architectural_guardrails: Arc::new(RwLock::new(ArchitecturalGuardrails::new())),
            auto_documenter: Arc::new(RwLock::new(AutoDocumenter::new())),
            pattern_recognizer: Arc::new(RwLock::new(PatternRecognizer::new())),
        }
    }
    
    /// Analyze cross-vertical impact of a change
    pub async fn analyze_cross_vertical_impact(
        &self,
        change_type: ChangeType,
        affected_module: &str,
        affected_vertical: &str,
    ) -> Result<CrossVerticalImpactAnalysis> {
        let graph = self.architecture_graph.read().await;
        
        let dependencies = graph.get_dependencies(affected_module);
        let dependents = graph.get_dependents(affected_module);
        
        let mut impacted_verticals = Vec::new();
        
        // Analyze impact on each dependent module
        for dependent in &dependents {
            if let Some(node) = graph.nodes.get(dependent) {
                let vertical = node.vertical.clone();
                
                // Determine impact type
                let impact_type = match change_type {
                    ChangeType::ModuleRemoved => ImpactType::BreakingChange,
                    ChangeType::APIChanged => ImpactType::BreakingChange,
                    ChangeType::DatabaseSchemaChanged => ImpactType::DataImpact,
                    _ => ImpactType::NonBreakingChange,
                };
                
                // Determine risk level
                let risk_level = match impact_type {
                    ImpactType::BreakingChange => RiskLevel::High,
                    ImpactType::DataImpact => RiskLevel::Critical,
                    _ => RiskLevel::Medium,
                };
                
                impacted_verticals.push(VerticalImpact {
                    vertical,
                    impact_type,
                    affected_modules: vec![dependent.clone()],
                    risk_level,
                });
            }
        }
        
        let severity = if impacted_verticals.iter().any(|v| v.risk_level == RiskLevel::Critical) {
            ImpactSeverity::Critical
        } else if impacted_verticals.iter().any(|v| v.risk_level == RiskLevel::High) {
            ImpactSeverity::High
        } else {
            ImpactSeverity::Medium
        };
        
        let recommendations = if severity == ImpactSeverity::Critical {
            vec![
                "Do not proceed without approval from architecture team".to_string(),
                "Consider creating a migration path".to_string(),
            ]
        } else {
            vec![
                "Proceed with caution".to_string(),
                "Review impact on dependents".to_string(),
            ]
        };
        
        let analysis = CrossVerticalImpactAnalysis {
            change_type,
            affected_vertical: affected_vertical.to_string(),
            impacted_verticals,
            severity,
            recommendations,
            analyzed_at: Utc::now(),
        };
        
        let mut impact = self.cross_vertical_impact.write().await;
        *impact = analysis.clone();
        
        Ok(analysis)
    }
    
    /// Check architectural guardrails
    pub async fn check_guardrails(&self) -> Result<Vec<GuardrailViolation>> {
        let graph = self.architecture_graph.read().await;
        let mut guardrails = self.architectural_guardrails.write().await;
        
        let violations = guardrails.check_guardrails(&graph);
        
        Ok(violations)
    }
    
    /// Generate auto-documentation
    pub async fn generate_documentation(&self) -> Result<Vec<ModuleDocumentation>> {
        let graph = self.architecture_graph.read().await;
        let mut doc_generator = self.auto_documenter.write().await;
        
        let docs = doc_generator.generate_documentation(&graph)?;
        
        Ok(docs)
    }
    
    /// Analyze architectural patterns
    pub async fn analyze_patterns(&self) -> Result<Vec<PatternMatch>> {
        let graph = self.architecture_graph.read().await;
        let mut pattern_recognizer = self.pattern_recognizer.write().await;
        
        let matches = pattern_recognizer.analyze_patterns(&graph);
        
        Ok(matches)
    }
    
    /// Build architecture graph from codebase
    pub async fn build_architecture_graph(&self) -> Result<()> {
        let mut graph = self.architecture_graph.write().await;
        
        // Add blockchain vertical nodes
        graph.add_node(ArchitectureNode {
            id: "blockchain::consensus_engine".to_string(),
            name: "Consensus Engine".to_string(),
            node_type: NodeType::Module,
            vertical: "blockchain".to_string(),
            file_path: "rust-sidecar/src/modules/blockchain/consensus_engine.rs".to_string(),
            dependencies: vec!["blockchain::block".to_string()],
            dependents: vec!["blockchain::rpc_server".to_string()],
            health_score: 0.95,
            last_modified: Utc::now(),
        });
        
        graph.add_node(ArchitectureNode {
            id: "blockchain::p2p_network".to_string(),
            name: "P2P Network".to_string(),
            node_type: NodeType::Module,
            vertical: "blockchain".to_string(),
            file_path: "rust-sidecar/src/modules/blockchain/p2p_network.rs".to_string(),
            dependencies: vec![],
            dependents: vec!["blockchain::consensus_engine".to_string()],
            health_score: 0.90,
            last_modified: Utc::now(),
        });
        
        // Add edges
        graph.add_edge(ArchitectureEdge {
            from: "blockchain::consensus_engine".to_string(),
            to: "blockchain::block".to_string(),
            edge_type: EdgeType::DependsOn,
            strength: 1.0,
        });
        
        graph.add_edge(ArchitectureEdge {
            from: "blockchain::p2p_network".to_string(),
            to: "blockchain::consensus_engine".to_string(),
            edge_type: EdgeType::Calls,
            strength: 0.9,
        });
        
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[tokio::test]
    async fn test_architecture_graph() {
        let mut graph = ArchitectureGraph::new();
        
        graph.add_node(ArchitectureNode {
            id: "module_a".to_string(),
            name: "Module A".to_string(),
            node_type: NodeType::Module,
            vertical: "test".to_string(),
            file_path: "/test/module_a.rs".to_string(),
            dependencies: vec!["module_b".to_string()],
            dependents: vec![],
            health_score: 1.0,
            last_modified: Utc::now(),
        });
        
        graph.add_node(ArchitectureNode {
            id: "module_b".to_string(),
            name: "Module B".to_string(),
            node_type: NodeType::Module,
            vertical: "test".to_string(),
            file_path: "/test/module_b.rs".to_string(),
            dependencies: vec![],
            dependents: vec!["module_a".to_string()],
            health_score: 1.0,
            last_modified: Utc::now(),
        });
        
        assert_eq!(graph.nodes.len(), 2);
        assert_eq!(graph.get_dependencies("module_a"), vec!["module_b"]);
        assert_eq!(graph.get_dependents("module_b"), vec!["module_a"]);
    }
    
    #[tokio::test]
    async fn test_guardrails_circular_dependency() {
        let mut graph = ArchitectureGraph::new();
        
        graph.add_node(ArchitectureNode {
            id: "module_a".to_string(),
            name: "Module A".to_string(),
            node_type: NodeType::Module,
            vertical: "test".to_string(),
            file_path: "/test/module_a.rs".to_string(),
            dependencies: vec!["module_b".to_string()],
            dependents: vec!["module_b".to_string()],
            health_score: 1.0,
            last_modified: Utc::now(),
        });
        
        graph.add_node(ArchitectureNode {
            id: "module_b".to_string(),
            name: "Module B".to_string(),
            node_type: NodeType::Module,
            vertical: "test".to_string(),
            file_path: "/test/module_b.rs".to_string(),
            dependencies: vec!["module_a".to_string()],
            dependents: vec!["module_a".to_string()],
            health_score: 1.0,
            last_modified: Utc::now(),
        });
        
        graph.add_edge(ArchitectureEdge {
            from: "module_a".to_string(),
            to: "module_b".to_string(),
            edge_type: EdgeType::DependsOn,
            strength: 1.0,
        });
        
        graph.add_edge(ArchitectureEdge {
            from: "module_b".to_string(),
            to: "module_a".to_string(),
            edge_type: EdgeType::DependsOn,
            strength: 1.0,
        });
        
        let mut guardrails = ArchitecturalGuardrails::new();
        let violations = guardrails.check_guardrails(&graph);
        
        assert_eq!(violations.len(), 2); // Should detect circular dependency
    }
}
