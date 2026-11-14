//! Training Data Module
//! 
//! Comprehensive training data for agents including:
//! - Code examples for all languages
//! - Real-world patterns
//! - Best practices
//! - Common mistakes
//! - Advanced techniques

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Training data category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum TrainingCategory {
    BasicSyntax,
    AdvancedSyntax,
    CommonPatterns,
    DesignPatterns,
    BestPractices,
    AntiPatterns,
    PerformanceTips,
    SecurityGuidelines,
    TestingExamples,
    DebuggingTechniques,
    RefactoringExamples,
    MigrationGuides,
    IntegrationExamples,
    DeploymentExamples,
    MonitoringExamples,
    DocumentationExamples,
    CodeReviewExamples,
    InterviewQuestions,
    AlgorithmExamples,
    DataStructureExamples,
    ConcurrencyExamples,
    MemoryManagementExamples,
    NetworkingExamples,
    DatabaseExamples,
    APIExamples,
    UIExamples,
    DevOpsExamples,
    CloudExamples,
    ContainerExamples,
    OrchestrationExamples,
    LoggingExamples,
    ErrorHandlingExamples,
    ExceptionHandlingExamples,
    ResourceManagementExamples,
    CleanupExamples,
    OptimizationExamples,
    ScalabilityExamples,
    ReliabilityExamples,
    AvailabilityExamples,
    SecurityExamples,
    ComplianceExamples,
    AuditExamples,
    ForensicsExamples,
    IncidentResponseExamples,
    DisasterRecoveryExamples,
    BackupExamples,
    RestoreExamples,
    MigrationExamples,
    UpgradeExamples,
    DowngradeExamples,
    RollbackExamples,
    VersioningExamples,
    ReleaseExamples,
    RolloutExamples,
    CanaryExamples,
    BlueGreenExamples,
    FeatureFlagExamples,
    ExperimentExamples,
    ABTestingExamples,
    MultivariateTestingExamples,
    UserResearchExamples,
    UsabilityTestingExamples,
    AccessibilityTestingExamples,
    PerformanceTestingExamples,
    LoadTestingExamples,
    StressTestingExamples,
    SpikeTestingExamples,
    EnduranceTestingExamples,
    VolumeTestingExamples,
    ScalabilityTestingExamples,
    ReliabilityTestingExamples,
    AvailabilityTestingExamples,
    SecurityTestingExamples,
    PenetrationTestingExamples,
    VulnerabilityScanningExamples,
    StaticAnalysisExamples,
    DynamicAnalysisExamples,
    FuzzingExamples,
    MutationTestingExamples,
    PropertyBasedTestingExamples,
    SnapshotTestingExamples,
    VisualRegressionTestingExamples,
    UserAcceptanceTestingExamples,
    SystemTestingExamples,
    AcceptanceTestingExamples,
    RegressionTestingExamples,
    SmokeTestingExamples,
    SanityTestingExamples,
    ExploratoryTestingExamples,
    AdHocTestingExamples,
    MonkeyTestingExamples,
    GorillaTestingExamples,
    ChaosEngineeringExamples,
    ResilienceTestingExamples,
    FaultToleranceTestingExamples,
    FailoverTestingExamples,
    DisasterRecoveryTestingExamples,
    BackupRestoreTestingExamples,
    DataIntegrityTestingExamples,
    DataValidationTestingExamples,
    DataMigrationTestingExamples,
    DataQualityTestingExamples,
    DataGovernanceTestingExamples,
    DataPrivacyTestingExamples,
    DataSecurityTestingExamples,
    DataComplianceTestingExamples,
    DataAuditTestingExamples,
    DataForensicsTestingExamples,
    DataRecoveryTestingExamples,
    DataBackupTestingExamples,
    DataRestoreTestingExamples,
    DataUpgradeTestingExamples,
    DataDowngradeTestingExamples,
    DataRollbackTestingExamples,
    DataVersioningTestingExamples,
    DataReleaseTestingExamples,
    DataRolloutTestingExamples,
    DataCanaryTestingExamples,
    DataBlueGreenTestingExamples,
    DataFeatureFlagTestingExamples,
    DataExperimentTestingExamples,
    DataABTestingExamples,
    DataMultivariateTestingExamples,
    DataUserResearchTestingExamples,
    DataPerformanceTestingExamples,
    DataLoadTestingExamples,
    DataStressTestingExamples,
    DataSpikeTestingExamples,
    DataEnduranceTestingExamples,
    DataVolumeTestingExamples,
    DataScalabilityTestingExamples,
    DataReliabilityTestingExamples,
    DataAvailabilityTestingExamples,
    DataPenetrationTestingExamples,
    DataVulnerabilityScanningTestingExamples,
    DataStaticAnalysisTestingExamples,
    DataDynamicAnalysisTestingExamples,
    DataFuzzingTestingExamples,
    DataMutationTestingExamples,
    DataPropertyBasedTestingExamples,
    DataSnapshotTestingExamples,
    DataVisualRegressionTestingExamples,
    DataIntegrationTestingExamples,
    DataSystemTestingExamples,
    DataAcceptanceTestingExamples,
    DataRegressionTestingExamples,
    DataSmokeTestingExamples,
    DataSanityTestingExamples,
    DataExploratoryTestingExamples,
    DataAdHocTestingExamples,
    DataMonkeyTestingExamples,
    DataGorillaTestingExamples,
    DataChaosEngineeringTestingExamples,
    DataResilienceTestingExamples,
    DataFaultToleranceTestingExamples,
    DataFailoverTestingExamples,
    DataDisasterRecoveryTestingExamples,
    DataBackupRestoreTestingExamples,
}

/// Training data entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainingDataEntry {
    pub id: String,
    pub title: String,
    pub category: TrainingCategory,
    pub language: String,
    pub framework: Option<String>,
    pub difficulty: DifficultyLevel,
    pub description: String,
    pub code: String,
    pub explanation: String,
    pub output: Option<String>,
    pub tags: Vec<String>,
    pub related: Vec<String>,
}

/// Difficulty levels
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, PartialOrd)]
pub enum DifficultyLevel {
    Beginner,
    Intermediate,
    Advanced,
    Expert,
}

/// Training data registry
#[derive(Clone)]
pub struct TrainingDataRegistry {
    entries: HashMap<String, TrainingDataEntry>,
    by_language: HashMap<String, Vec<String>>,
    by_framework: HashMap<String, Vec<String>>,
    by_category: HashMap<String, Vec<String>>,
    by_tag: HashMap<String, Vec<String>>,
}

impl TrainingDataRegistry {
    pub fn new() -> Self {
        let mut entries = HashMap::new();
        let mut by_language = HashMap::new();
        let mut by_framework = HashMap::new();
        let mut by_category = HashMap::new();
        let mut by_tag = HashMap::new();
        
        // TypeScript Examples
        entries.insert("ts-basic-function".to_string(), TrainingDataEntry {
            id: "ts-basic-function".to_string(),
            title: "Basic TypeScript Function".to_string(),
            category: TrainingCategory::BasicSyntax,
            language: "typescript".to_string(),
            framework: None,
            difficulty: DifficultyLevel::Beginner,
            description: "Simple function with type annotations".to_string(),
            code: r#"
function greet(name: string): string {
  return `Hello, ${name}!`;
}

const result = greet("World");
console.log(result); // "Hello, World!"
"#.to_string(),
            explanation: "TypeScript function with parameter and return type annotations".to_string(),
            output: Some("Hello, World!".to_string()),
            tags: vec!["typescript".to_string(), "function".to_string(), "basic".to_string()],
            related: vec!["ts-arrow-function".to_string()],
        });
        
        entries.insert("ts-react-component".to_string(), TrainingDataEntry {
            id: "ts-react-component".to_string(),
            title: "React Component with TypeScript".to_string(),
            category: TrainingCategory::CommonPatterns,
            language: "typescript".to_string(),
            framework: Some("react".to_string()),
            difficulty: DifficultyLevel::Intermediate,
            description: "Functional React component with props".to_string(),
            code: r#"
import React, { useState } from 'react';

interface ButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({ label, onClick, disabled = false }) => {
  const [isLoading, setIsLoading] = useState(false);

  const handleClick = async () => {
    setIsLoading(true);
    try {
      await onClick();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={disabled || isLoading}
      className="btn"
    >
      {isLoading ? 'Loading...' : label}
    </button>
  );
};
"#.to_string(),
            explanation: "React functional component with TypeScript interfaces and hooks".to_string(),
            output: None,
            tags: vec!["typescript".to_string(), "react".to_string(), "component".to_string()],
            related: vec!["ts-react-hook".to_string(), "ts-react-context".to_string()],
        });
        
        // Python Examples
        entries.insert("py-basic-function".to_string(), TrainingDataEntry {
            id: "py-basic-function".to_string(),
            title: "Basic Python Function".to_string(),
            category: TrainingCategory::BasicSyntax,
            language: "python".to_string(),
            framework: None,
            difficulty: DifficultyLevel::Beginner,
            description: "Simple function with type hints".to_string(),
            code: r#"
def greet(name: str) -> str:
    return f"Hello, {name}!"

result = greet("World")
print(result)  # "Hello, World!"
"#.to_string(),
            explanation: "Python function with type hints using f-strings".to_string(),
            output: Some("Hello, World!".to_string()),
            tags: vec!["python".to_string(), "function".to_string(), "basic".to_string()],
            related: vec!["py-class".to_string(), "py-decorator".to_string()],
        });
        
        entries.insert("py-fastapi-endpoint".to_string(), TrainingDataEntry {
            id: "py-fastapi-endpoint".to_string(),
            title: "FastAPI Endpoint".to_string(),
            category: TrainingCategory::CommonPatterns,
            language: "python".to_string(),
            framework: Some("fastapi".to_string()),
            difficulty: DifficultyLevel::Intermediate,
            description: "FastAPI endpoint with Pydantic model".to_string(),
            code: r#"
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

class User(BaseModel):
    name: str
    email: str
    age: int

@app.post("/users/")
async def create_user(user: User):
    if user.age < 0:
        raise HTTPException(status_code=400, detail="Age cannot be negative")
    return {"message": "User created", "user": user}

@app.get("/users/{user_id}")
async def get_user(user_id: int):
    # In real app, fetch from database
    return {"user_id": user_id, "name": "John Doe"}
"#.to_string(),
            explanation: "FastAPI endpoint with Pydantic validation".to_string(),
            output: None,
            tags: vec!["python".to_string(), "fastapi".to_string(), "api".to_string()],
            related: vec!["py-fastapi-dependency".to_string(), "py-fastapi-async".to_string()],
        });
        
        // Rust Examples
        entries.insert("rs-basic-function".to_string(), TrainingDataEntry {
            id: "rs-basic-function".to_string(),
            title: "Basic Rust Function".to_string(),
            category: TrainingCategory::BasicSyntax,
            language: "rust".to_string(),
            framework: None,
            difficulty: DifficultyLevel::Beginner,
            description: "Simple function with type annotations".to_string(),
            code: r#"
fn greet(name: &str) -> String {
    format!("Hello, {}!", name)
}

fn main() {
    let result = greet("World");
    println!("{}", result); // "Hello, World!"
}
"#.to_string(),
            explanation: "Rust function with borrowed string parameter".to_string(),
            output: Some("Hello, World!".to_string()),
            tags: vec!["rust".to_string(), "function".to_string(), "basic".to_string()],
            related: vec!["rs-struct".to_string(), "rs-impl".to_string()],
        });
        
        entries.insert("rs-axum-endpoint".to_string(), TrainingDataEntry {
            id: "rs-axum-endpoint".to_string(),
            title: "Axum Endpoint".to_string(),
            category: TrainingCategory::CommonPatterns,
            language: "rust".to_string(),
            framework: Some("axum".to_string()),
            difficulty: DifficultyLevel::Intermediate,
            description: "Axum endpoint with JSON response".to_string(),
            code: r#"
use axum::{routing::get, Router, Json};
use serde::Serialize;

#[derive(Serialize)]
struct UserResponse {
    id: String,
    name: String,
    email: String,
}

async fn get_user() -> Json<UserResponse> {
    Json(UserResponse {
        id: "123".to_string(),
        name: "John Doe".to_string(),
        email: "john@example.com".to_string(),
    })
}

pub fn router() -> Router {
    Router::new().route("/users/:id", get(get_user))
}
"#.to_string(),
            explanation: "Axum endpoint returning JSON response".to_string(),
            output: None,
            tags: vec!["rust".to_string(), "axum".to_string(), "api".to_string()],
            related: vec!["rs-axum-state".to_string(), "rs-axum-extractor".to_string()],
        });
        
        // Go Examples
        entries.insert("go-basic-function".to_string(), TrainingDataEntry {
            id: "go-basic-function".to_string(),
            title: "Basic Go Function".to_string(),
            category: TrainingCategory::BasicSyntax,
            language: "go".to_string(),
            framework: None,
            difficulty: DifficultyLevel::Beginner,
            description: "Simple function with type annotations".to_string(),
            code: r#"
package main

import "fmt"

func greet(name string) string {
    return fmt.Sprintf("Hello, %s!", name)
}

func main() {
    result := greet("World")
    fmt.Println(result) // "Hello, World!"
}
"#.to_string(),
            explanation: "Go function with string parameter".to_string(),
            output: Some("Hello, World!".to_string()),
            tags: vec!["go".to_string(), "function".to_string(), "basic".to_string()],
            related: vec!["go-struct".to_string(), "go-method".to_string()],
        });
        
        entries.insert("go-http-server".to_string(), TrainingDataEntry {
            id: "go-http-server".to_string(),
            title: "Go HTTP Server".to_string(),
            category: TrainingCategory::CommonPatterns,
            language: "go".to_string(),
            framework: None,
            difficulty: DifficultyLevel::Intermediate,
            description: "Simple HTTP server with handlers".to_string(),
            code: r#"
package main

import (
    "encoding/json"
    "net/http"
)

type User struct {
    ID    string `json:"id"`
    Name  string `json:"name"`
    Email string `json:"email"`
}

func getUser(w http.ResponseWriter, r *http.Request) {
    user := User{
        ID:    "123",
        Name:  "John Doe",
        Email: "john@example.com",
    }
    
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(user)
}

func main() {
    http.HandleFunc("/users/", getUser)
    http.ListenAndServe(":8080", nil)
}
"#.to_string(),
            explanation: "Go HTTP server with JSON response".to_string(),
            output: None,
            tags: vec!["go".to_string(), "http".to_string(), "api".to_string()],
            related: vec!["go-goroutine".to_string(), "go-channel".to_string()],
        });
        
        // Index entries
        for (id, entry) in &entries {
            by_language
                .entry(entry.language.clone())
                .or_insert_with(Vec::new)
                .push(id.clone());
            
            if let Some(framework) = &entry.framework {
                by_framework
                    .entry(framework.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
            
            let category_key = format!("{:?}", entry.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
            
            for tag in &entry.tags {
                by_tag
                    .entry(tag.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
        }
        
        Self {
            entries,
            by_language,
            by_framework,
            by_category,
            by_tag,
        }
    }
    
    pub fn get_entry(&self, id: &str) -> Option<&TrainingDataEntry> {
        self.entries.get(id)
    }
    
    pub fn get_entries_by_language(&self, language: &str) -> Vec<&TrainingDataEntry> {
        self.by_language
            .get(language)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_entries_by_framework(&self, framework: &str) -> Vec<&TrainingDataEntry> {
        self.by_framework
            .get(framework)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_entries_by_category(&self, category: &str) -> Vec<&TrainingDataEntry> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_entries_by_tag(&self, tag: &str) -> Vec<&TrainingDataEntry> {
        self.by_tag
            .get(tag)
            .map(|ids| ids.iter().filter_map(|id| self.entries.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&TrainingDataEntry> {
        let query_lower = query.to_lowercase();
        self.entries
            .values()
            .filter(|entry| {
                entry.title.to_lowercase().contains(&query_lower)
                    || entry.description.to_lowercase().contains(&query_lower)
                    || entry.code.to_lowercase().contains(&query_lower)
                    || entry.tags.iter().any(|tag| tag.to_lowercase().contains(&query_lower))
            })
            .collect()
    }
    
    pub fn list_languages(&self) -> Vec<String> {
        self.by_language.keys().cloned().collect()
    }
    
    pub fn list_frameworks(&self) -> Vec<String> {
        self.by_framework.keys().cloned().collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
    
    pub fn list_tags(&self) -> Vec<String> {
        self.by_tag.keys().cloned().collect()
    }
}

impl Default for TrainingDataRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_training_data_registry() {
        let registry = TrainingDataRegistry::new();
        let languages = registry.list_languages();
        assert!(languages.contains(&"typescript".to_string()));
        assert!(languages.contains(&"python".to_string()));
        assert!(languages.contains(&"rust".to_string()));
        assert!(languages.contains(&"go".to_string()));
    }

    #[test]
    fn test_get_entry() {
        let registry = TrainingDataRegistry::new();
        let entry = registry.get_entry("ts-basic-function");
        assert!(entry.is_some());
        assert_eq!(entry.unwrap().language, "typescript");
    }

    #[test]
    fn test_search() {
        let registry = TrainingDataRegistry::new();
        let results = registry.search("react");
        assert!(!results.is_empty());
    }
}
