//! DPG Engine - Differentiable Procedural Generation
//!
//! Parámetros procedurales learnables vía gradient descent.
//! Permite optimizar generaciones procedurales con feedback loops.
//!
//! Architecture:
//! - Differentiable parameters (learnable via gradient descent)
//! - Loss functions para optimización
//! - Gradient descent optimizer
//!
//! Fase 1.1: Core Innovation shared across Rust services.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Parámetros diferenciables para generación procedimental
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DPGParameters {
    /// Parámetros de generación (learnable)
    pub params: Vec<f32>,

    /// Gradientes acumulados
    pub gradients: Vec<f32>,

    /// Learning rate
    pub learning_rate: f32,

    /// Metadata de parámetros
    pub metadata: HashMap<String, String>,
}

impl DPGParameters {
    /// Crear parámetros con valores iniciales
    pub fn new(size: usize, learning_rate: f32) -> Self {
        Self {
            params: vec![0.5; size],
            gradients: vec![0.0; size],
            learning_rate,
            metadata: HashMap::new(),
        }
    }

    /// Aplicar gradientes (gradient descent step)
    pub fn apply_gradients(&mut self) {
        for (param, grad) in self.params.iter_mut().zip(self.gradients.iter()) {
            *param -= self.learning_rate * grad;
            // Clamp to [0, 1] range
            *param = param.clamp(0.0, 1.0);
        }
        // Reset gradients
        self.gradients.fill(0.0);
    }

    /// Actualizar gradiente en un índice
    pub fn update_gradient(&mut self, index: usize, gradient: f32) {
        if index < self.gradients.len() {
            self.gradients[index] += gradient;
        }
    }

    /// Obtener valor de parámetro
    pub fn get(&self, index: usize) -> Option<f32> {
        self.params.get(index).copied()
    }

    /// Reducir complejidad (para optimización de carbono)
    pub fn reduce_complexity(&mut self) {
        // Reduce magnitud de parámetros para generaciones más simples
        for param in self.params.iter_mut() {
            *param *= 0.9;
        }
    }
}

/// Loss functions para optimización
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum LossFunction {
    /// Mean Squared Error
    MSE,

    /// Mean Absolute Error
    MAE,

    /// Custom loss (placeholder)
    Custom,
}

impl LossFunction {
    /// Calcular loss entre output y target
    pub fn compute(&self, output: &[f32], target: &[f32]) -> f32 {
        match self {
            LossFunction::MSE => {
                output
                    .iter()
                    .zip(target.iter())
                    .map(|(o, t)| (o - t).powi(2))
                    .sum::<f32>()
                    / output.len() as f32
            }
            LossFunction::MAE => {
                output
                    .iter()
                    .zip(target.iter())
                    .map(|(o, t)| (o - t).abs())
                    .sum::<f32>()
                    / output.len() as f32
            }
            LossFunction::Custom => {
                // Placeholder para loss custom
                0.0
            }
        }
    }

    /// Calcular gradiente de la loss
    pub fn gradient(&self, output: &[f32], target: &[f32]) -> Vec<f32> {
        match self {
            LossFunction::MSE => output
                .iter()
                .zip(target.iter())
                .map(|(o, t)| 2.0 * (o - t) / output.len() as f32)
                .collect(),
            LossFunction::MAE => output
                .iter()
                .zip(target.iter())
                .map(|(o, t)| if o > t { 1.0 } else { -1.0 } / output.len() as f32)
                .collect(),
            LossFunction::Custom => {
                vec![0.0; output.len()]
            }
        }
    }
}

/// Generación procedimental diferenciable
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DPGResult {
    /// Datos generados
    pub data: Vec<f32>,

    /// Parámetros usados
    pub parameters: DPGParameters,

    /// Loss (si se computó)
    pub loss: Option<f32>,
}

/// DPG Engine - Motor principal
pub struct DPGEngine {
    /// Parámetros actuales
    pub parameters: DPGParameters,

    /// Loss function
    pub loss_fn: LossFunction,

    /// Historial de loss
    pub loss_history: Vec<f32>,
}

impl DPGEngine {
    /// Crear nuevo engine
    pub fn new(param_size: usize, learning_rate: f32) -> Self {
        Self {
            parameters: DPGParameters::new(param_size, learning_rate),
            loss_fn: LossFunction::MSE,
            loss_history: Vec::new(),
        }
    }

    /// Generar datos con parámetros actuales
    pub fn generate(&self, _prompt: &str) -> DPGResult {
        // Generación procedimental simple: transformar parámetros en datos
        let data: Vec<f32> = self
            .parameters
            .params
            .iter()
            .enumerate()
            .map(|(i, &p)| {
                // Función procedimental: sine wave modulada por parámetros
                let x = i as f32 / self.parameters.params.len() as f32;
                p * (x * std::f32::consts::PI * 2.0).sin()
            })
            .collect();

        DPGResult {
            data,
            parameters: self.parameters.clone(),
            loss: None,
        }
    }

    /// Optimizar parámetros para target
    pub fn optimize(&mut self, target: &[f32], iterations: usize) -> Vec<f32> {
        let mut history = Vec::new();

        for _ in 0..iterations {
            // Forward pass
            let result = self.generate("");

            // Compute loss
            let loss = self.loss_fn.compute(&result.data, target);
            history.push(loss);

            // Backward pass (compute gradients)
            let grad_output = self.loss_fn.gradient(&result.data, target);

            // Compute parameter gradients (chain rule: dL/dparams = dL/doutput * doutput/dparams)
            for (i, &grad) in grad_output.iter().enumerate() {
                // doutput[i]/dparams[i] = derivative of procedural function
                // output[i] = p[i] * sin(x * 2π) where x = i / len
                let x = i as f32 / self.parameters.params.len() as f32;
                let dout_dparam = (x * std::f32::consts::PI * 2.0).sin(); // d(p * sin(...))/dp = sin(...)

                self.parameters.update_gradient(i, grad * dout_dparam);
            }

            // Update parameters
            self.parameters.apply_gradients();
        }

        self.loss_history = history.clone();
        history
    }

    /// Generar con parámetros custom
    pub fn generate_with_params(&self, _prompt: &str, params: DPGParameters) -> DPGResult {
        let engine = DPGEngine {
            parameters: params,
            loss_fn: self.loss_fn,
            loss_history: Vec::new(),
        };
        engine.generate(_prompt)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_dpg_parameters_creation() {
        let params = DPGParameters::new(10, 0.01);
        assert_eq!(params.params.len(), 10);
        assert_eq!(params.gradients.len(), 10);
        assert_eq!(params.learning_rate, 0.01);
    }

    #[test]
    fn test_gradient_descent() {
        let mut params = DPGParameters::new(5, 0.1);
        params.params = vec![0.5, 0.6, 0.7, 0.8, 0.9];
        params.gradients = vec![0.1, -0.1, 0.2, -0.2, 0.0];

        params.apply_gradients();

        // params[0] = 0.5 - 0.1 * 0.1 = 0.49
        assert!((params.params[0] - 0.49).abs() < 1e-6);
        // params[1] = 0.6 - 0.1 * (-0.1) = 0.61
        assert!((params.params[1] - 0.61).abs() < 1e-6);
    }

    #[test]
    fn test_loss_mse() {
        let loss_fn = LossFunction::MSE;
        let output = vec![1.0, 2.0, 3.0];
        let target = vec![1.5, 2.5, 3.5];

        let loss = loss_fn.compute(&output, &target);
        // MSE = ((0.5)^2 + (0.5)^2 + (0.5)^2) / 3 = 0.25
        assert!((loss - 0.25).abs() < 1e-6);
    }

    #[test]
    fn test_dpg_generation() {
        let engine = DPGEngine::new(10, 0.01);
        let result = engine.generate("test prompt");

        assert_eq!(result.data.len(), 10);
        assert!(result.loss.is_none());
    }

    #[test]
    fn test_dpg_optimization() {
        let mut engine = DPGEngine::new(5, 0.1);
        let parameter_count = engine.parameters.params.len();
        let target: Vec<f32> = engine
            .parameters
            .params
            .iter()
            .enumerate()
            .map(|(index, parameter)| {
                let x = index as f32 / parameter_count as f32;
                (*parameter + 0.1) * (x * std::f32::consts::PI * 2.0).sin()
            })
            .collect();

        let history = engine.optimize(&target, 10);

        assert_eq!(history.len(), 10);
        assert!(history.last().unwrap() < history.first().unwrap());
    }
}
