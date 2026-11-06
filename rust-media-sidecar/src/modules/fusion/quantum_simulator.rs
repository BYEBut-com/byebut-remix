//! Quantum Simulator
//!
//! Simulador cuántico (NO hardware real) para exploración de espacios de parámetros.
//!
//! Architecture:
//! - Quantum state representation
//! - Quantum gates (Hadamard, CNOT, Phase)
//! - Measurement and collapse
//!
//! Fase 1.4: Core Innovation (no dependencies)

use rand::Rng;
use serde::{Deserialize, Serialize};
use std::f32::consts::PI;

/// Quantum state - representación del estado cuántico
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuantumState {
    /// Number of qubits
    pub num_qubits: usize,

    /// State amplitudes (2^num_qubits complex amplitudes)
    /// Stored as (real, imag) pairs
    pub amplitudes: Vec<(f32, f32)>,
}

impl QuantumState {
    /// Crear estado inicial |0...0⟩
    pub fn new(num_qubits: usize) -> Self {
        let num_states = 1 << num_qubits; // 2^num_qubits
        let mut amplitudes = vec![(0.0, 0.0); num_states];
        amplitudes[0] = (1.0, 0.0); // |0⟩ state

        Self {
            num_qubits,
            amplitudes,
        }
    }

    /// Normalizar amplitudes
    pub fn normalize(&mut self) {
        let norm_squared: f32 = self
            .amplitudes
            .iter()
            .map(|(re, im)| re * re + im * im)
            .sum();

        let norm = norm_squared.sqrt();

        if norm > 1e-10 {
            for (re, im) in self.amplitudes.iter_mut() {
                *re /= norm;
                *im /= norm;
            }
        }
    }

    /// Calcular probabilidad de un estado
    pub fn probability(&self, state_index: usize) -> f32 {
        if state_index < self.amplitudes.len() {
            let (re, im) = self.amplitudes[state_index];
            re * re + im * im
        } else {
            0.0
        }
    }

    /// Medir estado (colapsa a un estado clásico)
    pub fn measure(&self) -> usize {
        let mut rng = rand::thread_rng();
        let random = rng.gen::<f32>();

        let mut cumulative = 0.0;

        for (i, &(re, im)) in self.amplitudes.iter().enumerate() {
            cumulative += re * re + im * im;
            if random <= cumulative {
                return i;
            }
        }

        // Fallback (shouldn't reach here if normalized)
        self.amplitudes.len() - 1
    }

    /// Convertir medición a parámetros clásicos
    pub fn measure_to_params(&self, param_count: usize) -> Vec<f32> {
        let measured = self.measure();

        // Convert measured state to parameters (normalize to [0, 1])
        let mut params = Vec::new();
        let mut state = measured;

        for _ in 0..param_count {
            let bit = state & 1;
            params.push(bit as f32);
            state >>= 1;
        }

        // Normalize to [0, 1] range
        let max_val = params.iter().fold(0.0f32, |a, &b| a.max(b));
        if max_val > 0.0 {
            for p in params.iter_mut() {
                *p /= max_val;
            }
        }

        params
    }
}

/// Quantum gates
pub struct QuantumGates;

impl QuantumGates {
    /// Aplicar Hadamard gate en qubit target
    pub fn hadamard(state: &mut QuantumState, target: usize) {
        if target >= state.num_qubits {
            return;
        }

        let h_sqrt = 1.0 / 2.0f32.sqrt();
        let target_mask = 1 << target;

        for i in 0..(1 << state.num_qubits) {
            if i & target_mask == 0 {
                let i0 = i;
                let i1 = i | target_mask;

                let (re0, im0) = state.amplitudes[i0];
                let (re1, im1) = state.amplitudes[i1];

                state.amplitudes[i0] = (h_sqrt * (re0 + re1), h_sqrt * (im0 + im1));

                state.amplitudes[i1] = (h_sqrt * (re0 - re1), h_sqrt * (im0 - im1));
            }
        }

        // Normalize to prevent accumulated rounding errors
        state.normalize();
    }

    /// Aplicar CNOT gate (control -> target) — flips target when control is 1
    pub fn cnot(state: &mut QuantumState, control: usize, target: usize) {
        if control >= state.num_qubits || target >= state.num_qubits || control == target {
            return;
        }

        let control_mask = 1 << control;
        let target_mask = 1 << target;

        // FIXED: Flip target for ALL states where control is 1 (not just when target is 0)
        for i in 0..(1 << state.num_qubits) {
            if i & control_mask != 0 {
                // Control is 1
                // Only process each pair once (when target bit is 0)
                if i & target_mask == 0 {
                    let i0 = i; // Target = 0
                    let i1 = i | target_mask; // Target = 1

                    // Swap amplitudes (flip target)
                    let temp = state.amplitudes[i0];
                    state.amplitudes[i0] = state.amplitudes[i1];
                    state.amplitudes[i1] = temp;
                }
            }
        }

        // Normalize to prevent accumulated rounding errors
        state.normalize();
    }

    /// Aplicar Phase gate (Z rotation)
    pub fn phase(state: &mut QuantumState, target: usize, angle: f32) {
        if target >= state.num_qubits {
            return;
        }

        let target_mask = 1 << target;
        let cos_a = angle.cos();
        let sin_a = angle.sin();

        for i in 0..(1 << state.num_qubits) {
            if i & target_mask != 0 {
                let (re, im) = state.amplitudes[i];
                state.amplitudes[i] = (re * cos_a - im * sin_a, re * sin_a + im * cos_a);
            }
        }

        // Normalize to prevent accumulated rounding errors
        state.normalize();
    }

    /// Aplicar Hadamard a todos los qubits
    pub fn hadamard_all(state: &mut QuantumState) {
        for i in 0..state.num_qubits {
            Self::hadamard(state, i);
        }
    }
}

/// Quantum Simulator - motor principal
pub struct QuantumSimulator {
    /// Estado cuántico actual
    pub state: QuantumState,
}

impl QuantumSimulator {
    /// Crear simulator con estado inicial
    pub fn new(num_qubits: usize) -> Self {
        Self {
            state: QuantumState::new(num_qubits),
        }
    }

    /// Initialize con estado custom
    pub fn initialize(&mut self, num_qubits: usize) {
        self.state = QuantumState::new(num_qubits);
    }

    /// Aplicar Hadamard gate
    pub fn apply_hadamard(&mut self, target: usize) {
        QuantumGates::hadamard(&mut self.state, target);
    }

    /// Aplicar CNOT gate
    pub fn apply_cnot(&mut self, control: usize, target: usize) {
        QuantumGates::cnot(&mut self.state, control, target);
    }

    /// Aplicar Phase gate
    pub fn apply_phase(&mut self, target: usize, angle: f32) {
        QuantumGates::phase(&mut self.state, target, angle);
    }

    /// Aplicar Hadamard a todos los qubits (superposición total)
    pub fn apply_hadamard_all(&mut self) {
        QuantumGates::hadamard_all(&mut self.state);
    }

    /// Aplicar CNOT layers (entanglement)
    pub fn apply_cnot_layers(&mut self) {
        for i in 0..self.state.num_qubits - 1 {
            self.apply_cnot(i, i + 1);
        }
    }

    /// Aplicar phase gates (quantum interference)
    pub fn apply_phase_gates(&mut self) {
        for i in 0..self.state.num_qubits {
            let angle = PI / (2.0f32.powi((i + 1) as i32));
            self.apply_phase(i, angle);
        }
    }

    /// Medir estado
    pub fn measure(&self) -> usize {
        self.state.measure()
    }

    /// Get quantum state
    pub fn get_state(&self) -> &QuantumState {
        &self.state
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_quantum_state_creation() {
        let state = QuantumState::new(3);
        assert_eq!(state.num_qubits, 3);
        assert_eq!(state.amplitudes.len(), 8); // 2^3
        assert_eq!(state.amplitudes[0], (1.0, 0.0)); // |000⟩
    }

    #[test]
    fn test_normalization() {
        let mut state = QuantumState::new(2);
        state.amplitudes[0] = (2.0, 0.0);
        state.amplitudes[1] = (0.0, 0.0);

        state.normalize();

        // Should be normalized to 1
        assert!((state.amplitudes[0].0 - 1.0).abs() < 1e-6);
    }

    #[test]
    fn test_hadamard_gate() {
        let mut state = QuantumState::new(1);
        QuantumGates::hadamard(&mut state, 0);

        // After H gate: |0⟩ -> (|0⟩ + |1⟩) / √2
        let sqrt_half = 1.0 / 2.0f32.sqrt();
        assert!((state.amplitudes[0].0 - sqrt_half).abs() < 1e-6);
        assert!((state.amplitudes[1].0 - sqrt_half).abs() < 1e-6);
    }

    #[test]
    fn test_cnot_gate() {
        let mut state = QuantumState::new(2);

        // Start with |00⟩ and apply Hadamard to first qubit -> (|00⟩ + |10⟩)/√2
        QuantumGates::hadamard(&mut state, 0);

        // Now apply CNOT with control=0, target=1
        QuantumGates::cnot(&mut state, 0, 1);

        // Result should be entangled state: (|00⟩ + |11⟩)/√2
        let sqrt_half = 1.0 / 2.0f32.sqrt();
        assert!((state.amplitudes[0].0 - sqrt_half).abs() < 1e-6); // |00⟩
        assert!((state.amplitudes[3].0 - sqrt_half).abs() < 1e-6); // |11⟩
        assert!((state.amplitudes[1].0).abs() < 1e-6); // |01⟩ should be 0
        assert!((state.amplitudes[2].0).abs() < 1e-6); // |10⟩ should be 0
    }

    #[test]
    fn test_phase_gate() {
        let mut state = QuantumState::new(1);
        state.amplitudes[0] = (0.0, 0.0);
        state.amplitudes[1] = (1.0, 0.0); // |1⟩

        QuantumGates::phase(&mut state, 0, PI);

        // After Z(π): |1⟩ -> -|1⟩
        assert!((state.amplitudes[1].0 + 1.0).abs() < 1e-6);
        assert!(state.amplitudes[1].1.abs() < 1e-6);
    }

    #[test]
    fn test_quantum_simulator() {
        let mut sim = QuantumSimulator::new(2);

        sim.apply_hadamard_all();

        // All states should have equal probability
        let prob = sim.state.probability(0);
        assert!((prob - 0.25).abs() < 1e-6);
    }

    #[test]
    fn test_measurement() {
        let mut sim = QuantumSimulator::new(2);
        sim.apply_hadamard_all();

        let result = sim.measure();

        // Result should be in [0, 3]
        assert!(result < 4);
    }

    #[test]
    fn test_measure_to_params() {
        let state = QuantumState::new(4);
        let params = state.measure_to_params(4);

        assert_eq!(params.len(), 4);
        for &p in params.iter() {
            assert!(p >= 0.0 && p <= 1.0);
        }
    }
}
