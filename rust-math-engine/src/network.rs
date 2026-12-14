//! Solver de redes resistivas por análisis de mallas/nodos (MNA simplificado).
//! Analogía: circuitos eléctricos, flujos de datos, dinero entre wallets.
//! Solo resistencias + fuentes de corriente; sin reactancias en v1.

use crate::error::{limits, MathError};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CircuitEdge {
    /// Índice de nodo origen (0-based).
    pub from: usize,
    /// Índice de nodo destino.
    pub to: usize,
    /// Resistencia/impedancia en Ohms (o unidad abstracta). Debe ser > 0.
    pub impedance: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct CircuitResult {
    /// Voltaje de cada nodo respecto a tierra (nodo 0 = referencia, v=0).
    pub voltages: Vec<f64>,
    /// Corriente por edge en el orden de entrada.
    pub currents: Vec<f64>,
}

/// Resuelve la red: inyecta corrientes en nodos (node 0 = ground implícito,
/// su corriente se deduce por balance). Devuelve voltajes nodales y corrientes
/// por arista (positivo = from→to).
pub fn solve_circuit(
    node_count: usize,
    edges: &[CircuitEdge],
    current_injections: &[f64], // por nodo, amps; node 0 ignorado (ground)
) -> Result<CircuitResult, MathError> {
    if node_count < 2 || node_count > limits::MAX_CIRCUIT_NODES {
        return Err(MathError::InvalidParams("node_count en 2..=10000"));
    }
    if current_injections.len() != node_count {
        return Err(MathError::InvalidLength("current_injections debe tener node_count"));
    }
    let n = node_count - 1; // nodo 0 = ground
    let mut g = vec![vec![0.0; n]; n]; // matriz conductancia reducida

    for e in edges {
        if e.from >= node_count || e.to >= node_count || e.impedance <= 0.0 {
            return Err(MathError::InvalidParams("edge inválido: nodos fuera de rango o z<=0"));
        }
        let cond = 1.0 / e.impedance;
        // Stamp MNA: nodos no-ground contribuyen a la matriz reducida.
        let idx = |node: usize| -> Option<usize> {
            if node == 0 { None } else { Some(node - 1) }
        };
        match (idx(e.from), idx(e.to)) {
            (Some(i), Some(j)) => {
                g[i][i] += cond;
                g[j][j] += cond;
                g[i][j] -= cond;
                g[j][i] -= cond;
            }
            (Some(i), None) => g[i][i] += cond,
            (None, Some(j)) => g[j][j] += cond,
            (None, None) => {} // ambos a tierra: no afecta voltajes
        }
    }

    // RHS: corriente inyectada en nodos no-ground.
    let b: Vec<f64> = current_injections[1..].to_vec();

    // Eliminación gaussiana con pivoteo parcial (reuso del solver de stats).
    let voltages_reduced = crate::stats::solve_pub(g, b)?;
    let mut voltages = vec![0.0; node_count];
    voltages[1..].copy_from_slice(&voltages_reduced);

    let currents: Vec<f64> = edges
        .iter()
        .map(|e| (voltages[e.from] - voltages[e.to]) / e.impedance)
        .collect();

    Ok(CircuitResult { voltages, currents })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn simple_divider() {
        // V_source implícito vía inyección: nodos 0(gnd),1,2; R 1→2 = 1Ω, 2→0 = 1Ω
        // Inyectar 1A en nodo 1. Esperado: v1=2V, v2=1V, i12=1A.
        let edges = vec![
            CircuitEdge { from: 1, to: 2, impedance: 1.0 },
            CircuitEdge { from: 2, to: 0, impedance: 1.0 },
        ];
        let r = solve_circuit(3, &edges, &[0.0, 1.0, 0.0]).unwrap();
        assert!((r.voltages[1] - 2.0).abs() < 1e-9);
        assert!((r.voltages[2] - 1.0).abs() < 1e-9);
        assert!((r.currents[0] - 1.0).abs() < 1e-9);
    }

    #[test]
    fn parallel_resistors() {
        // Dos ramas 1Ω en paralelo entre nodo1 y ground, inyección 2A → v=1V
        let edges = vec![
            CircuitEdge { from: 1, to: 0, impedance: 1.0 },
            CircuitEdge { from: 1, to: 0, impedance: 1.0 },
        ];
        let r = solve_circuit(2, &edges, &[0.0, 2.0]).unwrap();
        assert!((r.voltages[1] - 1.0).abs() < 1e-9);
    }

    #[test]
    fn rejects_disconnected_injection() {
        // inyección en nodo sin camino a tierra → matriz singular
        let edges = vec![CircuitEdge { from: 1, to: 2, impedance: 1.0 }];
        assert!(solve_circuit(3, &edges, &[0.0, 1.0, 0.0]).is_err());
    }
}
