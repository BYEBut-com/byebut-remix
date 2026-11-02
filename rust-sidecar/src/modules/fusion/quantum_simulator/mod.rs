//! Quantum Simulator - Simulación de computación cuántica
//!
//! Simula estados cuánticos, gates, y medición para exploración de
//! parámetros procedimentales en superposición.
//!
//! ## Concepto
//!
//! No es una computadora cuántica real, sino una **simulación clásica**
//! de estados cuánticos. Permite explorar exponencialmente más
//! configuraciones que búsqueda clásica.
//!
//! ## Estados Cuánticos
//!
//! Un estado de N qubits es un vector de 2^N amplitudes complejas:
//!
//! ```text
//! |ψ⟩ = α₀|00⟩ + α₁|01⟩ + α₂|10⟩ + α₃|11⟩
//! ```
//!
//! Donde |α₀|² + |α₁|² + |α₂|² + |α₃|² = 1
//!
//! ## Gates Cuánticos
//!
//! - **Hadamard (H)**: Superposición
//!   ```text
//!   H|0⟩ = (|0⟩ + |1⟩) / √2
//!   ```
//!
//! - **CNOT**: Entanglement
//!   ```text
//!   CNOT|control,target⟩ = |control, target XOR control⟩
//!   ```
//!
//! - **Phase (P)**: Rotación de fase
//!   ```text
//!   P(θ)|1⟩ = e^(iθ)|1⟩
//!   ```
//!
//! ## Límites de Simulación
//!
//! - **N ≤ 20 qubits**: 2^20 = 1M amplitudes (factible)
//! - **N > 25 qubits**: 2^25 = 33M amplitudes (pesado)
//! - **N > 30 qubits**: 2^30 = 1B amplitudes (inviable en RAM)
//!
//! ## Patent Angle
//!
//! "Quantum-Inspired Parameter Exploration for Procedural Generation"

use num_complex::Complex;
use serde::{Deserialize, Serialize};

/// Estado cuántico de N qubits
#[derive(Debug, Clone)]
pub struct QuantumState {
    /// Amplitudes complejas (size = 2^n_qubits)
    pub amplitudes: Vec<Complex<f32>>,
    
    /// Número de qubits
    pub n_qubits: usize,
}

impl QuantumState {
    /// Crear estado |00...0⟩
    pub fn new(n_qubits: usize) -> Self {
        let size = 1 << n_qubits; // 2^n_qubits
        let mut amplitudes = vec![Complex::new(0.0, 0.0); size];
        amplitudes[0] = Complex::new(1.0, 0.0); // |00...0⟩
        
        Self { amplitudes, n_qubits }
    }
    
    /// Normalizar estado
    pub fn normalize(&mut self) {
        let norm: f32 = self.amplitudes
            .iter()
            .map(|a| a.norm_sqr())
            .sum::<f32>()
            .sqrt();
        
        if norm > 0.0 {
            for amp in &mut self.amplitudes {
                *amp /= norm;
            }
        }
    }
    
    /// Verificar normalización
    pub fn is_normalized(&self) -> bool {
        let sum: f32 = self.amplitudes.iter().map(|a| a.norm_sqr()).sum();
        (sum - 1.0).abs() < 1e-6
    }
}

/// Quantum Simulator
pub struct QuantumSimulator {
    max_qubits: usize,
}

impl QuantumSimulator {
    /// Crear simulador
    pub fn new(max_qubits: usize) -> Self {
        Self { max_qubits }
    }
    
    /// Inicializar estado cuántico
    pub fn initialize(&self, n_qubits: usize) -> QuantumState {
        assert!(n_qubits <= self.max_qubits, "Too many qubits");
        QuantumState::new(n_qubits)
    }
    
    /// Aplicar gate Hadamard a un qubit
    pub fn apply_hadamard(&self, state: &mut QuantumState, target: usize) {
        let sqrt2_inv = 1.0 / 2.0_f32.sqrt();
        let size = state.amplitudes.len();
        let mask = 1 << target;
        
        for i in 0..size {
            if i & mask == 0 {
                let j = i | mask;
                let a = state.amplitudes[i];
                let b = state.amplitudes[j];
                state.amplitudes[i] = (a + b) * sqrt2_inv;
                state.amplitudes[j] = (a - b) * sqrt2_inv;
            }
        }
    }
    
    /// Aplicar Hadamard a todos los qubits
    pub fn apply_hadamard_all(&self, mut state: QuantumState) -> QuantumState {
        for qubit in 0..state.n_qubits {
            self.apply_hadamard(&mut state, qubit);
        }
        state
    }
    
    /// Aplicar gate CNOT
    pub fn apply_cnot(&self, state: &mut QuantumState, control: usize, target: usize) {
        let size = state.amplitudes.len();
        let control_mask = 1 << control;
        let target_mask = 1 << target;
        
        for i in 0..size {
            // Solo aplicar si control bit es 1
            if i & control_mask != 0 && i & target_mask == 0 {
                let j = i | target_mask;
                let temp = state.amplitudes[i];
                state.amplitudes[i] = state.amplitudes[j];
                state.amplitudes[j] = temp;
            }
        }
    }
    
    /// Aplicar capas de CNOT
    pub fn apply_cnot_layers(&self, mut state: QuantumState) -> QuantumState {
        for qubit in 0..state.n_qubits-1 {
            self.apply_cnot(&mut state, qubit, qubit + 1);
        }
        state
    }
    
    /// Aplicar gate de fase
    pub fn apply_phase(&self, state: &mut QuantumState, target: usize, theta: f32) {
        let phase = Complex::new(theta.cos(), theta.sin());
        let mask = 1 << target;
        
        for i in 0..state.amplitudes.len() {
            if i & mask != 0 {
                state.amplitudes[i] *= phase;
            }
        }
    }
    
    /// Aplicar gates de fase a todos los qubits
    pub fn apply_phase_gates(&self, mut state: QuantumState) -> QuantumState {
        for qubit in 0..state.n_qubits {
            let theta = std::f32::consts::PI / 4.0;
            self.apply_phase(&mut state, qubit, theta);
        }
        state
    }
    
    /// Medir estado cuántico (colapsa a clásico)
    pub fn measure(&self, state: QuantumState) -> Vec<f32> {
        // Probabilidades = |amplitud|²
        let probabilities: Vec<f32> = state
            .amplitudes
            .iter()
            .map(|a| a.norm_sqr())
            .collect();
        
        // Samplear un estado según probabilidades
        use rand::Rng;
        let mut rng = rand::thread_rng();
        let random: f32 = rng.gen();
        let mut cumulative = 0.0;
        let mut chosen_state = 0;
        
        for (i, p) in probabilities.iter().enumerate() {
            cumulative += p;
            if random < cumulative {
                chosen_state = i;
                break;
            }
        }
        
        // Convertir índice a parámetros clásicos
        let mut params = Vec::new();
        for qubit in 0..state.n_qubits {
            let bit = (chosen_state >> qubit) & 1;
            params.push(bit as f32);
        }
        
        params
    }
}

impl Default for QuantumSimulator {
    fn default() -> Self {
        Self::new(20) // Default: max 20 qubits
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[test]
    fn test_quantum_state_creation() {
        let state = QuantumState::new(3);
        assert_eq!(state.n_qubits, 3);
        assert_eq!(state.amplitudes.len(), 8); // 2^3
        assert!(state.is_normalized());
    }
    
    #[test]
    fn test_hadamard_gate() {
        let sim = QuantumSimulator::new(10);
        let mut state = sim.initialize(1);
        sim.apply_hadamard(&mut state, 0);
        
        // |0⟩ -> (|0⟩ + |1⟩) / √2
        let sqrt2_inv = 1.0 / 2.0_f32.sqrt();
        assert!((state.amplitudes[0].re - sqrt2_inv).abs() < 1e-6);
        assert!((state.amplitudes[1].re - sqrt2_inv).abs() < 1e-6);
    }
    
    #[test]
    fn test_measurement() {
        let sim = QuantumSimulator::new(10);
        let state = sim.initialize(3);
        let params = sim.measure(state);
        assert_eq!(params.len(), 3);
        // All zeros initially
        assert_eq!(params, vec![0.0, 0.0, 0.0]);
    }
}
