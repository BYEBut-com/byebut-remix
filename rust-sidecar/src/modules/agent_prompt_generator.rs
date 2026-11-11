//! Agent Prompt Generator - Variantes parametrizadas del prompt maestro full-stack
//!
//! Carga el template canónico desde `prompts/master_fullstack_agent.md` (misma
//! convención que `prompt_loader`) y genera prompts listos para copiar/pegar a
//! agentes de código externos (Devin, Cursor, Windsurf, Claude Code, Codex, etc.).
//!
//! Las variantes se componen con [`AgentScope`]: crate, dominio o fase. Los scopes
//! se pueden combinar — sus directivas se concatenan en `{{SCOPE_DIRECTIVES}}`.

use std::fs;
use std::path::Path;
use std::sync::OnceLock;

static MASTER_TEMPLATE: OnceLock<String> = OnceLock::new();

const TEMPLATE_PATH: &str = "prompts/master_fullstack_agent.md";

fn master_template() -> &'static str {
    MASTER_TEMPLATE.get_or_init(|| {
        fs::read_to_string(Path::new("prompts").join("master_fullstack_agent.md"))
            .unwrap_or_else(|e| panic!("Failed to load {}: {}", TEMPLATE_PATH, e))
    })
}

/// Dominio funcional del repo al que puede acotarse una tarea.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DomainKind {
    Blockchain,
    Prediction,
    Udlp,
    Frontend,
    Database,
    Fusion,
    Nuclear,
    Bicc,
}

/// Fase del pipeline que acota el protocolo de trabajo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PhaseKind {
    /// Protocolo completo FASE 0-4 (default).
    Implement,
    /// Solo tests: escribir/correr tests, no tocar lógica de producción.
    Test,
    /// Migraciones DB: `migrations/`, `supabase/`, RLS, verificación SQL.
    Migrate,
    /// Review/auditoría: reportar hallazgos, no modificar código salvo pedido explícito.
    Review,
    /// Solo documentación: `docs/`, `reports/`, `AGENTS.md`.
    Document,
}

/// Scope parametrizado que inyecta directivas específicas en el prompt maestro.
#[derive(Debug, Clone)]
pub struct AgentScope {
    pub label: String,
    pub directives: String,
}

impl AgentScope {
    /// Acota la tarea a un crate del workspace Cargo.
    ///
    /// `name` debe ser el nombre del crate en `Cargo.toml` (ej. `"rust-sidecar"`).
    pub fn crate_scope(name: &str) -> Self {
        let (focus, verify) = crate_profile(name);
        Self {
            label: format!("crate:{}", name),
            directives: format!(
                "- **CRATE SCOPE**: trabajá exclusivamente dentro del crate `{}`.\n\
                 - Foco: {}\n\
                 - Podés tocar `rust-shared-modules` solo si el cambio lo requiere (exports compartidos).\n\
                 - Verificación obligatoria (desde la raíz del repo salvo indicación):\n{}\n\
                 - NO modifiques crates hermanos salvo que la tarea lo pida explícitamente.",
                name, focus, verify
            ),
        }
    }

    /// Acota la tarea a un dominio funcional del repo.
    pub fn domain(kind: DomainKind) -> Self {
        let (label, directives) = domain_profile(kind);
        Self {
            label: format!("domain:{}", label),
            directives: directives.to_string(),
        }
    }

    /// Acota la tarea a una fase del pipeline.
    pub fn phase(kind: PhaseKind) -> Self {
        let (label, directives) = phase_profile(kind);
        Self {
            label: format!("phase:{}", label),
            directives: directives.to_string(),
        }
    }

    /// Scope libre para directivas custom.
    pub fn custom(label: &str, directives: &str) -> Self {
        Self {
            label: label.to_string(),
            directives: directives.to_string(),
        }
    }
}

/// Request para generar un prompt maestro parametrizado.
#[derive(Debug, Clone)]
pub struct AgentPromptRequest {
    /// Descripción concreta de la tarea a culminar.
    pub task: String,
    /// Scopes a aplicar (vacío = full-stack sin restricción).
    pub scopes: Vec<AgentScope>,
}

impl AgentPromptRequest {
    pub fn new(task: impl Into<String>) -> Self {
        Self {
            task: task.into(),
            scopes: Vec::new(),
        }
    }

    pub fn with_scope(mut self, scope: AgentScope) -> Self {
        self.scopes.push(scope);
        self
    }

    /// Genera el prompt final listo para copiar/pegar a un agente.
    pub fn generate(&self) -> String {
        let scope_directives = if self.scopes.is_empty() {
            "- **FULL-STACK**: sin restricción de crate/dominio. Priorizá `rust-sidecar` y `rust-shared-modules` salvo que la tarea indique otro crate; si toca frontend o DB, seguí las convenciones de `src/`, `supabase/` y `migrations/`.".to_string()
        } else {
            self.scopes
                .iter()
                .map(|s| format!("### {}\n{}", s.label, s.directives))
                .collect::<Vec<_>>()
                .join("\n\n")
        };

        let task = self.task.trim();
        let task = if task.is_empty() {
            "Sin tarea específica: operá en MODO INCANSABLE según la cola de prioridades (builds rotos → errores de compilación → tests fallando → checklist → cohesion → roadmap)."
        } else {
            task
        };

        master_template()
            .replace("{{TASK_DESCRIPTION}}", task)
            .replace("{{SCOPE_DIRECTIVES}}", &scope_directives)
    }

    /// Lista los scopes disponibles como presets (para UI/CLI/docs).
    pub fn available_scopes() -> Vec<String> {
        let mut scopes = vec!["scope:full-stack".to_string()];
        for name in KNOWN_CRATES {
            scopes.push(format!("crate:{}", name));
        }
        for kind in [
            DomainKind::Blockchain,
            DomainKind::Prediction,
            DomainKind::Udlp,
            DomainKind::Frontend,
            DomainKind::Database,
            DomainKind::Fusion,
            DomainKind::Nuclear,
            DomainKind::Bicc,
        ] {
            let (label, _) = domain_profile(kind);
            scopes.push(format!("domain:{}", label));
        }
        for kind in [
            PhaseKind::Implement,
            PhaseKind::Test,
            PhaseKind::Migrate,
            PhaseKind::Review,
            PhaseKind::Document,
        ] {
            let (label, _) = phase_profile(kind);
            scopes.push(format!("phase:{}", label));
        }
        scopes
    }
}

/// Crates conocidos del workspace con su foco y comandos de verificación.
const KNOWN_CRATES: &[&str] = &[
    "rust-sidecar",
    "rust-sidecar-core",
    "rust-autonomous-sidecar",
    "rust-prediction-sidecar",
    "rust-media-sidecar",
    "rust-game-dev-sidecar",
    "rust-dev-core-gateway",
    "rust-intelligent-cache",
    "rust-shared-modules",
    "byebut-chain-node",
    "ai_predictor",
    "backend",
];

/// Devuelve (foco, snippet de verificación) para crates conocidos.
///
/// OJO: `rust-sidecar` está EXCLUIDO del workspace raíz (package standalone
/// `byebut-sidecar`) — sus comandos usan `--manifest-path rust-sidecar/Cargo.toml`.
/// Los demás son members del workspace raíz y usan `cargo <cmd> -p <package>`.
fn crate_profile(name: &str) -> (&'static str, &'static str) {
    match name {
        "rust-sidecar" => (
            "sidecar principal — módulos en `src/modules/`, API en `src/api/`, binarios en `src/bin/` (package `byebut-sidecar`, FUERA del workspace raíz)",
            "  cargo check --manifest-path rust-sidecar/Cargo.toml\n  cargo clippy --manifest-path rust-sidecar/Cargo.toml\n  cargo test --manifest-path rust-sidecar/Cargo.toml",
        ),
        "rust-sidecar-core" => (
            "core compartido del sidecar — tipos y lógica base",
            "  cargo check -p rust-sidecar-core\n  cargo clippy -p rust-sidecar-core\n  cargo test -p rust-sidecar-core",
        ),
        "rust-autonomous-sidecar" => (
            "orquestación autónoma — `src/autonomous/`",
            "  cargo check -p rust-autonomous-sidecar\n  cargo clippy -p rust-autonomous-sidecar\n  cargo test -p rust-autonomous-sidecar",
        ),
        "rust-prediction-sidecar" => (
            "sidecar de predicciones — engines y feedback loops",
            "  cargo check -p rust-prediction-sidecar\n  cargo clippy -p rust-prediction-sidecar\n  cargo test -p rust-prediction-sidecar",
        ),
        "rust-media-sidecar" => (
            "generación de media — video/imagen/audio",
            "  cargo check -p rust-media-sidecar\n  cargo clippy -p rust-media-sidecar\n  cargo test -p rust-media-sidecar",
        ),
        "rust-game-dev-sidecar" => (
            "game dev sidecar — tooling de desarrollo de juegos",
            "  cargo check -p rust-game-dev-sidecar\n  cargo clippy -p rust-game-dev-sidecar\n  cargo test -p rust-game-dev-sidecar",
        ),
        "rust-dev-core-gateway" => (
            "gateway core para dev tooling",
            "  cargo check -p rust-dev-core-gateway\n  cargo clippy -p rust-dev-core-gateway\n  cargo test -p rust-dev-core-gateway",
        ),
        "rust-intelligent-cache" => (
            "cache inteligente — BICC, compression, hit-rate (package `bicc-cli`)",
            "  cargo check -p bicc-cli\n  cargo clippy -p bicc-cli\n  cargo test -p bicc-cli",
        ),
        "rust-shared-modules" => (
            "módulos compartidos entre crates — cambios aquí impactan a TODOS los consumidores",
            "  cargo check --workspace\n  cargo clippy --workspace",
        ),
        "byebut-chain-node" => (
            "nodo blockchain L1 — consensus, sharding, P2P",
            "  cargo check -p byebut-chain-node\n  cargo clippy -p byebut-chain-node\n  cargo test -p byebut-chain-node",
        ),
        "ai_predictor" => (
            "predictor con Ollama `byebut-mistral:latest` — endpoint `http://localhost:11434/api/generate`",
            "  cargo check -p ai_predictor\n  cargo clippy -p ai_predictor\n  cargo test -p ai_predictor",
        ),
        "backend" => (
            "backend de `generated_apps/landing_generator/backend` (package `landing-generator-backend`)",
            "  cargo check -p landing-generator-backend\n  cargo clippy -p landing-generator-backend\n  cargo test -p landing-generator-backend",
        ),
        _ => (
            "crate del workspace — ubicá su `Cargo.toml` y estructura real en disco",
            "  cargo check -p <package-name>   # verificá el nombre real en su Cargo.toml",
        ),
    }
}

fn domain_profile(kind: DomainKind) -> (&'static str, &'static str) {
    match kind {
        DomainKind::Blockchain => (
            "blockchain",
            "- **DOMINIO BLOCKCHAIN**: módulos en `rust-sidecar/src/modules/blockchain/` y `crates/byebut-chain-node`; contratos en `contracts/`; token L1, sharding, P2P, proof-of-impact, carbon credits, proof-of-reserves (Merkle). Respetá el modelo de consenso existente y los tests de integridad.",
        ),
        DomainKind::Prediction => (
            "prediction",
            "- **DOMINIO PREDICCIÓN**: `unified_prediction_engine.rs`, `timing_predictor.rs`, `fatigue_predictor.rs`, `prediction_learning.rs`, `meta_learning_engine.rs`, `ai_predictor/` (Ollama `byebut-mistral`). Las predicciones deben registrar feedback para el learning loop — no agregues predictors sin métricas.",
        ),
        DomainKind::Udlp => (
            "udlp",
            "- **DOMINIO UDLP** (Uruguay Digital Legislative Protocol): `rust-sidecar/src/modules/uruguay_digital_legislative_protocol.rs`, docs en `docs/uruguay_digital_legislative_protocol*.md`, disclosure de patente en `docs/UDLP_PATENT_DISCLOSURE_2026-11-06.md`. Es trade-secret patent-pending: no modifiques claims públicos sin flaggear el impacto.",
        ),
        DomainKind::Frontend => (
            "frontend",
            "- **DOMINIO FRONTEND**: `src/`, `lib/`, `components/`, `landing-next/`. Verificá con `package.json`/`tsconfig*.json`; componentes siguen el design system existente; no agregues libs de UI sin revisar `package.json`.",
        ),
        DomainKind::Database => (
            "database",
            "- **DOMINIO DATABASE**: `supabase/`, `migrations/`, `server/`. Toda migración nueva va en `migrations/` con naming consistente; respetá RLS policies existentes; verificá con `supabase` CLI o scripts del repo (`run-migrations.js`, `check-migrations.js`).",
        ),
        DomainKind::Fusion => (
            "fusion",
            "- **DOMINIO FUSION ENGINES**: `rust-sidecar/src/modules/fusion/` (DPG, RDF, EPS, CAG y las 10 fusiones). Cada engine es independiente — respetá el trait/contrato del engine antes de extender.",
        ),
        DomainKind::Nuclear => (
            "nuclear",
            "- **DOMINIO NUCLEAR IAEA**: `rust-sidecar/src/modules/iaea_*.rs`, `nuclear_*.rs`, `nuclear_enhanced_climate_tracker.rs`, `nuclear_material_science.rs`, `nuclear_security_integration.rs`, `nuclear_water_intelligence.rs`. Integración IAEA — mantené el aislamiento de datos y las credenciales fuera del código.",
        ),
        DomainKind::Bicc => (
            "bicc",
            "- **DOMINIO BICC** (ByeBut Intelligent Compression Cache — Patent Pending): `rust-sidecar/src/modules/bicc/`, `rust-intelligent-cache`. Toca compresión (zstd), tiers, thresholds y métricas de hit-rate. Cambios de formato de cache invalidan datos persistidos — documentá compatibilidad.",
        ),
    }
}

fn phase_profile(kind: PhaseKind) -> (&'static str, &'static str) {
    match kind {
        PhaseKind::Implement => (
            "implement",
            "- **FASE: IMPLEMENTACIÓN COMPLETA** — protocolo FASE 0-4 íntegro: reconocimiento, plan, implementación, verificación con comandos reales, reporte en `reports/`.",
        ),
        PhaseKind::Test => (
            "test",
            "- **FASE: SOLO TESTS** — escribí y/o corré tests para la tarea indicada. NO modifiques lógica de producción salvo que un test falle por un bug obvio y la tarea lo autorice. Reportá cobertura y fallos con evidencia (`cargo test -p <crate> -- --nocapture` o el runner correspondiente).",
        ),
        PhaseKind::Migrate => (
            "migrate",
            "- **FASE: MIGRACIONES DB** — trabajá solo en `migrations/`, `supabase/` y la capa de acceso a datos. Naming y formato de migraciones según los archivos existentes. Verificá sintaxis SQL y RLS; NO apliques migraciones destructivas sin confirmación explícita.",
        ),
        PhaseKind::Review => (
            "review",
            "- **FASE: REVIEW/AUDITORÍA** — modo read-only sobre el código: analizá, reportá hallazgos con paths y líneas, proponé fixes pero NO los apliques salvo que la tarea lo pida explícitamente. El entregable es el reporte en `reports/`.",
        ),
        PhaseKind::Document => (
            "document",
            "- **FASE: DOCUMENTACIÓN** — trabajá solo en `docs/`, `reports/` y `AGENTS.md`. Documentá contra el código real en disco (leelo antes de escribir). No inventes métricas ni estado de producción.",
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_full_stack() {
        let prompt = AgentPromptRequest::new("Implementar endpoint /health en rust-sidecar")
            .generate();
        assert!(prompt.contains("Implementar endpoint /health en rust-sidecar"));
        assert!(prompt.contains("FULL-STACK"));
        assert!(!prompt.contains("{{TASK_DESCRIPTION}}"));
        assert!(!prompt.contains("{{SCOPE_DIRECTIVES}}"));
        assert!(prompt.contains("===INICIO PROMPT==="));
        assert!(prompt.contains("===FIN PROMPT==="));
    }

    #[test]
    fn test_generate_with_crate_scope() {
        let prompt = AgentPromptRequest::new("Agregar módulo de rate limiting")
            .with_scope(AgentScope::crate_scope("rust-sidecar"))
            .generate();
        assert!(prompt.contains("crate:rust-sidecar"));
        assert!(prompt.contains("byebut-sidecar"));
        assert!(prompt.contains("--manifest-path rust-sidecar/Cargo.toml"));
        assert!(prompt.contains("src/modules/"));
    }

    #[test]
    fn test_generate_with_domain_scope() {
        let prompt = AgentPromptRequest::new("Auditar proof-of-reserves")
            .with_scope(AgentScope::domain(DomainKind::Blockchain))
            .generate();
        assert!(prompt.contains("domain:blockchain"));
        assert!(prompt.contains("byebut-chain-node"));
    }

    #[test]
    fn test_generate_with_phase_scope() {
        let prompt = AgentPromptRequest::new("Escribir tests del timing predictor")
            .with_scope(AgentScope::phase(PhaseKind::Test))
            .generate();
        assert!(prompt.contains("phase:test"));
        assert!(prompt.contains("NO modifiques lógica de producción"));
    }

    #[test]
    fn test_combined_scopes() {
        let prompt = AgentPromptRequest::new("Fix en migraciones del predictor")
            .with_scope(AgentScope::crate_scope("rust-prediction-sidecar"))
            .with_scope(AgentScope::phase(PhaseKind::Migrate))
            .generate();
        assert!(prompt.contains("crate:rust-prediction-sidecar"));
        assert!(prompt.contains("phase:migrate"));
        assert!(prompt.contains("migrations/"));
    }

    #[test]
    fn test_udlp_domain_mentions_patent() {
        let prompt = AgentPromptRequest::new("Extender protocolo legislativo")
            .with_scope(AgentScope::domain(DomainKind::Udlp))
            .generate();
        assert!(prompt.contains("uruguay_digital_legislative_protocol.rs"));
        assert!(prompt.contains("patent"));
    }

    #[test]
    fn test_available_scopes_non_empty() {
        let scopes = AgentPromptRequest::available_scopes();
        assert!(scopes.contains(&"scope:full-stack".to_string()));
        assert!(scopes.iter().any(|s| s == "crate:rust-sidecar"));
        assert!(scopes.iter().any(|s| s == "domain:udlp"));
        assert!(scopes.iter().any(|s| s == "phase:test"));
    }
}
