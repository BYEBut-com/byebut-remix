//! DevOps Automation Module
//! 
//! Comprehensive DevOps automation patterns and best practices.
//! Covers CI/CD, infrastructure automation, and deployment strategies.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// DevOps automation category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DevOpsAutomationCategory {
    CI_CD,
    InfrastructureAsCode,
    ConfigurationManagement,
    ContainerOrchestration,
    ServiceMesh,
    Monitoring,
    Logging,
    Alerting,
    IncidentResponse,
    DisasterRecovery,
    Backup,
    Restore,
    Security,
    Compliance,
    Audit,
    Forensics,
    Performance,
    Scalability,
    Reliability,
    Availability,
    Maintainability,
    Usability,
    Accessibility,
    Internationalization,
    Localization,
    Theming,
    Automation,
    Orchestration,
    Containerization,
    Virtualization,
    CloudComputing,
    EdgeComputing,
    IoT,
    EmbeddedSystems,
    MobileDevelopment,
    DesktopDevelopment,
    WebDevelopment,
    API,
    Database,
    Cache,
    Queue,
    Stream,
    Batch,
    RealTime,
    Offline,
    Sync,
    Conflict,
    Merge,
    Version,
    Branch,
    Tag,
    Release,
    Deploy,
    Rollback,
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

/// DevOps automation pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DevOpsAutomationPattern {
    pub id: String,
    pub name: String,
    pub category: DevOpsAutomationCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<DevOpsExample>,
    pub trade_offs: Vec<String>,
}

/// DevOps example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DevOpsExample {
    pub title: String,
    pub language: String,
    pub tool: String,
    pub code: String,
    pub explanation: String,
}

/// DevOps automation patterns registry
#[derive(Clone)]
pub struct DevOpsAutomationRegistry {
    patterns: HashMap<String, DevOpsAutomationPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl DevOpsAutomationRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // CI/CD Pipeline
        patterns.insert("ci_cd_pipeline".to_string(), DevOpsAutomationPattern {
            id: "ci_cd_pipeline".to_string(),
            name: "CI/CD Pipeline".to_string(),
            category: DevOpsAutomationCategory::CI_CD,
            description: "Automate build, test, and deployment".to_string(),
            purpose: "Automate software delivery".to_string(),
            when_to_use: vec![
                "Continuous integration".to_string(),
                "Continuous deployment".to_string(),
                "Automated testing".to_string(),
            ],
            prerequisites: vec![
                "Version control".to_string(),
                "CI/CD server".to_string(),
                "Automated tests".to_string(),
            ],
            steps: vec![
                "Set up CI/CD server".to_string(),
                "Configure pipeline".to_string(),
                "Set up triggers".to_string(),
                "Configure stages".to_string(),
                "Set up notifications".to_string(),
            ],
            tools: vec![
                "Jenkins".to_string(),
                "GitHub Actions".to_string(),
                "GitLab CI".to_string(),
                "CircleCI".to_string(),
            ],
            best_practices: vec![
                "Keep pipeline fast".to_string(),
                "Fail fast".to_string(),
                "Provide feedback".to_string(),
                "Version everything".to_string(),
            ],
            anti_patterns: vec![
                "Long pipelines".to_string(),
                "No automated tests".to_string(),
                "Manual processes".to_string(),
            ],
            examples: vec![
                DevOpsExample {
                    title: "GitHub Actions".to_string(),
                    language: "yaml".to_string(),
                    tool: "github_actions".to_string(),
                    code: r#"
name: CI/CD
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Setup Node.js
        uses: actions/setup-node@v2
        with:
          node-version: '18'
      - name: Install dependencies
        run: npm ci
      - name: Run tests
        run: npm test
      - name: Build
        run: npm run build
      - name: Deploy
        if: github.ref == 'refs/heads/main'
        run: |
          # Deploy to production
          echo "Deploying..."
"#.to_string(),
                    explanation: "GitHub Actions CI/CD pipeline".to_string(),
                },
            ],
            trade_offs: vec![
                "Complexity".to_string(),
                "Maintenance".to_string(),
            ],
        });
        
        // Infrastructure as Code
        patterns.insert("infrastructure_as_code".to_string(), DevOpsAutomationPattern {
            id: "infrastructure_as_code".to_string(),
            name: "Infrastructure as Code".to_string(),
            category: DevOpsAutomationCategory::InfrastructureAsCode,
            description: "Manage infrastructure through code".to_string(),
            purpose: "Automate infrastructure provisioning".to_string(),
            when_to_use: vec![
                "Infrastructure automation".to_string(),
                "Version control for infrastructure".to_string(),
                "Multiple environments".to_string(),
            ],
            prerequisites: vec![
                "Infrastructure provider".to_string(),
                "IaC tool".to_string(),
                "Version control".to_string(),
            ],
            steps: vec![
                "Choose IaC tool".to_string(),
                "Write infrastructure code".to_string(),
                "Test infrastructure".to_string(),
                "Deploy infrastructure".to_string(),
                "Monitor and maintain".to_string(),
            ],
            tools: vec![
                "Terraform".to_string(),
                "CloudFormation".to_string(),
                "Ansible".to_string(),
                "Puppet".to_string(),
            ],
            best_practices: vec![
                "Version control infrastructure".to_string(),
                "Use modules".to_string(),
                "Test infrastructure".to_string(),
                "Document infrastructure".to_string(),
            ],
            anti_patterns: vec![
                "Manual infrastructure".to_string(),
                "No version control".to_string(),
                "No testing".to_string(),
            ],
            examples: vec![
                DevOpsExample {
                    title: "Terraform".to_string(),
                    language: "hcl".to_string(),
                    tool: "terraform".to_string(),
                    code: r#"
resource "aws_instance" "web" {
  ami           = "ami-12345678"
  instance_type = "t2.micro"
  
  tags = {
    Name = "web-server"
  }
}

resource "aws_security_group" "web" {
  name        = "web-sg"
  description = "Allow HTTP and HTTPS"
  
  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
"#.to_string(),
                    explanation: "Terraform AWS configuration".to_string(),
                },
            ],
            trade_offs: vec![
                "Learning curve".to_string(),
                "State management".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&DevOpsAutomationPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&DevOpsAutomationPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&DevOpsAutomationPattern> {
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

impl Default for DevOpsAutomationRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_devops_automation_registry() {
        let registry = DevOpsAutomationRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"CI_CD".to_string()));
        assert!(categories.contains(&"InfrastructureAsCode".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = DevOpsAutomationRegistry::new();
        let pattern = registry.get_pattern("ci_cd_pipeline");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "CI/CD Pipeline");
    }

    #[test]
    fn test_search() {
        let registry = DevOpsAutomationRegistry::new();
        let results = registry.search("infrastructure");
        assert!(!results.is_empty());
    }
}
