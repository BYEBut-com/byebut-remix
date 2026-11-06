//! RDF Engine - Reaction-Diffusion Neural Fields
//!
//! Campos neurales que simulan reacción-difusión (Gray-Scott model)
//! para generar patrones orgánicos.
//!
//! Architecture:
//! - Gray-Scott simulator
//! - Neural field representation
//! - Chemical parameters (feed, kill, diffusion rates)
//!
//! Fase 1.2: Core Innovation shared across Rust services.

use serde::{Deserialize, Serialize};

/// Parámetros químicos para reacción-difusión (Gray-Scott model)
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct RDFParams {
    /// Feed rate (F) - rate at which chemical U is added
    pub feed_rate: f32,

    /// Kill rate (k) - rate at which chemical V is removed
    pub kill_rate: f32,

    /// Diffusion rate for U
    pub diffusion_u: f32,

    /// Diffusion rate for V
    pub diffusion_v: f32,

    /// Reaction rate
    pub reaction_rate: f32,
}

impl RDFParams {
    /// Crear parámetros default (patrón de spots)
    pub fn default_spots() -> Self {
        Self {
            feed_rate: 0.055,
            kill_rate: 0.062,
            diffusion_u: 0.16,
            diffusion_v: 0.08,
            reaction_rate: 0.1,
        }
    }

    /// Patrón de stripes
    pub fn default_stripes() -> Self {
        Self {
            feed_rate: 0.035,
            kill_rate: 0.060,
            diffusion_u: 0.16,
            diffusion_v: 0.08,
            reaction_rate: 0.1,
        }
    }

    /// Patrón wave/spiral
    pub fn default_waves() -> Self {
        Self {
            feed_rate: 0.025,
            kill_rate: 0.050,
            diffusion_u: 0.16,
            diffusion_v: 0.08,
            reaction_rate: 0.1,
        }
    }
}

/// Neural field - representación del campo de reacción-difusión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NeuralField {
    /// Ancho del campo
    pub width: usize,

    /// Alto del campo
    pub height: usize,

    /// Concentración de químico U
    pub u: Vec<f32>,

    /// Concentración de químico V
    pub v: Vec<f32>,
}

impl NeuralField {
    /// Crear campo nuevo con concentraciones iniciales
    pub fn new(width: usize, height: usize) -> Self {
        let size = width * height;

        let mut u = vec![1.0; size];
        let mut v = vec![0.0; size];

        // Seed inicial: pequeño círculo en el centro
        let cx = width / 2;
        let cy = height / 2;
        let radius = 5;

        for dy in -(radius as isize)..=(radius as isize) {
            for dx in -(radius as isize)..=(radius as isize) {
                let x = (cx as isize + dx) as usize;
                let y = (cy as isize + dy) as usize;

                if x < width && y < height && dx * dx + dy * dy <= (radius * radius) as isize {
                    let idx = y * width + x;
                    u[idx] = 0.5;
                    v[idx] = 0.25;
                }
            }
        }

        Self {
            width,
            height,
            u,
            v,
        }
    }

    /// Obtener índice lineal desde coordenadas 2D
    fn index(&self, x: usize, y: usize) -> usize {
        y * self.width + x
    }

    /// Obtener valor U en posición
    pub fn get_u(&self, x: usize, y: usize) -> f32 {
        self.u[self.index(x, y)]
    }

    /// Obtener valor V en posición
    pub fn get_v(&self, x: usize, y: usize) -> f32 {
        self.v[self.index(x, y)]
    }

    /// Convertir a imagen (normalize V values)
    pub fn to_image(&self) -> Vec<f32> {
        self.v.clone()
    }
}

/// RDF Engine - Motor de reacción-difusión
pub struct RDFEngine {
    /// Parámetros químicos
    pub params: RDFParams,

    /// Campo neural actual
    pub field: NeuralField,

    /// Delta time para simulación
    pub dt: f32,
}

impl RDFEngine {
    /// Crear nuevo engine
    pub fn new(width: usize, height: usize, params: RDFParams) -> Self {
        Self {
            params,
            field: NeuralField::new(width, height),
            dt: 1.0,
        }
    }

    /// Simular un step de reacción-difusión (Gray-Scott equations)
    pub fn simulate_step(&mut self) {
        let width = self.field.width;
        let height = self.field.height;

        let mut new_u = self.field.u.clone();
        let mut new_v = self.field.v.clone();

        for y in 1..height - 1 {
            for x in 1..width - 1 {
                let idx = self.field.index(x, y);

                let u = self.field.u[idx];
                let v = self.field.v[idx];

                // Laplacian (discrete approximation)
                let laplacian_u = self.laplacian_u(x, y);
                let laplacian_v = self.laplacian_v(x, y);

                // Gray-Scott equations
                let uvv = u * v * v;

                let du =
                    self.params.diffusion_u * laplacian_u - uvv + self.params.feed_rate * (1.0 - u);

                let dv = self.params.diffusion_v * laplacian_v + uvv
                    - (self.params.feed_rate + self.params.kill_rate) * v;

                new_u[idx] = (u + du * self.dt).clamp(0.0, 1.0);
                new_v[idx] = (v + dv * self.dt).clamp(0.0, 1.0);
            }
        }

        self.field.u = new_u;
        self.field.v = new_v;
    }

    /// Calcular Laplaciano para U (discrete 5-point stencil with Neumann boundary conditions)
    fn laplacian_u(&self, x: usize, y: usize) -> f32 {
        let c = self.field.get_u(x, y);

        // Neumann boundary conditions (gradient = 0 en borde)
        let n = if y > 0 { self.field.get_u(x, y - 1) } else { c };
        let s = if y < self.field.height - 1 {
            self.field.get_u(x, y + 1)
        } else {
            c
        };
        let e = if x < self.field.width - 1 {
            self.field.get_u(x + 1, y)
        } else {
            c
        };
        let w = if x > 0 { self.field.get_u(x - 1, y) } else { c };

        n + s + e + w - 4.0 * c
    }

    /// Calcular Laplaciano para V (with Neumann boundary conditions)
    fn laplacian_v(&self, x: usize, y: usize) -> f32 {
        let c = self.field.get_v(x, y);

        // Neumann boundary conditions (gradient = 0 en borde)
        let n = if y > 0 { self.field.get_v(x, y - 1) } else { c };
        let s = if y < self.field.height - 1 {
            self.field.get_v(x, y + 1)
        } else {
            c
        };
        let e = if x < self.field.width - 1 {
            self.field.get_v(x + 1, y)
        } else {
            c
        };
        let w = if x > 0 { self.field.get_v(x - 1, y) } else { c };

        n + s + e + w - 4.0 * c
    }

    /// Simular múltiples steps
    pub fn simulate(&mut self, steps: usize) {
        for _ in 0..steps {
            self.simulate_step();
        }
    }

    /// Generar imagen desde RDF
    pub fn generate(&self) -> Vec<f32> {
        self.field.to_image()
    }

    /// Generar desde parámetros custom
    pub fn generate_from_params(
        params: RDFParams,
        width: usize,
        height: usize,
        steps: usize,
    ) -> Vec<f32> {
        let mut engine = RDFEngine::new(width, height, params);
        engine.simulate(steps);
        engine.generate()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rdf_params() {
        let params = RDFParams::default_spots();
        assert_eq!(params.feed_rate, 0.055);
        assert_eq!(params.kill_rate, 0.062);
    }

    #[test]
    fn test_neural_field_creation() {
        let field = NeuralField::new(64, 64);
        assert_eq!(field.width, 64);
        assert_eq!(field.height, 64);
        assert_eq!(field.u.len(), 64 * 64);
        assert_eq!(field.v.len(), 64 * 64);
    }

    #[test]
    fn test_rdf_simulation() {
        let params = RDFParams::default_spots();
        let mut engine = RDFEngine::new(32, 32, params);

        let initial_v = engine.field.v.clone();

        engine.simulate_step();

        // Field should change after simulation
        assert_ne!(engine.field.v, initial_v);
    }

    #[test]
    fn test_rdf_multi_step() {
        let params = RDFParams::default_spots();
        let mut engine = RDFEngine::new(32, 32, params);

        engine.simulate(10);

        let image = engine.generate();
        assert_eq!(image.len(), 32 * 32);
    }

    #[test]
    fn test_laplacian() {
        let engine = RDFEngine::new(10, 10, RDFParams::default_spots());

        // Laplacian en centro debería ser cercano a 0 (campo uniforme)
        let lap = engine.laplacian_u(5, 5);
        assert!(lap.abs() < 1.0);
    }

    #[test]
    fn test_laplacian_uses_neumann_boundary_conditions() {
        let mut engine = RDFEngine::new(3, 3, RDFParams::default_spots());
        engine.field.u = vec![1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0];
        engine.field.v = vec![2.0, 4.0, 6.0, 8.0, 10.0, 12.0, 14.0, 16.0, 18.0];

        assert_eq!(engine.laplacian_u(0, 0), 4.0);
        assert_eq!(engine.laplacian_v(0, 0), 8.0);
    }
}
