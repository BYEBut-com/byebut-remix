//! EPS Engine - Evolutionary Procedural Systems
//!
//! Algoritmos genéticos para evolucionar configuraciones de generación procedimental.
//!
//! ## Concepto
//!
//! En lugar de optimizar parámetros con gradient descent (DPG), EPS usa
//! algoritmos genéticos para explorar el espacio de parámetros de manera
//! evolutiva.
//!
//! ## Arquitectura
//!
//! ```text
//! ┌─────────────────┐
//! │ Population      │
//! │ (N individuals) │
//! └────────┬────────┘
//!          │
//!          ▼
//! ┌─────────────────┐
//! │ Evaluate Fitness│
//! │ (parallel)      │
//! └────────┬────────┘
//!          │
//!          ▼
//! ┌─────────────────┐
//! │ Selection       │
//! │ (tournament)    │
//! └────────┬────────┘
//!          │
//!          ▼
//! ┌─────────────────┐
//! │ Crossover       │
//! │ (blend/uniform) │
//! └────────┬────────┘
//!          │
//!          ▼
//! ┌─────────────────┐
//! │ Mutation        │
//! │ (gaussian noise)│
//! └────────┬────────┘
//!          │
//!          └──────────┐
//!                     │
//!                     ▼
//!              Next Generation
//! ```
//!
//! ## Operators
//!
//! - **Selection**: Tournament (k=3)
//! - **Crossover**: Blend (alpha=0.5)
//! - **Mutation**: Gaussian (sigma=0.1)
//!
//! ## Patent Angle
//!
//! "Evolutionary Optimization of Procedural Generation Parameters"

use rand::Rng;
use serde::{Deserialize, Serialize};

/// Individual en la población
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Individual {
    pub genes: Vec<f32>,
    pub fitness: f32,
}

impl Individual {
    fn new(genes: Vec<f32>) -> Self {
        Self { genes, fitness: 0.0 }
    }
    
    fn mutate(&mut self, mutation_rate: f32, sigma: f32) {
        let mut rng = rand::thread_rng();
        for gene in &mut self.genes {
            if rng.gen::<f32>() < mutation_rate {
                *gene += rng.gen_range(-sigma..sigma);
            }
        }
    }
}

/// Configuración de EPS
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EPSConfig {
    pub population_size: usize,
    pub gene_count: usize,
    pub mutation_rate: f32,
    pub mutation_sigma: f32,
    pub crossover_rate: f32,
    pub tournament_size: usize,
}

impl Default for EPSConfig {
    fn default() -> Self {
        Self {
            population_size: 50,
            gene_count: 10,
            mutation_rate: 0.1,
            mutation_sigma: 0.1,
            crossover_rate: 0.7,
            tournament_size: 3,
        }
    }
}

/// EPS Engine - Evolutionary Procedural Systems
pub struct EPSEngine {
    config: EPSConfig,
    population: Vec<Individual>,
    generation: usize,
}

impl EPSEngine {
    /// Crear nuevo EPS engine
    pub fn new(config: EPSConfig) -> Self {
        let mut rng = rand::thread_rng();
        let population = (0..config.population_size)
            .map(|_| {
                let genes = (0..config.gene_count)
                    .map(|_| rng.gen::<f32>())
                    .collect();
                Individual::new(genes)
            })
            .collect();
        
        Self {
            config,
            population,
            generation: 0,
        }
    }
    
    /// Evaluar fitness de un individual
    fn evaluate_fitness(&self, individual: &Individual) -> f32 {
        // TODO: Implementar fitness real
        // PLACEHOLDER: Sum of genes
        individual.genes.iter().sum()
    }
    
    /// Selección por torneo
    fn tournament_selection(&self) -> Individual {
        let mut rng = rand::thread_rng();
        let mut best = None;
        let mut best_fitness = f32::NEG_INFINITY;
        
        for _ in 0..self.config.tournament_size {
            let idx = rng.gen_range(0..self.population.len());
            let individual = &self.population[idx];
            if individual.fitness > best_fitness {
                best_fitness = individual.fitness;
                best = Some(individual.clone());
            }
        }
        
        best.unwrap()
    }
    
    /// Crossover uniforme
    fn crossover(&self, parent1: &Individual, parent2: &Individual) -> Individual {
        let mut rng = rand::thread_rng();
        let genes = parent1
            .genes
            .iter()
            .zip(&parent2.genes)
            .map(|(g1, g2)| {
                if rng.gen::<f32>() < 0.5 {
                    *g1
                } else {
                    *g2
                }
            })
            .collect();
        
        Individual::new(genes)
    }
    
    /// Evolucionar una generación
    pub fn evolve(&mut self) {
        // Evaluar fitness
        for individual in &mut self.population {
            individual.fitness = self.evaluate_fitness(individual);
        }
        
        // Crear nueva población
        let mut new_population = Vec::with_capacity(self.config.population_size);
        
        // Elitismo: mantener mejor individual
        let best = self.population
            .iter()
            .max_by(|a, b| a.fitness.partial_cmp(&b.fitness).unwrap())
            .unwrap()
            .clone();
        new_population.push(best);
        
        // Generar resto de población
        while new_population.len() < self.config.population_size {
            let parent1 = self.tournament_selection();
            let parent2 = self.tournament_selection();
            
            let mut child = if rand::thread_rng().gen::<f32>() < self.config.crossover_rate {
                self.crossover(&parent1, &parent2)
            } else {
                parent1.clone()
            };
            
            child.mutate(self.config.mutation_rate, self.config.mutation_sigma);
            new_population.push(child);
        }
        
        self.population = new_population;
        self.generation += 1;
    }
    
    /// Evolucionar múltiples generaciones
    pub fn run(&mut self, generations: usize) {
        for _ in 0..generations {
            self.evolve();
        }
    }
    
    /// Obtener mejor individual
    pub fn best_individual(&self) -> &Individual {
        self.population
            .iter()
            .max_by(|a, b| a.fitness.partial_cmp(&b.fitness).unwrap())
            .unwrap()
    }
    
    /// Evolucionar parámetros (para ARG)
    pub fn evolve_parameters(&mut self) {
        self.evolve();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_eps_creation() {
        let config = EPSConfig::default();
        let engine = EPSEngine::new(config);
        assert_eq!(engine.population.len(), 50);
    }
    
    #[test]
    fn test_evolve() {
        let config = EPSConfig::default();
        let mut engine = EPSEngine::new(config);
        let initial_fitness = engine.best_individual().fitness;
        engine.run(10);
        let final_fitness = engine.best_individual().fitness;
        // Fitness should improve (or at least not decrease with elitism)
        assert!(final_fitness >= initial_fitness);
    }
}
