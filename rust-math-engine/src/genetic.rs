//! Algoritmos genéticos: población real-valued, selección por torneo,
//! cruce uniforme, mutación gaussiana. Determinístico con seed.
//! El caller pasa la función de fitness — el motor no hardcodea objetivos.

use crate::error::{limits, MathError};
use rand::{Rng, SeedableRng};
use rand::rngs::StdRng;
use crate::rng::standard_normal;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneticConfig {
    /// Dimensión del genoma.
    pub gene_dim: usize,
    /// Rango de inicialización/mutación por gen [min, max].
    pub bounds: (f64, f64),
    pub population: usize,
    pub generations: usize,
    pub tournament_size: usize,
    /// Probabilidad de mutación por gen.
    pub mutation_rate: f64,
    /// Desviación gaussiana de la mutación (fracción del rango).
    pub mutation_sigma: f64,
    pub seed: u64,
    /// Fracción de élite que pasa intacta.
    pub elite_fraction: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct GeneticResult {
    pub best_genes: Vec<f64>,
    pub best_fitness: f64,
    /// Fitness del mejor por generación (para convergencia).
    pub history: Vec<f64>,
    pub generations_run: usize,
    pub seed: u64,
}

fn tournament_select(fitness: &[f64], indices: &[usize], k: usize, rng: &mut StdRng) -> usize {
    let mut best = indices[rng.gen_range(0..indices.len())];
    let mut best_f = fitness[best];
    for _ in 1..k {
        let cand = indices[rng.gen_range(0..indices.len())];
        if fitness[cand] > best_f {
            best = cand;
            best_f = fitness[cand];
        }
    }
    best
}

/// Maximiza `fitness(genes) -> f64`. Errores del fitness se tratan como -inf.
pub fn genetic_optimize<F>(
    config: &GeneticConfig,
    fitness: F,
) -> Result<GeneticResult, MathError>
where
    F: Fn(&[f64]) -> f64,
{
    if config.gene_dim == 0 || config.population < 4 || config.generations == 0 {
        return Err(MathError::InvalidParams("gene_dim>0, population>=4, generations>0"));
    }
    if config.population > limits::MAX_GENETIC_POP
        || config.generations > limits::MAX_GENETIC_GENS
    {
        return Err(MathError::LimitExceeded { detail: "population/generations exceden límites".into() });
    }
    let (lo, hi) = config.bounds;
    if !(lo < hi) || !lo.is_finite() || !hi.is_finite() {
        return Err(MathError::InvalidParams("bounds: min<max finitos"));
    }
    let mut rng = StdRng::seed_from_u64(config.seed);
    let range = hi - lo;
    let clamp = |v: f64| v.clamp(lo, hi);

    // Init población aleatoria uniforme en bounds.
    let mut pop: Vec<Vec<f64>> = (0..config.population)
        .map(|_| (0..config.gene_dim).map(|_| rng.gen_range(lo..hi)).collect())
        .collect();

    let eval = |genes: &[f64]| -> f64 {
        let f = fitness(genes);
        if f.is_finite() { f } else { f64::NEG_INFINITY }
    };

    let mut best_genes = Vec::new();
    let mut best_fit = f64::NEG_INFINITY;
    let mut history = Vec::with_capacity(config.generations);
    let elite_n = ((config.population as f64 * config.elite_fraction.clamp(0.0, 0.5)) as usize).max(1);

    for _gen in 0..config.generations {
        let fits: Vec<f64> = pop.iter().map(|g| eval(g)).collect();
        // Elite.
        let mut order: Vec<usize> = (0..config.population).collect();
        order.sort_by(|&a, &b| fits[b].partial_cmp(&fits[a]).unwrap());
        if fits[order[0]] > best_fit {
            best_fit = fits[order[0]];
            best_genes = pop[order[0]].clone();
        }
        history.push(best_fit);

        let mut next: Vec<Vec<f64>> = Vec::with_capacity(config.population);
        // Élites.
        for &i in order.iter().take(elite_n) {
            next.push(pop[i].clone());
        }
        // Resto: torneo + cruce uniforme + mutación.
        while next.len() < config.population {
            let p1 = tournament_select(&fits, &order, config.tournament_size, &mut rng);
            let p2 = tournament_select(&fits, &order, config.tournament_size, &mut rng);
            let (g1, g2) = (&pop[p1], &pop[p2]);
            let mut child: Vec<f64> = (0..config.gene_dim)
                .map(|i| if rng.gen_bool(0.5) { g1[i] } else { g2[i] })
                .collect();
            for gene in child.iter_mut() {
                if rng.gen_bool(config.mutation_rate) {
                    *gene = clamp(*gene + standard_normal(&mut rng) * config.mutation_sigma * range);
                }
            }
            next.push(child);
        }
        pop = next;
    }

    Ok(GeneticResult {
        best_genes,
        best_fitness: best_fit,
        history,
        generations_run: config.generations,
        seed: config.seed,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maximizes_sphere_negative() {
        // fitness = -sum(x^2), óptimo en 0
        let cfg = GeneticConfig {
            gene_dim: 3,
            bounds: (-5.0, 5.0),
            population: 100,
            generations: 200,
            tournament_size: 3,
            mutation_rate: 0.1,
            mutation_sigma: 0.1,
            seed: 42,
            elite_fraction: 0.1,
        };
        let r = genetic_optimize(&cfg, |g| -g.iter().map(|v| v * v).sum::<f64>()).unwrap();
        assert!(r.best_fitness > -0.1, "fitness {}", r.best_fitness);
        assert!(r.history.windows(2).all(|w| w[1] >= w[0] - 1e-9)); // monótono
    }

    #[test]
    fn deterministic_same_seed() {
        let cfg = GeneticConfig {
            gene_dim: 2, bounds: (0.0, 1.0), population: 50, generations: 50,
            tournament_size: 3, mutation_rate: 0.2, mutation_sigma: 0.1,
            seed: 7, elite_fraction: 0.1,
        };
        let a = genetic_optimize(&cfg, |g| -(g[0] - 0.3).powi(2) - (g[1] - 0.7).powi(2)).unwrap();
        let b = genetic_optimize(&cfg, |g| -(g[0] - 0.3).powi(2) - (g[1] - 0.7).powi(2)).unwrap();
        assert_eq!(a.best_genes, b.best_genes);
        assert_eq!(a.best_fitness.to_bits(), b.best_fitness.to_bits());
    }

    #[test]
    fn rejects_bad_config() {
        let bad = GeneticConfig {
            gene_dim: 0, bounds: (0.0, 1.0), population: 10, generations: 10,
            tournament_size: 3, mutation_rate: 0.1, mutation_sigma: 0.1,
            seed: 1, elite_fraction: 0.1,
        };
        assert!(genetic_optimize(&bad, |_| 1.0).is_err());
    }
}
