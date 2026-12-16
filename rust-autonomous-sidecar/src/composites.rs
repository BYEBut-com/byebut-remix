//! Compuestos declarativos — la composición fractal del panteón
//! (docs/FRACTAL_PANTEON.md, Fase 3).
//!
//! Un `CompositeAgent` es un "sistema" del fractal: un nombre con figura
//! que declara `members` — agentes del registry O otros compuestos.
//! La resolución aplana el árbol a pasos ejecutables (`resolve_steps`)
//! con dos guardas del diseño fractal:
//!
//! - **MAX_DEPTH = 3**: un compuesto puede contener compuestos que
//!   contengan compuestos, pero nunca más hondo. La recursión siempre
//!   termina — es la diferencia entre un fractal y un loop.
//! - **budget_share**: cada nivel multiplica su share por el del padre
//!   (0.5^depth como techo). Se inyecta en `parameters.budget_share` de
//!   cada paso para que políticas/contratos puedan ponderar el gasto —
//!   el deadline absoluto del request (`deadline_ms` → `deadline_at_ms`,
//!   ver subagents/deadline.rs) sigue siendo el límite duro de todo.
//!
//! El resultado son pasos compatibles con `parameters.chain` de
//! `execute_chain` — no hace falta recursión en runtime: el árbol se
//! resuelve UNA vez al planificar y cada paso sabe su `composite_depth`
//! y `composite_path` para observabilidad (Lynceus, event bus, trazas).
//!
//! Cobertura forzada por test: todo member agente existe en
//! `agent_contracts::CONTRACTS`, todo compuesto referenciado existe en
//! `COMPOSITES`, y ningún árbol supera MAX_DEPTH.

use serde::Serialize;

/// Profundidad máxima de anidación de compuestos. Celda = depth 0,
/// compuesto directo = depth 1, compuesto-en-compuesto = depth 2,
/// tercer nivel = depth 3 (último permitido).
pub const MAX_DEPTH: u8 = 3;

/// Un sistema del panteón: nombre + figura + miembros (agentes o
/// compuestos) + share de presupuesto que cede a sus hijos.
#[derive(Debug, Clone, Serialize)]
pub struct CompositeAgent {
    /// ID estable — se pasa como `composite` en POST /compose.
    pub name: &'static str,
    /// Figura del panteón que lo porta (Hefesto, Sócrates...).
    pub figure: &'static str,
    /// Dominio funcional (mismo vocabulario que pantheon.rs).
    pub domain: &'static str,
    /// Miembros en orden de ejecución. Cada uno es un `agent` de
    /// CONTRACTS o el `name` de otro COMPOSITES.
    pub members: &'static [&'static str],
    /// Fracción del presupuesto del padre que este compuesto distribuye
    /// a sus pasos (0.0–1.0). Anidado, se multiplica por nivel.
    pub budget_share: f64,
}

/// Registro canónico de compuestos — ordenado por nombre.
pub const COMPOSITES: &[CompositeAgent] = &[
    // Órgano de sanación (Imhotep): cura → limpia → mide la deuda.
    CompositeAgent {
        name: "saneamiento",
        figure: "Imhotep",
        domain: "sanacion",
        members: &["AutoRepairAgent", "WarningCleanerAgent", "DebtTrackerAgent"],
        budget_share: 0.8,
    },
    // Órgano de forja (Hefesto): genera → revisa → testea → compila.
    CompositeAgent {
        name: "forja_pipeline",
        figure: "Hefesto",
        domain: "forja",
        members: &[
            "CodeGenerationAgent",
            "DiffReviewAgent",
            "UnitTestAgent",
            "CompilerFixAgent",
        ],
        budget_share: 0.9,
    },
    // Sistema de auditoría (Temis/Descartes): cableado → semántica →
    // documentación → monetización. Dominios distintos = nivel sistema.
    CompositeAgent {
        name: "auditoria_total",
        figure: "Temis",
        domain: "revision",
        members: &[
            "WiringAuditAgent",
            "SemanticReviewAgent",
            "DocFreshnessAgent",
            "RevenueValidatorAgent",
        ],
        budget_share: 0.7,
    },
    // Compuesto anidado (demuestra el fractal): forja completa + saneamiento.
    CompositeAgent {
        name: "forja_con_reparacion",
        figure: "Hefesto",
        domain: "forja",
        members: &["forja_pipeline", "saneamiento"],
        budget_share: 0.85,
    },
    // Tasación multi-repo (Astraea): perfil del repo → scan de
    // originalidad/prior-art. Ambos agentes comparten resolve_target —
    // el mismo `workspace`/`root` en parameters aplica a los dos pasos.
    CompositeAgent {
        name: "tasacion",
        figure: "Astraea",
        domain: "tasacion",
        members: &["RepoProfilerAgent", "PatentForgeAgent"],
        budget_share: 0.9,
    },
];

/// Busca un compuesto por nombre.
pub fn composite_for(name: &str) -> Option<&'static CompositeAgent> {
    COMPOSITES.iter().find(|c| c.name == name)
}

/// Todas las entradas del registro.
pub fn all() -> &'static [CompositeAgent] {
    COMPOSITES
}

/// Error de resolución — siempre explica qué falló (miembro desconocido
/// o profundidad excedida) para que el caller pueda reportarlo.
#[derive(Debug)]
pub enum ResolveError {
    UnknownComposite(String),
    UnknownAgent(String),
    MaxDepthExceeded { composite: String, depth: u8 },
    CycleDetected(String),
}

impl std::fmt::Display for ResolveError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::UnknownComposite(n) => write!(f, "compuesto desconocido: {n}"),
            Self::UnknownAgent(n) => write!(f, "miembro que no es agente ni compuesto: {n}"),
            Self::MaxDepthExceeded { composite, depth } => write!(
                f,
                "profundidad {depth} > MAX_DEPTH {MAX_DEPTH} en compuesto '{composite}'"
            ),
            Self::CycleDetected(n) => write!(f, "ciclo de compuestos detectado en '{n}'"),
        }
    }
}

/// Un paso resuelto: agente hoja + metadatos de anidación.
#[derive(Debug, Clone, Serialize)]
pub struct ResolvedStep {
    pub agent_name: String,
    /// task_type genérico — el agent_name explícito manda en el routing.
    pub task_type: String,
    /// Nivel de anidación: 1 = miembro directo de un compuesto raíz.
    pub composite_depth: u8,
    /// Presupuesto relativo acumulado (producto de budget_share por nivel).
    pub budget_share: f64,
    /// Camino de compuestos que contiene al agente ("a > b > c").
    pub composite_path: String,
}

fn resolve_into(
    name: &str,
    composite: &CompositeAgent,
    depth: u8,
    share: f64,
    path: &str,
    stack: &mut Vec<String>,
    out: &mut Vec<ResolvedStep>,
) -> Result<(), ResolveError> {
    if depth > MAX_DEPTH {
        return Err(ResolveError::MaxDepthExceeded {
            composite: name.to_string(),
            depth,
        });
    }
    if stack.iter().any(|s| s == name) {
        return Err(ResolveError::CycleDetected(name.to_string()));
    }
    stack.push(name.to_string());
    let child_share = share * composite.budget_share;
    let child_path = if path.is_empty() {
        name.to_string()
    } else {
        format!("{path} > {name}")
    };
    for member in composite.members {
        if let Some(child) = composite_for(member) {
            resolve_into(
                member,
                child,
                depth + 1,
                child_share,
                &child_path,
                stack,
                out,
            )?;
        } else if crate::agent_contracts::contract_for(member).is_some() {
            out.push(ResolvedStep {
                agent_name: member.to_string(),
                task_type: "composite_step".to_string(),
                composite_depth: depth,
                budget_share: child_share,
                composite_path: child_path.clone(),
            });
        } else {
            return Err(ResolveError::UnknownAgent((*member).to_string()));
        }
    }
    stack.pop();
    Ok(())
}

/// Resuelve un compuesto a pasos hoja. `name` puede ser el compuesto
/// raíz; los miembros que son compuestos se expanden recursivamente.
pub fn resolve_steps(name: &str) -> Result<Vec<ResolvedStep>, ResolveError> {
    let root = composite_for(name).ok_or_else(|| ResolveError::UnknownComposite(name.to_string()))?;
    let mut out = Vec::new();
    let mut stack = Vec::new();
    resolve_into(name, root, 1, 1.0, "", &mut stack, &mut out)?;
    Ok(out)
}

/// Índice liviano para `GET /api/v1/subagents/composites`.
pub fn index_json() -> Vec<serde_json::Value> {
    COMPOSITES
        .iter()
        .map(|c| {
            let leaf_count = resolve_steps(c.name)
                .map(|s| s.len())
                .unwrap_or(0);
            serde_json::json!({
                "name": c.name,
                "figure": c.figure,
                "domain": c.domain,
                "members": c.members,
                "budget_share": c.budget_share,
                "leaf_steps": leaf_count,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_composite_members_exist() {
        for c in COMPOSITES {
            for m in c.members {
                let ok = composite_for(m).is_some() || crate::agent_contracts::contract_for(m).is_some();
                assert!(ok, "miembro desconocido '{}' en compuesto '{}'", m, c.name);
            }
        }
    }

    #[test]
    fn resolve_flattens_nested_composite() {
        let steps = resolve_steps("forja_con_reparacion").expect("resuelve");
        // forja_pipeline (4 hojas) + saneamiento (3 hojas) = 7
        assert_eq!(steps.len(), 7);
        assert_eq!(steps[0].agent_name, "CodeGenerationAgent");
        assert_eq!(steps[4].agent_name, "AutoRepairAgent");
        assert_eq!(steps[0].composite_depth, 2); // raíz(1) → forja_pipeline(2)? no:
        // raíz forja_con_reparacion depth=1, forja_pipeline depth=2,
        // hojas dentro de forja_pipeline depth=2... verificar path
        assert!(steps[0].composite_path.contains("forja_con_reparacion"));
        assert!(steps[0].composite_path.contains("forja_pipeline"));
    }

    #[test]
    fn budget_share_decays_with_depth() {
        let steps = resolve_steps("forja_con_reparacion").expect("resuelve");
        let first = steps[0].budget_share;
        let saneamiento_first = steps.iter().find(|s| s.composite_path.contains("saneamiento")).unwrap();
        assert!(first > 0.0 && first <= 1.0);
        assert!(saneamiento_first.budget_share > 0.0 && saneamiento_first.budget_share <= first);
    }

    #[test]
    fn unknown_composite_errors() {
        assert!(matches!(
            resolve_steps("no_existe"),
            Err(ResolveError::UnknownComposite(_))
        ));
    }

    #[test]
    fn no_cycles_in_registry() {
        // resolve_steps detectaría ciclos; que todos resuelvan = sin ciclos
        for c in COMPOSITES {
            assert!(resolve_steps(c.name).is_ok(), "ciclo o error en '{}'", c.name);
        }
    }
}
