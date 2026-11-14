//! Testing Strategies Module
//! 
//! Comprehensive testing strategies and best practices for agents.
//! Covers unit testing, integration testing, E2E testing, and more.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Testing strategy category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum TestingCategory {
    UnitTesting,
    IntegrationTesting,
    EndToEndTesting,
    PerformanceTesting,
    SecurityTesting,
    UsabilityTesting,
    AccessibilityTesting,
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

/// Testing strategy definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestingStrategy {
    pub id: String,
    pub name: String,
    pub category: TestingCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub metrics: Vec<TestingMetric>,
    pub examples: Vec<TestingExample>,
}

/// Testing metric
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestingMetric {
    pub name: String,
    pub description: String,
    pub target: String,
    pub measurement: String,
}

/// Testing example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TestingExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Testing strategies registry
#[derive(Clone)]
pub struct TestingStrategiesRegistry {
    strategies: HashMap<String, TestingStrategy>,
    by_category: HashMap<String, Vec<String>>,
    by_language: HashMap<String, Vec<String>>,
}

impl TestingStrategiesRegistry {
    pub fn new() -> Self {
        let mut strategies = HashMap::new();
        let mut by_category = HashMap::new();
        let mut by_language = HashMap::new();
        
        // Unit Testing Strategy
        strategies.insert("unit_testing".to_string(), TestingStrategy {
            id: "unit_testing".to_string(),
            name: "Unit Testing".to_string(),
            category: TestingCategory::UnitTesting,
            description: "Test individual units of code in isolation".to_string(),
            purpose: "Verify that individual components work correctly".to_string(),
            when_to_use: vec![
                "Testing individual functions".to_string(),
                "Testing classes and methods".to_string(),
                "Testing modules in isolation".to_string(),
            ],
            prerequisites: vec![
                "Test framework installed".to_string(),
                "Code is modular".to_string(),
                "Dependencies are mockable".to_string(),
            ],
            steps: vec![
                "Identify unit to test".to_string(),
                "Write test cases".to_string(),
                "Set up test environment".to_string(),
                "Execute tests".to_string(),
                "Verify results".to_string(),
            ],
            tools: vec![
                "Jest".to_string(),
                "Pytest".to_string(),
                "JUnit".to_string(),
                "RSpec".to_string(),
            ],
            best_practices: vec![
                "Test one thing at a time".to_string(),
                "Use descriptive test names".to_string(),
                "Arrange-Act-Assert pattern".to_string(),
                "Mock external dependencies".to_string(),
                "Test edge cases".to_string(),
                "Keep tests fast".to_string(),
            ],
            anti_patterns: vec![
                "Testing implementation details".to_string(),
                "Not testing edge cases".to_string(),
                "Using real dependencies".to_string(),
                "Making tests too complex".to_string(),
            ],
            metrics: vec![
                TestingMetric {
                    name: "coverage".to_string(),
                    description: "Code coverage percentage".to_string(),
                    target: "80%+".to_string(),
                    measurement: "coverage_report".to_string(),
                },
                TestingMetric {
                    name: "test_speed".to_string(),
                    description: "Test execution time".to_string(),
                    target: "<1s per test".to_string(),
                    measurement: "execution_time".to_string(),
                },
            ],
            examples: vec![
                TestingExample {
                    title: "TypeScript Unit Test".to_string(),
                    language: "typescript".to_string(),
                    framework: "jest".to_string(),
                    code: r#"
describe('Calculator', () => {
  describe('add', () => {
    it('should add two numbers correctly', () => {
      expect(add(2, 3)).toBe(5);
    });
    
    it('should handle negative numbers', () => {
      expect(add(-2, 3)).toBe(1);
    });
    
    it('should handle zero', () => {
      expect(add(0, 0)).toBe(0);
    });
  });
});
"#.to_string(),
                    explanation: "Unit test for add function".to_string(),
                },
            ],
        });
        
        // Integration Testing Strategy
        strategies.insert("integration_testing".to_string(), TestingStrategy {
            id: "integration_testing".to_string(),
            name: "Integration Testing".to_string(),
            category: TestingCategory::IntegrationTesting,
            description: "Test interactions between components".to_string(),
            purpose: "Verify that components work together correctly".to_string(),
            when_to_use: vec![
                "Testing API endpoints".to_string(),
                "Testing database interactions".to_string(),
                "Testing service integrations".to_string(),
            ],
            prerequisites: vec![
                "Test environment set up".to_string(),
                "Dependencies available".to_string(),
                "Test data prepared".to_string(),
            ],
            steps: vec![
                "Identify integration points".to_string(),
                "Set up test environment".to_string(),
                "Write integration tests".to_string(),
                "Execute tests".to_string(),
                "Verify results".to_string(),
            ],
            tools: vec![
                "Supertest".to_string(),
                "Postman".to_string(),
                "REST Assured".to_string(),
            ],
            best_practices: vec![
                "Test realistic scenarios".to_string(),
                "Use test databases".to_string(),
                "Clean up test data".to_string(),
                "Test error scenarios".to_string(),
            ],
            anti_patterns: vec![
                "Testing too many components".to_string(),
                "Not cleaning up test data".to_string(),
                "Using production data".to_string(),
            ],
            metrics: vec![
                TestingMetric {
                    name: "integration_coverage".to_string(),
                    description: "Integration test coverage".to_string(),
                    target: "70%+".to_string(),
                    measurement: "coverage_report".to_string(),
                },
            ],
            examples: vec![
                TestingExample {
                    title: "API Integration Test".to_string(),
                    language: "typescript".to_string(),
                    framework: "jest".to_string(),
                    code: r#"
import request from 'supertest';
import app from '../app';

describe('User API', () => {
  it('should create a user', async () => {
    const response = await request(app)
      .post('/api/users')
      .send({ name: 'John', email: 'john@example.com' })
      .expect(201);
    
    expect(response.body).toHaveProperty('id');
    expect(response.body.name).toBe('John');
  });
  
  it('should get user by id', async () => {
    const response = await request(app)
      .get('/api/users/1')
      .expect(200);
    
    expect(response.body.id).toBe(1);
  });
});
"#.to_string(),
                    explanation: "Integration test for user API".to_string(),
                },
            ],
        });
        
        // E2E Testing Strategy
        strategies.insert("e2e_testing".to_string(), TestingStrategy {
            id: "e2e_testing".to_string(),
            name: "End-to-End Testing".to_string(),
            category: TestingCategory::EndToEndTesting,
            description: "Test complete user workflows".to_string(),
            purpose: "Verify that the entire system works as expected".to_string(),
            when_to_use: vec![
                "Testing critical user journeys".to_string(),
                "Testing complete workflows".to_string(),
                "Validating user experience".to_string(),
            ],
            prerequisites: vec![
                "Test environment ready".to_string(),
                "Test data available".to_string(),
                "Browser automation tools".to_string(),
            ],
            steps: vec![
                "Identify user journeys".to_string(),
                "Write E2E tests".to_string(),
                "Set up test environment".to_string(),
                "Execute tests".to_string(),
                "Verify results".to_string(),
            ],
            tools: vec![
                "Playwright".to_string(),
                "Cypress".to_string(),
                "Selenium".to_string(),
            ],
            best_practices: vec![
                "Test critical paths".to_string(),
                "Use page object pattern".to_string(),
                "Keep tests maintainable".to_string(),
                "Test real user scenarios".to_string(),
            ],
            anti_patterns: vec![
                "Testing too many scenarios".to_string(),
                "Using brittle selectors".to_string(),
                "Not handling async operations".to_string(),
            ],
            metrics: vec![
                TestingMetric {
                    name: "e2e_coverage".to_string(),
                    description: "E2E test coverage".to_string(),
                    target: "Critical paths".to_string(),
                    measurement: "coverage_report".to_string(),
                },
            ],
            examples: vec![
                TestingExample {
                    title: "Playwright E2E Test".to_string(),
                    language: "typescript".to_string(),
                    framework: "playwright".to_string(),
                    code: r#"
import { test, expect } from '@playwright/test';

test('user can login', async ({ page }) => {
  await page.goto('/login');
  await page.fill('[name="email"]', 'user@example.com');
  await page.fill('[name="password"]', 'password123');
  await page.click('button[type="submit"]');
  
  await expect(page).toHaveURL('/dashboard');
  await expect(page.locator('h1')).toContainText('Dashboard');
});
"#.to_string(),
                    explanation: "E2E test for user login".to_string(),
                },
            ],
        });
        
        // Index entries
        for (id, strategy) in &strategies {
            let category_key = format!("{:?}", strategy.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
            
            for example in &strategy.examples {
                by_language
                    .entry(example.language.clone())
                    .or_insert_with(Vec::new)
                    .push(id.clone());
            }
        }
        
        Self {
            strategies,
            by_category,
            by_language,
        }
    }
    
    pub fn get_strategy(&self, id: &str) -> Option<&TestingStrategy> {
        self.strategies.get(id)
    }
    
    pub fn get_strategies_by_category(&self, category: &str) -> Vec<&TestingStrategy> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.strategies.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_strategies_by_language(&self, language: &str) -> Vec<&TestingStrategy> {
        self.by_language
            .get(language)
            .map(|ids| ids.iter().filter_map(|id| self.strategies.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&TestingStrategy> {
        let query_lower = query.to_lowercase();
        self.strategies
            .values()
            .filter(|s| {
                s.name.to_lowercase().contains(&query_lower)
                    || s.description.to_lowercase().contains(&query_lower)
                    || s.purpose.to_lowercase().contains(&query_lower)
            })
            .collect()
    }
    
    pub fn list_categories(&self) -> Vec<String> {
        self.by_category.keys().cloned().collect()
    }
    
    pub fn list_languages(&self) -> Vec<String> {
        self.by_language.keys().cloned().collect()
    }
}

impl Default for TestingStrategiesRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_testing_strategies_registry() {
        let registry = TestingStrategiesRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"UnitTesting".to_string()));
        assert!(categories.contains(&"IntegrationTesting".to_string()));
        assert!(categories.contains(&"EndToEndTesting".to_string()));
    }

    #[test]
    fn test_get_strategy() {
        let registry = TestingStrategiesRegistry::new();
        let strategy = registry.get_strategy("unit_testing");
        assert!(strategy.is_some());
        assert_eq!(strategy.unwrap().name, "Unit Testing");
    }

    #[test]
    fn test_search() {
        let registry = TestingStrategiesRegistry::new();
        let results = registry.search("integration");
        assert!(!results.is_empty());
    }
}
