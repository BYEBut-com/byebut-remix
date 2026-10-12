//! Biomimesis Cellular Structure Simulator
//!
//! Generates bio-inspired microstructures and cellular architectures based on:
//! - Turing reaction-diffusion morphogenesis (activator-inhibitor systems)
//! - Voronoi stochastic cellular tessellations (trabecular bone & plant parenchyma)
//! - Triply Periodic Minimal Surfaces (TPMS - Gyroid / Diamond bio-lattices)
//!
//! Computes quantitative biomechanical and structural metrics:
//! porosity, surface-to-volume ratio, elastic modulus scaling (Gibson-Ashby model),
//! and energy absorption efficiency.

use serde::{Deserialize, Serialize};

/// Type of biomimetic cellular structure
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BiomimeticStructureType {
    /// Gyroid Triply Periodic Minimal Surface (sponge / bone interior)
    GyroidTpms,
    /// Diamond Minimal Surface (high shear stiffness)
    DiamondTpms,
    /// Hexagonal Honeycomb (bee hive / balsa wood micro-vessels)
    HexagonalHoneycomb,
    /// Trabecular Voronoi Lattice (mammalian cancellous bone)
    TrabecularVoronoi,
    /// Reaction-Diffusion Morphogenesis (Turing patterning)
    TuringReactionDiffusion,
}

/// Simulation grid dimension settings
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SimulationConfig {
    pub grid_width: usize,
    pub grid_height: usize,
    pub cell_density: f64,
    pub wall_thickness: f64,
    pub structure_type: BiomimeticStructureType,
    pub turing_feed_rate: f64,
    pub turing_kill_rate: f64,
    pub iterations: usize,
}

impl Default for SimulationConfig {
    fn default() -> Self {
        Self {
            grid_width: 64,
            grid_height: 64,
            cell_density: 0.35,
            wall_thickness: 1.2,
            structure_type: BiomimeticStructureType::GyroidTpms,
            turing_feed_rate: 0.055,
            turing_kill_rate: 0.062,
            iterations: 150,
        }
    }
}

/// Structural mechanics and biomimetic properties
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BiomimeticStructuralMetrics {
    /// Porosity percentage (0.0 to 1.0)
    pub porosity: f64,
    /// Relative density (1.0 - porosity)
    pub relative_density: f64,
    /// Normalized Young's Elastic Modulus (Gibson-Ashby scaling: E* = E_s * (rho*)^2)
    pub relative_elastic_modulus: f64,
    /// Energy absorption index (J / cm^3 approximation)
    pub energy_absorption_index: f64,
    /// Surface-to-volume ratio (mm^-1)
    pub surface_to_volume_ratio: f64,
    /// Structural efficiency score (0.0 to 100.0)
    pub efficiency_score: f64,
}

/// Result of cellular structure generation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BiomimeticSimulationResult {
    pub structure_type: BiomimeticStructureType,
    pub width: usize,
    pub height: usize,
    /// Binary matrix where 1 = solid cell wall, 0 = pore / void
    pub binary_lattice: Vec<Vec<u8>>,
    /// Continuous density / field value matrix
    pub density_field: Vec<Vec<f64>>,
    pub metrics: BiomimeticStructuralMetrics,
    pub generated_at: String,
}

/// Biomimesis Simulator Engine
pub struct BiomimesisSimulator;

impl BiomimesisSimulator {
    /// Run biomimetic cellular structure generation
    pub fn simulate(config: &SimulationConfig) -> BiomimeticSimulationResult {
        match config.structure_type {
            BiomimeticStructureType::GyroidTpms => Self::simulate_gyroid(config),
            BiomimeticStructureType::DiamondTpms => Self::simulate_diamond(config),
            BiomimeticStructureType::HexagonalHoneycomb => Self::simulate_honeycomb(config),
            BiomimeticStructureType::TrabecularVoronoi => Self::simulate_voronoi(config),
            BiomimeticStructureType::TuringReactionDiffusion => Self::simulate_turing(config),
        }
    }

    /// Simulate Gyroid TPMS slice: sin(x)*cos(y) + sin(y)*cos(z) + sin(z)*cos(x) = t
    fn simulate_gyroid(config: &SimulationConfig) -> BiomimeticSimulationResult {
        let w = config.grid_width;
        let h = config.grid_height;
        let mut binary = vec![vec![0u8; w]; h];
        let mut density = vec![vec![0.0f64; w]; h];
        let scale = 0.2;
        let z: f64 = 0.5; // Fixed 2D slice plane

        let mut solid_count = 0;
        for y in 0..h {
            for x in 0..w {
                let fx = (x as f64) * scale;
                let fy = (y as f64) * scale;
                let val = fx.sin() * fy.cos() + fy.sin() * z.cos() + z.sin() * fx.cos();
                density[y][x] = val;

                // Thresholding with wall thickness
                if val.abs() <= config.wall_thickness * 0.4 {
                    binary[y][x] = 1;
                    solid_count += 1;
                }
            }
        }

        let metrics = Self::compute_metrics(solid_count, w * h);
        BiomimeticSimulationResult {
            structure_type: config.structure_type,
            width: w,
            height: h,
            binary_lattice: binary,
            density_field: density,
            metrics,
            generated_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Simulate Diamond TPMS slice
    fn simulate_diamond(config: &SimulationConfig) -> BiomimeticSimulationResult {
        let w = config.grid_width;
        let h = config.grid_height;
        let mut binary = vec![vec![0u8; w]; h];
        let mut density = vec![vec![0.0f64; w]; h];
        let scale = 0.25;
        let z: f64 = 0.0;

        let mut solid_count = 0;
        for y in 0..h {
            for x in 0..w {
                let fx = (x as f64) * scale;
                let fy = (y as f64) * scale;
                // Diamond surface: sin(x)sin(y)sin(z) + sin(x)cos(y)cos(z) + cos(x)sin(y)cos(z) + cos(x)cos(y)sin(z) = 0
                let val = fx.sin() * fy.sin() * z.sin()
                    + fx.sin() * fy.cos() * z.cos()
                    + fx.cos() * fy.sin() * z.cos()
                    + fx.cos() * fy.cos() * z.sin();
                density[y][x] = val;

                if val.abs() <= config.wall_thickness * 0.35 {
                    binary[y][x] = 1;
                    solid_count += 1;
                }
            }
        }

        let metrics = Self::compute_metrics(solid_count, w * h);
        BiomimeticSimulationResult {
            structure_type: config.structure_type,
            width: w,
            height: h,
            binary_lattice: binary,
            density_field: density,
            metrics,
            generated_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Simulate Hexagonal Honeycomb cellular layout
    fn simulate_honeycomb(config: &SimulationConfig) -> BiomimeticSimulationResult {
        let w = config.grid_width;
        let h = config.grid_height;
        let mut binary = vec![vec![0u8; w]; h];
        let mut density = vec![vec![0.0f64; w]; h];
        let hex_radius = 8.0;
        let h_spacing = hex_radius * 1.5;
        let v_spacing = hex_radius * 1.7320508;

        let mut solid_count = 0;
        for y in 0..h {
            for x in 0..w {
                // Find distance to closest hexagon boundary
                let px = x as f64;
                let py = y as f64;
                let mut min_edge_dist = 999.0f64;

                // Test neighboring hex centers
                for c_col in -1..=(w as i32 / h_spacing as i32 + 2) {
                    for c_row in -1..=(h as i32 / v_spacing as i32 + 2) {
                        let offset_y = if c_col % 2 != 0 { v_spacing * 0.5 } else { 0.0 };
                        let cx = (c_col as f64) * h_spacing;
                        let cy = (c_row as f64) * v_spacing + offset_y;

                        let dx = (px - cx).abs();
                        let dy = (py - cy).abs();
                        let dist = (dx * 0.8660254 + dy * 0.5).max(dy);
                        let edge_dist = (hex_radius - dist).abs();
                        if edge_dist < min_edge_dist {
                            min_edge_dist = edge_dist;
                        }
                    }
                }

                density[y][x] = min_edge_dist;
                if min_edge_dist <= config.wall_thickness {
                    binary[y][x] = 1;
                    solid_count += 1;
                }
            }
        }

        let metrics = Self::compute_metrics(solid_count, w * h);
        BiomimeticSimulationResult {
            structure_type: config.structure_type,
            width: w,
            height: h,
            binary_lattice: binary,
            density_field: density,
            metrics,
            generated_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Simulate Trabecular Voronoi bone-like porous network
    fn simulate_voronoi(config: &SimulationConfig) -> BiomimeticSimulationResult {
        let w = config.grid_width;
        let h = config.grid_height;
        let mut binary = vec![vec![0u8; w]; h];
        let mut density = vec![vec![0.0f64; w]; h];

        // Seed generator points
        let num_seeds = ((w * h) as f64 * config.cell_density * 0.01) as usize + 6;
        let mut seeds = Vec::with_capacity(num_seeds);
        for i in 0..num_seeds {
            let sx = ((i * 37 + 13) % w) as f64;
            let sy = ((i * 59 + 29) % h) as f64;
            seeds.push((sx, sy));
        }

        let mut solid_count = 0;
        for y in 0..h {
            for x in 0..w {
                let px = x as f64;
                let py = y as f64;

                let mut d1 = f64::MAX;
                let mut d2 = f64::MAX;

                for &(sx, sy) in &seeds {
                    let d = ((px - sx).powi(2) + (py - sy).powi(2)).sqrt();
                    if d < d1 {
                        d2 = d1;
                        d1 = d;
                    } else if d < d2 {
                        d2 = d;
                    }
                }

                let diff = d2 - d1;
                density[y][x] = diff;

                if diff <= config.wall_thickness * 1.5 {
                    binary[y][x] = 1;
                    solid_count += 1;
                }
            }
        }

        let metrics = Self::compute_metrics(solid_count, w * h);
        BiomimeticSimulationResult {
            structure_type: config.structure_type,
            width: w,
            height: h,
            binary_lattice: binary,
            density_field: density,
            metrics,
            generated_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Simulate Turing Reaction-Diffusion morphogenesis
    fn simulate_turing(config: &SimulationConfig) -> BiomimeticSimulationResult {
        let w = config.grid_width;
        let h = config.grid_height;
        let mut u = vec![vec![1.0f64; w]; h];
        let mut v = vec![vec![0.0f64; w]; h];

        // Seed central perturbation
        for y in (h / 2 - 4)..(h / 2 + 4) {
            for x in (w / 2 - 4)..(w / 2 + 4) {
                if y < h && x < w {
                    u[y][x] = 0.5;
                    v[y][x] = 0.25;
                }
            }
        }

        let du = 0.16;
        let dv = 0.08;
        let feed = config.turing_feed_rate;
        let kill = config.turing_kill_rate;
        let dt = 1.0;

        for _ in 0..config.iterations {
            let mut next_u = u.clone();
            let mut next_v = v.clone();

            for y in 1..(h - 1) {
                for x in 1..(w - 1) {
                    let lap_u =
                        u[y - 1][x] + u[y + 1][x] + u[y][x - 1] + u[y][x + 1] - 4.0 * u[y][x];
                    let lap_v =
                        v[y - 1][x] + v[y + 1][x] + v[y][x - 1] + v[y][x + 1] - 4.0 * v[y][x];

                    let uvv = u[y][x] * v[y][x] * v[y][x];
                    next_u[y][x] = u[y][x] + (du * lap_u - uvv + feed * (1.0 - u[y][x])) * dt;
                    next_v[y][x] = v[y][x] + (dv * lap_v + uvv - (feed + kill) * v[y][x]) * dt;
                }
            }
            u = next_u;
            v = next_v;
        }

        let mut binary = vec![vec![0u8; w]; h];
        let mut solid_count = 0;
        for y in 0..h {
            for x in 0..w {
                if v[y][x] > 0.15 {
                    binary[y][x] = 1;
                    solid_count += 1;
                }
            }
        }

        let metrics = Self::compute_metrics(solid_count, w * h);
        BiomimeticSimulationResult {
            structure_type: config.structure_type,
            width: w,
            height: h,
            binary_lattice: binary,
            density_field: v,
            metrics,
            generated_at: chrono::Utc::now().to_rfc3339(),
        }
    }

    /// Compute mechanical and structural properties based on cellular density
    fn compute_metrics(solid_pixels: usize, total_pixels: usize) -> BiomimeticStructuralMetrics {
        let relative_density = (solid_pixels as f64 / total_pixels as f64).clamp(0.01, 0.99);
        let porosity = 1.0 - relative_density;

        // Gibson-Ashby scaling: E / E_s ~ C * (rho / rho_s)^2
        let relative_elastic_modulus = relative_density.powf(2.0);
        // Energy absorption index (area under stress-strain plateau)
        let energy_absorption_index = 0.5 * relative_density.powf(1.5) * porosity;
        let surface_to_volume_ratio =
            (solid_pixels as f64).sqrt() * 4.0 / (total_pixels as f64 * relative_density);
        let efficiency_score =
            ((relative_elastic_modulus / relative_density) * 100.0).clamp(0.0, 100.0);

        BiomimeticStructuralMetrics {
            porosity,
            relative_density,
            relative_elastic_modulus,
            energy_absorption_index,
            surface_to_volume_ratio,
            efficiency_score,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_gyroid_tpms_simulation() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::GyroidTpms,
            grid_width: 32,
            grid_height: 32,
            wall_thickness: 1.0,
            ..Default::default()
        };

        let result = BiomimesisSimulator::simulate(&config);
        assert_eq!(result.width, 32);
        assert_eq!(result.height, 32);
        assert!(result.metrics.porosity > 0.0 && result.metrics.porosity < 1.0);
        assert!(result.metrics.relative_elastic_modulus > 0.0);
    }

    #[test]
    fn test_honeycomb_simulation() {
        let config = SimulationConfig {
            structure_type: BiomimeticStructureType::HexagonalHoneycomb,
            grid_width: 32,
            grid_height: 32,
            wall_thickness: 1.5,
            ..Default::default()
        };

        let result = BiomimesisSimulator::simulate(&config);
        assert_eq!(
            result.structure_type,
            BiomimeticStructureType::HexagonalHoneycomb
        );
        assert!(result.metrics.porosity > 0.1);
    }
}
