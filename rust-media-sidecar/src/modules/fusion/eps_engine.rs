//! EPS Engine - Evolutionary Procedural Systems
//!
//! Algoritmos genéticos que evolucionan configuraciones de generación procedimental.
//!
//! Architecture:
//! - Genetic algorithm (selection, crossover, mutation)
//! - Genome representation (uses DPG parameters)
//! - Fitness evaluation
//!
//! Fase 1.3: Core Innovation (depends on DPG Engine)

use super::dpg_engine::DPGParameters;
use serde::{Deserialize, Serialize};
use rand::Rng;

/// Genoma - representación del individuo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Genome {
    /// Parámetros DPG (genoma)
    pub params: DPGParameters,
    
    /// Fitness score
    pub fitness: f32,
    
    /// Generation number
    pub generation: u32,
}

impl Genome {
    /// Crear genoma aleatorio
    pub fn random(size: usize, learning_rate: f32) -> Self {
        let mut rng = rand::thread_rng();
        let mut params = DPGParameters::new(size, learning_rate);
        
        for p in params.params.iter_mut() {
            *p = rng.gen_range(0.0..1.0);
        }
        
        Self {
            params,
            fitness: 0.0,
            generation: 0,
        }
    }
    
    /// Crossover (single-point)
    pub fn crossover(&self, other: &Genome) -> Genome {
        let mut rng = rand::thread_rng();
        let size = self.params.params.len();
        let crossover_point = rng.gen_range(0..size);
        
        let mut child_params = self.params.clone();
        
        // Copy from other genome after crossover point
        for i in crossover_point..size {
            child_params.params[i] = other.params.params[i];
        }
        
        Genome {
            params: child_params,
            fitness: 0.0,
            generation: self.generation + 1,
        }
    }
    
    /// Mutate (random mutation)
    pub fn mutate(&mut self, mutation_rate: f32) {
        let mut rng = rand::thread_rng();
        
        for param in self.params.params.iter_mut() {
            if rng.gen::<f32>() < mutation_rate {
                *param = rng.gen_range(0.0..1.0);
            }
        }
    }
}

/// Fitness function type
pub type FitnessFunction = fn(&DPGParameters) -> f32;

/// EPS Engine - Evolutionary Procedural Systems
pub struct EPSEngine {
    /// Población actual
    pub population: Vec<Genome>,
    
    /// Tamaño de población
    pub population_size: usize,
    
    /// Mutation rate
    pub mutation_rate: f32,
    
    /// Crossover rate
    pub crossover_rate: f32,
    
    /// Fitness function
    pub fitness_fn: Option<FitnessFunction>,
    
    /// Generación actual
    pub current_generation: u32,
}

impl EPSEngine {
    /// Crear nuevo engine
    pub fn new(population_size: usize, genome_size: usize) -> Self {
        let mut population = Vec::new();
        
        for _ in 0..population_size {
            population.push(Genome::random(genome_size, 0.01));
        }
        
        Self {
            population,
            population_size,
            mutation_rate: 0.01,
            crossover_rate: 0.7,
            fitness_fn: None,
            current_generation: 0,
        }
    }
    
    /// Set fitness function
    pub fn set_fitness_fn(&mut self, fitness_fn: FitnessFunction) {
        self.fitness_fn = Some(fitness_fn);
    }
    
    /// Evaluar fitness de toda la población
    pub fn evaluate_fitness(&mut self) {
        if let Some(fitness_fn) = self.fitness_fn {
            for genome in self.population.iter_mut() {
                genome.fitness = fitness_fn(&genome.params);
            }
        }
    }
    
    /// Selection (tournament selection)
    fn select_parent(&self, tournament_size: usize) -> &Genome {
        let mut rng = rand::thread_rng();
        let mut best: Option<&Genome> = None;
        
        for _ in 0..tournament_size {
            let idx = rng.gen_range(0..self.population.len());
            let candidate = &self.population[idx];
            
            if let Some(current_best) = best {
                if candidate.fitness > current_best.fitness {
                    best = Some(candidate);
                }
            } else {
                best = Some(candidate);
            }
        }
        
        best.expect("Tournament selection requires non-empty population")
    }
    
    /// Evolve one generation
    pub fn evolve_generation(&mut self) {
        self.evaluate_fitness();
        
        let mut new_population = Vec::new();
        let mut rng = rand::thread_rng();
        
        // Elitism: keep best individual
        let mut sorted_pop = self.population.clone();
        sorted_pop.sort_by(|a, b| b.fitness.partial_cmp(&a.fitness).unwrap_or(std::cmp::Ordering::Equal));
        new_population.push(sorted_pop[0].clone());
        
        // Generate rest of population
        while new_population.len() < self.population_size {
            let parent1 = self.select_parent(3);
            let parent2 = self.select_parent(3);
            
            let mut child = if rng.gen::<f32>() < self.crossover_rate {
                parent1.crossover(parent2)
            } else {
                parent1.clone()
            };
            
            child.mutate(self.mutation_rate);
            child.generation = self.current_generation + 1;
            new_population.push(child);
        }
        
        self.population = new_population;
        self.current_generation += 1;
    }
    
    /// Evolve multiple generations
    pub fn evolve(&mut self, generations: usize) {
        for _ in 0..generations {
            self.evolve_generation();
        }
    }
    
    /// Get best individual
    pub fn get_best(&self) -> Option<&Genome> {
        self.population.iter()
            .max_by(|a, b| a.fitness.partial_cmp(&b.fitness).unwrap_or(std::cmp::Ordering::Equal))
    }
    
    /// Get population stats
    pub fn get_stats(&self) -> PopulationStats {
        let fitnesses: Vec<f32> = self.population.iter().map(|g| g.fitness).collect();
        
        let avg_fitness = fitnesses.iter().sum::<f32>() / fitnesses.len() as f32;
        let max_fitness = fitnesses.iter().fold(f32::NEG_INFINITY, |a, &b| a.max(b));
        let min_fitness = fitnesses.iter().fold(f32::INFINITY, |a, &b| a.min(b));
        
        PopulationStats {
            generation: self.current_generation,
            avg_fitness,
            max_fitness,
            min_fitness,
            population_size: self.population.len(),
        }
    }
}

/// Population statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PopulationStats {
    pub generation: u32,
    pub avg_fitness: f32,
    pub max_fitness: f32,
    pub min_fitness: f32,
    pub population_size: usize,
}

#[cfg(test)]
mod tests {
    use super::*;
    
    fn simple_fitness(params: &DPGParameters) -> f32 {
        // Fitness = sum of parameters (simple test)
        params.params.iter().sum()
    }
    
    #[test]
    fn test_genome_creation() {
        let genome = Genome::random(10, 0.01);
        assert_eq!(genome.params.params.len(), 10);
        assert_eq!(genome.generation, 0);
    }
    
    #[test]
    fn test_crossover() {
        let genome1 = Genome::random(10, 0.01);
        let genome2 = Genome::random(10, 0.01);
        
        let child = genome1.crossover(&genome2);
        
        assert_eq!(child.params.params.len(), 10);
        assert_eq!(child.generation, 1);
    }
    
    #[test]
    fn test_mutation() {
        let mut genome = Genome::random(10, 0.01);
        let original = genome.params.params.clone();
        
        genome.mutate(1.0); // 100% mutation rate
        
        // Should be different after mutation
        assert_ne!(genome.params.params, original);
    }
    
    #[test]
    fn test_eps_engine_creation() {
        let engine = EPSEngine::new(20, 10);
        assert_eq!(engine.population.len(), 20);
        assert_eq!(engine.current_generation, 0);
    }
    
    #[test]
    fn test_fitness_evaluation() {
        let mut engine = EPSEngine::new(20, 10);
        engine.set_fitness_fn(simple_fitness);
        
        engine.evaluate_fitness();
        
        // All genomes should have fitness > 0
        for genome in engine.population.iter() {
            assert!(genome.fitness > 0.0);
        }
    }
    
    #[test]
    fn test_evolution() {
        let mut engine = EPSEngine::new(20, 10);
        engine.set_fitness_fn(simple_fitness);
        
        let initial_best = engine.get_best().map(|g| g.fitness).unwrap_or(0.0);
        
        engine.evolve(10);
        
        let final_best = engine.get_best().map(|g| g.fitness).unwrap_or(0.0);
        
        // Fitness should improve
        assert!(final_best >= initial_best);
        assert_eq!(engine.current_generation, 10);
    }
    
    #[test]
    fn test_population_stats() {
        let mut engine = EPSEngine::new(20, 10);
        engine.set_fitness_fn(simple_fitness);
        engine.evaluate_fitness();
        
        let stats = engine.get_stats();
        
        assert_eq!(stats.generation, 0);
        assert!(stats.avg_fitness > 0.0);
        assert!(stats.max_fitness >= stats.avg_fitness);
        assert!(stats.min_fitness <= stats.avg_fitness);
    }
}
