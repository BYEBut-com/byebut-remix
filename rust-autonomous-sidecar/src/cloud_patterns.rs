//! Cloud Computing Module
//! 
//! Comprehensive cloud computing patterns and best practices.
//! Covers AWS, Azure, GCP, and cloud-native architectures.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Cloud computing category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CloudCategory {
    AWS,
    Azure,
    GCP,
    Serverless,
    Containers,
    Kubernetes,
    Docker,
    Microservices,
    ServerlessFunctions,
    EventDriven,
    StreamProcessing,
    BatchProcessing,
    RealTimeProcessing,
    OfflineProcessing,
    Sync,
    Async,
    Parallel,
    Sequential,
    Concurrent,
    Distributed,
    Centralized,
    Decentralized,
    PeerToPeer,
    ClientServer,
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

/// Cloud computing pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloudPattern {
    pub id: String,
    pub name: String,
    pub category: CloudCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<CloudExample>,
    pub trade_offs: Vec<String>,
}

/// Cloud example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloudExample {
    pub title: String,
    pub language: String,
    pub platform: String,
    pub code: String,
    pub explanation: String,
}

/// Cloud patterns registry
#[derive(Clone)]
pub struct CloudPatternsRegistry {
    patterns: HashMap<String, CloudPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl CloudPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // AWS Lambda
        patterns.insert("aws_lambda".to_string(), CloudPattern {
            id: "aws_lambda".to_string(),
            name: "AWS Lambda".to_string(),
            category: CloudCategory::AWS,
            description: "Serverless compute service".to_string(),
            purpose: "Run code without provisioning servers".to_string(),
            when_to_use: vec![
                "Serverless applications".to_string(),
                "Event-driven processing".to_string(),
                "Microservices".to_string(),
            ],
            prerequisites: vec![
                "AWS account".to_string(),
                "Lambda function".to_string(),
                "IAM roles".to_string(),
            ],
            steps: vec![
                "Create Lambda function".to_string(),
                "Configure triggers".to_string(),
                "Set up IAM roles".to_string(),
                "Test function".to_string(),
                "Monitor function".to_string(),
            ],
            tools: vec![
                "AWS Lambda".to_string(),
                "AWS SAM".to_string(),
                "Serverless Framework".to_string(),
            ],
            best_practices: vec![
                "Keep functions small".to_string(),
                "Use environment variables".to_string(),
                "Implement error handling".to_string(),
                "Monitor performance".to_string(),
            ],
            anti_patterns: vec![
                "Long-running functions".to_string(),
                "No error handling".to_string(),
                "Cold start issues".to_string(),
            ],
            examples: vec![
                CloudExample {
                    title: "Lambda Function".to_string(),
                    language: "python".to_string(),
                    platform: "aws_lambda".to_string(),
                    code: r#"
import json
import boto3

def lambda_handler(event, context):
    # Process event
    body = json.loads(event['body'])
    
    # Business logic
    result = process_data(body)
    
    return {
        'statusCode': 200,
        'body': json.dumps(result)
    }

def process_data(data):
    # Process data
    return {'processed': data}
"#.to_string(),
                    explanation: "AWS Lambda function".to_string(),
                },
            ],
            trade_offs: vec![
                "Cold start latency".to_string(),
                "Execution time limits".to_string(),
                "Vendor lock-in".to_string(),
            ],
        });
        
        // Azure Functions
        patterns.insert("azure_functions".to_string(), CloudPattern {
            id: "azure_functions".to_string(),
            name: "Azure Functions".to_string(),
            category: CloudCategory::Azure,
            description: "Serverless compute service".to_string(),
            purpose: "Run code without provisioning servers".to_string(),
            when_to_use: vec![
                "Serverless applications".to_string(),
                "Event-driven processing".to_string(),
                "Microservices".to_string(),
            ],
            prerequisites: vec![
                "Azure account".to_string(),
                "Function app".to_string(),
                "Azure Storage".to_string(),
            ],
            steps: vec![
                "Create Function app".to_string(),
                "Configure triggers".to_string(),
                "Set up bindings".to_string(),
                "Test function".to_string(),
                "Monitor function".to_string(),
            ],
            tools: vec![
                "Azure Functions".to_string(),
                "Azure CLI".to_string(),
                "Azure Portal".to_string(),
            ],
            best_practices: vec![
                "Keep functions small".to_string(),
                "Use environment variables".to_string(),
                "Implement error handling".to_string(),
                "Monitor performance".to_string(),
            ],
            anti_patterns: vec![
                "Long-running functions".to_string(),
                "No error handling".to_string(),
                "Cold start issues".to_string(),
            ],
            examples: vec![
                CloudExample {
                    title: "Azure Function".to_string(),
                    language: "csharp".to_string(),
                    platform: "azure_functions".to_string(),
                    code: r#"
using System;
using System.IO;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.WebJobs;
using Microsoft.Azure.WebJobs.Extensions.Http;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

public static class ProcessData
{
    [FunctionName("ProcessData")]
    public static async Task<IActionResult> Run(
        [HttpTrigger(AuthorizationLevel.Function, "post", Route = null)] HttpRequest req,
        ILogger log)
    {
        string requestBody = await new StreamReader(req.Body).ReadToEndAsync();
        var data = JsonConvert.DeserializeObject(requestBody);
        
        // Process data
        var result = Process(data);
        
        return new OkObjectResult(result);
    }
    
    private static object Process(object data)
    {
        // Process data
        return new { processed = data };
    }
}
"#.to_string(),
                    explanation: "Azure Function".to_string(),
                },
            ],
            trade_offs: vec![
                "Cold start latency".to_string(),
                "Execution time limits".to_string(),
                "Vendor lock-in".to_string(),
            ],
        });
        
        // Kubernetes
        patterns.insert("kubernetes".to_string(), CloudPattern {
            id: "kubernetes".to_string(),
            name: "Kubernetes".to_string(),
            category: CloudCategory::Kubernetes,
            description: "Container orchestration platform".to_string(),
            purpose: "Orchestrate containerized applications".to_string(),
            when_to_use: vec![
                "Container orchestration".to_string(),
                "Microservices".to_string(),
                "Scalable applications".to_string(),
            ],
            prerequisites: vec![
                "Kubernetes cluster".to_string(),
                "Container images".to_string(),
                "kubectl".to_string(),
            ],
            steps: vec![
                "Set up Kubernetes cluster".to_string(),
                "Create deployments".to_string(),
                "Configure services".to_string(),
                "Set up ingress".to_string(),
                "Monitor cluster".to_string(),
            ],
            tools: vec![
                "Kubernetes".to_string(),
                "kubectl".to_string(),
                "Helm".to_string(),
                "Kustomize".to_string(),
            ],
            best_practices: vec![
                "Use namespaces".to_string(),
                "Implement resource limits".to_string(),
                "Use health checks".to_string(),
                "Monitor cluster".to_string(),
            ],
            anti_patterns: vec![
                "No resource limits".to_string(),
                "No health checks".to_string(),
                "Monolithic deployments".to_string(),
            ],
            examples: vec![
                CloudExample {
                    title: "Kubernetes Deployment".to_string(),
                    language: "yaml".to_string(),
                    platform: "kubernetes".to_string(),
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
        resources:
          requests:
            memory: "64Mi"
            cpu: "250m"
          limits:
            memory: "128Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 30
          periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: app-service
spec:
  selector:
    app: app
  ports:
  - port: 80
    targetPort: 8080
  type: LoadBalancer
"#.to_string(),
                    explanation: "Kubernetes deployment and service".to_string(),
                },
            ],
            trade_offs: vec![
                "Complexity".to_string(),
                "Learning curve".to_string(),
                "Operational overhead".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&CloudPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&CloudPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&CloudPattern> {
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

impl Default for CloudPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cloud_patterns_registry() {
        let registry = CloudPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"AWS".to_string()));
        assert!(categories.contains(&"Azure".to_string()));
        assert!(categories.contains(&"Kubernetes".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = CloudPatternsRegistry::new();
        let pattern = registry.get_pattern("aws_lambda");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "AWS Lambda");
    }

    #[test]
    fn test_search() {
        let registry = CloudPatternsRegistry::new();
        let results = registry.search("kubernetes");
        assert!(!results.is_empty());
    }
}
