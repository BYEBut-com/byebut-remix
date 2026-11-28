//! Code-as-data artifacts — alloy 5b (cluster 18 "todo es dato
//! interpretable"), FASE 5b del ALLOY_MASTER_PLAN.
//!
//! El evolution ledger (`rust-autonomous-sidecar::subagents::evolution`)
//! gobierna propuestas de auto-mejora. Este módulo define los payloads
//! **tipados e interpretables** que una propuesta puede portar: en vez
//! de texto libre en `target`, la propuesta lleva una estructura que un
//! motor puede evaluar, validar y aplicar:
//!
//! - [`CodeArtifact::RulePatch`] — add/replace/remove de `rules::Rule`
//!   sobre un `RuleEngine` (5a). `rule_update` cobra sentido real:
//!   la propuesta ES la regla nueva.
//! - [`CodeArtifact::FsmTransition`] — add/replace/remove de una
//!   transición FSM **serializable**: `from`/`on`/`to` como `String`
//!   (estados y eventos son datos) y `guard` como `rules::Condition`
//!   interpretable sobre contexto JSON. Es la versión "data" de
//!   `common::fsm::Transition` (cuyo guard es `Arc<dyn Fn>` — no
//!   serializable por diseño; acá el guard es una Condition).
//! - [`CodeArtifact::DepEdge`] — add/remove de arista
//!   `node depends_on depends_on` para `DependencyGraph`/`DirtyGraph`.
//! - [`CodeArtifact::Opaque`] — escape hatch para kinds no
//!   interpretables (`skill_patch`, `doc_update`, ...): el `target`
//!   libre del ledger sigue siendo la fuente para esos.
//!
//! Convención de dirección de deps: igual que `DependencyGraph::depends_on(node, deps)`
//! — `node` depende de `depends_on` (el dep arranca primero en topo).
//!
//! Wiring: `EvolutionProposal.artifact: Option<CodeArtifact>` — opcional,
//! `#[serde(default)]` backward-compat con propuestas viejas. La
//! validación semántica (¿este RulePatch es aplicable? ¿el FSM existe?)
//! es responsabilidad del consumidor, no del ledger — el ledger
//! gobierna, no ejecuta.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::rules::{Condition, Rule};

/// Operación de parche data-driven.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PatchOp {
    Add,
    /// Reemplaza el elemento con el mismo id/clase (rule.id,
    /// (machine,from,on), (node,depends_on)).
    Replace,
    Remove,
}

/// Transición FSM 100% serializable — análoga a `fsm::Transition<S,E>`
/// pero con estados/eventos como `String` y guard interpretable.
///
/// Pensada para ser EL formato de las máquinas data-driven del cluster
/// 18: agent lifecycle, plugin lifecycle, mission states — la spec se
/// puede persistir, debatir y aplicar sin compilar.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TransitionSpec {
    /// Qué máquina: "agent", "plugin", "mission", o nombre propio.
    pub machine: String,
    pub from: String,
    /// Evento/disparador (string libre — el enum E lo define el dominio).
    pub on: String,
    pub to: String,
    /// Guard interpretable: `Condition` sobre contexto JSON.
    /// `None` = transición incondicional.
    #[serde(default)]
    pub guard: Option<Condition>,
}

impl TransitionSpec {
    /// ¿La guard permite la transición bajo este contexto?
    /// Sin guard → siempre `true`.
    pub fn guard_allows(&self, ctx: &Value) -> bool {
        self.guard.as_ref().is_none_or(|c| c.eval(ctx))
    }

    /// Clave de identidad de la transición dentro de su máquina:
    /// `(machine, from, on)` — dos specs con la misma clave son la
    /// "misma" transición para add/replace/remove.
    pub fn key(&self) -> (&str, &str, &str) {
        (self.machine.as_str(), self.from.as_str(), self.on.as_str())
    }
}

/// Artefacto tipado que una propuesta de evolución puede portar.
/// `#[serde(tag)]` → cada variante serializa con campo `"artifact"`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "artifact", rename_all = "snake_case")]
pub enum CodeArtifact {
    /// Parche sobre un conjunto de `rules::Rule` (RuleEngine de 5a).
    /// Para `Remove` solo se usa `rule.id` — el resto puede ir default.
    RulePatch {
        op: PatchOp,
        rule: Rule,
    },
    /// Parche de transición FSM serializable.
    FsmTransition {
        op: PatchOp,
        #[serde(flatten)]
        transition: TransitionSpec,
    },
    /// Alta/baja de arista de dependencia.
    DepEdge {
        op: PatchOp,
        /// Nodo dependiente (equivale al `node` de `depends_on`).
        node: String,
        /// Dependencia declarada (el que arranca primero).
        depends_on: String,
    },
    /// Payload opaco para propuestas no interpretables.
    Opaque {
        /// JSON libre — convención: mismo shape que `target` del ledger.
        data: Value,
    },
}

impl CodeArtifact {
    /// Kind de `EVOLUTION_KINDS` sugerido para esta artifact —
    /// orientativo, el ledger no lo fuerza.
    pub fn suggested_kind(&self) -> &'static str {
        match self {
            Self::RulePatch { .. } => "rule_update",
            Self::FsmTransition { .. } | Self::DepEdge { .. } => "harness_config",
            Self::Opaque { .. } => "code_improvement",
        }
    }
}

// ─── Tests ────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::rules::Policy;
    use serde_json::json;

    fn sample_rule() -> Rule {
        Rule {
            id: "deny-unpaid".into(),
            priority: 10,
            when: Condition::Eq {
                field: "billing.paid".into(),
                value: json!(false),
            },
            then: Policy::Deny,
        }
    }

    #[test]
    fn rule_patch_roundtrip() {
        let a = CodeArtifact::RulePatch {
            op: PatchOp::Add,
            rule: sample_rule(),
        };
        let j = serde_json::to_string(&a).unwrap();
        assert!(j.contains("\"artifact\":\"rule_patch\""));
        assert!(j.contains("\"op\":\"add\""));
        let back: CodeArtifact = serde_json::from_str(&j).unwrap();
        assert_eq!(a, back);
    }

    #[test]
    fn fsm_transition_with_condition_guard() {
        let a = CodeArtifact::FsmTransition {
            op: PatchOp::Add,
            transition: TransitionSpec {
                machine: "agent".into(),
                from: "running".into(),
                on: "kill".into(),
                to: "stopped".into(),
                guard: Some(Condition::Eq {
                    field: "force".into(),
                    value: json!(true),
                }),
            },
        };
        // Roundtrip
        let j = serde_json::to_string(&a).unwrap();
        let back: CodeArtifact = serde_json::from_str(&j).unwrap();
        assert_eq!(a, back);

        // Guard interpretable: solo permite si ctx.force == true
        let CodeArtifact::FsmTransition { transition, .. } = &back else {
            panic!("variant");
        };
        assert!(transition.guard_allows(&json!({"force": true})));
        assert!(!transition.guard_allows(&json!({"force": false})));
        assert!(!transition.guard_allows(&json!({})));
        assert_eq!(transition.key(), ("agent", "running", "kill"));
    }

    #[test]
    fn fsm_transition_without_guard_always_allows() {
        let t = TransitionSpec {
            machine: "plugin".into(),
            from: "loaded".into(),
            on: "boot".into(),
            to: "booted".into(),
            guard: None,
        };
        assert!(t.guard_allows(&json!({})));
        assert!(t.guard_allows(&Value::Null));
    }

    #[test]
    fn dep_edge_roundtrip_and_direction_doc() {
        let a = CodeArtifact::DepEdge {
            op: PatchOp::Add,
            node: "billing".into(),
            depends_on: "auth".into(),
        };
        let j = serde_json::to_string(&a).unwrap();
        assert!(j.contains("\"artifact\":\"dep_edge\""));
        let back: CodeArtifact = serde_json::from_str(&j).unwrap();
        assert_eq!(a, back);
        assert_eq!(a.suggested_kind(), "harness_config");
    }

    #[test]
    fn opaque_carries_free_json() {
        let a = CodeArtifact::Opaque {
            data: json!({"path": "skills/foo.md", "diff": "..."}),
        };
        let j = serde_json::to_string(&a).unwrap();
        let back: CodeArtifact = serde_json::from_str(&j).unwrap();
        assert_eq!(a, back);
    }

    #[test]
    fn backward_compat_optional_field() {
        // Una propuesta vieja sin `artifact` deserializa con None —
        // lo garantiza #[serde(default)] en EvolutionProposal; acá
        // verificamos que Option<CodeArtifact> tolera ausencia.
        #[derive(Deserialize)]
        struct Wrapper {
            #[serde(default)]
            artifact: Option<CodeArtifact>,
        }
        let w: Wrapper = serde_json::from_str("{}").unwrap();
        assert!(w.artifact.is_none());
    }

    #[test]
    fn transition_spec_matches_fsm_semantics() {
        // Sanity: la spec data es convertible a fsm::Transition<String,String>
        // en memoria — mismas claves (from,on,to), guard evaluable aparte.
        let spec = TransitionSpec {
            machine: "mission".into(),
            from: "planned".into(),
            on: "approve".into(),
            to: "running".into(),
            guard: None,
        };
        let t: crate::common::fsm::Transition<String, String> =
            crate::common::fsm::Transition::new(
            spec.from.clone(),
            spec.on.clone(),
            spec.to.clone(),
        );
        assert_eq!(t.from, "planned");
        assert_eq!(t.on, "approve");
        assert_eq!(t.to, "running");
    }
}
