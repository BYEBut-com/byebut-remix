//! DevOps Practices Module
//! 
//! Comprehensive DevOps practices and CI/CD knowledge.
//! Covers continuous integration, continuous deployment, and automation.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// DevOps practice category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum DevOpsCategory {
    ContinuousIntegration,
    ContinuousDeployment,
    ContinuousDelivery,
    InfrastructureAsCode,
    ConfigurationManagement,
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

/// DevOps practice definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DevOpsPractice {
    pub id: String,
    pub name: String,
    pub category: DevOpsCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub metrics: Vec<DevOpsMetric>,
    pub examples: Vec<DevOpsExample>,
}

/// DevOps metric
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DevOpsMetric {
    pub name: String,
    pub description: String,
    pub target: String,
    pub measurement: String,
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

/// DevOps practices registry
#[derive(Clone)]
pub struct DevOpsPracticesRegistry {
    practices: HashMap<String, DevOpsPractice>,
    by_category: HashMap<String, Vec<String>>,
}

impl DevOpsPracticesRegistry {
    pub fn new() -> Self {
        let mut practices = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Continuous Integration
        practices.insert("continuous_integration".to_string(), DevOpsPractice {
            id: "continuous_integration".to_string(),
            name: "Continuous Integration".to_string(),
            category: DevOpsCategory::ContinuousIntegration,
            description: "Frequently integrate code changes into a shared repository".to_string(),
            purpose: "Detect integration issues early and improve code quality".to_string(),
            when_to_use: vec![
                "Multiple developers working on same codebase".to_string(),
                "Frequent code changes".to_string(),
                "Need for automated testing".to_string(),
            ],
            prerequisites: vec![
                "Version control system".to_string(),
                "CI server".to_string(),
                "Automated tests".to_string(),
            ],
            steps: vec![
                "Set up CI server".to_string(),
                "Configure build pipeline".to_string(),
                "Configure test pipeline".to_string(),
                "Set up notifications".to_string(),
                "Monitor and optimize".to_string(),
            ],
            tools: vec![
                "Jenkins".to_string(),
                "GitHub Actions".to_string(),
                "GitLab CI".to_string(),
                "CircleCI".to_string(),
            ],
            best_practices: vec![
                "Keep builds fast".to_string(),
                "Test frequently".to_string(),
                "Fail fast".to_string(),
                "Provide feedback".to_string(),
                "Version everything".to_string(),
            ],
            anti_patterns: vec![
                "Long builds".to_string(),
                "No automated tests".to_string(),
                "Manual processes".to_string(),
            ],
            metrics: vec![
                DevOpsMetric {
                    name: "build_time".to_string(),
                    description: "Time to build and test".to_string(),
                    target: "<10 minutes".to_string(),
                    measurement: "pipeline_duration".to_string(),
                },
                DevOpsMetric {
                    name: "build_success_rate".to_string(),
                    description: "Percentage of successful builds".to_string(),
                    target: ">95%".to_string(),
                    measurement: "success_rate".to_string(),
                },
            ],
            examples: vec![
                DevOpsExample {
                    title: "GitHub Actions CI".to_string(),
                    language: "yaml".to_string(),
                    tool: "github_actions".to_string(),
                    code: r#"
name: CI
on: [push, pull_request]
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
"#.to_string(),
                    explanation: "GitHub Actions CI pipeline".to_string(),
                },
            ],
        });
        
        // Continuous Deployment
        practices.insert("continuous_deployment".to_string(), DevOpsPractice {
            id: "continuous_deployment".to_string(),
            name: "Continuous Deployment".to_string(),
            category: DevOpsCategory::ContinuousDeployment,
            description: "Automatically deploy code changes to production".to_string(),
            purpose: "Deploy changes quickly and reliably".to_string(),
            when_to_use: vec![
                "Need for fast deployment".to_string(),
                "Automated testing".to_string(),
                "Feature flags".to_string(),
            ],
            prerequisites: vec![
                "CI pipeline".to_string(),
                "Deployment infrastructure".to_string(),
                "Monitoring".to_string(),
            ],
            steps: vec![
                "Set up deployment pipeline".to_string(),
                "Configure deployment targets".to_string(),
                "Set up rollback mechanism".to_string(),
                "Monitor deployments".to_string(),
                "Optimize deployment".to_string(),
            ],
            tools: vec![
                "Kubernetes".to_string(),
                "Docker".to_string(),
                "AWS CodeDeploy".to_string(),
                "Azure DevOps".to_string(),
            ],
            best_practices: vec![
                "Automate deployments".to_string(),
                "Use blue-green deployments".to_string(),
                "Canary releases".to_string(),
                "Monitor deployments".to_string(),
            ],
            anti_patterns: vec![
                "Manual deployments".to_string(),
                "No rollback mechanism".to_string(),
                "No monitoring".to_string(),
            ],
            metrics: vec![
                DevOpsMetric {
                    name: "deployment_frequency".to_string(),
                    description: "How often deployments happen".to_string(),
                    target: "Daily or more".to_string(),
                    measurement: "deployment_count".to_string(),
                },
                DevOpsMetric {
                    name: "deployment_time".to_string(),
                    description: "Time to deploy".to_string(),
                    target: "<5 minutes".to_string(),
                    measurement: "deployment_duration".to_string(),
                },
            ],
            examples: vec![
                DevOpsExample {
                    title: "Kubernetes Deployment".to_string(),
                    language: "yaml".to_string(),
                    tool: "kubernetes".to_string(),
                    code: r#"
apiVersion: apps/v1
kind: Deployment
metadata:
  name: app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: app
  template:
    metadata:
      labels:
        app: app
    spec:
      containers:
      - name: app
        image: app:latest
        ports:
        - containerPort: 8080
"#.to_string(),
                    explanation: "Kubernetes deployment configuration".to_string(),
                },
            ],
        });
        
        // Infrastructure as Code
        practices.insert("infrastructure_as_code".to_string(), DevOpsPractice {
            id: "infrastructure_as_code".to_string(),
            name: "Infrastructure as Code".to_string(),
            category: DevOpsCategory::InfrastructureAsCode,
            description: "Manage infrastructure through code".to_string(),
            purpose: "Automate infrastructure provisioning and management".to_string(),
            when_to_use: vec![
                "Need for infrastructure automation".to_string(),
                "Multiple environments".to_string(),
                "Version control for infrastructure".to_string(),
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
            metrics: vec![
                DevOpsMetric {
                    name: "provisioning_time".to_string(),
                    description: "Time to provision infrastructure".to_string(),
                    target: "<30 minutes".to_string(),
                    measurement: "provisioning_duration".to_string(),
                },
            ],
            examples: vec![
                DevOpsExample {
                    title: "Terraform Configuration".to_string(),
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
"#.to_string(),
                    explanation: "Terraform AWS instance configuration".to_string(),
                },
            ],
        });
        
        // Index entries
        for (id, practice) in &practices {
            let category_key = format!("{:?}", practice.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            practices,
            by_category,
        }
    }
    
    pub fn get_practice(&self, id: &str) -> Option<&DevOpsPractice> {
        self.practices.get(id)
    }
    
    pub fn get_practices_by_category(&self, category: &str) -> Vec<&DevOpsPractice> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.practices.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&DevOpsPractice> {
        let query_lower = query.to_lowercase();
        self.practices
            .values()
            .filter(|p| {
                p.name.to_lowercase().contains(&query_lower)
                    || p.description.to_lowercase().contains(&query_lower)
                    || p.purpose.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
}

impl Default for DevOpsPracticesRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_devops_practices_registry() {
        let registry = DevOpsPracticesRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"ContinuousIntegration".to_string()));
        assert!(categories.contains(&"ContinuousDeployment".to_string()));
        assert!(categories.contains(&"InfrastructureAsCode".to_string()));
    }

    #[test]
    fn test_get_practice() {
        let registry = DevOpsPracticesRegistry::new();
        let practice = registry.get_practice("continuous_integration");
        assert!(practice.is_some());
        assert_eq!(practice.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Continuous Integration");
    }

    #[test]
    fn test_search() {
        let registry = DevOpsPracticesRegistry::new();
        let results = registry.search("deployment");
        assert!(!results.is_empty());
    }
}
