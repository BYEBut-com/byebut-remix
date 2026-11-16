//! Agent Capabilities Module
//! 
//! Defines and manages agent capabilities for autonomous development.
//! This module provides the foundation for agents to understand their
//! capabilities and limitations, and to coordinate effectively.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Agent capability level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum CapabilityLevel {
    Basic,
    Intermediate,
    Advanced,
    Expert,
    Master,
    Legendary,
}

/// Capability category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CapabilityCategory {
    CodeGeneration,
    CodeAnalysis,
    CodeReview,
    Testing,
    Debugging,
    Refactoring,
    Documentation,
    Architecture,
    Design,
    Planning,
    Execution,
    Monitoring,
    Optimization,
    Security,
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
    Animation,
    Interaction,
    Responsive,
    Mobile,
    Desktop,
    Web,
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
    DataIntegrityTesting,
    DataValidationTesting,
    DataMigrationTesting,
    DataQualityTesting,
    DataGovernanceTesting,
    DataPrivacyTesting,
    DataSecurityTesting,
    DataComplianceTesting,
    DataAuditTesting,
    DataForensicsTesting,
    DataRecoveryTesting,
    DataBackupTesting,
    DataRestoreTesting,
    DataUpgradeTesting,
    DataDowngradeTesting,
    DataRollbackTesting,
    DataVersioningTesting,
    DataReleaseTesting,
    DataDeploymentTesting,
    DataRolloutTesting,
    DataCanaryTesting,
    DataBlueGreenTesting,
    DataFeatureFlagTesting,
    DataExperimentTesting,
    DataABTesting,
    DataMultivariateTesting,
    DataUserResearchTesting,
    DataUsabilityTesting,
    DataAccessibilityTesting,
    DataPerformanceTesting,
    DataLoadTesting,
    DataStressTesting,
    DataSpikeTesting,
    DataEnduranceTesting,
    DataVolumeTesting,
    DataScalabilityTesting,
    DataReliabilityTesting,
    DataAvailabilityTesting,
    DataPenetrationTesting,
    DataVulnerabilityScanningTesting,
    DataCodeReviewTesting,
    DataStaticAnalysisTesting,
    DataDynamicAnalysisTesting,
    DataFuzzingTesting,
    DataMutationTesting,
    DataPropertyBasedTesting,
    DataSnapshotTesting,
    DataVisualRegressionTesting,
    DataUserAcceptanceTesting,
    DataIntegrationTesting,
    DataSystemTesting,
    DataAcceptanceTesting,
    DataRegressionTesting,
    DataSmokeTesting,
    DataSanityTesting,
    DataExploratoryTesting,
    DataAdHocTesting,
    DataMonkeyTesting,
    DataGorillaTesting,
    DataChaosEngineeringTesting,
    DataResilienceTesting,
    DataFaultToleranceTesting,
    DataFailoverTesting,
    DataDisasterRecoveryTesting,
    DataBackupRestoreTesting,
    DataDataIntegrityTesting,
    DataDataValidationTesting,
    DataDataMigrationTesting,
    DataDataQualityTesting,
    DataDataGovernanceTesting,
    DataDataPrivacyTesting,
    DataDataSecurityTesting,
    DataDataComplianceTesting,
    DataDataAuditTesting,
    DataDataForensicsTesting,
    DataDataRecoveryTesting,
    DataDataBackupTesting,
    DataDataRestoreTesting,
    DataDataUpgradeTesting,
    DataDataDowngradeTesting,
    DataDataRollbackTesting,
    DataDataVersioningTesting,
    DataDataReleaseTesting,
    DataDataDeploymentTesting,
    DataDataRolloutTesting,
    DataDataCanaryTesting,
    DataDataBlueGreenTesting,
    DataDataFeatureFlagTesting,
    DataDataExperimentTesting,
    DataDataABTesting,
    DataDataMultivariateTesting,
    DataDataUserResearchTesting,
    DataDataUsabilityTesting,
    DataDataAccessibilityTesting,
    DataDataPerformanceTesting,
    DataDataLoadTesting,
    DataDataStressTesting,
    DataDataSpikeTesting,
    DataDataEnduranceTesting,
    DataDataVolumeTesting,
    DataDataScalabilityTesting,
    DataDataReliabilityTesting,
    DataDataAvailabilityTesting,
    DataDataPenetrationTesting,
    DataDataVulnerabilityScanningTesting,
    DataDataCodeReviewTesting,
    DataDataStaticAnalysisTesting,
    DataDataDynamicAnalysisTesting,
    DataDataFuzzingTesting,
    DataDataMutationTesting,
    DataDataPropertyBasedTesting,
    DataDataSnapshotTesting,
    DataDataVisualRegressionTesting,
    DataDataUserAcceptanceTesting,
    DataDataIntegrationTesting,
    DataDataSystemTesting,
    DataDataAcceptanceTesting,
    DataDataRegressionTesting,
    DataDataSmokeTesting,
    DataDataSanityTesting,
    DataDataExploratoryTesting,
    DataDataAdHocTesting,
    DataDataMonkeyTesting,
    DataDataGorillaTesting,
    DataDataChaosEngineeringTesting,
    DataDataResilienceTesting,
    DataDataFaultToleranceTesting,
    DataDataFailoverTesting,
    DataDataDisasterRecoveryTesting,
    DataDataBackupRestoreTesting,
    DataDataDataIntegrityTesting,
    DataDataDataValidationTesting,
    DataDataDataMigrationTesting,
    DataDataDataQualityTesting,
    DataDataDataGovernanceTesting,
    DataDataDataPrivacyTesting,
    DataDataDataSecurityTesting,
    DataDataDataComplianceTesting,
    DataDataDataAuditTesting,
    DataDataDataForensicsTesting,
    DataDataDataRecoveryTesting,
    DataDataDataBackupTesting,
    DataDataDataRestoreTesting,
    DataDataDataUpgradeTesting,
    DataDataDataDowngradeTesting,
    DataDataDataRollbackTesting,
    DataDataDataVersioningTesting,
    DataDataDataReleaseTesting,
    DataDataDataDeploymentTesting,
    DataDataDataRolloutTesting,
    DataDataDataCanaryTesting,
    DataDataDataBlueGreenTesting,
    DataDataDataFeatureFlagTesting,
    DataDataDataExperimentTesting,
    DataDataDataABTesting,
    DataDataDataMultivariateTesting,
    DataDataDataUserResearchTesting,
    DataDataDataUsabilityTesting,
    DataDataDataAccessibilityTesting,
    DataDataDataPerformanceTesting,
    DataDataDataLoadTesting,
    DataDataDataStressTesting,
    DataDataDataSpikeTesting,
    DataDataDataEnduranceTesting,
    DataDataDataVolumeTesting,
    DataDataDataScalabilityTesting,
    DataDataDataReliabilityTesting,
    DataDataDataAvailabilityTesting,
    DataDataDataPenetrationTesting,
    DataDataDataVulnerabilityScanningTesting,
    DataDataDataCodeReviewTesting,
    DataDataDataStaticAnalysisTesting,
    DataDataDataDynamicAnalysisTesting,
    DataDataDataFuzzingTesting,
    DataDataDataMutationTesting,
    DataDataDataPropertyBasedTesting,
    DataDataDataSnapshotTesting,
    DataDataDataVisualRegressionTesting,
    DataDataDataUserAcceptanceTesting,
    DataDataDataIntegrationTesting,
    DataDataDataSystemTesting,
    DataDataDataAcceptanceTesting,
    DataDataDataRegressionTesting,
    DataDataDataSmokeTesting,
    DataDataDataSanityTesting,
    DataDataDataExploratoryTesting,
    DataDataDataAdHocTesting,
    DataDataDataMonkeyTesting,
    DataDataDataGorillaTesting,
    DataDataDataChaosEngineeringTesting,
    DataDataDataResilienceTesting,
    DataDataDataFaultToleranceTesting,
    DataDataDataFailoverTesting,
    DataDataDataDisasterRecoveryTesting,
    DataDataDataBackupRestoreTesting,
}

/// Agent capability definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCapability {
    pub id: String,
    pub name: String,
    pub category: CapabilityCategory,
    pub level: CapabilityLevel,
    pub description: String,
    pub languages: Vec<String>,
    pub frameworks: Vec<String>,
    pub prerequisites: Vec<String>,
    pub examples: Vec<CapabilityExample>,
    pub limitations: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub performance_metrics: Vec<PerformanceMetric>,
    pub success_criteria: Vec<String>,
}

/// Capability example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CapabilityExample {
    pub title: String,
    pub description: String,
    pub code: String,
    pub language: String,
    pub framework: Option<String>,
    pub complexity: ComplexityLevel,
    pub expected_output: Option<String>,
    pub explanation: String,
}

/// Complexity levels
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum ComplexityLevel {
    Simple,
    Moderate,
    Complex,
    VeryComplex,
    Expert,
}

/// Performance metric
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PerformanceMetric {
    pub name: String,
    pub description: String,
    pub unit: String,
    pub target_value: f64,
    pub measurement_method: String,
}

/// Agent capabilities registry
#[derive(Clone)]
pub struct AgentCapabilitiesRegistry {
    capabilities: HashMap<String, AgentCapability>,
    by_category: HashMap<String, Vec<String>>,
    by_language: HashMap<String, Vec<String>>,
    by_framework: HashMap<String, Vec<String>>,
}

impl AgentCapabilitiesRegistry {
    pub fn new() -> Self {
        let mut capabilities = HashMap::new();
        let mut by_category = HashMap::new();
        let mut by_language = HashMap::new();
        let mut by_framework = HashMap::new();
        
        // Code Generation Capability
        capabilities.insert("code_generation".to_string(), AgentCapability {
            id: "code_generation".to_string(),
            name: "Code Generation".to_string(),
            category: CapabilityCategory::CodeGeneration,
            level: CapabilityLevel::Expert,
            description: "Generate code in multiple programming languages".to_string(),
            languages: vec!["typescript".to_string(), "python".to_string(), "rust".to_string(), "go".to_string()],
            frameworks: vec!["react".to_string(), "nextjs".to_string(), "fastapi".to_string(), "axum".to_string()],
            prerequisites: vec!["language_templates".to_string(), "code_training".to_string()],
            examples: vec![
                CapabilityExample {
                    title: "Generate React Component".to_string(),
                    description: "Generate a React component with TypeScript".to_string(),
                    code: "// React component generation example".to_string(),
                    language: "typescript".to_string(),
                    framework: Some("react".to_string()),
                    complexity: ComplexityLevel::Moderate,
                    expected_output: None,
                    explanation: "Generate functional React component with hooks".to_string(),
                },
            ],
            limitations: vec![
                "Limited to supported languages".to_string(),
                "Requires clear specifications".to_string(),
                "May need manual refinement".to_string(),
            ],
            best_practices: vec![
                "Provide detailed specifications".to_string(),
                "Include examples when possible".to_string(),
                "Specify framework and version".to_string(),
                "Request tests with code".to_string(),
            ],
            anti_patterns: vec![
                "Vague instructions".to_string(),
                "Missing context".to_string(),
                "Overly complex requirements".to_string(),
            ],
            performance_metrics: vec![
                PerformanceMetric {
                    name: "generation_time".to_string(),
                    description: "Time to generate code".to_string(),
                    unit: "seconds".to_string(),
                    target_value: 5.0,
                    measurement_method: "wall_clock_time".to_string(),
                },
                PerformanceMetric {
                    name: "accuracy".to_string(),
                    description: "Code accuracy score".to_string(),
                    unit: "percentage".to_string(),
                    target_value: 95.0,
                    measurement_method: "human_review".to_string(),
                },
            ],
            success_criteria: vec![
                "Code compiles without errors".to_string(),
                "Code follows best practices".to_string(),
                "Code is readable and maintainable".to_string(),
                "Code includes proper error handling".to_string(),
            ],
        });
        
        // Code Analysis Capability
        capabilities.insert("code_analysis".to_string(), AgentCapability {
            id: "code_analysis".to_string(),
            name: "Code Analysis".to_string(),
            category: CapabilityCategory::CodeAnalysis,
            level: CapabilityLevel::Advanced,
            description: "Analyze code for quality, security, and performance".to_string(),
            languages: vec!["typescript".to_string(), "python".to_string(), "rust".to_string(), "go".to_string()],
            frameworks: vec![],
            prerequisites: vec!["static_analysis".to_string(), "pattern_recognition".to_string()],
            examples: vec![
                CapabilityExample {
                    title: "Complexity Analysis".to_string(),
                    description: "Analyze code complexity".to_string(),
                    code: "// Complexity analysis example".to_string(),
                    language: "typescript".to_string(),
                    framework: None,
                    complexity: ComplexityLevel::Moderate,
                    expected_output: None,
                    explanation: "Calculate cyclomatic complexity and suggest improvements".to_string(),
                },
            ],
            limitations: vec![
                "Limited to supported languages".to_string(),
                "Cannot analyze minified code".to_string(),
                "Requires source code access".to_string(),
            ],
            best_practices: vec![
                "Provide complete code context".to_string(),
                "Specify analysis goals".to_string(),
                "Request specific metrics".to_string(),
            ],
            anti_patterns: vec![
                "Analyzing incomplete code".to_string(),
                "Ignoring dependencies".to_string(),
                "Not providing context".to_string(),
            ],
            performance_metrics: vec![
                PerformanceMetric {
                    name: "analysis_time".to_string(),
                    description: "Time to analyze code".to_string(),
                    unit: "seconds".to_string(),
                    target_value: 10.0,
                    measurement_method: "wall_clock_time".to_string(),
                },
            ],
            success_criteria: vec![
                "Accurate complexity metrics".to_string(),
                "Meaningful suggestions".to_string(),
                "Actionable recommendations".to_string(),
            ],
        });
        
        // Testing Capability
        capabilities.insert("testing".to_string(), AgentCapability {
            id: "testing".to_string(),
            name: "Testing".to_string(),
            category: CapabilityCategory::Testing,
            level: CapabilityLevel::Advanced,
            description: "Generate and execute tests for code".to_string(),
            languages: vec!["typescript".to_string(), "python".to_string(), "rust".to_string(), "go".to_string()],
            frameworks: vec!["jest".to_string(), "pytest".to_string(), "cargo-test".to_string(), "go-test".to_string()],
            prerequisites: vec!["code_generation".to_string(), "test_frameworks".to_string()],
            examples: vec![
                CapabilityExample {
                    title: "Unit Test Generation".to_string(),
                    description: "Generate unit tests for functions".to_string(),
                    code: "// Unit test generation example".to_string(),
                    language: "typescript".to_string(),
                    framework: Some("jest".to_string()),
                    complexity: ComplexityLevel::Moderate,
                    expected_output: None,
                    explanation: "Generate comprehensive unit tests".to_string(),
                },
            ],
            limitations: vec![
                "Limited to supported languages".to_string(),
                "Cannot test external dependencies".to_string(),
                "Requires code access".to_string(),
            ],
            best_practices: vec![
                "Specify test coverage goals".to_string(),
                "Include edge cases".to_string(),
                "Request integration tests".to_string(),
                "Specify mocking requirements".to_string(),
            ],
            anti_patterns: vec![
                "Testing implementation details".to_string(),
                "Not testing edge cases".to_string(),
                "Ignoring async operations".to_string(),
            ],
            performance_metrics: vec![
                PerformanceMetric {
                    name: "test_coverage".to_string(),
                    description: "Code coverage percentage".to_string(),
                    unit: "percentage".to_string(),
                    target_value: 90.0,
                    measurement_method: "coverage_report".to_string(),
                },
            ],
            success_criteria: vec![
                "High test coverage".to_string(),
                "Tests pass consistently".to_string(),
                "Tests are maintainable".to_string(),
                "Tests catch bugs effectively".to_string(),
            ],
        });
        
        // Index entries
        for (id, capability) in &capabilities {
            let category_key = format!("{:?}", capability.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
            
            for lang in &capability.languages {
                by_language
                    .entry(lang.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
            
            for framework in &capability.frameworks {
                by_framework
                    .entry(framework.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
        }
        
        Self {
            capabilities,
            by_category,
            by_language,
            by_framework,
        }
    }
    
    pub fn get_capability(&self, id: &str) -> Option<&AgentCapability> {
        self.capabilities.get(id)
    }
    
    pub fn get_capabilities_by_category(&self, category: &str) -> Vec<&AgentCapability> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.capabilities.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_capabilities_by_language(&self, language: &str) -> Vec<&AgentCapability> {
        self.by_language
            .get(language)
            .map(|ids| ids.iter().filter_map(|id| self.capabilities.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_capabilities_by_framework(&self, framework: &str) -> Vec<&AgentCapability> {
        self.by_framework
            .get(framework)
            .map(|ids| ids.iter().filter_map(|id| self.capabilities.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn list_capabilities(&self) -> Vec<String> {
        self.capabilities.keys().cloned().collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
    
    pub fn list_languages(&self) -> Vec<String> {
        self.by_language.keys().cloned().collect()
    }
    
    pub fn list_frameworks(&self) -> Vec<String> {
        self.by_framework.keys().cloned().collect()
    }
}

impl Default for AgentCapabilitiesRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_capabilities_registry() {
        let registry = AgentCapabilitiesRegistry::new();
        let capabilities = registry.list_capabilities();
        assert!(capabilities.contains(&"code_generation".to_string()));
        assert!(capabilities.contains(&"code_analysis".to_string()));
        assert!(capabilities.contains(&"testing".to_string()));
    }

    #[test]
    fn test_get_capability() {
        let registry = AgentCapabilitiesRegistry::new();
        let capability = registry.get_capability("code_generation");
        assert!(capability.is_some());
        assert_eq!(capability.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Code Generation");
    }

    #[test]
    fn test_get_by_language() {
        let registry = AgentCapabilitiesRegistry::new();
        let ts_capabilities = registry.get_capabilities_by_language("typescript");
        assert!(!ts_capabilities.is_empty());
    }
}
