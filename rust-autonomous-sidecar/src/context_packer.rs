//! Context Packer — compactación determinista en 3 capas (sin LLM).
//!
//! Evita el attention decay en tareas largas empaquetando solo:
//! - Capa 1 (20%): invariantes y contrato del ticket
//! - Capa 2 (50%): estado externalizado vivo (diffs, errores, extractos)
//! - Capa 3 (30%): memoria experiencial top-k (degradable si no hay sidecar)
//!
//! Cada paquete produce un `context_hash` BLAKE3 reproducible.

use serde::{Deserialize, Serialize};

/// Presupuesto de caracteres para las 3 capas del paquete de contexto.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackerBudget {
    pub total_chars: usize,
    pub layer1_chars: usize,
    pub layer2_chars: usize,
    pub layer3_chars: usize,
}

impl PackerBudget {
    /// Divide `total_chars` en 20% / 50% / 30%.
    pub fn from_total(total_chars: usize) -> Self {
        let layer1_chars = (total_chars * 20) / 100;
        let layer2_chars = (total_chars * 50) / 100;
        let layer3_chars = total_chars.saturating_sub(layer1_chars + layer2_chars);
        Self {
            total_chars,
            layer1_chars,
            layer2_chars,
            layer3_chars,
        }
    }
}

/// Entradas crudas para armar un paquete determinista.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ContextInput {
    pub invariants: Vec<String>,
    pub live_state: Vec<String>,
    pub memory_items: Vec<String>,
    pub memory_degraded: bool,
}

/// Salida acotada y hasheada lista para inyectar al worker.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PackedContext {
    pub layer1_invariants: String,
    pub layer2_live_state: String,
    pub layer3_memory: String,
    pub degraded: bool,
    pub context_hash: String,
    pub total_chars: usize,
}

fn truncate_utf8(s: &str, max_chars: usize) -> String {
    if s.chars().count() <= max_chars {
        return s.to_string();
    }
    s.chars().take(max_chars).collect()
}

fn join_within_budget(items: &[String], max_chars: usize) -> String {
    if max_chars == 0 || items.is_empty() {
        return String::new();
    }
    let mut out = String::new();
    for item in items {
        let trimmed = item.trim();
        if trimmed.is_empty() {
            continue;
        }
        let candidate = if out.is_empty() {
            trimmed.to_string()
        } else {
            format!("\n{}", trimmed)
        };
        let remaining = max_chars.saturating_sub(out.chars().count());
        if remaining == 0 {
            break;
        }
        out.push_str(&truncate_utf8(&candidate, remaining));
    }
    out
}

/// Empaqueta las 3 capas respetando estrictamente el presupuesto y
/// calculando el `context_hash` BLAKE3 determinista.
pub fn pack_context(input: &ContextInput, budget: PackerBudget) -> PackedContext {
    let layer1_invariants = join_within_budget(&input.invariants, budget.layer1_chars);
    let layer2_live_state = join_within_budget(&input.live_state, budget.layer2_chars);
    let layer3_memory = if input.memory_degraded {
        String::new()
    } else {
        join_within_budget(&input.memory_items, budget.layer3_chars)
    };

    let mut hasher = blake3::Hasher::new();
    hasher.update(layer1_invariants.as_bytes());
    hasher.update(b"\x00");
    hasher.update(layer2_live_state.as_bytes());
    hasher.update(b"\x00");
    hasher.update(layer3_memory.as_bytes());
    let context_hash = hasher.finalize().to_hex().to_string();

    let total_chars = layer1_invariants.chars().count()
        + layer2_live_state.chars().count()
        + layer3_memory.chars().count();

    PackedContext {
        layer1_invariants,
        layer2_live_state,
        layer3_memory,
        degraded: input.memory_degraded,
        context_hash,
        total_chars,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn respects_layer_budgets_strictly() {
        let budget = PackerBudget::from_total(100);
        assert_eq!(budget.layer1_chars, 20);
        assert_eq!(budget.layer2_chars, 50);
        assert_eq!(budget.layer3_chars, 30);

        let input = ContextInput {
            invariants: vec!["A".repeat(40)],
            live_state: vec!["B".repeat(90)],
            memory_items: vec!["C".repeat(60)],
            memory_degraded: false,
        };
        let packed = pack_context(&input, budget);
        assert!(packed.layer1_invariants.chars().count() <= 20);
        assert!(packed.layer2_live_state.chars().count() <= 50);
        assert!(packed.layer3_memory.chars().count() <= 30);
        assert!(packed.total_chars <= 100);
        assert!(!packed.degraded);
    }

    #[test]
    fn degrades_cleanly_when_memory_unavailable() {
        let budget = PackerBudget::from_total(100);
        let input = ContextInput {
            invariants: vec!["ticket=t-1".into()],
            live_state: vec!["diff: +10 -2".into()],
            memory_items: vec!["should not appear".into()],
            memory_degraded: true,
        };
        let packed = pack_context(&input, budget);
        assert!(packed.degraded);
        assert!(packed.layer3_memory.is_empty());
        assert!(!packed.layer1_invariants.is_empty());
        assert!(!packed.layer2_live_state.is_empty());
    }

    #[test]
    fn deterministic_hash_for_identical_inputs() {
        let budget = PackerBudget::from_total(200);
        let input = ContextInput {
            invariants: vec!["domain=code".into(), "grade>=B".into()],
            live_state: vec!["error: E0425".into()],
            memory_items: vec!["learned: check imports".into()],
            memory_degraded: false,
        };
        let p1 = pack_context(&input, budget);
        let p2 = pack_context(&input, budget);
        assert_eq!(p1.context_hash, p2.context_hash);
    }
}
