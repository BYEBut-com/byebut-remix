//! Emergent Intelligence Module
//!
//! Enables emergent behavior and collective intelligence:
//! - Emergence from simple rules
//! - Collective consciousness
//! - Self-organizing systems
//! - Complex adaptive systems
//! - Holonic systems

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Emergent property
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmergentProperty {
    pub property_id: String,
    pub name: String,
    pub emergence_level: EmergenceLevel,
    pub basis_rules: Vec<String>,
    pub observed_behavior: String,
    pub stability: f64,
}

/// Emergence level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum EmergenceLevel {
    Micro,
    Meso,
    Macro,
    Global,
}

/// Holonic entity
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HolonicEntity {
    pub entity_id: String,
    pub level: HolonicLevel,
    pub sub_entities: Vec<String>,
    pub super_entity: Option<String>,
    pub autonomy: f64,
    pub capability: f64,
}

/// Holonic level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum HolonicLevel {
    Micro,
    Meso,
    Macro,
    Meta,
}

/// Emergent intelligence
pub struct EmergentIntelligence {
    pub emergent_properties: HashMap<String, EmergentProperty>,
    pub holonic_entities: HashMap<String, HolonicEntity>,
    pub system_state: SystemState,
}

/// System state
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemState {
    pub entropy: f64,
    pub order: f64,
    pub complexity: f64,
    pub adaptivity: f64,
    pub emergence_potential: f64,
}

impl EmergentIntelligence {
    pub fn new() -> Self {
        Self {
            emergent_properties: HashMap::new(),
            holonic_entities: HashMap::new(),
            system_state: SystemState {
                entropy: 0.5,
                order: 0.5,
                complexity: 0.5,
                adaptivity: 0.5,
                emergence_potential: 0.5,
            },
        }
    }

    pub fn register_emergent_property(&mut self, property: EmergentProperty) {
        self.emergent_properties.insert(property.property_id.clone(), property);
        self.update_system_state();
    }

    pub fn create_holonic_entity(&mut self, entity: HolonicEntity) {
        self.holonic_entities.insert(entity.entity_id.clone(), entity);
        self.update_system_state();
    }

    pub fn detect_emergence(&self, entity_id: &str) -> Option<EmergenceReport> {
        if let Some(entity) = self.holonic_entities.get(entity_id) {
            let sub_count = entity.sub_entities.len() as f64;
            let has_super = entity.super_entity.is_some();
            
            let emergence_score = if sub_count > 3.0 && has_super {
                0.8
            } else if sub_count > 1.0 {
                0.6
            } else {
                0.4
            };
            
            Some(EmergenceReport {
                entity_id: entity_id.to_string(),
                emergence_score,
                emergent_properties: self.emergent_properties.values()
                    .filter(|p| p.basis_rules.iter().any(|r| r.contains(entity_id)))
                    .cloned()
                    .collect(),
                recommendation: if emergence_score > 0.7 {
                    "Entity shows strong emergent properties".to_string()
                } else {
                    "Entity needs more sub-entities for emergence".to_string()
                },
            })
        } else {
            None
        }
    }

    pub fn calculate_collective_intelligence(&self) -> CollectiveIntelligence {
        let entity_count = self.holonic_entities.len();
        let emergent_count = self.emergent_properties.len();
        
        let avg_autonomy: f64 = self.holonic_entities
            .values()
            .map(|e| e.autonomy)
            .sum::<f64>() / entity_count.max(1) as f64;
        
        let avg_capability: f64 = self.holonic_entities
            .values()
            .map(|e| e.capability)
            .sum::<f64>() / entity_count.max(1) as f64;
        
        let emergence_factor = (emergent_count as f64 / entity_count.max(1) as f64).min(1.0);
        
        CollectiveIntelligence {
            entity_count,
            emergent_property_count: emergent_count,
            avg_autonomy,
            avg_capability,
            emergence_factor,
            collective_score: (avg_autonomy * 0.3 + avg_capability * 0.3 + emergence_factor * 0.4).min(1.0),
        }
    }

    fn update_system_state(&mut self) {
        let entity_count = self.holonic_entities.len() as f64;
        let emergent_count = self.emergent_properties.len() as f64;
        
        self.system_state.complexity = ((entity_count + emergent_count) / 10.0).min(1.0);
        self.system_state.adaptivity = entity_count / 10.0;
        self.system_state.emergence_potential = (emergent_count / entity_count.max(1.0)).min(1.0);
        self.system_state.entropy = 1.0 - (emergent_count / 10.0);
        self.system_state.order = emergent_count / 10.0;
    }
}

impl Default for EmergentIntelligence {
    fn default() -> Self {
        Self::new()
    }
}

/// Emergence report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmergenceReport {
    pub entity_id: String,
    pub emergence_score: f64,
    pub emergent_properties: Vec<EmergentProperty>,
    pub recommendation: String,
}

/// Collective intelligence
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CollectiveIntelligence {
    pub entity_count: usize,
    pub emergent_property_count: usize,
    pub avg_autonomy: f64,
    pub avg_capability: f64,
    pub emergence_factor: f64,
    pub collective_score: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_emergent_intelligence() {
        let intelligence = EmergentIntelligence::new();
        assert_eq!(intelligence.system_state.entropy, 0.5);
    }
}
