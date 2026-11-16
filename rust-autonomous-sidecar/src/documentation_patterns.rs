//! Documentation Patterns Module
//! 
//! Comprehensive documentation patterns and best practices.
//! Covers API documentation, code documentation, and technical writing.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Documentation pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DocumentationPatternCategory {
    API,
    Code,
    Architecture,
    UserGuide,
    Tutorial,
    Reference,
    HowTo,
    Explanation,
    Design,
    Implementation,
    Deployment,
    Operations,
    Troubleshooting,
    FAQ,
    Glossary,
    Changelog,
    Roadmap,
    Contributing,
    License,
    Security,
    Privacy,
    Compliance,
    Audit,
    Forensics,
    IncidentResponse,
    DisasterRecovery,
    Backup,
    Restore,
    Migration,
    Upgrade,
    Downgrade,
    Rollback,
    Versioning,
    Release,
    Rollout,
    Canary,
    BlueGreen,
    ABlueGreen,
    FeatureFlag,
    AFeatureFlag,
    Experiment,
    AExperiment,
    ABTesting,
    MultivariateTesting,
    UserResearch,
    AUserResearch,
    UsabilityTesting,
    AccessibilityTesting,
    PerformanceTesting,
    LoadTesting,
    StressTesting,
    SpikeTesting,
    EnduranceTesting,
    VolumeTesting,
    ScalabilityTesting,
    ReliabilityTesting,
    AvailabilityTesting,
    SecurityTesting,
    PenetrationTesting,
    VulnerabilityScanning,
    CodeReview,
    StaticAnalysis,
    DynamicAnalysis,
    Fuzzing,
    MutationTesting,
    PropertyBasedTesting,
    SnapshotTesting,
    VisualRegressionTesting,
    UserAcceptanceTesting,
    IntegrationTesting,
    SystemTesting,
    AcceptanceTesting,
    RegressionTesting,
    SmokeTesting,
    SanityTesting,
    ExploratoryTesting,
    AdHocTesting,
    MonkeyTesting,
    GorillaTesting,
    ChaosEngineering,
    ResilienceTesting,
    FaultToleranceTesting,
    FailoverTesting,
    DisasterRecoveryTesting,
    BackupRestoreTesting,
}

/// Documentation pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentationPattern {
    pub id: String,
    pub name: String,
    pub category: DocumentationPatternCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<DocumentationExample>,
    pub trade_offs: Vec<String>,
}

/// Documentation example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentationExample {
    pub title: String,
    pub language: String,
    pub format: String,
    pub content: String,
    pub explanation: String,
}

/// Documentation patterns registry
#[derive(Clone)]
pub struct DocumentationPatternsRegistry {
    patterns: HashMap<String, DocumentationPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl DocumentationPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // API Documentation
        patterns.insert("api_documentation".to_string(), DocumentationPattern {
            id: "api_documentation".to_string(),
            name: "API Documentation".to_string(),
            category: DocumentationPatternCategory::API,
            description: "Document API endpoints and usage".to_string(),
            purpose: "Help developers use the API".to_string(),
            when_to_use: vec![
                "Public APIs".to_string(),
                "Third-party integrations".to_string(),
                "Internal APIs".to_string(),
            ],
            prerequisites: vec![
                "API specification".to_string(),
                "Documentation tool".to_string(),
            ],
            steps: vec![
                "Define API endpoints".to_string(),
                "Document parameters".to_string(),
                "Document responses".to_string(),
                "Add examples".to_string(),
                "Add error codes".to_string(),
            ],
            tools: vec![
                "Swagger".to_string(),
                "OpenAPI".to_string(),
                "Postman".to_string(),
                "Redoc".to_string(),
            ],
            best_practices: vec![
                "Be comprehensive".to_string(),
                "Include examples".to_string(),
                "Document errors".to_string(),
                "Keep up to date".to_string(),
            ],
            anti_patterns: vec![
                "Incomplete documentation".to_string(),
                "No examples".to_string(),
                "Outdated documentation".to_string(),
            ],
            examples: vec![
                DocumentationExample {
                    title: "API Documentation".to_string(),
                    language: "yaml".to_string(),
                    format: "openapi".to_string(),
                    content: r#"
openapi: 3.0.0
info:
  title: User API
  version: 1.0.0
paths:
  /users:
    get:
      summary: Get all users
      responses:
        '200':
          description: Successful response
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/User'
    post:
      summary: Create a user
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/User'
      responses:
        '201':
          description: User created
components:
  schemas:
    User:
      type: object
      properties:
        id:
          type: string
        name:
          type: string
        email:
          type: string
"#.to_string(),
                    explanation: "OpenAPI documentation".to_string(),
                },
            ],
            trade_offs: vec![
                "Maintenance overhead".to_string(),
                "Documentation complexity".to_string(),
            ],
        });
        
        // Code Documentation
        patterns.insert("code_documentation".to_string(), DocumentationPattern {
            id: "code_documentation".to_string(),
            name: "Code Documentation".to_string(),
            category: DocumentationPatternCategory::Code,
            description: "Document code with comments and docstrings".to_string(),
            purpose: "Help developers understand code".to_string(),
            when_to_use: vec![
                "Public APIs".to_string(),
                "Complex algorithms".to_string(),
                "Library code".to_string(),
            ],
            prerequisites: vec![
                "Code comments".to_string(),
                "Documentation generator".to_string(),
            ],
            steps: vec![
                "Add docstrings".to_string(),
                "Add inline comments".to_string(),
                "Document parameters".to_string(),
                "Document return values".to_string(),
                "Add examples".to_string(),
            ],
            tools: vec![
                "JSDoc".to_string(),
                "Sphinx".to_string(),
                "Rustdoc".to_string(),
                "Godoc".to_string(),
            ],
            best_practices: vec![
                "Document public APIs".to_string(),
                "Use clear language".to_string(),
                "Include examples".to_string(),
                "Keep documentation up to date".to_string(),
            ],
            anti_patterns: vec![
                "No documentation".to_string(),
                "Outdated documentation".to_string(),
                "Unclear documentation".to_string(),
            ],
            examples: vec![
                DocumentationExample {
                    title: "Python Docstring".to_string(),
                    language: "python".to_string(),
                    format: "docstring".to_string(),
                    content: r#"
def calculate_total(items):
    """
    Calculate the total price of items.
    
    Args:
        items (list): List of items with 'price' and 'quantity' keys.
    
    Returns:
        float: Total price.
    
    Example:
        >>> calculate_total([{'price': 10, 'quantity': 2}])
        20.0
    """
    total = 0
    for item in items:
        total += item['price'] * item['quantity']
    return total
"#.to_string(),
                    explanation: "Python docstring".to_string(),
                },
            ],
            trade_offs: vec![
                "Maintenance overhead".to_string(),
                "Documentation complexity".to_string(),
            ],
        });
        
        // Index entries
        for (id, pattern) in &patterns {
            let category_key = format!("{:?}", pattern.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            patterns,
            by_category,
        }
    }
    
    pub fn get_pattern(&self, id: &str) -> Option<&DocumentationPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&DocumentationPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&DocumentationPattern> {
        let query_lower = query.to_lowercase();
        self.patterns
            .values()
            .filter(|p| {
                p.name.to_lowercase().contains(&query_lower)
                    || p.description.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for DocumentationPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_documentation_patterns_registry() {
        let registry = DocumentationPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"API".to_string()));
        assert!(categories.contains(&"Code".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = DocumentationPatternsRegistry::new();
        let pattern = registry.get_pattern("api_documentation");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "API Documentation");
    }

    #[test]
    fn test_search() {
        let registry = DocumentationPatternsRegistry::new();
        let results = registry.search("documentation");
        assert!(!results.is_empty());
    }
}
