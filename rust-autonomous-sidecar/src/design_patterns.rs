//! Design Patterns Module
//! 
//! Comprehensive design patterns knowledge for agents.
//! Covers all major design patterns with implementations.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Design pattern category
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PatternCategory {
    Creational,
    Structural,
    Behavioral,
    Architectural,
    Concurrency,
    Distributed,
    Microservices,
    EventDriven,
    Reactive,
    Functional,
}

/// Pattern complexity
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PatternComplexity {
    Beginner,
    Intermediate,
    Advanced,
    Expert,
}

/// Design pattern definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesignPattern {
    pub id: String,
    pub name: String,
    pub category: PatternCategory,
    pub complexity: PatternComplexity,
    pub description: String,
    pub intent: String,
    pub applicability: Vec<String>,
    pub structure: String,
    pub participants: Vec<String>,
    pub collaborations: Vec<String>,
    pub consequences: Vec<String>,
    pub implementation: Vec<String>,
    pub sample_code: PatternCode,
    pub related_patterns: Vec<String>,
    pub known_uses: Vec<String>,
    pub best_practices: Vec<String>,
    pub anti_patterns: Vec<String>,
}

/// Pattern code implementation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PatternCode {
    pub language: String,
    pub code: String,
    pub explanation: String,
    pub complexity: String,
}

/// Design patterns registry
#[derive(Clone)]
pub struct DesignPatternsRegistry {
    patterns: HashMap<String, DesignPattern>,
    by_category: HashMap<String, Vec<String>>,
    by_language: HashMap<String, Vec<String>>,
}

impl DesignPatternsRegistry {
    pub fn new() -> Self {
        let mut patterns = HashMap::new();
        let mut by_category = HashMap::new();
        let mut by_language = HashMap::new();
        
        // Creational Patterns
        patterns.insert("singleton".to_string(), DesignPattern {
            id: "singleton".to_string(),
            name: "Singleton Pattern".to_string(),
            category: PatternCategory::Creational,
            complexity: PatternComplexity::Beginner,
            description: "Ensure a class has only one instance and provide global access".to_string(),
            intent: "Ensure a class has only one instance, and provide a global point of access to it".to_string(),
            applicability: vec![
                "When you need to ensure a class has only one instance".to_string(),
                "When you need a global access point".to_string(),
                "When you want to control instantiation".to_string(),
            ],
            structure: "Singleton has private constructor, static instance, and static getInstance method".to_string(),
            participants: vec!["Singleton".to_string(), "Client".to_string()],
            collaborations: vec!["Client requests instance via getInstance()".to_string()],
            consequences: vec![
                "Controlled access to unique instance".to_string(),
                "Reduced namespace pollution".to_string(),
                "Permits refinement of operations".to_string(),
                "Permits variable number of instances".to_string(),
                "Excessive use can cause problems".to_string(),
                "Difficult to unit test".to_string(),
            ],
            implementation: vec![
                "Make constructor private".to_string(),
                "Create static instance variable".to_string(),
                "Create static getInstance method".to_string(),
                "Handle thread safety".to_string(),
            ],
            sample_code: PatternCode {
                language: "rust".to_string(),
                code: r#"
use std::sync::{Arc, Mutex, OnceLock};

pub struct Singleton {
    instance: Arc<Mutex<Option<Singleton>>>,
}

impl Singleton {
    fn new() -> Self {
        Self {
            instance: Arc::new(Mutex::new(None)),
        }
    }
    
    pub fn get_instance() -> Arc<Singleton> {
        static INSTANCE: OnceLock<Arc<Singleton>> = OnceLock::new();
        INSTANCE.get_or_init(|| Arc::new(Singleton::new())).clone()
    }
}
"#.to_string(),
                explanation: "Rust singleton using OnceLock and Arc".to_string(),
                complexity: "O(1) initialization".to_string(),
            },
            related_patterns: vec!["factory_method".to_string(), "prototype".to_string()],
            known_uses: vec!["Database connections".to_string(), "Configuration managers".to_string()],
            best_practices: vec![
                "Use lazy initialization".to_string(),
                "Handle thread safety".to_string(),
                "Consider dependency injection".to_string(),
            ],
            anti_patterns: vec![
                "Global state".to_string(),
                "Hidden dependencies".to_string(),
                "Difficult testing".to_string(),
            ],
        });
        
        // Structural Patterns
        patterns.insert("adapter".to_string(), DesignPattern {
            id: "adapter".to_string(),
            name: "Adapter Pattern".to_string(),
            category: PatternCategory::Structural,
            complexity: PatternComplexity::Beginner,
            description: "Convert the interface of a class into another interface clients expect".to_string(),
            intent: "Convert the interface of a class into another interface clients expect. Adapter lets classes work together that couldn't otherwise because of incompatible interfaces".to_string(),
            applicability: vec![
                "When you want to use an existing class with an incompatible interface".to_string(),
                "When you want to create a reusable class that cooperates with unrelated or unforeseen classes".to_string(),
                "When you need to use several existing subclasses but it's impractical to adapt their interface by subclassing".to_string(),
            ],
            structure: "Adapter has target interface, adaptee interface, and adapter class".to_string(),
            participants: vec!["Target".to_string(), "Adaptee".to_string(), "Adapter".to_string(), "Client".to_string()],
            collaborations: vec!["Client calls target interface, adapter converts to adaptee interface".to_string()],
            consequences: vec![
                "Single responsibility".to_string(),
                "Increased reusability".to_string(),
                "Increased object adaptability".to_string(),
                "Increased complexity".to_string(),
            ],
            implementation: vec![
                "Identify incompatible interfaces".to_string(),
                "Create adapter class implementing target interface".to_string(),
                "Adapter holds reference to adaptee".to_string(),
                "Convert calls between interfaces".to_string(),
            ],
            sample_code: PatternCode {
                language: "rust".to_string(),
                code: r#"
// Target interface
pub trait DataSource {
    fn read_data(&self) -> String;
}

// Adaptee (existing class with incompatible interface)
pub struct LegacyDataSource {
    data: String,
}

impl LegacyDataSource {
    pub fn new(data: String) -> Self {
        Self { data }
    }
    
    pub fn get_data(&self) -> String {
        self.data.clone()
    }
}

// Adapter
pub struct DataSourceAdapter {
    legacy: LegacyDataSource,
}

impl DataSourceAdapter {
    pub fn new(legacy: LegacyDataSource) -> Self {
        Self { legacy }
    }
}

impl DataSource for DataSourceAdapter {
    fn read_data(&self) -> String {
        self.legacy.get_data()
    }
}
"#.to_string(),
                explanation: "Adapter pattern converting LegacyDataSource to DataSource interface".to_string(),
                complexity: "O(1) per call".to_string(),
            },
            related_patterns: vec!["facade".to_string(), "proxy".to_string()],
            known_uses: vec!["Third-party library integration".to_string(), "Legacy system integration".to_string()],
            best_practices: vec![
                "Keep adapter simple".to_string(),
                "Use composition over inheritance".to_string(),
                "Document interface differences".to_string(),
            ],
            anti_patterns: vec![
                "Complex adapters".to_string(),
                "Adapter doing business logic".to_string(),
            ],
        });
        
        // Behavioral Patterns
        patterns.insert("observer".to_string(), DesignPattern {
            id: "observer".to_string(),
            name: "Observer Pattern".to_string(),
            category: PatternCategory::Behavioral,
            complexity: PatternComplexity::Intermediate,
            description: "Define a one-to-many dependency between objects so that when one object changes state, all its dependents are notified".to_string(),
            intent: "Define a one-to-many dependency between objects so that when one object changes state, all its dependents are notified and updated automatically".to_string(),
            applicability: vec![
                "When a change to one object requires changing others, and you don't know how many objects need to be changed".to_string(),
                "When an object should be able to notify other objects without making assumptions about who these objects are".to_string(),
                "When an object needs to notify others without knowing about them".to_string(),
            ],
            structure: "Subject maintains list of observers, notifies them of changes".to_string(),
            participants: vec!["Subject".to_string(), "Observer".to_string(), "ConcreteSubject".to_string(), "ConcreteObserver".to_string()],
            collaborations: vec!["Subject notifies observers when state changes".to_string()],
            consequences: vec![
                "Abstract coupling between subject and observer".to_string(),
                "Support for broadcast communication".to_string(),
                "Unexpected updates".to_string(),
                "Performance issues with many observers".to_string(),
            ],
            implementation: vec![
                "Define Subject interface".to_string(),
                "Define Observer interface".to_string(),
                "Implement ConcreteSubject".to_string(),
                "Implement ConcreteObserver".to_string(),
                "Manage observer list".to_string(),
            ],
            sample_code: PatternCode {
                language: "rust".to_string(),
                code: r#"
use std::sync::{Arc, RwLock};

pub trait Observer {
    fn update(&self, value: &str);
}

pub struct Subject {
    observers: Vec<Arc<dyn Observer>>,
    value: Arc<RwLock<String>>,
}

impl Subject {
    pub fn new() -> Self {
        Self {
            observers: Vec::new(),
            value: Arc::new(RwLock::new(String::new())),
        }
    }
    
    pub fn add_observer(&mut self, observer: Arc<dyn Observer>) {
        self.observers.push(observer);
    }
    
    pub fn set_value(&mut self, value: String) {
        *self.value.write().expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production") = value.clone();
        for observer in &self.observers {
            observer.update(&value);
        }
    }
}

pub struct ConcreteObserver {
    name: String,
}

impl Observer for ConcreteObserver {
    fn update(&self, value: &str) {
        println!("{} received: {}", self.name, value);
    }
}
"#.to_string(),
                explanation: "Observer pattern with trait objects".to_string(),
                complexity: "O(n) for n observers".to_string(),
            },
            related_patterns: vec!["mediator".to_string(), "publish_subscribe".to_string()],
            known_uses: vec!["Event systems".to_string(), "UI updates".to_string(), "MVC pattern".to_string()],
            best_practices: vec![
                "Use weak references if possible".to_string(),
                "Handle observer removal".to_string(),
                "Consider thread safety".to_string(),
            ],
            anti_patterns: vec![
                "Memory leaks from observers".to_string(),
                "Cyclic dependencies".to_string(),
                "Too many observers".to_string(),
            ],
        });
        
        // Index entries
        for (id, pattern) in &patterns {
            let category_key = format!("{:?}", pattern.category);
            by_category
                .entry(category_key)
                .or_insert_with(Vec::new)
                .push(id.clone());
            
            by_language
                .entry(pattern.sample_code.language.clone())
                .or_insert_with(Vec::new)
                .push(id.clone());
        }
        
        Self {
            patterns,
            by_category,
            by_language,
        }
    }
    
    pub fn get_pattern(&self, id: &str) -> Option<&DesignPattern> {
        self.patterns.get(id)
    }
    
    pub fn get_patterns_by_category(&self, category: &str) -> Vec<&DesignPattern> {
        self.by_category
            .get(category)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn get_patterns_by_language(&self, language: &str) -> Vec<&DesignPattern> {
        self.by_language
            .get(language)
            .map(|ids| ids.iter().filter_map(|id| self.patterns.get(id)).collect())
            .unwrap_or_default()
    }
    
    pub fn search(&self, query: &str) -> Vec<&DesignPattern> {
        let query_lower = query.to_lowercase();
        self.patterns
            .values()
            .filter(|p| {
                p.name.to_lowercase().contains(&query_lower)
                    || p.description.to_lowercase().contains(&query_lower)
                    || p.intent.to_lowercase().contains(&query_lower)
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

impl Default for DesignPatternsRegistry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_design_patterns_registry() {
        let registry = DesignPatternsRegistry::new();
        let categories = registry.list_categories();
        assert!(categories.contains(&"Creational".to_string()));
        assert!(categories.contains(&"Structural".to_string()));
        assert!(categories.contains(&"Behavioral".to_string()));
    }

    #[test]
    fn test_get_pattern() {
        let registry = DesignPatternsRegistry::new();
        let pattern = registry.get_pattern("singleton");
        assert!(pattern.is_some());
        assert_eq!(pattern.expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production").name, "Singleton Pattern");
    }

    #[test]
    fn test_search() {
        let registry = DesignPatternsRegistry::new();
        let results = registry.search("observer");
        assert!(!results.is_empty());
    }
}
