//! Panteón — capa de identidad del swarm (Fase 1, docs/FRACTAL_PANTEON.md).
//!
//! Cada agente registrado en `agent_contracts::CONTRACTS` tiene una figura
//! (nombre mitológico/filosófico/científico) y un dominio funcional. El
//! nombre técnico NO cambia: es el ID en APIs, logs y trazas. La figura es
//! alias de display + agrupación — "Hefesto" agrupa a los agentes de la
//! forja de código sin renombrar nada.
//!
//! Esta capa es la más liviana del fractal (~2KB): el router/orquestador
//! puede cargar el índice completo sin tocar los cuerpos de los agentes.
//! El conocimiento profundo NO vive acá — vive en la battery RAG y en los
//! skills; el agente es el nombre, la sabiduría es consultable.
//!
//! Cobertura forzada por test: todo agente de CONTRACTS debe tener entrada
//! acá (figure puede ser la figura elegida; no hay "sin figura" — si un
//! agente no encaja, se crea la figura que haga falta).

use serde::Serialize;

/// Entrada del panteón: un agente técnico → su figura y dominio.
/// `figure` es el nombre propio (Zeus, Sócrates, Arquímedes...).
/// `domain` es el dominio funcional en español, minúsculas, estable —
/// se usa para agrupar, escalar (`escalates_to` futuro) y filtrar.
#[derive(Debug, Clone, Serialize)]
pub struct PantheonEntry {
    pub agent: &'static str,
    pub figure: &'static str,
    pub domain: &'static str,
}

/// Tabla canónica del panteón — ordenada por nombre de agente para diff
/// legible. Agregar fila en el mismo commit que registra el agente.
pub const PANTHEON: &[PantheonEntry] = &[
    // ── Gobernanza y orquestación (Olimpo) ──────────────────────────
    PantheonEntry {
        agent: "PlanningAgent",
        figure: "Atenea",
        domain: "estrategia",
    },
    PantheonEntry {
        agent: "PredictionsAgent",
        figure: "Apolo",
        domain: "prediccion",
    },
    PantheonEntry {
        agent: "PredictionValidationAgent",
        figure: "Némesis",
        domain: "prediccion",
    },
    PantheonEntry {
        agent: "ObservabilityAgent",
        figure: "Atlas",
        domain: "observabilidad",
    },
    PantheonEntry {
        agent: "GuardianBriefingAgent",
        figure: "Iris",
        domain: "gobernanza",
    },
    PantheonEntry {
        agent: "NexusAgent",
        figure: "Hermes",
        domain: "comunicacion",
    },
    PantheonEntry {
        agent: "CompassAgent",
        figure: "Ariadna",
        domain: "navegacion",
    },
    PantheonEntry {
        agent: "WorkflowAgent",
        figure: "Dédalo",
        domain: "orquestacion",
    },
    // ── Seguridad y defensa (Ares) ──────────────────────────────────
    PantheonEntry {
        agent: "SecurityAgent",
        figure: "Ares",
        domain: "seguridad",
    },
    PantheonEntry {
        agent: "SecurityTestAgent",
        figure: "Cerbero",
        domain: "seguridad",
    },
    PantheonEntry {
        agent: "UptimeSentryAgent",
        figure: "Horus",
        domain: "seguridad",
    },
    PantheonEntry {
        agent: "ServiceGuardianAgent",
        figure: "Hestia",
        domain: "seguridad",
    },
    // ── Comunicación e información (Hermes) ─────────────────────────
    PantheonEntry {
        agent: "ContextBrokerAgent",
        figure: "Hermes",
        domain: "comunicacion",
    },
    PantheonEntry {
        agent: "WebSearchAgent",
        figure: "Hermes",
        domain: "comunicacion",
    },
    PantheonEntry {
        agent: "AccessibilityTestAgent",
        figure: "Hermes",
        domain: "comunicacion",
    },
    // ── Forja de código (Hefesto / Lovelace / Turing) ───────────────
    PantheonEntry {
        agent: "CodeGenerationAgent",
        figure: "Lovelace",
        domain: "forja",
    },
    PantheonEntry {
        agent: "CompilerFixAgent",
        figure: "Turing",
        domain: "forja",
    },
    PantheonEntry {
        agent: "PatchAgent",
        figure: "Hefesto",
        domain: "forja",
    },
    PantheonEntry {
        agent: "PluginBuilderAgent",
        figure: "Hefesto",
        domain: "forja",
    },
    PantheonEntry {
        agent: "ChronosAgent",
        figure: "Hefesto",
        domain: "forja",
    },
    PantheonEntry {
        agent: "TechnologyAgent",
        figure: "Hefesto",
        domain: "forja",
    },
    PantheonEntry {
        agent: "OutputTransformerAgent",
        figure: "Proteo",
        domain: "forja",
    },
    // ── Revisión y verificación (Artemisa / Descartes / Temis) ──────
    PantheonEntry {
        agent: "DiffReviewAgent",
        figure: "Artemisa",
        domain: "revision",
    },
    PantheonEntry {
        agent: "DocsVerifierAgent",
        figure: "Descartes",
        domain: "revision",
    },
    PantheonEntry {
        agent: "GroundTruthAgent",
        figure: "Temis",
        domain: "revision",
    },
    PantheonEntry {
        agent: "WiringAuditAgent",
        figure: "Aristóteles",
        domain: "revision",
    },
    // ── Memoria y conocimiento (Mnemosine / Clío) ───────────────────
    PantheonEntry {
        agent: "ContextAgent",
        figure: "Mnemosine",
        domain: "memoria",
    },
    PantheonEntry {
        agent: "DocumentationAgent",
        figure: "Clío",
        domain: "docs",
    },
    PantheonEntry {
        agent: "DocFreshnessAgent",
        figure: "Astrea",
        domain: "docs",
    },
    // ── Descubrimiento y análisis (Odiseo / Hipatia / Tales) ────────
    PantheonEntry {
        agent: "AutoDiscoveryAgent",
        figure: "Ícaro",
        domain: "descubrimiento",
    },
    PantheonEntry {
        agent: "AssetDiscoveryAgent",
        figure: "Odiseo",
        domain: "descubrimiento",
    },
    PantheonEntry {
        agent: "GapAnalyzerAgent",
        figure: "Tales de Mileto",
        domain: "analisis",
    },
    PantheonEntry {
        agent: "CodeAnalysisAgent",
        figure: "Hipatia",
        domain: "analisis",
    },
    PantheonEntry {
        agent: "SemanticReviewAgent",
        figure: "Demócrito",
        domain: "analisis",
    },
    PantheonEntry {
        agent: "RepoInspectorAgent",
        figure: "Perseo",
        domain: "analisis",
    },
    PantheonEntry {
        agent: "RepoProfilerAgent",
        figure: "Eratóstenes",
        domain: "tasacion",
    },
    PantheonEntry {
        agent: "PatentForgeAgent",
        figure: "Zenón",
        domain: "tasacion",
    },
    PantheonEntry {
        agent: "InsightsAgent",
        figure: "Metis",
        domain: "analisis",
    },
    // ── Testing y calidad (Gauss / Galileo / Arquímedes) ───────────
    PantheonEntry {
        agent: "UnitTestAgent",
        figure: "Gauss",
        domain: "testing",
    },
    PantheonEntry {
        agent: "IntegrationTestAgent",
        figure: "Arquímedes",
        domain: "testing",
    },
    PantheonEntry {
        agent: "E2ETestAgent",
        figure: "Galileo",
        domain: "testing",
    },
    PantheonEntry {
        agent: "PerformanceTestAgent",
        figure: "Talos",
        domain: "testing",
    },
    PantheonEntry {
        agent: "TestExecutionAgent",
        figure: "Hércules",
        domain: "testing",
    },
    // ── Sanación y deuda (Imhotep / Sísifo / Higieia) ───────────────
    PantheonEntry {
        agent: "AutoRepairAgent",
        figure: "Imhotep",
        domain: "sanacion",
    },
    PantheonEntry {
        agent: "WarningCleanerAgent",
        figure: "Higieia",
        domain: "sanacion",
    },
    PantheonEntry {
        agent: "DebtTrackerAgent",
        figure: "Sísifo",
        domain: "sanacion",
    },
    // ── Evolución y mejora (Darwin) ─────────────────────────────────
    PantheonEntry {
        agent: "ImprovementDiscoveryAgent",
        figure: "Darwin",
        domain: "evolucion",
    },
    // ── Creatividad (Dionisio) ──────────────────────────────────────
    PantheonEntry {
        agent: "CreativityAgent",
        figure: "Dionisio",
        domain: "creatividad",
    },
    // ── Infraestructura y entorno (Gaia / Prometeo) ─────────────────
    PantheonEntry {
        agent: "EnvMeshAgent",
        figure: "Gaia",
        domain: "infraestructura",
    },
    PantheonEntry {
        agent: "WorkspaceWriterAgent",
        figure: "Prometeo",
        domain: "infraestructura",
    },
    PantheonEntry {
        agent: "MigrationValidatorAgent",
        figure: "Teseo",
        domain: "infraestructura",
    },
    // ── Producto y monetización (Cleopatra / Tutankamón) ────────────
    PantheonEntry {
        agent: "MarketAgent",
        figure: "Cleopatra",
        domain: "producto",
    },
    PantheonEntry {
        agent: "RevenueValidatorAgent",
        figure: "Tutankamón",
        domain: "producto",
    },
    // ── Gaming (Anubis / Pigmalión) ─────────────────────────────────
    PantheonEntry {
        agent: "CasinoGameAgent",
        figure: "Anubis",
        domain: "gaming",
    },
    PantheonEntry {
        agent: "AssetGeneratorAgent",
        figure: "Pigmalión",
        domain: "gaming",
    },
    PantheonEntry {
        agent: "BrowserAgent",
        figure: "Argos",
        domain: "qa",
    },
    // ── Staff de la organización (capa roles, docs/AGENT_ROLES.md) ────
    PantheonEntry {
        agent: "ChiefOfStaffAgent",
        figure: "Néstor",
        domain: "gobernanza",
    },
    PantheonEntry {
        agent: "CoachAgent",
        figure: "Quirón",
        domain: "evolucion",
    },
    PantheonEntry {
        agent: "DataAnalystAgent",
        figure: "Babbage",
        domain: "analisis",
    },
    PantheonEntry {
        agent: "CiDoctorAgent",
        figure: "Galeno",
        domain: "testing",
    },
    PantheonEntry {
        agent: "PerfOptimizerAgent",
        figure: "Tesla",
        domain: "infraestructura",
    },
    PantheonEntry {
        agent: "ComplianceAgent",
        figure: "Ma'at",
        domain: "revision",
    },
    PantheonEntry {
        agent: "CodeHealthAgent",
        figure: "Esculapio",
        domain: "sanacion",
    },
    PantheonEntry {
        agent: "WorkflowImporterAgent",
        figure: "Orfeo",
        domain: "descubrimiento",
    },
    PantheonEntry {
        agent: "InternalToolsAgent",
        figure: "Hefesto",
        domain: "forja",
    },
    PantheonEntry {
        agent: "MigrationEngineerAgent",
        figure: "Hermes",
        domain: "infraestructura",
    },
    PantheonEntry {
        agent: "PrShepherdAgent",
        figure: "Belerofonte",
        domain: "gobernanza",
    },
    PantheonEntry {
        agent: "ReleaseTesterAgent",
        figure: "Jano",
        domain: "testing",
    },
    // ── Simulación y matemáticas (Tiresias / Protágoras / Pitágoras) ──
    PantheonEntry {
        agent: "SimScenarioAgent",
        figure: "Tiresias",
        domain: "simulacion",
    },
    PantheonEntry {
        agent: "DuoSimAgent",
        figure: "Protágoras",
        domain: "simulacion",
    },
    PantheonEntry {
        agent: "MathPrimitivesAgent",
        figure: "Pitágoras",
        domain: "matematicas",
    },
    // ── IA y delegación (Einstein) ──────────────────────────────────
    PantheonEntry {
        agent: "FusionDelegateAgent",
        figure: "Einstein",
        domain: "ia",
    },
    PantheonEntry {
        agent: "OracleScribeAgent",
        figure: "Toth",
        domain: "docs",
    },
    PantheonEntry {
        agent: "ArgosAgent",
        figure: "Argos",
        domain: "seguridad",
    },
    PantheonEntry {
        agent: "PsiqueAgent",
        figure: "Psique",
        domain: "memoria",
    },
    PantheonEntry {
        agent: "SignalAnalystAgent",
        figure: "Euclides",
        domain: "analisis",
    },
    PantheonEntry {
        agent: "SpecAgent",
        figure: "DaVinci",
        domain: "estrategia",
    },
];

/// Entrada del panteón para un agente técnico, si existe.
pub fn pantheon_for(agent: &str) -> Option<&'static PantheonEntry> {
    PANTHEON.iter().find(|e| e.agent == agent)
}

/// Todas las entradas del panteón.
pub fn all() -> &'static [PantheonEntry] {
    PANTHEON
}

/// Índice liviano para `GET /api/v1/subagents/pantheon`: nombre técnico,
/// figura, dominio y task_types del contrato (si existe). Es el "mapa del
/// panteón" — lo único que un router necesita cargar para enrutar sin
/// bajar a los cuerpos de los agentes.
pub fn index_json() -> Vec<serde_json::Value> {
    PANTHEON
        .iter()
        .map(|e| {
            let task_types = crate::agent_contracts::contract_for(e.agent)
                .map(|c| c.task_types.to_vec())
                .unwrap_or_default();
            serde_json::json!({
                "agent": e.agent,
                "figure": e.figure,
                "domain": e.domain,
                "task_types": task_types,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn pantheon_covers_all_contracts() {
        let pantheon_agents: HashSet<&str> = PANTHEON.iter().map(|e| e.agent).collect();
        let mut missing = Vec::new();
        for c in crate::agent_contracts::all() {
            if !pantheon_agents.contains(c.agent) {
                missing.push(c.agent);
            }
        }
        assert!(
            missing.is_empty(),
            "agentes sin entrada en PANTHEON: {:?}",
            missing
        );
    }

    #[test]
    fn pantheon_has_no_unknown_agents() {
        let contract_agents: HashSet<&str> =
            crate::agent_contracts::all().iter().map(|c| c.agent).collect();
        let mut unknown = Vec::new();
        for e in PANTHEON {
            if !contract_agents.contains(e.agent) {
                unknown.push(e.agent);
            }
        }
        assert!(
            unknown.is_empty(),
            "entradas PANTHEON sin contrato: {:?}",
            unknown
        );
    }

    #[test]
    fn pantheon_agents_are_unique() {
        let mut seen = HashSet::new();
        for e in PANTHEON {
            assert!(seen.insert(e.agent), "agente duplicado: {}", e.agent);
        }
    }

    #[test]
    fn index_json_includes_task_types() {
        let idx = index_json();
        assert!(!idx.is_empty());
        let planning = idx
            .iter()
            .find(|v| v["agent"] == "PlanningAgent")
            .expect("PlanningAgent en índice");
        assert_eq!(planning["figure"], "Atenea");
        assert!(planning["task_types"].as_array().unwrap().len() > 0);
    }
}
