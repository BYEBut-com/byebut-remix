//! Frontend Patterns Module
//! 
//! Comprehensive frontend development patterns and best practices.
//! Covers React, Vue, Angular, and modern frontend architectures.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Frontend pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum FrontendCategory {
    ComponentArchitecture,
    StateManagement,
    Routing,
    DataFetching,
    FormHandling,
    Styling,
    Animation,
    Accessibility,
    Performance,
    Testing,
    BuildOptimization,
    CodeSplitting,
    LazyLoading,
    ServerSideRendering,
    StaticSiteGeneration,
    IncrementalStaticRegeneration,
    ClientSideRendering,
    HybridRendering,
    EdgeRendering,
    PWA,
    OfflineFirst,
    Sync,
    ConflictResolution,
    VersionControl,
    Branching,
    Merging,
    Releasing,
    Deploying,
    Rolling,
    Canary,
    BlueGreen,
    FeatureFlags,
    Experiments,
    ABTesting,
    MultivariateTesting,
    UserResearch,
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

/// Frontend pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrontendPattern {
    pub id: String,
    pub name: String,
    pub category: FrontendCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<FrontendExample>,
    pub trade_offs: Vec<String>,
}

/// Frontend example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrontendExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Frontend patterns registry
#[derive(Clone)]
pub struct FrontendPatternsRegistry {
    patterns: HashMap<String, FrontendPattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl FrontendPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // Component Architecture
        patterns.insert("component_architecture".to_string(), FrontendPattern {
            id: "component_architecture".to_string(),
            name: "Component Architecture".to_string(),
            category: FrontendCategory::ComponentArchitecture,
            description: "Organize UI into reusable components".to_string(),
            purpose: "Create maintainable and reusable UI components".to_string(),
            when_to_use: vec![
                "Complex UIs".to_string(),
                "Reusable components".to_string(),
                "Team collaboration".to_string(),
            ],
            prerequisites: vec![
                "Component-based framework".to_string(),
                "Understanding of component lifecycle".to_string(),
            ],
            steps: vec![
                "Identify UI components".to_string(),
                "Design component hierarchy".to_string(),
                "Implement components".to_string(),
                "Test components".to_string(),
                "Document components".to_string(),
            ],
            tools: vec![
                "React".to_string(),
                "Vue".to_string(),
                "Angular".to_string(),
                "Svelte".to_string(),
            ],
            best_practices: vec![
                "Keep components small".to_string(),
                "Single responsibility".to_string(),
                "Prop drilling avoidance".to_string(),
                "Composition over inheritance".to_string(),
            ],
            anti_patterns: vec![
                "God components".to_string(),
                "Prop drilling".to_string(),
                "State in wrong place".to_string(),
            ],
            examples: vec![
                FrontendExample {
                    title: "React Component".to_string(),
                    language: "typescript".to_string(),
                    framework: "react".to_string(),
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
                    explanation: "React functional component with TypeScript".to_string(),
                },
            ],
            trade_offs: vec![
                "More files".to_string(),
                "More complexity".to_string(),
            ],
        });
        
        // State Management
        patterns.insert("state_management".to_string(), FrontendPattern {
            id: "state_management".to_string(),
            name: "State Management".to_string(),
            category: FrontendCategory::StateManagement,
            description: "Manage application state effectively".to_string(),
            purpose: "Handle complex state in applications".to_string(),
            when_to_use: vec![
                "Complex state".to_string(),
                "Multiple components sharing state".to_string(),
                "State synchronization".to_string(),
            ],
            prerequisites: vec![
                "Understanding of state".to_string(),
                "Component architecture".to_string(),
            ],
            steps: vec![
                "Identify state".to_string(),
                "Choose state management solution".to_string(),
                "Implement state management".to_string(),
                "Test state management".to_string(),
                "Optimize performance".to_string(),
            ],
            tools: vec![
                "Redux".to_string(),
                "MobX".to_string(),
                "Zustand".to_string(),
                "Recoil".to_string(),
                "Vuex".to_string(),
                "Pinia".to_string(),
            ],
            best_practices: vec![
                "Keep state minimal".to_string(),
                "Normalize state".to_string(),
                "Use selectors".to_string(),
                "Avoid state duplication".to_string(),
            ],
            anti_patterns: vec![
                "State in wrong place".to_string(),
                "Over-engineering".to_string(),
                "State duplication".to_string(),
            ],
            examples: vec![
                FrontendExample {
                    title: "Redux State".to_string(),
                    language: "typescript".to_string(),
                    framework: "react".to_string(),
                    code: r#"
import { createSlice, configureStore } from '@reduxjs/toolkit';
import { useSelector, useDispatch } from 'react-redux';

const counterSlice = createSlice({
  name: 'counter',
  initialState: { value: 0 },
  reducers: {
    increment: (state) => {
      state.value += 1;
    },
    decrement: (state) => {
      state.value -= 1;
    },
  },
});

export const { increment, decrement } = counterSlice.actions;

const store = configureStore({
  reducer: {
    counter: counterSlice.reducer,
  },
});

export const useAppSelector = useSelector;
export const useAppDispatch = useDispatch;
"#.to_string(),
                    explanation: "Redux state management".to_string(),
                },
            ],
            trade_offs: vec![
                "Complexity".to_string(),
                "Learning curve".to_string(),
            ],
        });
        
        // Routing
        patterns.insert("routing".to_string(), FrontendPattern {
            id: "routing".to_string(),
            name: "Client-Side Routing".to_string(),
            category: FrontendCategory::Routing,
            description: "Handle client-side routing".to_string(),
            purpose: "Navigate between pages without page reload".to_string(),
            when_to_use: vec![
                "Single Page Applications".to_string(),
                "Client-side navigation".to_string(),
            ],
            prerequisites: vec![
                "Component-based framework".to_string(),
                "Router library".to_string(),
            ],
            steps: vec![
                "Set up router".to_string(),
                "Define routes".to_string(),
                "Implement navigation".to_string(),
                "Handle route parameters".to_string(),
                "Implement lazy loading".to_string(),
            ],
            tools: vec![
                "React Router".to_string(),
                "Vue Router".to_string(),
                "Angular Router".to_string(),
                "SvelteKit".to_string(),
            ],
            best_practices: vec![
                "Use nested routes".to_string(),
                "Implement lazy loading".to_string(),
                "Handle 404 pages".to_string(),
                "Use proper URLs".to_string(),
            ],
            anti_patterns: vec![
                "Deep linking issues".to_string(),
                "State in URL".to_string(),
                "Complex routing logic".to_string(),
            ],
            examples: vec![
                FrontendExample {
                    title: "React Router".to_string(),
                    language: "typescript".to_string(),
                    framework: "react".to_string(),
                    code: r#"
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';

function App() {
  return (
    <BrowserRouter>
      <nav>
        <Link to="/">Home</Link>
        <Link to="/about">About</Link>
        <Link to="/users">Users</Link>
      </nav>
      
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/users" element={<Users />} />
        <Route path="/users/:id" element={<UserDetail />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
"#.to_string(),
                    explanation: "React Router configuration".to_string(),
                },
            ],
            trade_offs: vec![
                "SEO considerations".to_string(),
                "Complexity".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&FrontendPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&FrontendPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&FrontendPattern> {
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

impl Default for FrontendPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_frontend_patterns_registry() {
        let registry = FrontendPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"ComponentArchitecture".to_string()));
        assert!(categories.contains(&"StateManagement".to_string()));
        assert!(categories.contains(&"Routing".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = FrontendPatternsRegistry::new();
        let pattern = registry.get_pattern("component_architecture");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Component Architecture");
    }

    #[test]
    fn test_search() {
        let registry = FrontendPatternsRegistry::new();
        let results = registry.search("state");
        assert!(!results.is_empty());
    }
}
