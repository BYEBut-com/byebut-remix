//! Mobile Development Module
//! 
//! Comprehensive mobile development patterns and best practices.
//! Covers iOS, Android, React Native, Flutter, and mobile architectures.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Mobile development category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum MobileCategory {
    iOS,
    Android,
    ReactNative,
    Flutter,
    Ionic,
    Xamarin,
    NativeScript,
    PWA,
    Hybrid,
    CrossPlatform,
    ProgressiveWebApp,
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

/// Mobile development pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobilePattern {
    pub id: String,
    pub name: String,
    pub category: MobileCategory,
    pub description: String,
    pub purpose: String,
    pub when_to_use: Vec<String>,
    pub prerequisites: Vec<String>,
    pub steps: Vec<String>,
    pub tools: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
    pub examples: Vec<MobileExample>,
    pub trade_offs: Vec<String>,
}

/// Mobile example
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MobileExample {
    pub title: String,
    pub language: String,
    pub framework: String,
    pub code: String,
    pub explanation: String,
}

/// Mobile patterns registry
#[derive(Clone)]
pub struct MobilePatternsRegistry {
    patterns: HashMap<String, MobilePattern>,
    by_category: HashMap<String, Vec<String>>,
}

impl MobilePatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        
        // React Native Pattern
        patterns.insert("react_native".to_string(), MobilePattern {
            id: "react_native".to_string(),
            name: "React Native".to_string(),
            category: MobileCategory::ReactNative,
            description: "Build mobile apps with React".to_string(),
            purpose: "Create cross-platform mobile applications".to_string(),
            when_to_use: vec![
                "Cross-platform development".to_string(),
                "React experience".to_string(),
                "Rapid prototyping".to_string(),
            ],
            prerequisites: vec![
                "React knowledge".to_string(),
                "JavaScript/TypeScript".to_string(),
                "Mobile development basics".to_string(),
            ],
            steps: vec![
                "Set up React Native project".to_string(),
                "Design app architecture".to_string(),
                "Implement components".to_string(),
                "Handle navigation".to_string(),
                "Test on devices".to_string(),
            ],
            tools: vec![
                "React Native CLI".to_string(),
                "Expo".to_string(),
                "Metro bundler".to_string(),
            ],
            best_practices: vec![
                "Use functional components".to_string(),
                "Use hooks".to_string(),
                "Optimize performance".to_string(),
                "Handle platform differences".to_string(),
            ],
            anti_patterns: vec![
                "Platform-specific code everywhere".to_string(),
                "Not handling performance".to_string(),
                "Ignoring platform guidelines".to_string(),
            ],
            examples: vec![
                MobileExample {
                    title: "React Native Component".to_string(),
                    language: "typescript".to_string(),
                    framework: "react_native".to_string(),
                    code: r#"
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface ButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({ title, onPress, disabled = false }) => {
  const [isLoading, setIsLoading] = useState(false);

  const handlePress = async () => {
    setIsLoading(true);
    try {
      await onPress();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.button, disabled && styles.disabled]}
      onPress={handlePress}
      disabled={disabled || isLoading}
    >
      <Text style={styles.text}>
        {isLoading ? 'Loading...' : title}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  disabled: {
    backgroundColor: '#ccc',
  },
  text: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
"#.to_string(),
                    explanation: "React Native button component".to_string(),
                },
            ],
            trade_offs: vec![
                "Performance overhead".to_string(),
                "Platform limitations".to_string(),
            ],
        });
        
        // Flutter Pattern
        patterns.insert("flutter".to_string(), MobilePattern {
            id: "flutter".to_string(),
            name: "Flutter".to_string(),
            category: MobileCategory::Flutter,
            description: "Build mobile apps with Dart".to_string(),
            purpose: "Create high-performance cross-platform apps".to_string(),
            when_to_use: vec![
                "High performance requirements".to_string(),
                "Custom UI designs".to_string(),
                "Single codebase".to_string(),
            ],
            prerequisites: vec![
                "Dart knowledge".to_string(),
                "Flutter SDK".to_string(),
                "Mobile development basics".to_string(),
            ],
            steps: vec![
                "Set up Flutter project".to_string(),
                "Design app architecture".to_string(),
                "Implement widgets".to_string(),
                "Handle navigation".to_string(),
                "Test on devices".to_string(),
            ],
            tools: vec![
                "Flutter SDK".to_string(),
                "Dart".to_string(),
                "Flutter DevTools".to_string(),
            ],
            best_practices: vec![
                "Use widgets".to_string(),
                "Keep widgets small".to_string(),
                "Use const constructors".to_string(),
                "Handle platform differences".to_string(),
            ],
            anti_patterns: vec![
                "Huge widget trees".to_string(),
                "Not using const".to_string(),
                "Ignoring performance".to_string(),
            ],
            examples: vec![
                MobileExample {
                    title: "Flutter Widget".to_string(),
                    language: "dart".to_string(),
                    framework: "flutter".to_string(),
                    code: r#"
import 'package:flutter/material.dart';

class Button extends StatelessWidget {
  final String title;
  final VoidCallback onPressed;
  final bool disabled;

  const Button({
    Key? key,
    required this.title,
    required this.onPressed,
    this.disabled = false,
  }) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return ElevatedButton(
      onPressed: disabled ? null : onPressed,
      style: ElevatedButton.styleFrom(
        backgroundColor: disabled ? Colors.grey : Colors.blue,
        padding: EdgeInsets.symmetric(horizontal: 24, vertical: 12),
      ),
      child: Text(
        title,
        style: TextStyle(
          color: Colors.white,
          fontSize: 16,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }
}
"#.to_string(),
                    explanation: "Flutter button widget".to_string(),
                },
            ],
            trade_offs: vec![
                "Dart learning curve".to_string(),
                "Larger app size".to_string(),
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
    
    pub fn get_pattern(&self, id: &str) -> Option<&MobilePattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&MobilePattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&MobilePattern> {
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

impl Default for MobilePatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mobile_patterns_registry() {
        let registry = MobilePatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"ReactNative".to_string()));
        assert!(categories.contains(&"Flutter".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = MobilePatternsRegistry::new();
        let pattern = registry.get_pattern("react_native");
        assert!(pattern.is_some());
        assert_eq!(pattern.unwrap().name, "React Native");
    }

    #[test]
    fn test_search() {
        let registry = MobilePatternsRegistry::new();
        let results = registry.search("flutter");
        assert!(!results.is_empty());
    }
}
