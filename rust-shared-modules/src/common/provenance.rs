//! Provenance / lineage — alloy G3.1/G3.2 (cluster 17 "provenance de
//! datos"), FASE 4e del ALLOY_MASTER_PLAN.
//!
//! Un valor con metadata de origen + la cadena de transforms que lo
//! produjeron (A → B → C). El objetivo: poder responder "¿de dónde
//! salió este dato?" para audit, ML (saber qué knowledge registries
//! influyeron en una predicción) y debugging.
//!
//! Piezas:
//!
//! - [`Provenance`]: `origin` (quién/qué lo produjo: "verified:agent:x",
//!   "curriculum", "doc:AGENTS.md") + `hops` ordenados de transforms.
//! - [`ProvenanceHop`]: un paso del linaje — `step` (nombre del transform:
//!   "dedup", "chunk_markdown", "merge_battery") + `detail` opcional +
//!   `at` opcional (timestamp del record origen, no del hop).
//! - [`Provenanced<T>`]: wrapper `value + provenance` con `map`/`derive`
//!   que registran el hop automáticamente — el linaje se acumula sin
//!   boilerplate en cada transform.
//!
//! Serialización: `Provenance`/`ProvenanceHop` son serde — viajan dentro
//! de `metadata.provenance` de los records JSONL del battery canónico
//! (metadata es Value libre, no requiere migración de schema) y como
//! columna `provenance` (JSON) del índice FTS.
//!
//! Qué NO es: no es un hash-chain (eso es `common::hash_chain` — prueba
//! integridad); esto es linaje declarativo (trazabilidad semántica).

use serde::{Deserialize, Serialize};

/// Un paso del linaje: qué transform se aplicó sobre el dato.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProvenanceHop {
    /// Nombre del transform ("dedup", "chunk_markdown", "llm_rewrite"...).
    pub step: String,
    /// Detalle opcional (parámetros, razón, versión del transform).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
    /// Timestamp opcional heredado del record origen (ISO-8601).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub at: Option<String>,
}

impl ProvenanceHop {
    pub fn new(step: impl Into<String>) -> Self {
        Self {
            step: step.into(),
            detail: None,
            at: None,
        }
    }

    pub fn detailed(step: impl Into<String>, detail: impl Into<String>) -> Self {
        Self {
            step: step.into(),
            detail: Some(detail.into()),
            at: None,
        }
    }

    pub fn at(mut self, at: impl Into<String>) -> Self {
        self.at = Some(at.into());
        self
    }
}

/// Origen + cadena de transforms de un dato.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Provenance {
    /// Quién/qué produjo el valor original
    /// ("verified:agent:codegen", "curriculum", "doc:docs/X.md").
    pub origin: String,
    /// Transforms aplicados en orden (vacío = dato crudo del origen).
    #[serde(default)]
    pub hops: Vec<ProvenanceHop>,
}

impl Provenance {
    /// Provenance de un dato crudo: solo origen, sin transforms.
    pub fn new(origin: impl Into<String>) -> Self {
        Self {
            origin: origin.into(),
            hops: Vec::new(),
        }
    }

    /// Registra un hop al final de la cadena.
    pub fn push_hop(&mut self, hop: ProvenanceHop) {
        self.hops.push(hop);
    }

    /// Builder: agrega hop y devuelve self.
    pub fn with_hop(mut self, hop: ProvenanceHop) -> Self {
        self.hops.push(hop);
        self
    }

    /// Cantidad de transforms aplicados.
    pub fn depth(&self) -> usize {
        self.hops.len()
    }

    /// ¿El dato pasó por el transform `step` en algún punto de la cadena?
    pub fn passed_through(&self, step: &str) -> bool {
        self.hops.iter().any(|h| h.step == step)
    }
}

/// Valor envuelto con su linaje. `map`/`derive` preservan y extienden
/// la cadena — cada transform deja su hop.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Provenanced<T> {
    pub value: T,
    pub provenance: Provenance,
}

impl<T> Provenanced<T> {
    /// Envuelve un valor crudo: provenance = solo origen.
    pub fn new(origin: impl Into<String>, value: T) -> Self {
        Self {
            value,
            provenance: Provenance::new(origin),
        }
    }

    /// Envuelve con un hop inicial ya registrado.
    pub fn with_hop(origin: impl Into<String>, hop: ProvenanceHop, value: T) -> Self {
        Self {
            value,
            provenance: Provenance::new(origin).with_hop(hop),
        }
    }

    /// Aplica `f` al valor y registra `hop` — el linaje crece.
    /// `f` recibe `&T` (no consume): para transforms que consumen,
    /// clonar o re-wrappear afuera.
    pub fn derive<U, F>(&self, hop: ProvenanceHop, f: F) -> Provenanced<U>
    where
        F: FnOnce(&T) -> U,
        T: Clone,
    {
        Provenanced {
            value: f(&self.value),
            provenance: self.provenance.clone().with_hop(hop),
        }
    }

    /// Registra un hop sin transformar el valor.
    pub fn record_hop(&mut self, hop: ProvenanceHop) {
        self.provenance.push_hop(hop);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provenance_serializes_roundtrip() {
        let p = Provenance::new("verified:agent:codegen")
            .with_hop(ProvenanceHop::detailed("dedup", "key=abc123").at("2026-11-28T00:00:00Z"))
            .with_hop(ProvenanceHop::new("chunk_markdown"));
        let json = serde_json::to_string(&p).unwrap();
        let back: Provenance = serde_json::from_str(&json).unwrap();
        assert_eq!(p, back);
        assert_eq!(p.depth(), 2);
        assert!(p.passed_through("dedup"));
        assert!(!p.passed_through("nonexistent"));
    }

    #[test]
    fn provenance_minimal_json() {
        // hops vacío se serializa como [] (default serde) — estable.
        let p = Provenance::new("doc:AGENTS.md");
        let v: serde_json::Value = serde_json::to_value(&p).unwrap();
        assert_eq!(v["origin"], "doc:AGENTS.md");
        assert_eq!(v["hops"], serde_json::json!([]));
    }

    #[test]
    fn provenanced_map_accumulates_lineage() {
        let raw = Provenanced::new("battery", "hello world");
        let upper = raw.derive(ProvenanceHop::new("to_upper"), |s| s.to_uppercase());
        let len = upper.derive(ProvenanceHop::detailed("count", "chars"), |s| s.len());
        assert_eq!(len.value, 11);
        assert_eq!(len.provenance.origin, "battery");
        assert_eq!(len.provenance.depth(), 2);
        assert_eq!(len.provenance.hops[0].step, "to_upper");
        assert_eq!(len.provenance.hops[1].step, "count");
        // El original no se mutó.
        assert_eq!(raw.provenance.depth(), 0);
        assert_eq!(raw.value, "hello world");
    }

    #[test]
    fn hop_builder_variants() {
        let h = ProvenanceHop::new("step");
        assert_eq!(h.detail, None);
        assert_eq!(h.at, None);
        let h2 = ProvenanceHop::detailed("step", "why").at("ts");
        assert_eq!(h2.detail.as_deref(), Some("why"));
        assert_eq!(h2.at.as_deref(), Some("ts"));
    }
}
