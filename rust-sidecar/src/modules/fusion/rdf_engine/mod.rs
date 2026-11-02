//! RDF Engine - Reaction-Diffusion Neural Fields
//!
//! Simulación de patrones de reacción-difusión (Gray-Scott model).
//!
//! ## Concepto
//!
//! Los sistemas de reacción-difusión generan patrones orgánicos complejos
//! (manchas, rayas, espirales) a partir de ecuaciones diferenciales simples.
//!
//! ## Ecuaciones Gray-Scott
//!
//! ```text
//! ∂u/∂t = D_u ∇²u - uv² + f(1-u)
//! ∂v/∂t = D_v ∇²v + uv² - (f+k)v
//! ```
//!
//! Donde:
//! - `u`: Concentración de sustancia A
//! - `v`: Concentración de sustancia B
//! - `D_u, D_v`: Tasas de difusión
//! - `f`: Feed rate (entrada de A)
//! - `k`: Kill rate (remoción de B)
//!
//! ## Patrones
//!
//! Diferentes valores de `(f, k)` producen patrones distintos:
//!
//! - `(0.055, 0.062)`: Coral/mitosis
//! - `(0.035, 0.060)`: Manchas
//! - `(0.025, 0.060)`: Rayas
//! - `(0.078, 0.061)`: Espirales
//!
//! ## Patent Angle
//!
//! "Reaction-Diffusion Neural Fields for Organic Pattern Generation"

use serde::{Deserialize, Serialize};

/// Parámetros de reacción-difusión
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RDFParams {
    pub width: usize,
    pub height: usize,
    pub diffusion_u: f32,
    pub diffusion_v: f32,
    pub feed_rate: f32,
    pub kill_rate: f32,
    pub dt: f32, // Time step
}

impl Default for RDFParams {
    fn default() -> Self {
        Self {
            width: 256,
            height: 256,
            diffusion_u: 0.16,
            diffusion_v: 0.08,
            feed_rate: 0.055,
            kill_rate: 0.062,
            dt: 1.0,
        }
    }
}

/// Campo 2D de concentraciones
pub struct Field2D {
    pub u: Vec<f32>,
    pub v: Vec<f32>,
    pub width: usize,
    pub height: usize,
}

impl Field2D {
    pub fn new(width: usize, height: usize) -> Self {
        let size = width * height;
        let mut u = vec![1.0; size];
        let mut v = vec![0.0; size];
        
        // Semilla inicial en el centro
        let cx = width / 2;
        let cy = height / 2;
        for y in cy-5..cy+5 {
            for x in cx-5..cx+5 {
                let idx = y * width + x;
                u[idx] = 0.5;
                v[idx] = 0.25;
            }
        }
        
        Self { u, v, width, height }
    }
    
    fn get(&self, x: usize, y: usize) -> (f32, f32) {
        let idx = y * self.width + x;
        (self.u[idx], self.v[idx])
    }
    
    fn set(&mut self, x: usize, y: usize, u: f32, v: f32) {
        let idx = y * self.width + x;
        self.u[idx] = u;
        self.v[idx] = v;
    }
}

/// RDF Engine
pub struct RDFEngine {
    params: RDFParams,
    field: Field2D,
}

impl RDFEngine {
    pub fn new(params: RDFParams) -> Self {
        let field = Field2D::new(params.width, params.height);
        Self { params, field }
    }
    
    /// Simular un paso de tiempo
    pub fn step(&mut self) {
        let mut new_u = self.field.u.clone();
        let mut new_v = self.field.v.clone();
        
        for y in 1..self.params.height-1 {
            for x in 1..self.params.width-1 {
                let (u, v) = self.field.get(x, y);
                
                // Laplaciano (∇²)
                let laplacian_u = self.laplacian_u(x, y);
                let laplacian_v = self.laplacian_v(x, y);
                
                // Gray-Scott equations
                let du = self.params.diffusion_u * laplacian_u - u * v * v 
                    + self.params.feed_rate * (1.0 - u);
                let dv = self.params.diffusion_v * laplacian_v + u * v * v 
                    - (self.params.feed_rate + self.params.kill_rate) * v;
                
                let idx = y * self.params.width + x;
                new_u[idx] = (u + du * self.params.dt).clamp(0.0, 1.0);
                new_v[idx] = (v + dv * self.params.dt).clamp(0.0, 1.0);
            }
        }
        
        self.field.u = new_u;
        self.field.v = new_v;
    }
    
    /// Calcular Laplaciano de u
    fn laplacian_u(&self, x: usize, y: usize) -> f32 {
        let center = self.field.u[y * self.params.width + x];
        let up = self.field.u[(y-1) * self.params.width + x];
        let down = self.field.u[(y+1) * self.params.width + x];
        let left = self.field.u[y * self.params.width + (x-1)];
        let right = self.field.u[y * self.params.width + (x+1)];
        
        up + down + left + right - 4.0 * center
    }
    
    /// Calcular Laplaciano de v
    fn laplacian_v(&self, x: usize, y: usize) -> f32 {
        let center = self.field.v[y * self.params.width + x];
        let up = self.field.v[(y-1) * self.params.width + x];
        let down = self.field.v[(y+1) * self.params.width + x];
        let left = self.field.v[y * self.params.width + (x-1)];
        let right = self.field.v[y * self.params.width + (x+1)];
        
        up + down + left + right - 4.0 * center
    }
    
    /// Simular múltiples pasos
    pub fn simulate(&mut self, steps: usize) {
        for _ in 0..steps {
            self.step();
        }
    }
    
    /// Generar imagen desde campo actual
    pub fn generate_image(&self) -> Vec<u8> {
        let mut image = Vec::with_capacity(self.params.width * self.params.height * 4);
        
        for i in 0..self.field.v.len() {
            let val = (self.field.v[i] * 255.0) as u8;
            image.push(val); // R
            image.push(val); // G
            image.push(val); // B
            image.push(255); // A
        }
        
        image
    }
    
    /// Generar desde parámetros (para EVM)
    pub fn generate_from_params(&mut self, _params: RDFParams) -> Vec<u8> {
        // TODO: Aplicar nuevos parámetros
        self.simulate(100);
        self.generate_image()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_rdf_creation() {
        let params = RDFParams::default();
        let engine = RDFEngine::new(params);
        assert_eq!(engine.field.width, 256);
    }
    
    #[test]
    fn test_simulate() {
        let params = RDFParams::default();
        let mut engine = RDFEngine::new(params);
        engine.simulate(10);
        // Should not panic
    }
    
    #[test]
    fn test_generate_image() {
        let params = RDFParams::default();
        let mut engine = RDFEngine::new(params);
        engine.simulate(10);
        let image = engine.generate_image();
        assert_eq!(image.len(), 256 * 256 * 4);
    }
}
