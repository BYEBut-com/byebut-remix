//! Goal Pipeline — entrypoint end-to-end del swarm.
//!
//! Cierra el loop que faltaba: `POST /api/v1/subagents/goal` recibe un goal
//! de alto nivel, el `PlanningAgent` lo descompone (consultando al
//! prediction-sidecar :8087 vía `consult_predictor`), los pasos del plan se
//! convierten en `Task`s ejecutables y `execute_pipeline` los corre en
//! secuencia con el pipeline completo del orchestrator (predictor,
//! PredictionBridge feedback, carbon tracking) por cada paso.
//!
//! `POST /api/v1/subagents/pipeline` ejecuta una lista explícita de pasos
//! sin pasar por planning — útil cuando el caller ya tiene el DAG.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Instant;

use super::workspace_registry::{root_from_maps, WorkspaceRegistry};
use super::{SubagentOrchestrator, SubagentResult, Task};
use rust_shared_modules::common::{FailurePropagator, PropagatedTaskState};

/// Resuelve el root de trabajo declarado en un mapa de parámetros
/// (`workspace`/`workspace_root`/…) contra el registry compartido.
/// Devuelve el root primario cuando no hay declaración — idéntico al
/// comportamiento histórico para goals del monorepo ByeBut.
fn params_root(params: Option<&serde_json::Map<String, serde_json::Value>>) -> std::path::PathBuf {
    let map: HashMap<String, serde_json::Value> = params
        .map(|m| m.iter().map(|(k, v)| (k.clone(), v.clone())).collect())
        .unwrap_or_default();
    root_from_maps([&map], WorkspaceRegistry::shared())
}

/// Keys que declaran el workspace del goal — se propagan a steps
/// sintéticos (repair/wiring) para que los agentes writers resuelvan
/// el mismo repo que el resto del pipeline.
const WORKSPACE_PARAM_KEYS: &[&str] = &[
    "workspace",
    "target_workspace",
    "workspace_root",
    "root",
    "repo_root",
    "repo",
];

fn workspace_params_subset(
    params: Option<&serde_json::Map<String, serde_json::Value>>,
) -> serde_json::Map<String, serde_json::Value> {
    params
        .map(|m| {
            m.iter()
                .filter(|(k, _)| WORKSPACE_PARAM_KEYS.contains(&k.as_str()))
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect()
        })
        .unwrap_or_default()
}

/// Un paso de pipeline tal como llega por HTTP. Es un `Task` más la
/// capacidad de fijar el agente explícito (`agent_name` tiene prioridad
/// sobre el routing por `task_type`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PipelineStepRequest {
    #[serde(default)]
    pub task_id: Option<String>,
    #[serde(default)]
    pub agent_name: Option<String>,
    #[serde(default)]
    pub task_type: Option<String>,
    /// Alias libre de `task_type` (mismo criterio que AgentExecutionRequest).
    #[serde(default)]
    pub task: Option<String>,
    #[serde(default)]
    pub parameters: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    pub context: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    pub required_capability: Option<String>,
    /// Deps por ÍNDICE dentro del array `steps` (solo hacia atrás: un
    /// step no puede depender de uno posterior). Si una dep falla, este
    /// step se skipea honesto vía `FailurePropagator` en vez de correr
    /// con inputs rotos. Opt-in — sin `depends_on` nada cambia.
    #[serde(default)]
    pub depends_on: Option<Vec<usize>>,
    /// Si es true, el step recibe en `task.context` los resultados de
    /// TODOS los steps anteriores ya completados: `previous_results`
    /// (array estructurado), `assembled_context` (bundle textual para
    /// agentes LLM — PanelRagAgent mode=llm lo consume como prompt base)
    /// y `previous_result` (último payload, paridad con el handoff de
    /// `execute_chain`). Es el mecanismo que permite que una misión
    /// termine en SÍNTESIS (p.ej. InsightsAgent mode=llm) en vez de
    /// devolver solo contexto crudo del ContextBrokerAgent.
    ///
    /// En `execute_steps_parallel` el step ve únicamente los resultados
    /// de grupos anteriores ya resueltos (los steps de su mismo grupo
    /// corren concurrentes — no pueden verse entre sí).
    #[serde(default)]
    pub context_from_results: bool,
}

impl PipelineStepRequest {
    /// Convierte el step HTTP en un `Task` ejecutable. `fallback_type` se usa
    /// cuando el step no declara `task_type` ni `task`.
    pub fn into_task(self, fallback_type: &str, index: usize, base_id: &str) -> Task {
        let task_type = self
            .task_type
            .or(self.task)
            .filter(|t| !t.trim().is_empty())
            .unwrap_or_else(|| fallback_type.to_string());
        Task {
            task_id: self
                .task_id
                .filter(|id| !id.trim().is_empty())
                .unwrap_or_else(|| format!("{base_id}-step-{index}")),
            task_type,
            parameters: self
                .parameters
                .map(|m| m.into_iter().collect::<HashMap<_, _>>())
                .unwrap_or_default(),
            context: self
                .context
                .map(|m| m.into_iter().collect::<HashMap<_, _>>()),
            required_capability: self.required_capability,
            agent_name: self
                .agent_name
                .map(|n| n.trim().to_string())
                .filter(|n| !n.is_empty()),
        }
    }
}

/// Request del endpoint `/goal`: un objetivo en lenguaje natural que el
/// swarm planifica y ejecuta de punta a punta.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoalRequest {
    pub goal: String,
    #[serde(default)]
    pub domain: Option<String>,
    /// Si es false, solo devuelve el plan generado sin ejecutarlo.
    #[serde(default = "default_true")]
    pub auto_execute: bool,
    #[serde(default)]
    pub task_id: Option<String>,
    /// Parámetros extra que se propagan a cada step del plan (p.ej.
    /// `target_path` del repo, `file_path`, credenciales de contexto).
    #[serde(default)]
    pub step_parameters: Option<serde_json::Map<String, serde_json::Value>>,
    /// Oportunidad del portfolio estratégico (.harness/strategy) que este
    /// goal sirve. Si se provee, debe existir — un id desconocido es
    /// `UNKNOWN_OPPORTUNITY`. El goal también se evalúa contra el
    /// StrategyGate y el assessment se adjunta a la respuesta.
    #[serde(default)]
    pub opportunity_id: Option<String>,
}

fn default_true() -> bool {
    true
}

/// Resultado de selección del agente escritor según el piso de silicon.
#[derive(Debug, Clone, PartialEq, Eq)]
struct WriterSelection {
    agent: &'static str,
    degraded: bool,
    reason: Option<String>,
}

fn grade_meets_floor(grade: &str, required: &str) -> bool {
    if grade == "?" {
        return true;
    }
    if grade == "X" {
        return false;
    }
    crate::silicon::grade_rank(grade) >= crate::silicon::grade_rank(required)
}

/// Selector puro de escritor por grado silicon.
/// - Por defecto prioriza `PatchAgent` (edición quirúrgica / grado B).
/// - Usa `WorkspaceWriterAgent` solo cuando es creación de archivo nuevo
///   o cuando `PatchAgent` está bajo el piso y `WorkspaceWriterAgent`
///   cumple el floor grade.
/// - Si ambos están bajo el piso, devuelve degradación explícita
///   (`degraded: true` + motivo) — nunca falla en silencio.
fn select_writer_agent_with_grades(
    is_new_file: bool,
    patch_grade: &str,
    workspace_grade: &str,
    required_grade: &str,
) -> WriterSelection {
    let patch_ok = grade_meets_floor(patch_grade, required_grade);
    let workspace_ok = grade_meets_floor(workspace_grade, required_grade);

    if is_new_file {
        if workspace_ok {
            return WriterSelection {
                agent: "WorkspaceWriterAgent",
                degraded: false,
                reason: None,
            };
        }
        if !patch_ok {
            return WriterSelection {
                agent: "WorkspaceWriterAgent",
                degraded: true,
                reason: Some(format!(
                    "ambos writers bajo piso {required_grade}: PatchAgent={patch_grade}, WorkspaceWriterAgent={workspace_grade} (creación de archivo nuevo)"
                )),
            };
        }
        // Creación de archivo nuevo: se permite WorkspaceWriterAgent
        // aunque esté bajo el piso porque PatchAgent no crea archivos.
        return WriterSelection {
            agent: "WorkspaceWriterAgent",
            degraded: false,
            reason: None,
        };
    }

    // Escritura por defecto (modificación/sobrescritura): priorizar PatchAgent.
    if patch_ok {
        return WriterSelection {
            agent: "PatchAgent",
            degraded: false,
            reason: None,
        };
    }
    if workspace_ok {
        return WriterSelection {
            agent: "WorkspaceWriterAgent",
            degraded: false,
            reason: None,
        };
    }

    // Ambos bajo el piso: degradación explícita.
    WriterSelection {
        agent: "PatchAgent",
        degraded: true,
        reason: Some(format!(
            "ambos writers bajo piso {required_grade}: PatchAgent={patch_grade}, WorkspaceWriterAgent={workspace_grade}"
        )),
    }
}

/// Resuelve el agente escritor usando el estado vivo de `silicon`.
/// Emite logs estructurados cuando hay degradación o desvío de piso.
fn select_writer_agent(is_new_file: bool, task_type: &str, context_label: &str) -> WriterSelection {
    let required = crate::silicon::required_grade(task_type);
    let patch_grade = crate::silicon::agent_grade_for("PatchAgent", task_type);
    let workspace_grade = crate::silicon::agent_grade_for("WorkspaceWriterAgent", task_type);
    let sel = select_writer_agent_with_grades(is_new_file, patch_grade, workspace_grade, required);
    if sel.degraded {
        tracing::warn!(
            target: "goal_pipeline::silicon_writer",
            context = %context_label,
            selected_agent = sel.agent,
            is_new_file = is_new_file,
            required_grade = required,
            patch_grade = patch_grade,
            workspace_grade = workspace_grade,
            degraded = true,
            reason = sel.reason.as_deref().unwrap_or("both_below_floor"),
            "degradación explícita de escritor: ambos candidatos bajo piso silicon"
        );
    } else if is_new_file && !grade_meets_floor(workspace_grade, required) {
        tracing::warn!(
            target: "goal_pipeline::silicon_writer",
            context = %context_label,
            selected_agent = sel.agent,
            is_new_file = is_new_file,
            required_grade = required,
            patch_grade = patch_grade,
            workspace_grade = workspace_grade,
            degraded = false,
            "WorkspaceWriterAgent bajo piso silicon pero seleccionado por creación de archivo nuevo"
        );
    } else {
        tracing::info!(
            target: "goal_pipeline::silicon_writer",
            context = %context_label,
            selected_agent = sel.agent,
            is_new_file = is_new_file,
            required_grade = required,
            patch_grade = patch_grade,
            workspace_grade = workspace_grade,
            "escritor seleccionado según política silicon"
        );
    }
    sel
}

/// Detecta si el texto del step pide crear un archivo nuevo (a diferencia
/// de editar/actualizar/parchear un archivo existente).
fn step_requests_new_file(step_text: &str, params: &serde_json::Map<String, serde_json::Value>) -> bool {
    if let Some(mode) = params.get("mode").and_then(|v| v.as_str()) {
        if mode.trim().eq_ignore_ascii_case("create") {
            return true;
        }
    }
    const NEW_FILE_MARKERS: &[&str] = &[
        "crear archivo",
        "crear nuevo",
        "nuevo archivo",
        "archivo nuevo",
        "create file",
        "create new",
        "new file",
        "from scratch",
        "desde cero",
        "scaffold",
    ];
    NEW_FILE_MARKERS.iter().any(|m| step_text.contains(m))
}

/// Convierte los `steps` de un `GeneratedPlan` (JSON serializado por
/// PlanningAgent) en `PipelineStepRequest`s ejecutables.
///
/// Cada PlannedStep aporta: `assigned_agent` → `agent_name`,
/// `title`/`description`/`acceptance_criteria`/`priority` → `parameters`,
/// y conserva `step_id` para trazabilidad. Los `step_parameters` del caller
/// actúan como base que el plan puede pisar con claves propias.
pub fn plan_to_pipeline_steps(
    plan: &serde_json::Value,
    base_id: &str,
    step_parameters: Option<&serde_json::Map<String, serde_json::Value>>,
) -> Vec<PipelineStepRequest> {
    let Some(steps) = plan.get("steps").and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    let base_params = step_parameters.cloned().unwrap_or_default();
    // Raíz del workspace: los agentes resuelven `target_path`/`repo`
    // relativos contra el CWD del proceso (rust-autonomous-sidecar/), no
    // contra la raíz del repo — un "rust-autonomous-sidecar" pelado
    // buscaba en rust-autonomous-sidecar/rust-autonomous-sidecar y
    // CodeAnalysisAgent reportaba 0 archivos (goal b43fc0da, 2026-11-19).
    // Si el caller declara `workspace`/`workspace_root` en step_parameters
    // el root se resuelve contra el WorkspaceRegistry (multi-repo:
    // AbisaliS y otros siblings) — sin declaración cae al primario.
    let repo_root = params_root(step_parameters);
    // Goal explícitamente read-only/diagnóstico: los steps escritor que
    // el planner asigne se reasignan a analistas y las pasadas de
    // cobertura no anexan writers/tests sintéticos.
    let goal_readonly = goal_declares_read_only(
        plan.get("goal").and_then(|v| v.as_str()).unwrap_or(""),
        step_parameters,
    );

    // Paths que cada step reclama como entregable propio (paths en su
    // título+descripción) — la pasada de cobertura
    // (ensure_deliverable_coverage) la usa para no anexar writers
    // sintéticos sobre docs que un agente escritor ya tiene asignados.
    let mut claimed_by_step: Vec<Vec<String>> = Vec::with_capacity(steps.len());
    // Mapa step_id → índice de array para resolver `dependencies`
    // (PlannedStep.dependencies son IDs, depends_on espera índices).
    // Solo los steps CON step_id son referenciables; un step sin id no
    // puede ser dependencia de nadie (sí puede depender de otros).
    let step_id_to_index: std::collections::HashMap<String, usize> = steps
        .iter()
        .enumerate()
        .filter_map(|(i, s)| {
            s.get("step_id")
                .and_then(|v| v.as_str())
                .map(|id| (id.to_string(), i))
        })
        .collect();
    let mut requests: Vec<PipelineStepRequest> = steps
        .iter()
        .enumerate()
        .map(|(i, step)| {
            let mut parameters = base_params.clone();
            if let Some(title) = step.get("title").and_then(|v| v.as_str()) {
                parameters.insert("step_title".to_string(), serde_json::json!(title));
            }
            if let Some(description) = step.get("description").and_then(|v| v.as_str()) {
                parameters.insert("step_description".to_string(), serde_json::json!(description));
            }
            if let Some(criteria) = step.get("acceptance_criteria") {
                parameters.insert("acceptance_criteria".to_string(), criteria.clone());
            }
            if let Some(priority) = step.get("priority").and_then(|v| v.as_str()) {
                parameters.insert("priority".to_string(), serde_json::json!(priority));
            }
            let step_id = step
                .get("step_id")
                .and_then(|v| v.as_str())
                .map(|id| format!("{base_id}-{id}"));
            let mut agent_name = step
                .get("assigned_agent")
                .and_then(|v| v.as_str())
                .map(str::to_string);
            let title_text = step.get("title").and_then(|v| v.as_str()).unwrap_or("");
            let desc_text = step
                .get("description")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            // Solo título+descripción del step: el goal completo
            // contamina (un goal que menciona "tabla" marcaría
            // TODOS sus steps de análisis como productores).
            let step_text = format!("{} {}", title_text, desc_text).to_lowercase();
            let goal_text = plan
                .get("goal")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            // Reasignación productor: un step que pide CREAR/ESCRIBIR un
            // entregable no puede ejecutarse en un agente read-only — el
            // planner a veces asigna CodeAnalysisAgent a "analizar y
            // documentar" y el step "completa" sin producir nada (goal
            // 253b95b5: 2 de 3 steps sin entregable propio, 2026-12-09).
            // Se reasigna a WorkspaceWriterAgent (WriteEngine): el
            // content-provider chain le inyecta `content`/`edits` vía
            // oráculo :8092 antes de ejecutar. CodeGenerationAgent está
            // en el banco de suplentes (silicon grade C). Solo si hay un
            // path de archivo concreto inferible — sin destino real no
            // hay entregable que producir.
            // EXCEPCIÓN: step compuesto exploratorio+productor cuya
            // entregable es un DOCUMENTO ("inspeccionar el repo y
            // documentar X en doc.md") — reasignarlo a codegen PIERDE la
            // mitad investigativa y el doc sale sin evidencia (goal
            // 9069e160: el único step de inspección fue reasignado y los
            // 3 docs se escribieron sin leer el repo). Esos steps quedan
            // con su analista y la pasada de cobertura
            // (ensure_deliverable_coverage) anexa el writer que falta.
            // Si el entregable es código (.rs/.ts) sí se reasigna: ahí
            // la cobertura documental no aplica.
            let step_files = infer_allowed_files(
                goal_text,
                &format!("{} {}", title_text, desc_text),
            );
            let doc_deliverable = step_files
                .as_ref()
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|it| it.get("path").and_then(|p| p.as_str()))
                        .any(|p| {
                            const DOC_EXTS: &[&str] =
                                &["md", "markdown", "txt", "rst", "adoc"];
                            DOC_EXTS.contains(&p.rsplit('.').next().unwrap_or(""))
                        })
                })
                .unwrap_or(false);
            let mut writer_selected_by_silicon = false;
            if let Some(name) = agent_name.as_deref() {
                if agent_is_read_only(name)
                    && step_requests_production(&step_text)
                    && !(step_is_exploratory(&step_text) && doc_deliverable)
                    && step_files.is_some()
                {
                    let is_new_file = step_requests_new_file(&step_text, &parameters);
                    let sel = select_writer_agent(
                        is_new_file,
                        "plan_step",
                        &format!("goal step {i} (reassign from {name})"),
                    );
                    if sel.degraded {
                        parameters.insert("silicon_degraded".to_string(), serde_json::json!(true));
                        if let Some(ref reason) = sel.reason {
                            parameters.insert(
                                "silicon_degradation_reason".to_string(),
                                serde_json::json!(reason),
                            );
                        }
                    }
                    tracing::info!(
                        "goal step {i}: '{name}' es read-only pero el step pide producir un entregable — reasignado a {}",
                        sel.agent
                    );
                    agent_name = Some(sel.agent.to_string());
                    writer_selected_by_silicon = true;
                }
            }
            // Prioridad de writer por silicon: si el planner asignó
            // WorkspaceWriterAgent para una edición (no creación de archivo
            // nuevo) y WorkspaceWriterAgent está bajo el piso mientras
            // PatchAgent cumple (o ambos degradados), se redirige según
            // `select_writer_agent`.
            if let Some(name) = agent_name.as_deref() {
                if name == "WorkspaceWriterAgent" && !goal_readonly && !writer_selected_by_silicon {
                    let is_new_file = step_requests_new_file(&step_text, &parameters);
                    if !is_new_file {
                        let required = crate::silicon::required_grade("plan_step");
                        let workspace_grade =
                            crate::silicon::agent_grade_for("WorkspaceWriterAgent", "plan_step");
                        if !grade_meets_floor(workspace_grade, required) {
                            let sel = select_writer_agent(
                                false,
                                "plan_step",
                                &format!("goal step {i} (WorkspaceWriterAgent below floor)"),
                            );
                            if sel.degraded {
                                parameters.insert(
                                    "silicon_degraded".to_string(),
                                    serde_json::json!(true),
                                );
                                if let Some(ref reason) = sel.reason {
                                    parameters.insert(
                                        "silicon_degradation_reason".to_string(),
                                        serde_json::json!(reason),
                                    );
                                }
                            }
                            if sel.agent != name {
                                tracing::info!(
                                    "goal step {i}: WorkspaceWriterAgent ({workspace_grade}<{required}) — redirigido a {}",
                                    sel.agent
                                );
                                agent_name = Some(sel.agent.to_string());
                                writer_selected_by_silicon = true;
                            }
                        }
                    }
                }
            }
            // Reasignación inversa: step puramente explorador/analítico
            // asignado a un agente ESCRITOR (workspace_write) quema
            // budget generando archivos que nadie pidió (goal acc324f8:
            // "Explorar el repositorio" fue a CodeGenerationAgent y
            // reescribió los 3 docs). Va a RepoInspectorAgent si hay
            // patrón de búsqueda inferible; si no, a CodeAnalysisAgent
            // (sin params requeridos, siempre ejecuta).
            if let Some(name) = agent_name.as_deref() {
                // En modo read-only TODO agente con capacidad de escritura
                // se reasigna — incluye writers sin contrato registrado
                // (DocumentWriterAgent no está en agent_contracts y
                // agent_is_writer da false, goal c98b4322).
                let writerish = agent_is_writer(name)
                    || matches!(
                        name,
                        "WorkspaceWriterAgent" | "DocumentWriterAgent" | "PatchAgent"
                    );
                if writerish
                    && (goal_readonly
                        || (!step_requests_production(&step_text)
                            && step_is_exploratory(&step_text)))
                {
                    // Patrón de exploración: keywords del STEP (no del
                    // goal — los paths .md del goal hacían que el grep
                    // buscara el entregable mismo y devolviera
                    // auto-referencias en async_tasks.json, goal
                    // 8367132f). regex_mode con alternancia de keywords.
                    let keywords = infer_exploration_keywords(&step_text);
                    let target = if keywords.is_some() {
                        "RepoInspectorAgent"
                    } else {
                        "CodeAnalysisAgent"
                    };
                    tracing::info!(
                        "goal step {i}: '{name}' es escritor pero el step es exploratorio — reasignado a {target}"
                    );
                    agent_name = Some(target.to_string());
                    if target == "RepoInspectorAgent" {
                        if let Some(kw) = keywords {
                            parameters
                                .entry("pattern".to_string())
                                .or_insert_with(|| serde_json::json!(kw));
                            parameters
                                .entry("regex_mode".to_string())
                                .or_insert_with(|| serde_json::json!(true));
                        }
                    }
                }
            }
            // Reasignación inversa 2: writer agent asignado a un step que
            // produce archivos de CÓDIGO (.rs/.ts/...) — el writer solo
            // genera documentos y su content-provider escribe sobre el
            // path inferido del goal (spec/docs), corrompiendo specs
            // (visto: WorkspaceWriterAgent pisó PROCEDURAL_NEURAL_LITE_SPEC
            // 3 veces, 2026-12-19). Código → CodeGenerationAgent.
            // Además del check por extensión de path, el TEXTO del step
            // decide: goals greenfield ("create crate X", "endpoint Y")
            // no nombran archivos .rs — sin esta señal el step caía al
            // writer y file_path inferido apuntaba al .md del spec
            // (goal c9396331, 2026-12-19: step "Create rust-pnl-sidecar
            // crate" → WorkspaceWriterAgent → intento de overwrite del
            // spec read-only). Doc signals protegen los steps que sí
            // producen documentos ("update STATE.md", "write guide").
            if let Some(name) = agent_name.as_deref() {
                if matches!(name, "WorkspaceWriterAgent" | "DocumentWriterAgent") {
                    let files_have_code = step_files
                        .as_ref()
                        .and_then(|v| v.as_array())
                        .is_some_and(|files| {
                            const CODE_EXTS: &[&str] = &[
                                "rs", "ts", "tsx", "js", "jsx", "py", "go", "java",
                                "cs", "cpp", "c", "h", "hpp", "toml", "sql", "sh",
                            ];
                            files.iter().any(|it| {
                                it.get("path")
                                    .and_then(|p| p.as_str())
                                    .is_some_and(|p| {
                                        CODE_EXTS.contains(&p.rsplit('.').next().unwrap_or(""))
                                    })
                            })
                        });
                    let text_says_code = step_text_signals_code(&step_text)
                        && !step_text_signals_doc(&step_text);
                    if files_have_code || text_says_code {
                        tracing::info!(
                            "goal step {i}: '{name}' es writer pero el step produce código — reasignado a CodeGenerationAgent"
                        );
                        agent_name = Some("CodeGenerationAgent".to_string());
                    }
                }
            }
            // PatchAgent sin `edits[]` explícitos no puede ejecutar (un
            // search/replace inventado corrompe archivos) y el pipeline
            // no tiene forma de generarlos acá. En vez de marcar el step
            // no-ejecutable, se reasigna a CodeGenerationAgent — que SÍ
            // genera el contenido completo vía LLM con allowed_files
            // inferidos (bloque de materialización más abajo). Así el
            // swarm conserva la capacidad greenfield: archivos nuevos e
            // implementación de features nunca quedan en dead-end.
            if agent_name.as_deref() == Some("PatchAgent") {
                let has_edits = parameters
                    .get("edits")
                    .and_then(|v| v.as_array())
                    .map(|a| !a.is_empty())
                    .unwrap_or(false);
                if !has_edits && !writer_selected_by_silicon {
                    tracing::info!(
                        "goal step {i}: PatchAgent sin edits[] — reasignado a CodeGenerationAgent (greenfield)"
                    );
                    agent_name = Some("CodeGenerationAgent".to_string());
                }
            }
            // Propagar required_capability: CodeGenerationAgent la exige en
            // execute() y sin ella el step del plan siempre falla.
            let required_capability = match agent_name.as_deref() {
                Some("CodeGenerationAgent") => Some("local_code_generation".to_string()),
                _ => None,
            };
            // CodeGenerationAgent parsea CodeGenerationRequest
            // {instruction, allowed_files}: la descripción del paso es la
            // instrucción (entry() no pisa una instruction del caller);
            // allowed_files debe venir de step_parameters.
            // CodeGenerationAgent exige CodeGenerationRequest exacto
            // {instruction, allowed_files} (deny_unknown_fields): los pasos
            // de plan arrastran metadatos (step_title, acceptance_criteria…)
            // que romperían el parse — reconstruir params solo con el
            // contrato del agente.
            // UnitTestAgent: inyectar scope del test (crate dir + target +
            // timeout) inferido del goal — sin esto `cargo test` compila la
            // suite entera y excede el timeout default de 300s.
            if agent_name.as_deref() == Some("UnitTestAgent") {
                let goal_text = plan
                    .get("goal")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let desc_text = step
                    .get("description")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let combined = format!("{} {}", goal_text, desc_text);
                // Scope JS/TS primero: el repo root tiene Cargo.toml Y
                // package.json — sin target_path explícito,
                // detect_test_command elige cargo y `cargo test` del
                // workspace falla siempre para trabajo TypeScript
                // (bug goal norms/17025: verify de server/ → exit 101,
                // 2026-12-24). ecosystem="npm" respeta el script `test`
                // de cada package (vitest run en server/ y landing-next/).
                if let Some((js_dir, js_eco)) = infer_js_test_scope(&combined) {
                    parameters
                        .entry("target_path".to_string())
                        .or_insert_with(|| serde_json::json!(js_dir));
                    parameters
                        .entry("ecosystem".to_string())
                        .or_insert_with(|| serde_json::json!(js_eco));
                }
                if !parameters.contains_key("target_path") {
                    if let Some(tp) = infer_crate_dir(&combined) {
                        parameters.insert("target_path".to_string(), serde_json::json!(tp));
                    }
                }
                if !parameters.contains_key("test_target") {
                    if let Some(tt) = infer_test_target(&combined) {
                        parameters.insert("test_target".to_string(), serde_json::json!(tt));
                    }
                }
                parameters
                    .entry("timeout_secs".to_string())
                    .or_insert(serde_json::json!(600));
            }
            // RepoInspectorAgent exige parameters.pattern — sin él falla
            // en 0ms (visto en goal d2d11ca8, 2026-11-19). PRIORIDAD:
            // regex de keywords del STEP (infer_exploration_keywords) —
            // buscar el path del entregable (.md) devuelve
            // auto-referencias en async_tasks.json, no evidencia (goal
            // 8367132f). Fallback: infer_inspector_pattern (strings
            // entre comillas / tokens con pinta de archivo).
            if agent_name.as_deref() == Some("RepoInspectorAgent")
                && !parameters.contains_key("pattern")
            {
                let goal_text = plan
                    .get("goal")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let desc_text = step
                    .get("description")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let step_own = format!(
                    "{} {}",
                    step.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                    desc_text
                );
                if let Some(kw) = infer_exploration_keywords(&step_own) {
                    parameters.insert("pattern".to_string(), serde_json::json!(kw));
                    parameters
                        .entry("regex_mode".to_string())
                        .or_insert_with(|| serde_json::json!(true));
                } else if let Some(pat) = infer_inspector_pattern(goal_text, desc_text) {
                    parameters.insert("pattern".to_string(), serde_json::json!(pat));
                }
            }
            if agent_name.as_deref() == Some("CodeGenerationAgent") {
                let instruction = parameters
                    .get("instruction")
                    .cloned()
                    .or_else(|| {
                        step.get("description")
                            .and_then(|v| v.as_str())
                            .map(|d| serde_json::json!(d))
                    })
                    .unwrap_or_else(|| serde_json::json!("Implement the solution"));
                // allowed_files: del caller o inferido. PRIORIDAD: los
                // paths del STEP (title+description) — los paths del
                // goal son de TODOS los entregables de la misión y sin
                // prioridad por step cada agente reescribe los N docs
                // (goal acc324f8: 4 steps escribieron los mismos 3
                // archivos, 2026-12-09). Goal completo solo como
                // fallback cuando el step no nombra ningún archivo.
                // Además se agregan los paths a la instrucción — si el
                // modelo inventa otro nombre de archivo, la allowlist lo
                // rechaza y el step falla (visto en goal-fast-e2e-2).
                let goal_text = plan
                    .get("goal")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let step_own = format!(
                    "{} {}",
                    step.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                    step.get("description").and_then(|v| v.as_str()).unwrap_or("")
                );
                let allowed_value = parameters
                    .get("allowed_files")
                    .cloned()
                    .or_else(|| {
                        infer_allowed_files("", &step_own)
                            .or_else(|| infer_allowed_files(goal_text, &step_own))
                    })
                    .map(|v| coerce_codegen_allowlist(v, &format!("{goal_text} {step_own}")));
                let mut instruction_text = instruction
                    .as_str()
                    .unwrap_or("Implement the solution")
                    .to_string();
                if let Some(allowed) = &allowed_value {
                    if let Some(paths) = allowed.as_array() {
                        let list: Vec<&str> = paths
                            .iter()
                            .filter_map(|p| p.get("path").and_then(|v| v.as_str()))
                            .filter(|p| !p.ends_with('/'))
                            .collect();
                        if !list.is_empty() {
                            instruction_text.push_str(&format!(
                                "\n\nAllowed output paths (use EXACTLY these filenames, no others): {}",
                                list.join(", ")
                            ));
                        }
                        let dirs: Vec<&str> = paths
                            .iter()
                            .filter_map(|p| p.get("path").and_then(|v| v.as_str()))
                            .filter(|p| p.ends_with('/'))
                            .collect();
                        if !dirs.is_empty() {
                            instruction_text.push_str(&format!(
                                "\n\nAllowed output directories (create files under these, choose sensible filenames): {}",
                                dirs.join(", ")
                            ));
                        }
                    }
                }
                let mut codegen_params = serde_json::Map::new();
                codegen_params
                    .insert("instruction".to_string(), serde_json::json!(instruction_text));
                if let Some(allowed) = allowed_value {
                    codegen_params.insert("allowed_files".to_string(), allowed);
                }
                // Preservar la declaración de workspace del caller: este
                // branch reemplaza TODO el map y sin re-inyección un goal
                // multi-repo perdería `workspace` y codegen escribiría en
                // el repo primario.
                for (k, v) in workspace_params_subset(Some(&parameters)) {
                    codegen_params.entry(k).or_insert(v);
                }
                parameters = codegen_params;
            }
            // PatchAgent: lee `parameters.file_path` (RELATIVO al
            // project_root — la absolutización de abajo no toca
            // file_path) + `parameters.edits[{search, replace}]` directo
            // del map (sin deny_unknown_fields, pero ambos requeridos).
            // `edits` NUNCA se inventan — un search/replace erróneo
            // corrompe archivos; si el step no los trae se marca
            // `non_executable_reason` y run_step_tracked lo skipea
            // honesto ("skipped: ...") en vez de fallar con
            // "parameters.file_path requerido" (error dominante del DLQ).
            if agent_name.as_deref() == Some("PatchAgent") {
                if !parameters.contains_key("file_path") {
                    let goal_text = plan
                        .get("goal")
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let desc_text = step
                        .get("description")
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    // Prioridad STEP sobre GOAL: el goal lista los
                    // entregables de TODA la misión y su primer path no
                    // siempre es el del step (goal 7fa42fa9 — un step de
                    // test hubiera patcheado abisalisModels.ts).
                    let step_own = format!(
                        "{} {}",
                        step.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                        desc_text
                    );
                    if let Some(fp) = infer_preferred_file_path("", &step_own)
                        .or_else(|| infer_preferred_file_path(goal_text, &step_own))
                    {
                        parameters.insert("file_path".to_string(), serde_json::json!(fp));
                    }
                }
                let has_edits = parameters
                    .get("edits")
                    .and_then(|v| v.as_array())
                    .map(|a| !a.is_empty())
                    .unwrap_or(false);
                let has_file = parameters
                    .get("file_path")
                    .and_then(|v| v.as_str())
                    .map(|s| !s.trim().is_empty())
                    .unwrap_or(false);
                if !has_edits || !has_file {
                    let why = match (has_edits, has_file) {
                        (false, false) => {
                            "faltan parameters.edits[] y parameters.file_path"
                        }
                        (false, true) => "falta parameters.edits[] ({search, replace})",
                        (true, false) => "falta parameters.file_path (relativo al workspace)",
                        (true, true) => unreachable!(),
                    };
                    parameters.insert(
                        "non_executable_reason".to_string(),
                        serde_json::json!(format!(
                            "PatchAgent step no ejecutable: {why} — re-planificar con edits explícitos o usar WorkspaceWriterAgent para reescritura completa"
                        )),
                    );
                }
            }
            // DocumentWriterAgent / WorkspaceWriterAgent (mismo agente,
            // name() distingue por write_scope): execute() deserializa
            // parameters como DocumentWriteTask
            // {task_id, file_path, content, mode, description}. Sin
            // deny_unknown_fields los metadatos del plan no molestan,
            // pero los 5 campos son obligatorios — antes fallaba siempre
            // con "missing field task_id". Se inyectan los que el step
            // puede proveer; `content` NUNCA se inventa (sin él el serde
            // falla honesto).
            if matches!(
                agent_name.as_deref(),
                Some("DocumentWriterAgent") | Some("WorkspaceWriterAgent")
            ) {
                let doc_task_id = step_id
                    .clone()
                    .unwrap_or_else(|| format!("{base_id}-step-{i}"));
                parameters
                    .entry("task_id".to_string())
                    .or_insert_with(|| serde_json::json!(doc_task_id));
                if !parameters.contains_key("file_path") {
                    // Prioridad: paths explícitos del caller → documento
                    // inferido (.md/.txt) → cualquier archivo inferido.
                    // El fallback a código (.ts/.rs) lo habilita el
                    // WriteEngine: content lo genera el oráculo :8092 y
                    // el post_write_gate + backups + allowlist de
                    // workspace acotan el riesgo de escritura errónea.
                    let explicit = ["target_file", "output_path", "doc_path"]
                        .iter()
                        .find_map(|k| parameters.get(*k).and_then(|v| v.as_str()).map(str::to_string));
                    let fp = explicit.or_else(|| {
                        let goal_text = plan
                            .get("goal")
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        let desc_text = step
                            .get("description")
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        let step_own = format!(
                            "{} {}",
                            step.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                            desc_text
                        );
                        infer_doc_path(goal_text, desc_text)
                            .or_else(|| infer_preferred_file_path("", &step_own))
                            .or_else(|| infer_preferred_file_path(goal_text, &step_own))
                    });
                    if let Some(fp) = fp {
                        parameters.insert("file_path".to_string(), serde_json::json!(fp));
                    }
                }
                // Aliases razonables de content → campo canónico.
                if !parameters.contains_key("content") {
                    let alias_val = ["content_markdown", "body", "text", "document"]
                        .iter()
                        .find_map(|k| parameters.get(*k).cloned());
                    if let Some(v) = alias_val {
                        parameters.insert("content".to_string(), v);
                    }
                }
                // mode: el enum WriteMode espera "Create"|"Overwrite"|
                // "Append" exactos — normalizar case; ausente → Overwrite
                // (idempotente en re-runs del pipeline). Valor inválido
                // se deja pasar: el serde falla honesto.
                let mode_canon = match parameters.get("mode") {
                    None => Some("Overwrite".to_string()),
                    Some(serde_json::Value::String(m)) => {
                        match m.trim().to_ascii_lowercase().as_str() {
                            "create" => Some("Create".to_string()),
                            "overwrite" => Some("Overwrite".to_string()),
                            "append" => Some("Append".to_string()),
                            _ => None,
                        }
                    }
                    Some(_) => None,
                };
                if let Some(c) = mode_canon {
                    parameters.insert("mode".to_string(), serde_json::json!(c));
                }
                if !parameters.contains_key("description") {
                    let d = parameters
                        .get("step_title")
                        .and_then(|v| v.as_str())
                        .or_else(|| {
                            parameters.get("step_description").and_then(|v| v.as_str())
                        })
                        .unwrap_or("plan step document write")
                        .to_string();
                    parameters.insert("description".to_string(), serde_json::json!(d));
                }
            }
            // WarningCleanerAgent: deserializa WarningCleanRequest
            // {file_path, workspace_path, run_rustfmt, run_clippy_fix}.
            // `workspace_path` del request es metadata (el agente usa su
            // propio workspace para cwd — el campo del request ni se
            // lee) pero serde lo exige: defaults post-P2 lo relajan y
            // acá se inyecta el repo_root para llamadas directas.
            // run_rustfmt/run_clippy_fix defaultean true (contrato).
            if agent_name.as_deref() == Some("WarningCleanerAgent") {
                parameters
                    .entry("run_rustfmt".to_string())
                    .or_insert(serde_json::json!(true));
                parameters
                    .entry("run_clippy_fix".to_string())
                    .or_insert(serde_json::json!(true));
                if !parameters.contains_key("workspace_path") {
                    let s = repo_root.to_string_lossy().to_string();
                    let s = s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string();
                    parameters.insert("workspace_path".to_string(), serde_json::json!(s));
                }
                if !parameters.contains_key("file_path") {
                    // rustfmt necesita un file: target_path solo sirve
                    // si parece archivo .rs; si no, "." — rustfmt falla
                    // suave (warn) y el resultado reporta
                    // rustfmt_ran=false honestamente.
                    let fp = parameters
                        .get("target_path")
                        .and_then(|v| v.as_str())
                        .filter(|p| p.ends_with(".rs"))
                        .map(str::to_string)
                        .unwrap_or_else(|| ".".to_string());
                    parameters.insert("file_path".to_string(), serde_json::json!(fp));
                }
            }
            // Absolutizar paths contra el workspace root: `repo` y
            // `target_path` relativos se anclan acá para que todos los
            // agentes resuelvan el mismo árbol sin depender del CWD del
            // proceso (ver repo_root arriba). Corre DESPUÉS de los
            // bloques por-agente para cubrir también valores inferidos
            // (p.ej. infer_crate_dir en UnitTestAgent).
            for key in ["repo", "target_path"] {
                if let Some(rel) = parameters
                    .get(key)
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string())
                {
                    let p = std::path::Path::new(&rel);
                    if !p.is_absolute() {
                        let abs = repo_root.join(p);
                        // canonicalize() en Windows devuelve rutas verbatim
                        // (\\?\C:\...) que rompen comparaciones de strings
                        // en los agentes — recortar el prefijo.
                        let s = abs.to_string_lossy().to_string();
                        let s = s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string();
                        parameters.insert(key.to_string(), serde_json::json!(s));
                    }
                }
            }
            // Paths que el step reclama en su propio texto — señal de
            // cobertura (NO parameters.allowed_files: cuando el step no
            // nombra archivo el fallback infiere TODOS los del goal y
            // "reclamaría" docs que en realidad escribe otro step).
            let mut claimed: Vec<String> = Vec::new();
            if let Some(v) = infer_allowed_files("", &step_text) {
                if let Some(arr) = v.as_array() {
                    claimed.extend(arr.iter().filter_map(|it| {
                        it.get("path").and_then(|p| p.as_str()).map(str::to_string)
                    }));
                }
            }
            claimed_by_step.push(claimed);
            // Resolver dependencies (step_ids) → depends_on (índices).
            // step_dep_indices solo acepta índices ANTERIORES: una dep
            // futura/propia/duplicada/ID-desconocido se descarta con warn
            // en vez de corromper el DAG (antes se perdían TODAS en
            // silencio — auditoría 2026-12-20: 0 depends_on en 695 steps).
            let raw_dep_count = step
                .get("dependencies")
                .and_then(|v| v.as_array())
                .map(|a| a.len())
                .unwrap_or(0);
            let depends_on = step
                .get("dependencies")
                .and_then(|v| v.as_array())
                .map(|deps| {
                    let mut idx: Vec<usize> = deps
                        .iter()
                        .filter_map(|d| d.as_str())
                        .filter_map(|id| step_id_to_index.get(id).copied())
                        .filter(|&d| d < i)
                        .collect();
                    idx.sort_unstable();
                    idx.dedup();
                    idx
                })
                .filter(|v| !v.is_empty());
            if let Some(d) = &depends_on {
                if d.len() != raw_dep_count {
                    tracing::warn!(
                        "goal step {i}: dependencies parcialmente resueltas ({}/{} — ids desconocidos, duplicados o no anteriores)",
                        d.len(),
                        raw_dep_count
                    );
                }
            } else if raw_dep_count > 0 {
                tracing::warn!(
                    "goal step {i}: {} dependencies descartadas (ids desconocidos o no anteriores)",
                    raw_dep_count
                );
            }
            PipelineStepRequest {
                task_id: step_id.or_else(|| Some(format!("{base_id}-step-{i}"))),
                agent_name,
                task_type: Some("plan_step".to_string()),
                task: None,
                parameters: Some(parameters),
                context: None,
                required_capability,
                depends_on,
                // Todo step del plan ve los resultados de los anteriores:
                // sin esto cada agente corre aislado y el que escribe el
                // entregable N no tiene el conocimiento del que inspeccionó
                // el repo en el paso N-1 (goal 253b95b5, 2026-12-09).
                context_from_results: true,
            }
        })
        .collect();
    serialize_overlapping_writers(&mut requests, &claimed_by_step);
    if !goal_readonly {
        ensure_deliverable_coverage(
            &mut requests,
            plan,
            base_id,
            &claimed_by_step,
            &repo_root,
            step_parameters,
        );
    }
    if !goal_readonly {
        ensure_verification_coverage(&mut requests, plan, base_id, step_parameters);
    }
    requests
}

/// Serializa writers que tocan paths solapados (case-insensitive para
/// cubrir Windows). Si el planner omitió `dependencies` entre dos steps
/// escritores que escriben el mismo archivo o prefijo de directorio,
/// inyecta `depends_on` hacia el writer anterior para evitar conflictos
/// de commitment en Nervio y truncados por writes concurrentes.
fn serialize_overlapping_writers(
    requests: &mut [PipelineStepRequest],
    claimed_by_step: &[Vec<String>],
) {
    let normalize = |p: &str| p.replace('\\', "/").trim_start_matches("./").to_ascii_lowercase();
    let step_write_paths = |i: usize, req: &PipelineStepRequest| -> Vec<String> {
        let is_ro = req
            .agent_name
            .as_deref()
            .map(agent_is_read_only)
            .unwrap_or(false);
        if is_ro {
            return Vec::new();
        }
        let mut paths: Vec<String> = Vec::new();
        if let Some(claimed) = claimed_by_step.get(i) {
            for p in claimed {
                let np = normalize(p);
                if !np.is_empty() {
                    paths.push(np);
                }
            }
        }
        if let Some(params) = &req.parameters {
            for key in ["file_path", "target_path"] {
                if let Some(s) = params.get(key).and_then(|v| v.as_str()) {
                    let np = normalize(s);
                    if !np.is_empty() {
                        paths.push(np);
                    }
                }
            }
            if let Some(arr) = params.get("write_paths").and_then(|v| v.as_array()) {
                for item in arr {
                    if let Some(s) = item.as_str() {
                        let np = normalize(s);
                        if !np.is_empty() {
                            paths.push(np);
                        }
                    }
                }
            }
            if let Some(arr) = params.get("allowed_files").and_then(|v| v.as_array()) {
                for item in arr {
                    if let Some(s) = item.get("path").and_then(|v| v.as_str()) {
                        let np = normalize(s);
                        if !np.is_empty() {
                            paths.push(np);
                        }
                    }
                }
            }
        }
        paths.sort();
        paths.dedup();
        paths
    };

    let all_paths: Vec<Vec<String>> = requests
        .iter()
        .enumerate()
        .map(|(i, req)| step_write_paths(i, req))
        .collect();

    for i in 1..requests.len() {
        if all_paths[i].is_empty() {
            continue;
        }
        let mut added_deps: Vec<usize> = Vec::new();
        for j in (0..i).rev() {
            if all_paths[j].is_empty() {
                continue;
            }
            let overlaps = all_paths[i].iter().any(|pi| {
                all_paths[j].iter().any(|pj| {
                    pi == pj
                        || (pj.ends_with('/') && pi.starts_with(pj.as_str()))
                        || (pi.ends_with('/') && pj.starts_with(pi.as_str()))
                })
            });
            if overlaps {
                added_deps.push(j);
                break;
            }
        }
        if !added_deps.is_empty() {
            let deps = requests[i].depends_on.get_or_insert_with(Vec::new);
            for j in added_deps {
                if !deps.contains(&j) {
                    tracing::info!(
                        "goal serialize: step {i} comparte path de escritura con step {j} — agregando depends_on[{j}]"
                    );
                    deps.push(j);
                }
            }
            deps.sort_unstable();
            deps.dedup();
        }
    }
}

/// Pasada de cobertura de entregables: todo path de DOCUMENTO que el
/// goal pide crear debe quedar reclamado por un step con agente
/// escritor (agent_contracts.write_scope == workspace_write). Si el
/// planner los asignó a read-only o los absorbió un solo step, se
/// anexan steps sintéticos de CodeGenerationAgent AL FINAL — corren
/// después de todo el análisis y escriben con la evidencia acumulada
/// vía context_from_results + propagate_results_to_instruction.
///
/// Guardas conservadoras:
/// - Solo paths con extensión documental (.md/.txt…): un .rs/.ts en el
///   goal suele ser INPUT a verificar, no entregable — un writer
///   sintético sobre código fuente sería destructivo.
/// - Solo corre si el goal pide producción con verbo explícito
///   (crear/escribir/documentar/entregable…): "arreglá docs/x.md" sin
///   verbo de creación no dispara writers que pisen archivos.
/// - Nunca anexa un writer sobre un path que un step escritor ya
///   reclama (por texto propio o file_path).
fn ensure_deliverable_coverage(
    requests: &mut Vec<PipelineStepRequest>,
    plan: &serde_json::Value,
    base_id: &str,
    claimed_by_step: &[Vec<String>],
    _repo_root: &std::path::Path,
    step_parameters: Option<&serde_json::Map<String, serde_json::Value>>,
) {
    const DOC_EXTS: &[&str] = &["md", "markdown", "txt", "rst", "adoc"];
    // Verbos de producción — excluye ".md"/"docs/" a secas: mencionar un
    // archivo markdown no significa pedir crearlo.
    const PRODUCE_VERBS: &[&str] = &[
        "crear", "generar", "escribir", "redactar", "documentar",
        "producir", "entregable", "informe",
    ];
    let is_doc = |p: &str| DOC_EXTS.contains(&p.rsplit('.').next().unwrap_or(""));
    let Some(goal) = plan.get("goal").and_then(|v| v.as_str()) else {
        return;
    };
    let goal_lower = goal.to_lowercase();
    if !PRODUCE_VERBS.iter().any(|k| goal_lower.contains(k)) {
        return;
    }
    let Some(allowed) = infer_allowed_files(goal, "") else {
        return;
    };
    let goal_docs: Vec<String> = allowed
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|it| it.get("path").and_then(|p| p.as_str()).map(str::to_string))
                .filter(|p| is_doc(p))
                .collect()
        })
        .unwrap_or_default();
    if goal_docs.is_empty() {
        return;
    }
    // El goal suele listar el directorio y los archivos por separado
    // ("en docs/audits/salida-mercado/: 01-x.md, 02-y.md") —
    // infer_allowed_files captura solo el basename y el writer caía en la
    // raíz del repo (goal c9ceb3e9, 2026-12-09). Cada basename se resuelve
    // contra el directorio mencionado MÁS CERCA antes de él en el texto
    // ("server/routes/, landing-next/... , docs/audits/x/: 01.md" → el
    // dir correcto es el último, no el primero que exista en disco).
    let goal_lower = goal.to_lowercase();
    let goal_dirs: Vec<(String, usize)> = goal_lower
        .split(|c: char| c.is_whitespace() || c == ',' || c == ';' || c == '(' || c == ')' || c == ':')
        .scan(0usize, |pos, t| {
            let start = *pos;
            *pos += t.len() + 1; // +1 por el delimitador (aprox, solo para orden)
            Some((t, start))
        })
        .filter_map(|(t, _)| {
            let t = t.trim_matches(|c: char| c == '"' || c == '\'' || c == '`' || c == '.');
            if t.contains('/')
                && !t.starts_with('/')
                && !t.contains("..")
                && !DOC_EXTS.contains(&t.rsplit('.').next().unwrap_or(""))
            {
                let dir = t.trim_end_matches('/').to_string();
                let real_pos = goal_lower.find(&dir).unwrap_or(usize::MAX);
                Some((dir, real_pos))
            } else {
                None
            }
        })
        .collect();
    let resolve_doc_path = |path: &str| -> String {
        if path.contains('/') || goal_dirs.is_empty() {
            return path.to_string();
        }
        let base_lower = path.to_lowercase();
        let file_pos = goal_lower.find(&base_lower).unwrap_or(usize::MAX);
        // Directorio más cercano que precede al nombre de archivo.
        let best = goal_dirs
            .iter()
            .filter(|(_, pos)| *pos < file_pos)
            .max_by_key(|(_, pos)| *pos)
            .or_else(|| goal_dirs.first());
        match best {
            Some((dir, _)) => format!("{dir}/{path}"),
            None => path.to_string(),
        }
    };
    let goal_docs: Vec<String> = goal_docs.iter().map(|p| resolve_doc_path(p)).collect();
    // Paths reclamados por steps con agente escritor. La comparación es
    // por basename también: un step puede reclamar "docs/x/01.md" mientras
    // el goal lo lista como "01.md" — sin esto se anexaría un writer
    // duplicado (o pisaría) sobre el mismo entregable.
    let basename = |p: &str| p.rsplit('/').next().unwrap_or(p).to_string();
    let mut covered: std::collections::HashSet<String> = std::collections::HashSet::new();
    for (idx, req) in requests.iter().enumerate() {
        let is_writer = req
            .agent_name
            .as_deref()
            .map(agent_is_writer)
            .unwrap_or(false);
        if !is_writer {
            continue;
        }
        if let Some(paths) = claimed_by_step.get(idx) {
            for p in paths {
                covered.insert(p.clone());
                covered.insert(basename(p));
            }
        }
        if let Some(fp) = req
            .parameters
            .as_ref()
            .and_then(|p| p.get("file_path"))
            .and_then(|v| v.as_str())
        {
            covered.insert(fp.to_string());
            covered.insert(basename(fp));
        }
    }
    let mut n = 0usize;
    for path in goal_docs {
        if covered.contains(&path) || covered.contains(&basename(&path)) {
            continue;
        }
        // Un .md mencionado como INSUMO ("según spec.md (leer, no
        // modificar)", "existente en x.md") no es un entregable — el
        // goal PNL (da1db849) anexo un writer que intentó reescribir
        // el spec read-only y el goal entero murió en el gate de
        // nervio. Si el contexto alrededor de la mención lo marca
        // como lectura/prohibido, se saltea.
        let path_lower = path.to_lowercase();
        if let Some(pos) = goal_lower.find(&path_lower) {
            let win_start = pos.saturating_sub(160);
            let window = &goal_lower[win_start..pos];
            const READ_MARKERS: &[&str] = &[
                "no modificar", "sin modificar", "no tocar", "no editar",
                "no reescribir", "read-only", "readonly", "solo lectura",
                "leer", "revisar", "consultar", "segun", "según",
                "basado en", "basada en", "existing", "existente",
                "ya existe", "spec",
            ];
            if READ_MARKERS.iter().any(|m| window.contains(m)) {
                tracing::info!(
                    "goal coverage: '{path}' es insumo de lectura, no entregable — sin writer sintético"
                );
                continue;
            }
        }
        n += 1;
        let goal_short: String = goal.chars().take(800).collect();
        let instruction = format!(
            "Redactá el entregable `{path}` de la misión en español rioplatense. \
             Los archivos de evidencia relevantes del repo vienen adjuntos como \
             contexto de solo lectura — usalos como fuente principal junto con el \
             digest de pasos anteriores. NO inventes features, precios ni \
             afirmaciones; si un dato no está verificado en el repo, declaralo como \
             pendiente. Citá rutas de archivo reales como evidencia. \
             Objetivo de la misión: {goal_short}"
        );
        // Hereda la declaración de workspace del goal: sin esto un goal
        // multi-repo (p.ej. workspace="abisalis") escribiría el entregable
        // en el repo primario — contaminación cruzada.
        // WorkspaceWriterAgent (WriteEngine): el `content` lo resuelve la
        // cadena de content-providers (oráculo :8092) — CodeGenerationAgent
        // está en el banco de suplentes (silicon grade C).
        let sel = select_writer_agent(
            true,
            "plan_step",
            &format!("goal coverage:{path}"),
        );
        let mut params = workspace_params_subset(step_parameters);
        params.insert("task_id".to_string(), serde_json::json!(format!("{base_id}-deliverable-{n}")));
        params.insert("file_path".to_string(), serde_json::json!(path));
        params.insert("mode".to_string(), serde_json::json!("Create"));
        params.insert("description".to_string(), serde_json::json!(format!("Entregable del goal: {goal_short}")));
        params.insert("instruction".to_string(), serde_json::json!(instruction));
        if sel.degraded {
            params.insert("silicon_degraded".to_string(), serde_json::json!(true));
            if let Some(ref reason) = sel.reason {
                params.insert(
                    "silicon_degradation_reason".to_string(),
                    serde_json::json!(reason),
                );
            }
        }
        tracing::info!(
            "goal coverage: entregable '{path}' sin step escritor — anexado {} sintético",
            sel.agent
        );
        requests.push(PipelineStepRequest {
            task_id: Some(format!("{base_id}-deliverable-{n}")),
            agent_name: Some(sel.agent.to_string()),
            task_type: Some("plan_step".to_string()),
            task: None,
            parameters: Some(params),
            context: None,
            required_capability: None,
            depends_on: None,
            context_from_results: true,
        });
    }
}

/// ¿El agente es read-only según su contrato? Misma fuente de verdad
/// que `nervio_hook::is_read_only` (agent_contracts.write_scope).
fn agent_is_read_only(agent_name: &str) -> bool {
    crate::agent_contracts::contract_for(agent_name)
        .is_some_and(|c| c.write_scope == "read_only")
}

/// Pasada de cobertura de verificación: si el plan escribe CÓDIGO
/// (steps con agente `workspace_write` que apuntan a un path/extensión
/// de código) pero ningún step corre tests, se anexa un UnitTestAgent
/// sintético al final con `depends_on` sobre los writers.
///
/// Nació de un fracaso real (goal 70cf8039, 2026-12-17): el planner
/// generó RepoInspector → WorkspaceWriter → CodeAnalysis, el writer
/// pisó `api.test.ts` (el mejor test de AbisaliS) con un stub roto y
/// el goal reportó `success` porque NADIE corrió la suite — la
/// verificación dependía de que el LLM planner se acordara de incluirla.
///
/// Guardas conservadoras:
/// - Solo si hay ≥1 step escritor Y ≥1 apunta a código (file_path /
///   target_path / texto del step con extensión .ts/.rs/…). Un goal de
///   pura documentación no dispara `cargo test`/`vitest` de regalo.
/// - No duplica: si el plan ya trae cualquier agente con "test" o
///   "verify" en el nombre, no se anexa nada.
/// - `depends_on` solo acepta índices anteriores — el step va al final
///   y depende de TODOS los writers, así corre con el disco ya escrito.
fn ensure_verification_coverage(
    requests: &mut Vec<PipelineStepRequest>,
    plan: &serde_json::Value,
    base_id: &str,
    step_parameters: Option<&serde_json::Map<String, serde_json::Value>>,
) {
    const CODE_NEEDLES: &[&str] = &[".ts", ".tsx", ".js", ".jsx", ".rs", ".py", ".go", ".java", ".cs"];
    let writer_idxs: Vec<usize> = requests
        .iter()
        .enumerate()
        .filter(|(_, s)| {
            s.agent_name
                .as_deref()
                .map(agent_is_writer)
                .unwrap_or(false)
        })
        .map(|(i, _)| i)
        .collect();
    if writer_idxs.is_empty() {
        return;
    }
    let has_verify = requests.iter().any(|s| {
        s.agent_name
            .as_deref()
            .map(|n| {
                let n = n.to_lowercase();
                n.contains("test") || n.contains("verify")
            })
            .unwrap_or(false)
    });
    if has_verify {
        return;
    }
    let touches_code = writer_idxs.iter().any(|&i| {
        let s = &requests[i];
        let mut hay = s
            .task
            .as_deref()
            .unwrap_or("")
            .to_lowercase();
        if let Some(p) = &s.parameters {
            hay.push(' ');
            hay.push_str(&serde_json::to_string(p).unwrap_or_default().to_lowercase());
        }
        CODE_NEEDLES.iter().any(|n| hay.contains(n))
    });
    if !touches_code {
        return;
    }
    // El goal viaja en el task para que UnitTestAgent infiera scope
    // (infer_crate_dir/test_target) igual que un step de plan.
    let goal_text = plan
        .get("goal")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .chars()
        .take(400)
        .collect::<String>();
    let mut params = workspace_params_subset(step_parameters);
    params.insert("timeout_secs".to_string(), serde_json::json!(600));
    let deps = writer_idxs;
    tracing::info!(
        "goal coverage: {} step(s) escritor(es) de código sin verificación — anexado UnitTestAgent sintético",
        deps.len()
    );
    requests.push(PipelineStepRequest {
        task_id: Some(format!("{base_id}-verify")),
        agent_name: Some("UnitTestAgent".to_string()),
        task_type: Some("plan_step".to_string()),
        task: Some(format!("Verificar con la suite de tests del workspace los cambios del goal: {goal_text}")),
        parameters: Some(params),
        context: None,
        required_capability: None,
        depends_on: Some(deps),
        context_from_results: true,
    });
}

/// ¿El agente escribe archivos del workspace? Misma fuente de verdad
/// que agent_contracts.write_scope — `workspace_write` cubre
/// CodeGenerationAgent, PatchAgent, Workspace/DocumentWriterAgent.
fn agent_is_writer(agent_name: &str) -> bool {
    crate::agent_contracts::contract_for(agent_name)
        .is_some_and(|c| c.write_scope == "workspace_write")
}

/// ¿El goal declara intención read-only/diagnóstico explícita? Los goals
/// de diagnóstico ("read-only", "no escribas", "solo investigá") no deben
/// generar writers ni steps de escritura — el orchestrator igual armaba
/// pipeline con CodeGenerationAgent/WorkspaceWriterAgent y el repair
/// respawneaba un writer sobre archivos >64KB (goal c98b4322, 2026-12-27).
/// Solo marcadores explícitos de no-escritura: "diagnóstico" a secas NO
/// basta — "diagnosticá y documentá en X.md" sí quiere entregable.
/// Override programático: `step_parameters.mode` ∈ {diagnose, read_only,
/// investigate} fuerza el modo aunque el texto no lo diga.
fn goal_declares_read_only(
    goal: &str,
    step_parameters: Option<&serde_json::Map<String, serde_json::Value>>,
) -> bool {
    if let Some(mode) = step_parameters
        .and_then(|p| p.get("mode"))
        .and_then(|v| v.as_str())
    {
        if matches!(mode, "diagnose" | "diagnosis" | "read_only" | "readonly" | "investigate" | "investigation") {
            return true;
        }
    }
    let g = goal.to_lowercase();
    const READONLY_MARKERS: &[&str] = &[
        "read-only", "read only", "solo lectura",
        "no escribas", "no escribir", "sin escribir",
        "no modifiques", "no modificar", "sin modificar",
        "no hagas cambios", "sin cambios", "no tocar",
        "solo investig", "no implement", "no generar código",
        "do not write", "don't write", "no code changes",
        "analysis only", "investigate only", "diagnose only",
        "diagnóstico read-only", "diagnostico read-only",
    ];
    READONLY_MARKERS.iter().any(|m| g.contains(m))
}

/// ¿El agente resuelve su contenido vía `resolve_write_content_providers`
/// (oráculo/provider)? Espeja el filtro del resolver: PatchAgent +
/// DocumentWriterAgent + WorkspaceWriterAgent. Solo esos steps pueden
/// regenerar contenido en un repair — el resto reintenta con sus params.
fn step_is_content_resolved(agent_name: Option<&str>) -> bool {
    matches!(
        agent_name,
        Some("PatchAgent") | Some("DocumentWriterAgent") | Some("WorkspaceWriterAgent")
    )
}

/// Keys de `parameters` que transportan contenido ya resuelto. Si el
/// verify falló hay que strippearlas para que el resolver regenere con
/// `repair_errors` como contexto — si quedan, el retry re-aplica el
/// MISMO contenido y falla de forma determinista.
const WRITER_CONTENT_KEYS: &[&str] = &[
    "ops",
    "operations",
    "edits",
    "patches",
    "content",
    "content_markdown",
    "body",
    "text",
    "document",
];

fn strip_writer_content(params: &mut serde_json::Map<String, serde_json::Value>) {
    for k in WRITER_CONTENT_KEYS {
        params.remove(*k);
    }
}

/// ¿El error del step viene de la verificación de contenido (imports
/// alucitados, typecheck, sintaxis, exports perdidos)? Solo esos
/// ameritan regenerar contenido — un fallo de deps/red/timeout no
/// cambia por regenerar el archivo.
fn error_is_verify_failure(err: &str) -> bool {
    [
        "unresolved_import",
        "tsc:",
        "rustfmt",
        "node check",
        "python compile",
        "json parsing",
        "content is empty",
        "eliminó exports",
        "eliminaría exports",
        "ts check",
        "verificación",
    ]
    .iter()
    .any(|m| err.contains(m))
}

/// ¿El texto del step es exploración/análisis sin producción de
/// artefactos? Solo se usa en la reasignación inversa (writer →
/// inspector), que además exige !step_requests_production.
fn step_is_exploratory(text: &str) -> bool {
    const EXPLORE: &[&str] = &[
        "explorar", "inspeccionar", "verificar", "analizar", "revisar",
        "auditar", "investigar", "leer", "detectar", "relevar",
        "descubrir", "scan", "inspect", "analy", "audit", "review",
        "verify", "check", "research", "explor",
    ];
    EXPLORE.iter().any(|k| text.contains(k))
}

/// Keywords de exploración para RepoInspectorAgent: tokens con contenido
/// del título+descripción del step, sin stopwords ni paths. Devuelve un
/// patrón regex `kw1|kw2|...` (regex_mode) o None si no hay material.
/// Sin esto el inspector grep-ea el path del entregable y devuelve
/// auto-referencias en vez de evidencia del repo (goal 8367132f).
fn infer_exploration_keywords(text: &str) -> Option<String> {
    const STOP: &[&str] = &[
        "para", "como", "cada", "todos", "todas", "entre", "sobre", "desde",
        "estado", "real", "contra", "codigo", "rutas", "archivo", "archivos",
        "verificar", "verificada", "documentando", "utilizando", "evidencia",
        "estricta", "repositorio", "explorar", "inspeccion", "analizar",
        "productos", "producto", "vertical", "verticales", "mercado",
        "salida", "hola", "mundo", "este", "esta", "estos", "estas",
        "que", "los", "las", "del", "con", "por", "una", "uno", "unos",
        "unas", "muy", "mas", "pero", "sin", "sus", "sus", "the", "and",
    ];
    let mut seen = std::collections::HashSet::new();
    let mut kws: Vec<String> = Vec::new();
    for tok in text.split(|c: char| !c.is_alphanumeric()) {
        let t = tok.trim().to_lowercase();
        if t.len() < 4 || t.chars().any(|c| c.is_ascii_digit()) {
            continue;
        }
        if STOP.contains(&t.as_str()) || seen.contains(&t) {
            continue;
        }
        // Tokens que son paths/archivos no son keywords de contenido.
        if t.contains('.') || t.contains('_') {
            continue;
        }
        seen.insert(t.clone());
        kws.push(t);
        if kws.len() >= 6 {
            break;
        }
    }
    if kws.len() < 2 {
        return None;
    }
    Some(kws.join("|"))
}

/// ¿El texto del step pide PRODUCIR un artefacto (archivo/doc/informe)?
/// Verbos de escritura/creación + sustantivos de entregable. Excluye
/// "reportar/resumir/listar" a secas — reportar un resultado en la
/// respuesta no requiere escribir archivos (goal de humo 2026-12-09:
/// "reportar su fecha" no debe convertirse en step de escritura).
fn step_requests_production(text: &str) -> bool {
    // OJO: "archivo" NO está — "rutas de archivo"/"archivo de config"
    // aparecen en steps de solo lectura (goal b6939153 step1).
    // Los paths concretos ya los cubren ".md"/"docs/" y los verbos.
    // Bilingüe ES+EN: el planner LLM emite steps en inglés ("Create X.ts",
    // "Review and patch") y los verbos solo-españoles marcaban producción
    // como exploración → writers reasignados a RepoInspector (goal
    // 7fa42fa9, 2026-12-17). "test"/"check" NO son producción.
    const PRODUCE: &[&str] = &[
        "crear", "generar", "escribir", "redactar", "documentar",
        "producir", "entregable", "informe", "tabla", ".md", "docs/",
        "create", "write", "implement", "add ", "build", "generate",
        "patch", "fix ", "update", "modify", "refactor", "produce",
        "deliverable", "new file", "nuevo",
    ];
    PRODUCE.iter().any(|k| text.contains(k))
}

/// Infiere `allowed_files` para CodeGenerationAgent desde paths mencionados
/// en el goal o la descripción del step. Solo acepta rutas relativas al
/// workspace sin traversal — el writer aplica sus propias guardas.
fn infer_allowed_files(goal: &str, description: &str) -> Option<serde_json::Value> {
    infer_allowed_files_cap(goal, description, 5)
}

/// Variante con cap de paths configurable — el grounding del oráculo
/// necesita más candidatos que el allowlist de codegen (que con 5 ya
/// alcanza): el archivo de patrón ("seguí api.test.ts") suele quedar
/// detrás de los targets del goal y un cap bajo lo excluía.
fn infer_allowed_files_cap(
    goal: &str,
    description: &str,
    cap: usize,
) -> Option<serde_json::Value> {
    const EXTS: &[&str] = &[
        "md", "markdown", "rs", "ts", "tsx", "js", "jsx", "json", "toml",
        "yaml", "yml", "py", "txt", "html", "css", "sql",
    ];
    let text = format!("{} {}", goal, description).to_lowercase();
    let mut paths: Vec<String> = Vec::new();
    for token in text.split(|c: char| c.is_whitespace() || c == ',' || c == ';' || c == '(' || c == ')') {
        let token = token.trim_matches(|c: char| c == '"' || c == '\'' || c == '`' || c == '.');
        let token = token.trim_start_matches("./");
        if token.is_empty() || token.contains("..") || token.starts_with('/') || token.starts_with('\\') || token.contains(':') {
            continue;
        }
        // Nunca inferir como output archivos de datos/logs de entrenamiento:
        // un goal que dice "usá los datos de reports/x.jsonl" está pidiendo
        // LEERLO — si entra en allowed_files el codegen lo sobrescribe
        // (visto en goal-fast-e2e: delegation_loop.jsonl fue destruido).
        if token.ends_with(".jsonl")
            || token.starts_with(".agents/")
            || token.starts_with("reports/") && token.ends_with(".json")
        {
            continue;
        }
        // Solo archivos con extensión conocida — un token con '/' pero sin
        // ext es un DIRECTORIO (p.ej. "landing-next/", "crate/src") y el
        // writer falla con os error 87 al intentar crear el path (visto en
        // goals 5f7f4861/d0d36f16/e5b393c5, 2026-11-19).
        let last_segment = token.rsplit('/').next().unwrap_or(token);
        let has_known_ext = last_segment
            .rsplit('.')
            .next()
            .map(|e| EXTS.contains(&e))
            .unwrap_or(false)
            && last_segment.rsplit('.').nth(1).map(|n| !n.is_empty()).unwrap_or(false);
        if !has_known_ext {
            continue;
        }
        // Read-context guard (goal norms/17025, 2026-12-24): un path
        // mencionado junto a verbos de reuso/lectura ("reutilizando
        // ipTrust.ts", "siguiendo el patrón de X", "spec en docs/Y.md")
        // es INSUMO, no entregable — inferirlo como allowed_files con
        // mode Overwrite habilitaba al codegen/writer a pisar archivos
        // existentes que el goal pedía conservar. Si TODAS las menciones
        // del path tienen contexto de lectura, se excluye del allowlist.
        if path_is_read_context(&text, token) {
            continue;
        }
        if !paths.iter().any(|p| p == token) {
            paths.push(token.to_string());
        }
        if paths.len() >= cap {
            break;
        }
    }
    // Preferir path calificado sobre basename desnudo (regresión goal
    // 69aed830): si el texto menciona "dir/x.ts" y también "x.ts" suelto,
    // el basename pelado quedaba primero en allowed_files y el writer/
    // codegen escribía en la RAÍZ del workspace. Si existe una versión
    // calificada del mismo filename, el basename se descarta.
    let qualified_names: std::collections::HashSet<String> = paths
        .iter()
        .filter(|p| p.contains('/'))
        .filter_map(|p| p.rsplit('/').next().map(|s| s.to_lowercase()))
        .collect();
    paths.retain(|p| p.contains('/') || !qualified_names.contains(&p.to_lowercase()));
    if paths.is_empty() {
        return None;
    }
    Some(serde_json::json!(paths
        .iter()
        .map(|p| serde_json::json!({"path": p, "mode": "Overwrite"}))
        .collect::<Vec<_>>()))
}

/// ¿Todas las menciones de `path` en `text` (ya lowercase) tienen contexto
/// de LECTURA/reuso en vez de escritura? Ventana de ~140 chars alrededor
/// de cada ocurrencia; si alguna mención no tiene marcador de lectura, el
/// path se trata como posible entregable (conservador: solo excluye
/// cuando la evidencia de reuso es clara).
fn path_is_read_context(text: &str, path: &str) -> bool {
    const READ_MARKERS: &[&str] = &[
        "reutiliz", "reusar", "reuse", "reusing", "reused",
        "existente", "existing", "ya existe",
        "patron", "pattern", "siguiendo", "following", "based on",
        "basado en", "basada en", "extend", "extender", "extending",
        "hered", "inherit", "mismo ", "same ", "como ", "like ",
        "referencia", "reference", "leer", "read ", "reads ",
        "usando", "using ", "use ", "usa ",
        "spec ", "pendiente en", "ver ",
    ];
    const WRITE_MARKERS: &[&str] = &[
        "crear", "create", "escribir", "write", "generate", "generar",
        "implement", "nuevo ", "new ", "overwrite", "reescribir",
        "produccion", "deliverable", "entregable", "output",
    ];
    let mut found = false;
    let mut idx = 0usize;
    while let Some(rel) = text[idx..].find(path) {
        found = true;
        let start = idx + rel;
        let end = (start + path.len() + 60).min(text.len());
        let wstart = start.saturating_sub(100);
        // Ventana: 100 chars antes + path + 60 después.
        let window = &text[wstart..end];
        let has_read = READ_MARKERS.iter().any(|m| window.contains(m));
        let has_write = WRITE_MARKERS.iter().any(|m| window.contains(m));
        // Escritura explícita cerca gana sobre lectura (ambiguo → conserva).
        if !has_read || has_write {
            return false;
        }
        idx = start + path.len();
        if idx >= text.len() {
            break;
        }
    }
    found
}

/// Path preferido para steps ESCRITORES (PatchAgent, writers): igual que `infer_first_file_path`
/// pero prefiere candidatos con separador de directorio ('/').
///
/// Nació de un bug real (goal 69aed830, 2026-12-17): el título del step
/// decía "Rewrite energypricewiring.test.ts" (basename) y la descripción
/// "Rewrite server/__tests__/energypricewiring.test.ts..." (path
/// completo) — first-match ganaba el basename y el writer creaba el
/// archivo en la RAÍZ del workspace, no en server/__tests__/. Un basename
/// solo es correcto cuando el archivo vive en la raíz — si hay un path
/// calificado en el texto, ese es el destino real.
fn infer_preferred_file_path(goal: &str, description: &str) -> Option<String> {
    let v = infer_allowed_files(goal, description)?;
    let arr = v.as_array()?;
    let paths: Vec<&str> = arr
        .iter()
        .filter_map(|i| i.get("path").and_then(|p| p.as_str()))
        .collect();
    paths
        .iter()
        .find(|p| p.contains('/'))
        .or_else(|| paths.first())
        .map(|s| s.to_string())
}

/// Primer path con pinta de DOCUMENTO (.md/.markdown/.txt/.rst/.adoc)
/// mencionado en goal/step — target de escritura para
/// DocumentWriterAgent/WorkspaceWriterAgent. Otros paths (código,
/// configs) NO se infieren como destino: volcar contenido documental en
/// un .rs sería destructivo. Sin match → None → el serde del agente
/// falla "missing field file_path" (honesto).
fn infer_doc_path(goal: &str, description: &str) -> Option<String> {
    const DOC_EXTS: &[&str] = &["md", "markdown", "txt", "rst", "adoc"];
    let v = infer_allowed_files(goal, description)?;
    for item in v.as_array()? {
        if let Some(p) = item.get("path").and_then(|x| x.as_str()) {
            let ext = p.rsplit('.').next().unwrap_or("");
            if DOC_EXTS.contains(&ext) {
                return Some(p.to_string());
            }
        }
    }
    None
}

/// ¿El texto del step (title+description, ya lowercase) pide producir
/// CÓDIGO? Usado para reasignar writers a CodeGenerationAgent cuando el
/// goal greenfield no nombra archivos con extensión de código.
fn step_text_signals_code(step_text: &str) -> bool {
    const CODE_SIGNALS: &[&str] = &[
        "crate", "cargo", ".rs", "rust ", "endpoint", "actix", "axum",
        "struct ", "impl ", "fn ", "whisper", "ffmpeg", "sidecar",
        "api route", "handler", "middleware", "compile", "build the",
        "implement", "refactor", "bugfix", "fix the",
    ];
    CODE_SIGNALS.iter().any(|s| step_text.contains(s))
}

/// ¿El texto del step pide producir un DOCUMENTO? Protege los steps
/// genuinamente documentales de la reasignación a codegen.
fn step_text_signals_doc(step_text: &str) -> bool {
    // OJO: "spec" NO es doc signal — los steps de código citan el spec
    // de diseño constantemente ("implement X per SPEC.md") y eso los
    // dejaría pegados al writer.
    const DOC_SIGNALS: &[&str] = &[
        "document", "doc ", ".md", "markdown", "readme", "guide",
        "writeup", "informe", "reporte",
    ];
    DOC_SIGNALS.iter().any(|s| step_text.contains(s))
}

/// Directorios scope para allowlist greenfield de CodeGenerationAgent.
/// El plan no siempre nombra archivos ("create crate rust-x", "implementá
/// el endpoint P0") — sin un path concreto infer_allowed_files devuelve
/// solo el .md del spec y codegen intenta escribir ahí. Un scope "dir/"
/// autoriza cualquier archivo relativo debajo del prefijo; codegen lo
/// resuelve con una llamada de planificación + generación secuencial.
///
/// Fuentes: tokens con '/' final ("rust-x/"), paths calificados sin
/// extensión ("rust-x/src"), y objetivo de "crate/módulo/paquete <nombre>".
fn infer_scope_dirs(text: &str) -> Vec<String> {
    const STOPWORDS: &[&str] = &[
        "the", "a", "an", "new", "for", "with", "and", "or", "to", "of", "in",
        "on", "at", "by", "is", "it", "this", "that", "el", "la", "los", "las",
        "un", "una", "de", "del", "en", "con", "por", "para", "al", "su", "sus",
        "todo", "toda", "each", "per", "using", "use", "via", "from",
    ];
    fn plausible(name: &str) -> bool {
        !name.is_empty()
            && name.len() <= 80
            && !name.starts_with('.')
            && !STOPWORDS.contains(&name)
            && name
                .chars()
                .all(|c| c.is_alphanumeric() || c == '_' || c == '-' || c == '.')
    }
    fn has_file_ext(name: &str) -> bool {
        name.rsplit('/')
            .next()
            .and_then(|last| last.rsplit_once('.'))
            .map(|(_, ext)| {
                let ext = ext.to_lowercase();
                [
                    "rs", "ts", "tsx", "js", "jsx", "json", "toml", "yaml", "yml",
                    "py", "md", "txt", "html", "css", "sql",
                ]
                .contains(&ext.as_str())
            })
            .unwrap_or(false)
    }
    let mut dirs: Vec<String> = Vec::new();
    let push = |d: &str, dirs: &mut Vec<String>| {
        if plausible(d)
            && !d.contains("..")
            && !dirs.iter().any(|x| x == d)
        {
            dirs.push(d.to_string());
        }
    };
    let tokens: Vec<(String, bool)> = text
        .split(|c: char| c.is_whitespace() || c == ',' || c == ';' || c == '(' || c == ')')
        .map(|t| {
            let inner = t.trim_matches(|c: char| c == '"' || c == '\'' || c == '`');
            (inner.trim_end().ends_with('/'), inner)
        })
        .map(|(had_slash, inner)| {
            (
                inner.trim_end_matches('/').to_lowercase(),
                had_slash,
            )
        })
        .collect();
    for (i, (tok, _)) in tokens.iter().enumerate() {
        // "crate rust-pnl-sidecar" → scope rust-pnl-sidecar
        if matches!(
            tok.as_str(),
            "crate" | "crates" | "module" | "modulo" | "package" | "paquete"
                | "carpeta" | "directorio" | "dir"
        ) && i + 1 < tokens.len()
        {
            push(&tokens[i + 1].0, &mut dirs);
        }
    }
    for (tok, had_slash) in &tokens {
        if tok.is_empty() || tok.contains("..") || tok.starts_with('/') {
            continue;
        }
        if has_file_ext(tok) {
            continue;
        }
        // "rust-pnl-sidecar/" (slash final) o path calificado sin
        // extensión ("server/routes") → scope de directorio.
        if *had_slash || tok.contains('/') {
            push(tok, &mut dirs);
        }
    }
    dirs.truncate(3);
    dirs
}

/// Para steps de código: la allowlist inferida puede traer rutas de
/// DOCUMENTO (el goal cita docs/PROCEDURAL_NEURAL_LITE_SPEC.md) que
/// codegen no debe escribir, y puede NO traer paths de código cuando el
/// step greenfield nombra un crate/directorio sin archivos. Se filtran
/// docs y se agregan scopes de directorio ("dir/") que codegen resuelve
/// con planificación. Si no queda nada utilizable se devuelve el valor
/// original — el fallo honesto de allowlist vacía ya existía.
fn coerce_codegen_allowlist(value: serde_json::Value, text: &str) -> serde_json::Value {
    const DOC_EXTS: &[&str] = &["md", "markdown", "txt", "rst", "adoc"];
    let mut files: Vec<serde_json::Value> = Vec::new();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    if let Some(arr) = value.as_array() {
        for item in arr {
            if let Some(p) = item.get("path").and_then(|v| v.as_str()) {
                let ext = p.rsplit('.').next().unwrap_or("").to_lowercase();
                if DOC_EXTS.contains(&ext.as_str()) {
                    continue;
                }
                if seen.insert(p.to_lowercase()) {
                    files.push(item.clone());
                }
            }
        }
    }
    let scope_dirs = infer_scope_dirs(text);
    // Anclaje crate-relative: el goal nombra "crate rust-pnl-sidecar" y
    // aparte "src/lib.rs"/"cargo.toml" — infer_allowed_files devuelve los
    // paths CRUDOS (src/lib.rs → raíz del repo, cargo.toml → raíz y
    // sensible-bloqueado). Todo path "desnudo" (sin '/' o bajo src/,
    // tests/, benches/…) se ancla bajo el scope crate-like para que el
    // archivo caiga DENTRO del crate nuevo, no en la raíz del monorepo.
    let anchor_scope = scope_dirs
        .iter()
        .find(|d| {
            let l = d.to_lowercase();
            l.contains("rust") || l.contains("crate") || l.contains("sidecar")
        })
        .or_else(|| scope_dirs.first());
    if let Some(scope) = anchor_scope {
        const CRATE_REL_PREFIXES: &[&str] =
            &["src/", "src\\", "tests/", "tests\\", "benches/", "benches\\", "examples/", "examples\\"];
        const ROOT_MANIFESTS: &[&str] = &[
            "cargo.toml", "package.json", "go.mod", "pyproject.toml",
            "composer.json", "deno.json", "deno.jsonc", "build.gradle",
            "build.gradle.kts", "pom.xml", "requirements.txt",
        ];
        for item in files.iter_mut() {
            let Some(p) = item.get("path").and_then(|v| v.as_str()) else {
                continue;
            };
            if p.ends_with('/') {
                continue;
            }
            let pl = p.to_lowercase().replace('\\', "/");
            let already_scoped = scope_dirs.iter().any(|d| {
                pl == d.to_lowercase() || pl.starts_with(&format!("{}/", d.to_lowercase()))
            });
            if already_scoped {
                continue;
            }
            let bare = !pl.contains('/')
                || CRATE_REL_PREFIXES.iter().any(|pre| pl.starts_with(pre));
            let is_manifest = ROOT_MANIFESTS.contains(&pl.as_str());
            if bare || is_manifest {
                let anchored = format!("{scope}/{pl}");
                if let Some(obj) = item.as_object_mut() {
                    obj.insert("path".to_string(), serde_json::json!(anchored));
                }
            }
        }
    }
    for dir in &scope_dirs {
        let key = format!("{dir}/").to_lowercase();
        if seen.insert(key) {
            files.push(serde_json::json!({"path": format!("{dir}/"), "mode": "Overwrite"}));
        }
    }
    // Dedup post-anclaje: "src/lib.rs" y "rust-pnl-sidecar/src/lib.rs"
    // pueden converger al mismo path — quedarse con el primero.
    let mut dedup: std::collections::HashSet<String> = std::collections::HashSet::new();
    files.retain(|item| {
        item.get("path")
            .and_then(|v| v.as_str())
            .map(|p| dedup.insert(p.to_lowercase()))
            .unwrap_or(true)
    });
    files.truncate(5);
    if files.is_empty() {
        value
    } else {
        serde_json::Value::Array(files)
    }
}

/// Infiere el `pattern` de RepoInspectorAgent desde el goal/step: primero
/// contenido entre comillas/backticks (búsqueda literal), después el
/// primer token con pinta de archivo o identificador técnico
/// ("llms.txt", "infer_allowed_files"). Devuelve None si no hay nada
/// razonable — el agente falla honesto en vez de buscar "*" en todo el
/// repo.
pub(crate) fn infer_inspector_pattern(goal: &str, description: &str) -> Option<String> {
    let text = format!("{} {}", goal, description);
    // 1) Strings entre "…" o `…` — el caller suele citar el target.
    for quote in ['"', '`'] {
        let mut rest = text.as_str();
        while let Some(start) = rest.find(quote) {
            let after = &rest[start + 1..];
            if let Some(end) = after.find(quote) {
                let inner = after[..end].trim();
                if inner.len() >= 3 && !inner.contains(char::is_whitespace) {
                    return Some(inner.to_string());
                }
                rest = &after[end + 1..];
            } else {
                break;
            }
        }
    }
    // 2) Primer token "técnico": contiene '.' (archivo) o '_' (símbolo)
    //    y largo suficiente para no ser ruido del NLP.
    for token in text.split(|c: char| c.is_whitespace() || matches!(c, ',' | ';' | '(' | ')' | ':' | '\'')) {
        let t = token
            .trim_matches(|c: char| c == '"' || c == '`' || c == '.' || c == '/');
        if t.len() < 4 {
            continue;
        }
        let has_dot = t.contains('.');
        let has_underscore = t.contains('_');
        if (has_dot || has_underscore)
            && t.chars().all(|c| c.is_alphanumeric() || matches!(c, '.' | '_' | '-' | '/'))
        {
            return Some(t.to_string());
        }
    }
    None
}

/// Scope de tests JS/TS: devuelve (target_path, ecosystem) cuando el
/// texto del goal/step apunta a un package JavaScript conocido.
///
/// El repo root tiene Cargo.toml + package.json — `detect_test_command`
/// en testing.rs chequea Cargo.toml primero, así que un UnitTestAgent
/// sin scope corre `cargo test` del workspace Rust aunque el trabajo
/// sea TypeScript (siempre exit 101; bug goal norms/17025, 2026-12-24).
/// `ecosystem="npm"` delega en el script `test` de cada package (ambos
/// usan vitest, que se respeta vía build_scoped_command).
fn infer_js_test_scope(text: &str) -> Option<(&'static str, &'static str)> {
    let t = text.to_lowercase();
    let signals_ts = t.contains(".ts")
        || t.contains(".tsx")
        || t.contains("typescript")
        || t.contains("vitest")
        || t.contains("jest")
        || t.contains("npm test")
        || t.contains("tsc ")
        || t.contains("tsx ");
    if !signals_ts {
        return None;
    }
    if t.contains("landing-next") || t.contains("landing_next") {
        return Some(("landing-next", "npm"));
    }
    if t.contains("server/") || t.contains("server\\") || t.contains("/server") {
        return Some(("server", "npm"));
    }
    None
}

/// Primer segmento tipo-crate de un path del goal ("crate/tests/x.rs" → "crate").
pub(crate) fn infer_crate_dir(text: &str) -> Option<String> {
    for token in text.split(|c: char| {
        c.is_whitespace() || c == ',' || c == ';' || c == '(' || c == ')'
    }) {
        let t = token.trim_matches(|c: char| c == '"' || c == '\'' || c == '`');
        let mut parts = t.split('/');
        if let (Some(first), Some(second)) = (parts.next(), parts.next()) {
            if !first.is_empty()
                && first
                    .chars()
                    .all(|c| c.is_alphanumeric() || c == '_' || c == '-' || c == '.')
                && second == "tests"
            {
                return Some(first.to_string());
            }
        }
    }
    None
}

/// Nombre del target de test desde un path ".../tests/<name>.rs" → "<name>".
fn infer_test_target(text: &str) -> Option<String> {
    for token in text.split(|c: char| {
        c.is_whitespace() || c == ',' || c == ';' || c == '(' || c == ')'
    }) {
        let t = token.trim_matches(|c: char| c == '"' || c == '\'' || c == '`');
        if let Some(stem) = t.strip_suffix(".rs") {
            if let Some(name) = stem.rsplit('/').next() {
                if !name.is_empty() && name != "lib" && name != "main" {
                    return Some(name.to_string());
                }
            }
        }
    }
    None
}

/// Detecta módulos Rust nuevos en el goal ("crate/src/<mod>.rs") que
/// necesitarán `pub mod <mod>;` en "crate/src/lib.rs" para compilar.
/// Devuelve pares (lib_path, mod_name) deduplicados.
fn infer_module_wiring(text: &str) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = Vec::new();
    for token in text.split(|c: char| {
        c.is_whitespace() || c == ',' || c == ';' || c == '(' || c == ')'
    }) {
        let t = token.trim_matches(|c: char| c == '"' || c == '\'' || c == '`');
        let parts: Vec<&str> = t.split('/').collect();
        if parts.len() == 3 && parts[1] == "src" && parts[2].ends_with(".rs") {
            let stem = parts[2].trim_end_matches(".rs");
            if !stem.is_empty() && stem != "lib" && stem != "main" {
                let lib_path = format!("{}/src/lib.rs", parts[0]);
                if !out.iter().any(|(p, _)| *p == lib_path) {
                    out.push((lib_path, stem.to_string()));
                }
            }
        }
    }
    out
}

// ─── Failure propagation entre steps (alloy JKL-M → FailurePropagator) ──
//
// `PipelineStepRequest.depends_on` declara deps por índice dentro del
// array `steps`. Cuando una dep falla, `FailurePropagator::fail` cascada
// `Skipped` a todos sus descendientes: el step dependiente NO corre con
// inputs rotos — su resultado es un `SkippedStep` honesto en la misma
// posición del array `results`. Opt-in puro: sin `depends_on` ninguna
// arista existe y el comportamiento es idéntico al anterior.
//
// Por qué NO `saga.rs` acá: Saga compensa side-effects de steps
// completados (forward/backward), pero los steps del pipeline son
// tareas de agente sin operación inversa declarada — no hay "undo" de
// un PatchAgent o un cargo test. La compensación real tendría que
// vivir en el agente (p.ej. snapshot previo al write), no en el
// orquestador. Queda como candidato si algún dominio gana
// reversibilidad.

/// Deps válidas de un step: índices estrictamente anteriores y
/// existentes, deduplicadas. Índices inválidos (self, forward, fuera de
/// rango) se descartan con warn — nunca rompen la ejecución.
pub(crate) fn step_dep_indices(
    step: &PipelineStepRequest,
    index: usize,
    total: usize,
) -> Vec<u32> {
    let mut out: Vec<u32> = Vec::new();
    let Some(deps) = &step.depends_on else {
        return out;
    };
    for &d in deps {
        if d >= index || d >= total {
            tracing::warn!(
                "pipeline step {index}: depends_on[{d}] inválido (solo índices anteriores) — ignorado"
            );
            continue;
        }
        let d = d as u32;
        if !out.contains(&d) {
            out.push(d);
        }
    }
    out
}

/// Grafo `FailurePropagator` con un nodo por step (nodo = índice u32).
/// Las deps hacia adelante/self ya fueron filtradas por
/// `step_dep_indices`, así que el DAG es el orden declarado.
pub(crate) fn step_failure_graph(steps: &[PipelineStepRequest]) -> FailurePropagator {
    let mut fp = FailurePropagator::new();
    for (i, s) in steps.iter().enumerate() {
        fp.add(i as u32, step_dep_indices(s, i, steps.len()));
    }
    fp
}

/// Primer dep del step que no resolvió bien (Failed o Skipped), si hay.
fn failed_dependency(
    fp: &FailurePropagator,
    step: &PipelineStepRequest,
    index: usize,
) -> Option<(usize, PropagatedTaskState)> {
    step.depends_on
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .filter(|&&d| d < index)
        .find_map(|&d| match fp.state_of(d as u32) {
            Some(PropagatedTaskState::Failed) => {
                Some((d, PropagatedTaskState::Failed))
            }
            Some(PropagatedTaskState::Skipped) => {
                Some((d, PropagatedTaskState::Skipped))
            }
            _ => None,
        })
}

/// Descendientes (closure transitivo sobre depends_on) de los steps
/// que el repair dejó en éxito. Solo aristas hacia atrás ya validadas
/// por step_dep_indices; un step sin deps nunca es descendiente.
pub(crate) fn repair_descendants(
    steps: &[PipelineStepRequest],
    repaired_ok: &[usize],
) -> std::collections::BTreeSet<usize> {
    let mut children: HashMap<usize, Vec<usize>> = HashMap::new();
    for (j, s) in steps.iter().enumerate() {
        for d in step_dep_indices(s, j, steps.len()) {
            children.entry(d as usize).or_default().push(j);
        }
    }
    let mut affected = std::collections::BTreeSet::new();
    let mut stack: Vec<usize> = repaired_ok.to_vec();
    while let Some(cur) = stack.pop() {
        if let Some(ch) = children.get(&cur) {
            for &c in ch {
                if affected.insert(c) {
                    stack.push(c);
                }
            }
        }
    }
    affected
}

/// Subset de affected re-ejecutable tras el repair: un descendiente
/// corre solo si TODOS sus deps originales están en el subset runnable
/// (se remapean a índices del batch) o resolvieron con éxito sin ser
/// re-corridos. Un dep fallido/no reparado deja al descendiente en su
/// estado skipped/failed original — honesto, no se fuerza la corrida.
pub(crate) fn runnable_descendants(
    steps: &[PipelineStepRequest],
    affected: &std::collections::BTreeSet<usize>,
    results: &[SubagentResult],
) -> std::collections::BTreeSet<usize> {
    let mut runnable = std::collections::BTreeSet::new();
    for &i in affected {
        let Some(step) = steps.get(i) else { continue };
        let deps_ok = step_dep_indices(step, i, steps.len())
            .iter()
            .all(|&d| {
                let d = d as usize;
                runnable.contains(&d)
                    || (!affected.contains(&d)
                        && results.get(d).map(|r| r.success).unwrap_or(false))
            });
        if deps_ok {
            runnable.insert(i);
        }
    }
    runnable
}
/// Chequeo de dependencias implícitas no declaradas (auditoría
/// 2026-12-20): una misión/plan puede consumir resultados de steps
/// previos sin declarar `depends_on` — si el productor falla, el
/// consumidor corre igual con inputs rotos o contexto parcial.
///
/// Dos señales, ambas advisory (warnings, nunca bloquean):
/// - `context_without_deps`: `context_from_results=true` sin
///   `depends_on` válido y NO es el último step — el step del medio del
///   pipeline hereda todo el historial pero no declara de quién depende.
///   (El step final de síntesis queda exento: es opt-in y corre a
///   propósito con evidencia parcial.)
/// - `implicit_reference`: el texto del step (task_type/task/params)
///   menciona `step <n>`/`paso <n>` o el nombre de un agente productor
///   anterior sin que ese índice esté en `depends_on`.
///
/// Devuelve warnings serializables para embeber en la respuesta de
/// goal/mission — la decisión de declarar deps queda en el autor.
pub(crate) fn implicit_dependency_warnings(
    steps: &[PipelineStepRequest],
) -> Vec<serde_json::Value> {
    let mut warnings: Vec<serde_json::Value> = Vec::new();
    for (i, step) in steps.iter().enumerate() {
        let deps = step_dep_indices(step, i, steps.len());
        if step.context_from_results && deps.is_empty() && i + 1 < steps.len() {
            warnings.push(serde_json::json!({
                "kind": "context_without_deps",
                "step": i,
                "agent": step.agent_name,
                "severity": "warn",
                "detail": "context_from_results=true sin depends_on y no es el último step: consume resultados de todos los pasos previos; si un productor falla corre igual con contexto degradado",
            }));
        }
        // Texto escaneable del step (sin payloads gigantes de contexto).
        let mut text = String::new();
        for piece in [
            step.task_type.as_deref().unwrap_or(""),
            step.task.as_deref().unwrap_or(""),
        ] {
            text.push_str(piece);
            text.push(' ');
        }
        if let Some(params) = &step.parameters {
            for (k, v) in params.iter().take(12) {
                if let Some(s) = v.as_str() {
                    text.push_str(&format!(" {k}={}", s.chars().take(400).collect::<String>()));
                }
            }
        }
        let upper = text.to_ascii_uppercase();
        // Referencias "step N"/"paso N" a índices anteriores.
        for n in 0..i {
            for pat in [format!("STEP {n}"), format!("PASO {n}")] {
                // boundary: el char siguiente al número no puede ser
                // dígito/letra (evita "STEP 1" matcheando "STEP 10").
                let mut start = 0usize;
                while let Some(pos) = upper[start..].find(&pat) {
                    let abs = start + pos;
                    let after = abs + pat.len();
                    let next_ok = upper[after..]
                        .chars()
                        .next()
                        .map(|c| !c.is_ascii_alphanumeric())
                        .unwrap_or(true);
                    if next_ok && !deps.contains(&(n as u32)) {
                        warnings.push(serde_json::json!({
                            "kind": "implicit_reference",
                            "step": i,
                            "producer_step": n,
                            "ref": pat.trim().to_ascii_lowercase(),
                            "agent": step.agent_name,
                            "severity": "info",
                            "detail": format!("el step menciona '{}' pero no declara depends_on[{n}] — si el productor {n} falla, este corre con input potencialmente ausente", pat.trim()),
                        }));
                        break;
                    }
                    start = abs + 1;
                }
            }
        }
        // Nombre de agente productor mencionado sin dep declarada.
        for (j, producer) in steps.iter().enumerate().take(i) {
            let Some(name) = producer.agent_name.as_deref() else { continue };
            if name.len() < 6 {
                continue;
            }
            if deps.contains(&(j as u32)) {
                continue;
            }
            if upper.contains(&name.to_ascii_uppercase()) {
                warnings.push(serde_json::json!({
                    "kind": "implicit_reference",
                    "step": i,
                    "producer_step": j,
                    "producer_agent": name,
                    "agent": step.agent_name,
                    "severity": "info",
                    "detail": format!("el step menciona al agente '{name}' (step {j}) sin depends_on[{j}] declarado"),
                }));
            }
        }
    }
    warnings
}

/// Resultado `SkippedStep` honesto: ocupa la posición del step en
/// `results` sin ejecutarlo (mismo patrón que el skip por
/// `stop_on_failure`, pero por dependencia rota).
pub(crate) fn skipped_step_result(
    step: &PipelineStepRequest,
    index: usize,
    base_id: &str,
    fp: &FailurePropagator,
) -> SubagentResult {
    let task_id = step
        .task_id
        .clone()
        .filter(|id| !id.trim().is_empty())
        .unwrap_or_else(|| format!("{base_id}-step-{index}"));
    let agent = step
        .agent_name
        .clone()
        .unwrap_or_else(|| "SkippedStep".to_string());
    let why = failed_dependency(fp, step, index)
        .map(|(d, st)| {
            let st = match st {
                PropagatedTaskState::Failed => "failed",
                PropagatedTaskState::Skipped => "skipped",
                _ => "unresolved",
            };
            format!("step {d} {st}")
        })
        .unwrap_or_else(|| "dependency did not succeed".to_string());
    SubagentResult::failure(task_id, agent, format!("skipped: {why}"), 0)
}

/// Ejecuta un step por el pipeline completo del orchestrator (predictor,
/// cache, feedback :8087) y publica `agent.completed` con `via` en el
/// payload. Devuelve el resultado; el caller actualiza el
/// `FailurePropagator` (complete/fail) — así sequential y parallel
/// comparten la misma semántica de propagación.
pub(crate) async fn run_step_tracked(
    orch: &SubagentOrchestrator,
    step: PipelineStepRequest,
    index: usize,
    base_id: &str,
    via: &str,
) -> SubagentResult {
    // Step marcado no ejecutable por plan_to_pipeline_steps (el contrato
    // del agente no puede satisfacerse con los datos del plan — p.ej.
    // PatchAgent sin edits). Skip honesto: resultado "skipped:" en la
    // posición del step, SIN ejecutar el agente ni publicar
    // agent.completed — mismo tratamiento que una dep rota (los callers
    // hacen fp.fail → los steps dependientes también skipean, y el
    // auto-repair de execute_goal excluye errores "skipped:").
    let non_executable = step
        .parameters
        .as_ref()
        .and_then(|p| p.get("non_executable_reason"))
        .and_then(|v| v.as_str())
        .map(str::to_string);
    let task = step.into_task("workflow", index, base_id);
    if let Some(reason) = non_executable {
        return SubagentResult::failure(
            task.task_id,
            task.agent_name.unwrap_or_else(|| "SkippedStep".to_string()),
            format!("skipped: {reason}"),
            0,
        );
    }
    let task_type = task.task_type.clone();
    let task_id = task.task_id.clone();
    let result = orch.execute(&task).await;
    // Visibilidad: sin este evento los steps de misión/pipeline
    // eran invisibles en /events (parecían stall — F13).
    // publish_agent_outcome reclasifica pending_approval (capability
    // gate) como agent.pending_approval — no descuenta success_rate.
    crate::event_hub::publish_agent_outcome(
        &task_id,
        &result.agent_name,
        &task_type,
        result.success,
        result.error.as_deref(),
        result.execution_time_ms,
        None,
        None,
        Some(serde_json::json!({"via": via})),
    );
    result
}

/// Mergea una sección dentro de `context.context_provenance` sin pisar
/// las demás (broker/results conviven en el mismo objeto).
pub(crate) fn merge_context_provenance(
    ctx: &mut serde_json::Map<String, serde_json::Value>,
    section: &str,
    value: serde_json::Value,
) {
    let prov = ctx
        .entry("context_provenance".to_string())
        .or_insert_with(|| serde_json::json!({}));
    if let serde_json::Value::Object(map) = prov {
        map.insert(section.to_string(), value);
    }
}

/// Provenance del contexto del ContextBrokerAgent: el handoff antes
/// conservaba `assembled_context` pero perdía el estado de degradación
/// (`canonical_degraded`, `web.degraded`) — el step no podía distinguir
/// contexto fresco de contexto degradado (auditoría 2026-12-20).
pub(crate) fn broker_context_provenance(result: &SubagentResult) -> serde_json::Value {
    let canonical_degraded = result
        .result
        .get("canonical_degraded")
        .cloned()
        .unwrap_or(serde_json::Value::Null);
    let web_degraded = result
        .result
        .pointer("/web/degraded")
        .cloned()
        .unwrap_or(serde_json::Value::Null);
    let degraded = canonical_degraded
        .as_str()
        .map(|d| !d.eq_ignore_ascii_case("ok"))
        .unwrap_or(false)
        || web_degraded.as_str().is_some();
    serde_json::json!({
        "source": "ContextBrokerAgent",
        "status": if degraded { "degraded" } else { "ok" },
        "canonical_degraded": canonical_degraded,
        "web_degraded": web_degraded,
        "context_chars": result
            .result
            .get("assembled_context")
            .and_then(|v| v.as_str())
            .map(|s| s.chars().count()),
    })
}

/// Inyecta en `step.context` los resultados de steps ya completados
/// cuando el step declara `context_from_results: true`.
///
/// Tres claves quedan disponibles para el agente:
/// - `previous_results`: array `[{step, agent_name, success, result}]`
///   — result serializado, truncado a ~6000 chars por step.
/// - `assembled_context`: bundle textual truncado (~24k chars) — los
///   agentes LLM (PanelRagAgent mode=llm) lo consumen como prompt base
///   vía `external_ctx`.
/// - `previous_result`: payload `result` del último step completado
///   (paridad con el handoff `context_from_previous` de execute_chain).
///
/// Más `context_provenance.results`: status `absent` (no había
/// productores completados — el step corre a ciegas, honesto), `ok`
/// (todos los resultados entraron completos) o `degraded` (algún
/// productor falló o su resultado fue truncado). El agente y el
/// auditor pueden distinguir handoff sano de handoff parcial.
///
/// Opt-in por step; sin el flag no se toca nada. Resultados fallidos se
/// incluyen marcados con `success:false` — la síntesis debe ver la
/// evidencia completa, no solo los pasos que anduvieron.
pub(crate) fn inject_results_context(
    step: &mut PipelineStepRequest,
    completed: &[(usize, &SubagentResult)],
) {
    const PER_RESULT_CHARS: usize = 6_000;
    const TOTAL_CHARS: usize = 24_000;

    if completed.is_empty() {
        let ctx = step.context.get_or_insert_with(serde_json::Map::new);
        ctx.insert("previous_results".to_string(), serde_json::json!([]));
        merge_context_provenance(
            ctx,
            "results",
            serde_json::json!({
                "status": "absent",
                "sources": 0,
                "note": "context_from_results declarado pero no hay resultados de pasos previos — el step corre sin handoff",
            }),
        );
        return;
    }

    let mut prev = Vec::with_capacity(completed.len());
    let mut bundle = String::new();
    let mut failed_sources: Vec<usize> = Vec::new();
    let mut truncated_sources: Vec<usize> = Vec::new();
    for (i, r) in completed {
        let res_str = serde_json::to_string(&r.result).unwrap_or_default();
        let res_chars = res_str.chars().count();
        let truncated = res_chars > PER_RESULT_CHARS;
        if truncated {
            truncated_sources.push(*i);
        }
        if !r.success {
            failed_sources.push(*i);
        }
        let preview: String = res_str.chars().take(PER_RESULT_CHARS).collect();
        prev.push(serde_json::json!({
            "step": i,
            "agent_name": r.agent_name,
            "success": r.success,
            "error": r.error,
            "result": if truncated {
                serde_json::json!({
                    "_truncated": true,
                    "total_chars": res_chars,
                    "preview": preview,
                })
            } else {
                r.result.clone()
            },
        }));
        if bundle.chars().count() < TOTAL_CHARS {
            bundle.push_str(&format!(
                "=== STEP {}: {} (success={}) ===\n",
                i, r.agent_name, r.success
            ));
            let remaining = TOTAL_CHARS.saturating_sub(bundle.chars().count());
            bundle.extend(res_str.chars().take(remaining));
            bundle.push_str("\n\n");
        }
    }
    let status = if failed_sources.is_empty() && truncated_sources.is_empty() {
        "ok"
    } else {
        "degraded"
    };
    let provenance = serde_json::json!({
        "status": status,
        "sources": completed.len(),
        "failed_sources": failed_sources,
        "truncated_sources": truncated_sources,
    });

    let ctx = step.context.get_or_insert_with(serde_json::Map::new);
    ctx.insert("previous_results".to_string(), serde_json::json!(prev));
    ctx.insert("assembled_context".to_string(), serde_json::json!(bundle));
    if let Some((_, last)) = completed.last() {
        ctx.insert("previous_result".to_string(), last.result.clone());
    }
    merge_context_provenance(ctx, "results", provenance);
}

/// Consulta estratégica al oráculo (:8092 ByeBut Engine) antes de
/// ejecutar un goal: devuelve un briefing corto (enfoque, qué verificar,
/// riesgo principal) que se inyecta como contexto compartido de la
/// misión. Fail-open — cualquier error/timeout devuelve None y el goal
/// corre igual que antes.
async fn oracle_briefing(goal: &str, domain: Option<&str>) -> Option<String> {
    use crate::modules::ollama_client::{OllamaClient, OllamaConfig};
    let client = OllamaClient::new(OllamaConfig {
        model: std::env::var("BYEBUT_ORACLE_MODEL")
            .ok()
            .filter(|m| !m.trim().is_empty())
            .unwrap_or_else(|| "gemini-flash-lite-latest".to_string()),
        timeout: std::time::Duration::from_secs(25),
        ..OllamaConfig::default()
    });
    let system = "Sos el oráculo del swarm ByeBut (plataforma SaaS multi-vertical uruguaya, \
        cobros por Mercado Pago, español rioplatense). Te pasan un goal de misión y respondés \
        en máximo 120 palabras, en español, SIN markdown ni encabezados: (1) el enfoque correcto, \
        (2) qué verificar contra el código real antes de afirmar nada, (3) el mayor riesgo del approach. \
        Sé concreto, escéptico y práctico.";
    let prompt = format!(
        "Goal: {goal}\nDominio: {}",
        domain.unwrap_or("general")
    );
    let out = tokio::time::timeout(
        std::time::Duration::from_secs(30),
        client.generate_with_system(system, &prompt, 400),
    )
    .await
    .ok()?
    .ok()?;
    let out = out.trim();
    if out.is_empty() {
        None
    } else {
        Some(out.chars().take(2_000).collect())
    }
}

/// Techo de contenido que el oráculo puede aportar por archivo.
/// `generate_with_system` admite hasta 4096 tokens por llamada y el
/// transporte corta respuestas >64KB — un archivo grande se genera por
/// CHUNKS (`oracle_file_content_chunked`), cada uno muy por debajo de
/// ambos límites. Este techo es el TOTAL ensamblado, no por llamada.
const ORACLE_CONTENT_MAX_CHARS: usize = 120_000;
/// Tamaño objetivo por chunk (~10K chars ≈ 2.5-3.5K tokens — margen
/// seguro bajo el cap de 4096 tokens y del body de 64KB).
const ORACLE_CHUNK_CHARS: usize = 10_000;
/// Máximo de chunks por archivo (12 × ~10K ≈ 120K chars).
const ORACLE_MAX_CHUNKS: usize = 12;
/// Cola del chunk anterior que se re-inyecta como contexto de
/// continuidad (el modelo no ve lo ya generado si no se la pasamos).
const ORACLE_CHUNK_OVERLAP_CHARS: usize = 800;

fn oracle_client() -> crate::modules::ollama_client::OllamaClient {
    use crate::modules::ollama_client::{OllamaClient, OllamaConfig};
    OllamaClient::new(OllamaConfig {
        model: std::env::var("BYEBUT_ORACLE_MODEL")
            .ok()
            .filter(|m| !m.trim().is_empty())
            .unwrap_or_else(|| "gemini-flash-lite-latest".to_string()),
        timeout: std::time::Duration::from_secs(40),
        ..OllamaConfig::default()
    })
}

/// Quita fences ```...``` cuando envuelven TODA la respuesta — los
/// modelos chicos ignoran "sin markdown" y devuelven el código
/// fenceado; el engine escribiría los backticks al archivo.
fn strip_wrapping_fence(s: &str) -> &str {
    let t = s.trim();
    let Some(rest) = t.strip_prefix("```") else {
        return t;
    };
    // La primera línea post-fence es el lenguaje (```rust) — el
    // contenido arranca después del primer newline.
    let Some(nl) = rest.find('\n') else {
        return t;
    };
    let inner = rest[nl + 1..].trim_end();
    match inner.strip_suffix("```") {
        Some(body) => body.trim(),
        None => t,
    }
}

/// Extrae el payload de contenido del `result` de un agente
/// `content_provider`. Acepta claves directas `{content|markdown|
/// document|text|body}`, `{edits|patches}`, `{ops|operations}` y la
/// forma `{files:[{path, content}]}` (un archivo → `content`, varios →
/// `ops` write). También mira `result.result` anidado.
fn extract_provider_payload(
    result: &serde_json::Value,
) -> Option<serde_json::Map<String, serde_json::Value>> {
    let candidates = [result.clone(), result.get("result").cloned().unwrap_or(serde_json::Value::Null)];
    for cand in &candidates {
        if let Some(files) = cand.get("files").and_then(|v| v.as_array()) {
            if files.len() == 1 {
                let f = &files[0];
                if let Some(content) = f.get("content").and_then(|v| v.as_str()) {
                    if !content.trim().is_empty() {
                        let mut m = serde_json::Map::new();
                        m.insert("content".to_string(), serde_json::json!(content));
                        if let Some(fp) = f.get("path").or_else(|| f.get("file_path")).and_then(|v| v.as_str()) {
                            m.insert("file_path".to_string(), serde_json::json!(fp));
                        }
                        return Some(m);
                    }
                }
            } else if files.len() > 1 {
                let ops: Vec<serde_json::Value> = files
                    .iter()
                    .filter_map(|f| {
                        let path = f.get("path").or_else(|| f.get("file_path")).and_then(|v| v.as_str())?;
                        let content = f.get("content").and_then(|v| v.as_str())?;
                        Some(serde_json::json!({
                            "op": "write", "path": path, "content": content,
                            "mode": f.get("mode").cloned().unwrap_or(serde_json::json!("Overwrite")),
                        }))
                    })
                    .collect();
                if ops.len() == files.len() && !ops.is_empty() {
                    let mut m = serde_json::Map::new();
                    m.insert("ops".to_string(), serde_json::json!(ops));
                    return Some(m);
                }
            }
        }
        for key in ["content", "markdown", "document", "text", "body"] {
            if let Some(s) = cand.get(key).and_then(|v| v.as_str()) {
                if !s.trim().is_empty() {
                    let mut m = serde_json::Map::new();
                    m.insert("content".to_string(), serde_json::json!(s));
                    return Some(m);
                }
            }
        }
        for key in ["edits", "patches"] {
            if let Some(edits) = cand.get(key) {
                let ok = edits.as_array().map(|a| !a.is_empty()).unwrap_or(matches!(edits, serde_json::Value::Object(_)));
                if ok {
                    let mut m = serde_json::Map::new();
                    m.insert("edits".to_string(), edits.clone());
                    return Some(m);
                }
            }
        }
        for key in ["ops", "operations"] {
            if let Some(ops) = cand.get(key).and_then(|v| v.as_array()) {
                if !ops.is_empty() {
                    let mut m = serde_json::Map::new();
                    m.insert("ops".to_string(), serde_json::json!(ops));
                    return Some(m);
                }
            }
        }
    }
    None
}

/// Oráculo :8092 generando el contenido COMPLETO de un archivo para un
/// step escritor. Dos caminos:
///   - Plan de 1 chunk → una sola llamada (archivos chicos, ~comportamiento
///     histórico).
///   - Plan de N>1 chunks → generación secuencial: cada llamada produce
///     ~ORACLE_CHUNK_CHARS chars y recibe la cola del chunk anterior como
///     contexto de continuidad. El total queda bajo
///     ORACLE_CONTENT_MAX_CHARS.
/// Devuelve None ante cualquier fallo, timeout, output vacío o contenido
/// que excede el techo — el caller deja el step en `non_executable`
/// honesto en vez de escribir un archivo truncado.
async fn oracle_file_content(
    file_path: &str,
    instruction: &str,
    briefing: Option<&str>,
    manifest: Option<&str>,
) -> Option<String> {
    let chunks = oracle_plan_chunks(file_path, instruction, briefing).await;
    match chunks {
        Some(1) | None => {
            oracle_file_content_single(file_path, instruction, briefing, manifest).await
        }
        Some(n) => {
            oracle_file_content_chunked(file_path, instruction, briefing, manifest, n).await
        }
    }
}

/// Pregunta al oráculo cuántas partes necesita el archivo. Fail-open a
/// `None` → el caller usa el camino single-shot (comportamiento previo).
async fn oracle_plan_chunks(
    file_path: &str,
    instruction: &str,
    briefing: Option<&str>,
) -> Option<usize> {
    let client = oracle_client();
    let system = "Sos el planificador del oráculo escritor ByeBut. Respondés SOLO \
        un objeto JSON {\"chunks\": N} — sin fences ni texto extra. N es la \
        cantidad de partes de ~10.000 caracteres necesarias para el archivo \
        completo pedido (1 si entra en una sola respuesta, máximo 12).";
    let mut prompt = format!("Archivo: {file_path}\nInstrucción: {instruction}");
    if let Some(b) = briefing {
        prompt.push_str(&format!("\nBriefing del oráculo: {b}"));
    }
    let out = tokio::time::timeout(
        std::time::Duration::from_secs(30),
        client.generate_with_system(system, &prompt, 64),
    )
    .await
    .ok()?
    .ok()?;
    let t = strip_wrapping_fence(&out);
    let start = t.find('{')?;
    let end = t.rfind('}')?;
    let parsed: serde_json::Value = serde_json::from_str(&t[start..=end]).ok()?;
    let n = parsed.get("chunks")?.as_u64()? as usize;
    if n == 0 {
        return None;
    }
    Some(n.min(ORACLE_MAX_CHUNKS))
}

/// Guardia anti-degeneración: si el "contenido" devuelto es solo eco del
/// prompt (todas las líneas aparecen literalmente en la ruta, la
/// instrucción o el briefing), el modelo no generó nada — típicamente
/// cuando el goal lista varios archivos y el oráculo responde con esa
/// lista en vez del contenido. Devolver `true` hace que el caller caiga
/// al fallback de `edits` o a un non_executable honesto en vez de
/// escribir basura en disco.
fn oracle_content_is_echo(
    content: &str,
    instruction: &str,
    briefing: Option<&str>,
    file_path: &str,
) -> bool {
    // Solo aplica a salidas chicas: un archivo legítimo grande no puede
    // ser eco del prompt por definición de tamaño.
    if content.chars().count() > 4_000 {
        return false;
    }
    let haystack = format!(
        "{file_path}\n{instruction}\n{}",
        briefing.unwrap_or("")
    );
    let lines: Vec<&str> = content
        .lines()
        .map(|l| l.trim())
        .filter(|l| l.chars().count() >= 3)
        .collect();
    !lines.is_empty() && lines.iter().all(|l| haystack.contains(l))
}

/// Camino histórico: una sola llamada `generate_with_system` (4096
/// tokens ≈ 12-16K chars de texto real). El resultado se valida contra
/// el techo total — si el modelo truncó por num_predict el contenido
/// queda por debajo del techo y se escribe igual (comportamiento
/// previo, honesto vía verify del engine).
async fn oracle_file_content_single(
    file_path: &str,
    instruction: &str,
    briefing: Option<&str>,
    manifest: Option<&str>,
) -> Option<String> {
    let client = oracle_client();
    let system = "Sos el oráculo escritor del swarm ByeBut. Te dan la ruta de un archivo \
        y una instrucción; respondés SOLO con el contenido completo y final del \
        archivo, sin fences de markdown, sin explicaciones y sin comentarios \
        meta. Si la instrucción pide editar un archivo existente, devolvé el \
        archivo COMPLETO ya modificado (no un diff). Si se te da un IMPORT \
        MANIFEST, respetalo estrictamente: solo imports de la lista o rutas \
        relativas reales.";
    let mut prompt = format!("Archivo: {file_path}\nInstrucción: {instruction}");
    if let Some(b) = briefing {
        prompt.push_str(&format!("\nBriefing del oráculo: {b}"));
    }
    if let Some(m) = manifest {
        prompt.push_str(&format!("\n{m}"));
    }
    let out = tokio::time::timeout(
        std::time::Duration::from_secs(45),
        client.generate_with_system(system, &prompt, 4_096),
    )
    .await
    .ok()?
    .ok()?;
    let content = strip_wrapping_fence(&out);
    if content.trim().is_empty() || content.chars().count() > ORACLE_CONTENT_MAX_CHARS {
        return None;
    }
    if oracle_content_is_echo(&content, instruction, briefing, file_path) {
        tracing::warn!(
            "oracle_file_content_single: contenido degenerado (eco del prompt) para {file_path} — rechazado"
        );
        return None;
    }
    Some(content.to_string())
}

/// Generación por chunks: N llamadas secuenciales, cada una produce una
/// fracción del archivo. La cola del contenido acumulado (~800 chars) se
/// re-inyecta en el prompt del chunk siguiente para continuidad — sin
/// eso cada parte arrancaría de cero y el archivo soldado sería
/// incoherente. Cualquier chunk vacío/fallido aborta todo (None): un
/// archivo con un hueco es peor que un non_executable honesto.
async fn oracle_file_content_chunked(
    file_path: &str,
    instruction: &str,
    briefing: Option<&str>,
    manifest: Option<&str>,
    total_chunks: usize,
) -> Option<String> {
    let client = oracle_client();
    let system = "Sos el oráculo escritor del swarm ByeBut, trabajando por partes. \
        Te dan la ruta de un archivo, la instrucción y la parte i/N que te \
        toca escribir. Respondés SOLO con el contenido de ESTA parte — sin \
        fences, sin numeración, sin explicar qué sigue. Mantené el estilo y \
        las decisiones del contenido previo que se te muestra. Si se te da un \
        IMPORT MANIFEST, respetalo estrictamente.";
    let mut assembled = String::with_capacity(total_chunks * ORACLE_CHUNK_CHARS);
    for i in 1..=total_chunks {
        let mut prompt = format!(
            "Archivo: {file_path}\nInstrucción: {instruction}\nParte: {i}/{total_chunks}"
        );
        if let Some(b) = briefing {
            prompt.push_str(&format!("\nBriefing del oráculo: {b}"));
        }
        if let Some(m) = manifest {
            prompt.push_str(&format!("\n{m}"));
        }
        if !assembled.is_empty() {
            // Cola del chunk anterior como contexto de continuidad.
            let tail: String = assembled
                .chars()
                .rev()
                .take(ORACLE_CHUNK_OVERLAP_CHARS)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect();
            prompt.push_str(&format!("\nContenido ya escrito (cola):\n{tail}"));
        }
        let out = tokio::time::timeout(
            std::time::Duration::from_secs(60),
            client.generate_with_system(system, &prompt, 3_500),
        )
        .await
        .ok()?
        .ok()?;
        let chunk = strip_wrapping_fence(&out);
        if chunk.trim().is_empty() {
            tracing::warn!(
                "oracle_file_content_chunked: chunk {i}/{total_chunks} vacío para {file_path} — abortando"
            );
            return None;
        }
        assembled.push_str(chunk.trim_end());
        assembled.push('\n');
        if assembled.chars().count() > ORACLE_CONTENT_MAX_CHARS {
            tracing::warn!(
                "oracle_file_content_chunked: {file_path} supera ORACLE_CONTENT_MAX_CHARS en chunk {i}"
            );
            return None;
        }
    }
    let content = assembled.trim().to_string();
    if content.is_empty() {
        return None;
    }
    if oracle_content_is_echo(&content, instruction, briefing, file_path) {
        tracing::warn!(
            "oracle_file_content_chunked: contenido degenerado (eco del prompt) para {file_path} — rechazado"
        );
        return None;
    }
    Some(content)
}

/// Extracto del archivo objetivo para grounding del oráculo. Sin ver el
/// contenido real, `oracle_patch_edits` alucina anchors `search` que no
/// existen → el engine rechaza por match-unique. `workspace` = root
/// preferido del step (multi-repo): los paths relativos se resuelven
/// PRIMERO contra él — sin esto un goal multi-repo podía excerptar el
/// archivo del repo equivocado (mismo `server/app.ts` existe en ByeBut
/// y AbisaliS). Se leen hasta ~24K chars: archivo chico entero; grande →
/// head+tail con marcador de truncado.
fn oracle_file_excerpt_in(file_path: &str, workspace: Option<&str>) -> Option<String> {
    use crate::subagents::workspace_registry::WorkspaceRegistry;
    const EXCERPT_HEAD: usize = 18_000;
    const EXCERPT_TAIL: usize = 6_000;
    let registry = WorkspaceRegistry::shared();
    let mut candidates: Vec<std::path::PathBuf> = Vec::new();
    if let Some(root) = workspace.and_then(|w| registry.resolve(Some(w)).ok()) {
        candidates.push(root.join(file_path));
    }
    candidates.push(std::path::PathBuf::from(file_path));
    for name in registry.names() {
        if let Ok(root) = registry.resolve(Some(&name)) {
            candidates.push(root.join(file_path));
        }
    }
    candidates.dedup();
    for cand in candidates {
        let Ok(meta) = std::fs::metadata(&cand) else { continue };
        if !meta.is_file() {
            continue;
        }
        let Ok(raw) = std::fs::read(&cand) else { continue };
        let text = String::from_utf8_lossy(&raw);
        let total = text.chars().count();
        if total <= EXCERPT_HEAD + EXCERPT_TAIL {
            return Some(text.to_string());
        }
        let head: String = text.chars().take(EXCERPT_HEAD).collect();
        let tail: String = text
            .chars()
            .rev()
            .take(EXCERPT_TAIL)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect();
        return Some(format!("{head}\n...[TRUNCADO: {total} chars totales]...\n{tail}"));
    }
    None
}

/// Oráculo :8092 generando edits `{search, replace}` para PatchAgent.
/// Exige JSON estricto — un patch malformado se descarta (None) y el
/// step cae en non_executable antes que arriesgar una corrupción.
/// `excerpt` = contenido real del archivo (ver `oracle_file_excerpt`):
/// los anchors `search` deben copiarse EXACTOS del extracto.
pub async fn oracle_patch_edits(
    file_path: &str,
    instruction: &str,
    briefing: Option<&str>,
    excerpt: Option<&str>,
    manifest: Option<&str>,
) -> Option<serde_json::Value> {
    let client = oracle_client();
    let system = "Sos el oráculo parcheador del swarm ByeBut. Respondés SOLO un \
        objeto JSON válido con la forma {\"edits\":[{\"search\":\"texto exacto\",\
        \"replace\":\"texto nuevo\"}]} — sin fences, sin explicaciones. Cada \
        'search' debe ser un fragmento EXACTO y único copiado del contenido \
        del archivo que se te muestra (nunca inventado). Si se te da un \
        IMPORT MANIFEST, los imports nuevos del 'replace' deben respetarlo.";
    let mut prompt = format!("Archivo: {file_path}\nInstrucción: {instruction}");
    if let Some(b) = briefing {
        prompt.push_str(&format!("\nBriefing del oráculo: {b}"));
    }
    if let Some(ex) = excerpt {
        prompt.push_str(&format!("\nContenido actual del archivo:\n{ex}"));
    }
    if let Some(m) = manifest {
        prompt.push_str(&format!("\n{m}"));
    }
    // Hasta 2 intentos: el segundo lleva el detalle de por qué se rechazó
    // el primero (JSON malformado o anchors `search` que no existen en el
    // archivo). Sin este feedback el oráculo repite el mismo error — el
    // engine exige match único y el repair loop reintentaría edits
    // idénticos porque ningún writer lee `repair_errors`.
    for attempt in 0..2 {
        let out = match tokio::time::timeout(
            std::time::Duration::from_secs(45),
            client.generate_with_system(system, &prompt, 2_048),
        )
        .await
        {
            Ok(Ok(o)) => o,
            _ => return None,
        };
        let t = strip_wrapping_fence(&out);
        let (Some(start), Some(end)) = (t.find('{'), t.rfind('}')) else {
            if attempt == 0 {
                prompt.push_str("\n\nRECHAZADO: la respuesta anterior no era JSON válido.");
                continue;
            }
            return None;
        };
        if end <= start {
            if attempt == 0 {
                prompt.push_str("\n\nRECHAZADO: la respuesta anterior no era JSON válido.");
                continue;
            }
            return None;
        }
        let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&t[start..=end]) else {
            if attempt == 0 {
                prompt.push_str("\n\nRECHAZADO: la respuesta anterior no era JSON válido.");
                continue;
            }
            return None;
        };
        let Some(edits) = parsed.get("edits").or_else(|| parsed.get("patches")) else {
            if attempt == 0 {
                prompt.push_str("\n\nRECHAZADO: falta la clave \"edits\" con un array.");
                continue;
            }
            return None;
        };
        let Some(arr) = edits.as_array() else {
            if attempt == 0 {
                prompt.push_str("\n\nRECHAZADO: \"edits\" debe ser un array.");
                continue;
            }
            return None;
        };
        if arr.is_empty() || arr.len() > 20 {
            return None;
        }
        fn search_of<'a>(e: &'a serde_json::Value) -> &'a str {
            e.get("search")
                .or_else(|| e.get("find"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
        }
        let valid = arr.iter().all(|e| {
            !search_of(e).is_empty()
                && e.get("replace")
                    .or_else(|| e.get("replace_with"))
                    .or_else(|| e.get("new"))
                    .and_then(|v| v.as_str())
                    .is_some()
        });
        if !valid {
            if attempt == 0 {
                prompt.push_str(
                    "\n\nRECHAZADO: cada edit debe tener {\"search\":\"...\",\"replace\":\"...\"}.",
                );
                continue;
            }
            return None;
        }
        // Anchor check: cada `search` debe aparecer EXACTAMENTE una vez en
        // el contenido real — el engine rechaza matches 0 o >1. Solo se
        // valida cuando el excerpt es el archivo completo (sin truncar);
        // en archivos grandes un anchor legítimo puede caer en la parte
        // elidida y el engine da el veredicto final.
        if let Some(ex) = excerpt {
            if !ex.contains("[TRUNCADO") {
                let bad: Vec<String> = arr
                    .iter()
                    .map(search_of)
                    .filter(|s| !s.is_empty() && ex.matches(*s).count() != 1)
                    .map(str::to_string)
                    .collect();
                if !bad.is_empty() {
                    if attempt == 0 {
                        prompt.push_str(&format!(
                            "\n\nRECHAZADO: estos search no aparecen exactamente una vez \
                             en el archivo (copialos TEXTUAL, con la indentación real): {bad:?}"
                        ));
                        continue;
                    }
                    return None;
                }
            }
        }
        // Devolver el array pelado — los call sites lo insertan como
        // `parameters.edits`. Envolverlo en {"edits": ...} acá producía
        // {"edits": {"edits": [...]}} y PatchAgent rechazaba cada edit.
        return Some(edits.clone());
    }
    None
}

/// Los agentes productores (CodeGenerationAgent y cualquier contrato con
/// `parameters.instruction`) NO leen `task.context` — su prompt se arma
/// solo desde la instrucción. Sin esta propagación el step que escribe el
/// entregable ignora el conocimiento de los pasos anteriores aunque
/// `context_from_results` lo haya inyectado en context. Se agrega un
/// bloque acotado (~8k chars) al final de `instruction` — el codegen
/// trunca por presupuesto de prompt si no entra.
fn propagate_results_to_instruction(step: &mut PipelineStepRequest) {
    const MAX_CHARS: usize = 12_000;
    // Digest de evidencia curado: assembled_context es un dump JSON
    // crudo con metadata de predicción (agent_performance_prediction,
    // stage_timings…) — el escritor LLM se pierde en el ruido. Se
    // extraen solo los campos con sustancia de cada resultado.
    let Some(ctx) = step.context.as_ref() else { return };
    let Some(prev) = ctx.get("previous_results").and_then(|v| v.as_array()) else {
        return;
    };
    if prev.is_empty() {
        return;
    }
    let mut digest = String::new();
    for entry in prev {
        let agent = entry.get("agent_name").and_then(|v| v.as_str()).unwrap_or("?");
        let success = entry.get("success").and_then(|v| v.as_bool()).unwrap_or(false);
        let result = entry.get("result").cloned().unwrap_or(serde_json::Value::Null);
        digest.push_str(&format!("=== {agent} (success={success}) ===\n"));
        if let serde_json::Value::Object(map) = &result {
            // Quitar claves de metadata/predicción — no son evidencia.
            const NOISE: &[&str] = &[
                "agent_performance_prediction", "agent_selection_mode",
                "stage_timings_ms", "prediction_metadata", "next_steps",
                "context_lines", "inspection",
            ];
            let clean: serde_json::Map<String, serde_json::Value> = map
                .iter()
                .filter(|(k, _)| !NOISE.contains(&k.as_str()))
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect();
            let s = serde_json::to_string(&serde_json::Value::Object(clean))
                .unwrap_or_default();
            digest.extend(s.chars().take(4_000));
        } else {
            digest.extend(serde_json::to_string(&result).unwrap_or_default().chars().take(4_000));
        }
        digest.push_str("\n\n");
        if digest.chars().count() > MAX_CHARS {
            break;
        }
    }
    let truncated: String = digest.chars().take(MAX_CHARS).collect();
    if let Some(params) = step.parameters.as_mut() {
        if let Some(serde_json::Value::String(inst)) = params.get_mut("instruction") {
            // El task_id (único por misión+step) actúa como nonce: sin él
            // el LLM sidecar (:8092) sirve respuestas cacheadas de
            // misiones anteriores con prompts casi idénticos — los docs
            // salían byte-idénticos (goal 9c70dde3). Los retries del
            // repair loop conservan el mismo task_id → siguen pegando
            // cache (ahorra tokens en reintentos idénticos).
            let nonce = step.task_id.as_deref().unwrap_or("step");
            inst.push_str(&format!(
                "\n\n--- EVIDENCIA DE PASOS ANTERIORES (usar como fuente, citar archivos) [misión {nonce}] ---\n"
            ));
            inst.push_str(&truncated);
        }
        // Evidence files REALES: el digest solo cita rutas que el
        // escritor no puede abrir — sin evidencia adjunta rellena con
        // conocimiento genérico del modelo (goal 9c70dde3: docs
        // byte-idénticos a la corrida anterior por cache hit del LLM
        // sidecar). Se extraen paths existentes del repo desde los
        // resultados previos y se pasan como `evidence_files` del
        // request — el codegen los embebe como contexto read-only.
        if step.agent_name.as_deref() == Some("CodeGenerationAgent")
            && !params.contains_key("evidence_files")
        {
            let allowed: Vec<String> = params
                .get("allowed_files")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|it| it.get("path").and_then(|p| p.as_str()).map(str::to_string))
                        .collect()
                })
                .unwrap_or_default();
            let paths = collect_evidence_paths(prev, &allowed);
            if !paths.is_empty() {
                params.insert("evidence_files".to_string(), serde_json::json!(paths));
            }
        }
    }
}

/// Extrae rutas de archivo reales mencionadas en los resultados de
/// pasos anteriores (matches del inspector, análisis, etc.) y las
/// devuelve como candidatas a `evidence_files` del codegen: rutas
/// relativas al repo root, existentes en disco, extensión conocida y
/// tamaño acotado (presupuesto del prompt de 64KB). Excluye los paths
/// que el step mismo va a escribir y deduplica.
fn collect_evidence_paths(
    prev: &[serde_json::Value],
    allowed: &[String],
) -> Vec<String> {
    const EXTS: &[&str] = &[
        "rs", "ts", "tsx", "js", "jsx", "py", "md", "json", "toml",
        "yaml", "yml", "sql", "html", "css",
    ];
    const MAX_FILE: u64 = 6 * 1024;
    const MAX_FILES: usize = 4;
    let repo_root = std::fs::canonicalize(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."),
    )
    .unwrap_or_else(|_| std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."));
    let root_str = repo_root.to_string_lossy().replace('\\', "/");
    let root_str = root_str.strip_prefix("//?/").unwrap_or(&root_str).to_string();
    let root_lower = root_str.trim_end_matches('/').to_lowercase();

    let normalize = |s: &str| -> Option<String> {
        let t = s
            .trim()
            .trim_matches(|c| c == '"' || c == '\'' || c == '`')
            .replace('\\', "/");
        if t.is_empty() || t.len() > 180 || t.contains(char::is_whitespace) {
            return None;
        }
        // Absoluta dentro del repo → relativizar; absoluta fuera o URL → fuera.
        let lower = t.to_lowercase();
        let rel = if lower.starts_with(&(root_lower.clone() + "/")) {
            t[root_str.trim_end_matches('/').len() + 1..].to_string()
        } else if t.starts_with('/') || t.contains("://") || t.starts_with("~") {
            return None;
        } else {
            t
        };
        if rel.contains("..") {
            return None;
        }
        let last = rel.rsplit('/').next()?;
        let ext = last.rsplit('.').next()?;
        if !EXTS.contains(&ext) {
            return None;
        }
        // Nombre tipo "foo.bar.baz" sin nombre real → no es path.
        if last.rsplit('.').nth(1).map(|n| n.is_empty()).unwrap_or(true) {
            return None;
        }
        Some(rel)
    };

    let mut seen = std::collections::HashSet::new();
    let mut out: Vec<String> = Vec::new();
    let mut stack: Vec<&serde_json::Value> = prev.iter().collect();
    'outer: while let Some(v) = stack.pop() {
        match v {
            serde_json::Value::String(s) => {
                // Un path es corto y sin caracteres de prosa/json.
                if s.len() > 200 || s.contains(['{', '}', '"', '\n']) {
                    continue;
                }
                let Some(rel) = normalize(s) else { continue };
                if allowed.iter().any(|a| a == &rel) || seen.contains(&rel) {
                    continue;
                }
                let Ok(meta) = std::fs::metadata(repo_root.join(&rel)) else {
                    continue;
                };
                if !meta.is_file() || meta.len() > MAX_FILE {
                    continue;
                }
                seen.insert(rel.clone());
                out.push(rel);
                if out.len() >= MAX_FILES {
                    break 'outer;
                }
            }
            serde_json::Value::Array(a) => stack.extend(a.iter()),
            serde_json::Value::Object(m) => stack.extend(m.values()),
            _ => {}
        }
    }
    out
}

/// Resumen agregado de una corrida de pipeline.
///
/// Los steps "skipped:" (non_executable honesto, dep rota) no son
/// fallos del agente ni del objetivo: el plan pidió algo que no puede
/// correr, pero los steps que SÍ ejecutaron pueden haber entregado.
/// `all_succeeded` exige que todo step ejecutable haya salido bien y
/// que haya habido al menos uno — un plan 100% skipeado es fracaso.
fn pipeline_summary(results: &[SubagentResult], elapsed_ms: u128) -> serde_json::Value {
    let total = results.len();
    let succeeded = results.iter().filter(|r| r.success).count();
    let skipped = results
        .iter()
        .filter(|r| !r.success && r.error.as_deref().unwrap_or("").starts_with("skipped:"))
        .count();
    let executed = total - skipped;
    serde_json::json!({
        "total_steps": total,
        "succeeded": succeeded,
        "failed": total - succeeded - skipped,
        "skipped": skipped,
        "duration_ms": elapsed_ms,
        "all_succeeded": succeeded == executed && executed > 0,
    })
}

impl SubagentOrchestrator {
    /// Cadena de providers de contenido para steps escritores.
    ///
    /// PatchAgent/Writer NUNCA inventan contenido: si el plan no trajo
    /// `edits`/`content`/`ops`/`operations`, el step cae en
    /// `non_executable` honesto. Esta pasada intenta resolver el
    /// contenido faltante ANTES, en orden:
    ///   1. `parameters.content_provider` — nombre de un agente del
    ///      registry que debe devolver el payload (content/edits/ops)
    ///      en su `result` (ver `extract_provider_payload`).
    ///   2. Oráculo :8092 — `oracle_file_content` para writers,
    ///      `oracle_patch_edits` para PatchAgent.
    ///
    /// El provider solo APORTA bytes: la escritura sigue pasando por
    /// WriteEngine con sus gates (verify, post_write_gate, dry_run,
    /// backups, rollback). Cualquier fallo deja el step como estaba.
    /// Opt-out: `BYEBUT_WRITE_CONTENT=off`.
    pub(crate) async fn resolve_write_content_providers(
        &self,
        steps: &mut [PipelineStepRequest],
        base_id: &str,
        goal: &str,
    ) {
        let enabled = std::env::var("BYEBUT_WRITE_CONTENT")
            .map(|v| {
                !matches!(
                    v.trim().to_ascii_lowercase().as_str(),
                    "0" | "off" | "false" | "no"
                )
            })
            .unwrap_or(true);
        if !enabled {
            return;
        }
        // Targets de TODOS los writers del plan (computado una vez antes
        // del loop mutable): si un archivo va a ser reescrito por otro
        // step, su contenido en disco es la versión VIEJA — usarlo como
        // "referencia" le enseña al oráculo el bug que estamos corrigiendo
        // (pasó en goal 782fabb2: el test roto con supertest quedó como
        // excerpt de referencia para el step hermano).
        let writer_targets: std::collections::HashSet<String> = steps
            .iter()
            .filter(|s| {
                s.agent_name
                    .as_deref()
                    .map(agent_is_writer)
                    .unwrap_or(false)
            })
            .filter_map(|s| {
                s.parameters
                    .as_ref()
                    .and_then(|p| p.get("file_path"))
                    .and_then(|v| v.as_str())
                    .map(str::to_string)
            })
            .collect();
        for (i, step) in steps.iter_mut().enumerate() {
            let agent = step.agent_name.clone().unwrap_or_default();
            let is_patch = agent == "PatchAgent";
            let is_writer = matches!(
                agent.as_str(),
                "DocumentWriterAgent" | "WorkspaceWriterAgent"
            );
            if !is_patch && !is_writer {
                continue;
            }
            // ¿Ya tiene contenido ejecutable? (ops unificadas, edits de
            // patch, o content de escritura total — con aliases).
            let satisfied = step.parameters.as_ref().is_some_and(|p| {
                p.contains_key("ops")
                    || p.contains_key("operations")
                    || ["edits", "patches"].iter().any(|k| {
                        p.get(*k)
                            .and_then(|v| v.as_array())
                            .map(|a| !a.is_empty())
                            .unwrap_or(false)
                    })
                    || ["content", "content_markdown", "body", "text", "document"]
                        .iter()
                        .any(|k| {
                            p.get(*k)
                                .and_then(|v| v.as_str())
                                .map(|s| !s.trim().is_empty())
                                .unwrap_or(false)
                        })
            });
            if satisfied {
                continue;
            }

            // Contexto disponible para el provider: briefing del
            // oráculo si el goal lo trajo + resultados previos.
            let briefing = step
                .context
                .as_ref()
                .and_then(|c| c.get("oracle_briefing"))
                .and_then(|v| v.as_str())
                .map(str::to_string);
            let instruction = step
                .parameters
                .as_ref()
                .and_then(|p| {
                    p.get("instruction")
                        .or_else(|| p.get("step_description"))
                        .or_else(|| p.get("description"))
                        .and_then(|v| v.as_str())
                })
                .unwrap_or("")
                .to_string();
            let file_path = step
                .parameters
                .as_ref()
                .and_then(|p| p.get("file_path"))
                .and_then(|v| v.as_str())
                .map(str::to_string);

            // Contexto de reparación (BEC P0-3): si el step es un retry
            // del repair loop, `repair_errors` (JSON estructurado) trae
            // el resumen del fallo de verificación. Sin esto el oráculo
            // regenera el MISMO contenido y el verify falla idéntico —
            // el retry era determinista y no aprendía del error.
            let repair_hint = step
                .parameters
                .as_ref()
                .and_then(|p| p.get("repair_errors"))
                .map(|v| {
                    let round = v.get("round").and_then(|r| r.as_u64()).unwrap_or(0);
                    let summary = v
                        .get("summary")
                        .and_then(|s| s.as_str())
                        .or_else(|| v.as_str())
                        .unwrap_or("")
                        .chars()
                        .take(1_500)
                        .collect::<String>();
                    format!(
                        "\n\nREPARACIÓN (ronda {round}): la verificación anterior RECHAZÓ este contenido. Errores:\n{summary}\nCorregí los imports, rutas y tipos señalados — no repitas el mismo contenido."
                    )
                })
                .filter(|s| s.len() > 40);
            let repair_hint = repair_hint.as_deref().unwrap_or("");

            let mut resolved: Option<serde_json::Map<String, serde_json::Value>> = None;

            // Contexto del goal para el oráculo: la descripción del step
            // la genera el planner y puede perder las prohibiciones y el
            // archivo de patrón que el GOAL sí declara ("seguí el patrón
            // de api.test.ts", "PROHIBIDO supertest"). Sin el goal el
            // oráculo alucina imports — visto en goal 782fabb2 donde
            // regeneró los tests con 'supertest'+'../index' pese a las
            // prohibiciones explícitas del goal.
            let goal_hint: String = goal.chars().take(800).collect();
            let oracle_instruction = if instruction.trim().is_empty() {
                format!("{goal_hint}{repair_hint}")
            } else {
                format!("{goal_hint}\n\n{instruction}{repair_hint}")
            };

            // Provider 1: agente explícito vía `content_provider`.
            let provider = step
                .parameters
                .as_ref()
                .and_then(|p| p.get("content_provider"))
                .and_then(|v| v.as_str())
                .map(str::to_string);
            if let Some(provider_name) = provider {
                let mut tp = HashMap::new();
                let target_desc = file_path
                    .as_deref()
                    .unwrap_or("(sin ruta — inferila de la instrucción)");
                tp.insert(
                    "instruction".to_string(),
                    serde_json::json!(format!(
                        "Generá el contenido pedido para el archivo {target_desc}. {instruction}{repair_hint}"
                    )),
                );
                if let Some(fp) = &file_path {
                    tp.insert("file_path".to_string(), serde_json::json!(fp));
                }
                tp.insert(
                    "content_kind".to_string(),
                    serde_json::json!(if is_patch { "patch_edits" } else { "full_content" }),
                );
                let provider_task = Task {
                    task_id: format!("{base_id}-content-{i}"),
                    task_type: "content_generation".to_string(),
                    parameters: tp,
                    context: step.context.as_ref().map(|m| {
                        m.iter().map(|(k, v)| (k.clone(), v.clone())).collect()
                    }),
                    required_capability: None,
                    agent_name: Some(provider_name.clone()),
                };
                let pres = self
                    .execute_for_agent(&provider_task, Some(&provider_name))
                    .await;
                if pres.success {
                    resolved = extract_provider_payload(&pres.result);
                }
                if resolved.is_none() {
                    tracing::warn!(
                        "goal step {i}: content_provider '{provider_name}' no devolvió payload usable"
                    );
                }
            }

            // Provider 2: oráculo :8092.
            if resolved.is_none() {
                // Grounding del oráculo: sin excerpts del repo el LLM
                // inventa imports y patrones que no existen (el test que
                // escribió WorkspaceWriterAgent importó 'supertest' y
                // '@jest/globals' — paquetes ausentes en AbisaliS, dos
                // rondas de verify fallidas). Adjuntamos excerpts
                // acotados de los archivos que la instrucción referencia
                // ("mirá api.test.ts"), resueltos contra el workspace
                // DEL STEP — nunca cross-repo.
                let step_ws = step.parameters.as_ref().and_then(|p| {
                    p.get("workspace")
                        .or_else(|| p.get("target_workspace"))
                        .and_then(|v| v.as_str())
                        .map(str::to_string)
                });
                let mut grounded = briefing.clone().unwrap_or_default();
                if let Some(files) =
                    infer_allowed_files_cap(goal, &instruction, 12)
                {
                    if let Some(arr) = files.as_array() {
                        let mut budget = 16_000usize;
                        let mut taken = 0usize;
                        for item in arr.iter() {
                            if budget < 2_000 || taken >= 6 {
                                break;
                            }
                            let Some(p) =
                                item.get("path").and_then(|v| v.as_str())
                            else {
                                continue;
                            };
                            if file_path.as_deref() == Some(p)
                                || writer_targets.contains(p)
                            {
                                continue;
                            }
                            let Some(ex) =
                                oracle_file_excerpt_in(p, step_ws.as_deref())
                            else {
                                continue;
                            };
                            let take = ex.chars().count().min(5_000).min(budget);
                            let excerpt: String = ex.chars().take(take).collect();
                            budget = budget.saturating_sub(take);
                            taken += 1;
                            grounded.push_str(&format!(
                                "\n\n--- Referencia: {p} ---\n{excerpt}"
                            ));
                        }
                    }
                }
                let b = if grounded.trim().is_empty() {
                    None
                } else {
                    Some(grounded.as_str())
                };
                if is_patch {
                    if let Some(fp) = file_path.as_deref() {
                        let excerpt = oracle_file_excerpt_in(fp, step_ws.as_deref());
                        // Sin excerpt el archivo no existe o no es
                        // legible — el oráculo inventaría anchors `search`
                        // y el engine aborta con "patch requiere archivo
                        // existente". Mejor non_executable honesto.
                        if excerpt.is_some() {
                            let manifest = crate::subagents::import_manifest::manifest_for_file(
                                fp,
                                step_ws.as_deref(),
                            );
                            if let Some(edits) = oracle_patch_edits(
                                fp,
                                &oracle_instruction,
                                b,
                                excerpt.as_deref(),
                                manifest.as_deref(),
                            )
                            .await
                            {
                                let mut m = serde_json::Map::new();
                                m.insert("edits".to_string(), edits);
                                resolved = Some(m);
                            }
                        }
                    }
                } else if let Some(fp) = file_path.as_deref() {
                    let manifest = crate::subagents::import_manifest::manifest_for_file(
                        fp,
                        step_ws.as_deref(),
                    );
                    if let Some(content) =
                        oracle_file_content(fp, &oracle_instruction, b, manifest.as_deref()).await
                    {
                        let mut m = serde_json::Map::new();
                        m.insert("content".to_string(), serde_json::json!(content));
                        resolved = Some(m);
                    } else {
                        // Fallback: archivo grande existente que el oráculo
                        // no pudo regenerar completo → edits grounded sobre
                        // excerpt real (el engine acepta `edits` en writers).
                        // Solo si el archivo EXISTE: un deliverable
                        // greenfield sin `content` no puede parcharse —
                        // inyectar edits acá produce el abort
                        // "patch requiere archivo existente" (goal
                        // verticals-readiness-audit-2026-12-20).
                        let excerpt = oracle_file_excerpt_in(fp, step_ws.as_deref());
                        if excerpt.is_some() {
                            if let Some(edits) = oracle_patch_edits(
                                fp,
                                &oracle_instruction,
                                b,
                                excerpt.as_deref(),
                                manifest.as_deref(),
                            )
                            .await
                            {
                                let mut m = serde_json::Map::new();
                                m.insert("edits".to_string(), edits);
                                resolved = Some(m);
                            }
                        }
                    }
                }
            }

            if let (Some(params), Some(payload)) = (step.parameters.as_mut(), resolved) {
                let mut injected: Vec<String> = Vec::new();
                for (k, v) in payload {
                    // file_path solo se rellena si falta — nunca se pisa
                    // un destino explícito del caller.
                    if k == "file_path" && params.contains_key("file_path") {
                        continue;
                    }
                    params.insert(k.clone(), v);
                    injected.push(k);
                }
                // Si el plan había marcado el step non_executable por
                // falta de contenido, el provider lo rehabilitó —
                // limpiar el marker o run_step_tracked lo skipea igual.
                params.remove("non_executable_reason");
                tracing::info!(
                    "goal step {i} ({agent}): contenido resuelto vía provider ({})",
                    injected.join(",")
                );
            }
        }
    }

    /// Ejecuta una lista explícita de pasos en secuencia. Cada paso pasa por
    /// el pipeline completo del orchestrator (predictor → agent → feedback
    /// a :8087). Si `stop_on_failure` es true, el pipeline se detiene en el
    /// primer step fallido; si no, continúa (resiliencia estilo
    /// `execute_pipeline`).
    pub async fn execute_pipeline_steps(
        &self,
        steps: Vec<PipelineStepRequest>,
        base_id: &str,
        stop_on_failure: bool,
    ) -> Vec<SubagentResult> {
        let total = steps.len();
        let mut fp = step_failure_graph(&steps);
        let mut results = Vec::with_capacity(total);
        let mut iter = steps.into_iter().enumerate();
        while let Some((index, mut step)) = iter.next() {
            // Skip honesto: una dep falló → este step no corre con inputs
            // rotos (FailurePropagator ya lo marcó Skipped en cascada).
            if matches!(
                fp.state_of(index as u32),
                Some(PropagatedTaskState::Skipped)
            ) {
                results.push(skipped_step_result(&step, index, base_id, &fp));
                continue;
            }
            // Handoff pipeline→síntesis: el step que declara
            // `context_from_results` recibe todos los resultados
            // completados hasta acá (incluye fallos, marcados).
            if step.context_from_results {
                let completed: Vec<(usize, &SubagentResult)> = results
                    .iter()
                    .enumerate()
                    .collect();
                inject_results_context(&mut step, &completed);
                propagate_results_to_instruction(&mut step);
            }
            tracing::info!(
                "pipeline step {}/{} → agent={:?} type={:?}",
                index + 1,
                total,
                step.agent_name,
                step.task_type
            );
            let result = run_step_tracked(self, step, index, base_id, "pipeline_step").await;
            if result.success {
                fp.complete(index as u32);
            } else {
                fp.fail(index as u32);
            }
            let failed = !result.success;
            results.push(result);
            if failed && stop_on_failure {
                tracing::warn!("pipeline step {} failed — stopping (stop_on_failure)", index + 1);
                // Pasos omitidos: mismo tratamiento que execute_steps_parallel
                // — un result failure por step restante para que
                // results[i] siempre corresponda a steps[i] y ningún paso
                // declarado quede invisible para el summary/acceptance.
                for (j, restep) in iter {
                    results.push(SubagentResult::failure(
                        restep
                            .task_id
                            .clone()
                            .filter(|id| !id.trim().is_empty())
                            .unwrap_or_else(|| format!("{base_id}-step-{j}")),
                        restep
                            .agent_name
                            .clone()
                            .unwrap_or_else(|| "SkippedStep".to_string()),
                        "not executed (stop_on_failure)".to_string(),
                        0,
                    ));
                }
                break;
            }
        }
        results
    }

    /// Entry point end-to-end: goal → PlanningAgent (consultor del
    /// predictor) → pipeline de steps → resultados agregados.
    ///
    /// `auto_execute=false` devuelve solo el plan (fase de revisión).
    /// El output siempre incluye `plan` + `summary` + `results` para que el
    /// caller (humano u otro agente) tenga el trabajo completo devuelto.
    pub async fn execute_goal(&self, request: GoalRequest) -> serde_json::Value {
        let started = Instant::now();
        let base_id = request
            .task_id
            .clone()
            .unwrap_or_else(|| format!("goal-{}", uuid::Uuid::new_v4()));

        if request.goal.trim().is_empty() {
            return serde_json::json!({
                "success": false,
                "error": "goal must not be empty",
                "error_code": "EMPTY_GOAL",
            });
        }

        // Strategy Gate: opportunity_id explícito debe existir en el
        // portfolio. Si el gate no está cargado (portfolio ausente o
        // inválido) se degrada a advisory — no bloquea.
        if let (Some(opp_id), Some(gate)) = (&request.opportunity_id, &self.strategy_gate) {
            if gate.opportunity_by_id(opp_id).is_none() {
                return serde_json::json!({
                    "success": false,
                    "goal": request.goal,
                    "error": format!("UNKNOWN_OPPORTUNITY: '{opp_id}' is not in the strategy portfolio"),
                    "error_code": "UNKNOWN_OPPORTUNITY",
                    "duration_ms": started.elapsed().as_millis() as u64,
                });
            }
        }
        // Assessment del goal completo contra el portfolio — se adjunta
        // a todas las respuestas para trazabilidad estratégica.
        let goal_assessment = self
            .strategy_gate
            .as_ref()
            .map(|gate| gate.assess("goal", "PlanningAgent", Some(&request.goal)));

        // 0. Contexto del broker: antes de planificar, el swarm obtiene
        // contexto real (canónico + web :8087) sobre el goal — el plan y
        // cada step se ejecutan fundamentados, no en el vacío. ~0.5-3s vs
        // minutos de pipeline; opt-out con BYEBUT_GOAL_CONTEXT=0.
        let mut goal_context: Option<serde_json::Map<String, serde_json::Value>> = None;
        let mut broker_provenance: Option<serde_json::Value> = None;
        let context_enabled = std::env::var("BYEBUT_GOAL_CONTEXT")
            .map(|v| v != "0")
            .unwrap_or(true);
        if context_enabled {
            let broker_task = Task {
                task_id: format!("{base_id}-context"),
                task_type: "deep_context".to_string(),
                parameters: {
                    let mut p = HashMap::new();
                    p.insert("query".to_string(), serde_json::json!(request.goal));
                    p.insert("k".to_string(), serde_json::json!(6));
                    p.insert("learn".to_string(), serde_json::json!(false));
                    p
                },
                context: None,
                required_capability: None,
                agent_name: Some("ContextBrokerAgent".to_string()),
            };
            let broker_result = self
                .execute_for_agent(&broker_task, Some("ContextBrokerAgent"))
                .await;
            if broker_result.success {
                if let Some(ctx) = broker_result
                    .result
                    .get("assembled_context")
                    .and_then(|v| v.as_str())
                {
                    let mut m = serde_json::Map::new();
                    m.insert(
                        "assembled_context".to_string(),
                        serde_json::json!(ctx),
                    );
                    m.insert("context_source".to_string(), serde_json::json!("ContextBrokerAgent"));
                    goal_context = Some(m);
                    broker_provenance = Some(broker_context_provenance(&broker_result));
                }
            }
        }

        // 1. PlanningAgent — descompone el goal y consulta al predictor :8087.
        let mut plan_params = HashMap::new();
        plan_params.insert("goal".to_string(), serde_json::json!(request.goal));
        if let Some(domain) = &request.domain {
            plan_params.insert("domain".to_string(), serde_json::json!(domain));
        }
        let plan_task = Task {
            task_id: format!("{base_id}-plan"),
            task_type: "strategic planning".to_string(),
            parameters: plan_params,
            context: goal_context
                .as_ref()
                .map(|m| m.iter().map(|(k, v)| (k.clone(), v.clone())).collect()),
            required_capability: None,
            agent_name: Some("PlanningAgent".to_string()),
        };
        let plan_result = self.execute_for_agent(&plan_task, Some("PlanningAgent")).await;

        if !plan_result.success {
            return serde_json::json!({
                "success": false,
                "goal": request.goal,
                "plan_error": plan_result.error,
                "duration_ms": started.elapsed().as_millis() as u64,
            });
        }

        let plan = plan_result.result.clone();
        let mut steps = plan_to_pipeline_steps(&plan, &base_id, request.step_parameters.as_ref());

        // Propagar el contexto del broker a cada step: los agentes que
        // consumen task.context (PanelRagAgent modo LLM, search_agents,
        // predictions) reciben el paquete canónico+web ya ensamblado.
        // Steps con context propio lo mergean (no se pisa).
        if let Some(gc) = &goal_context {
            for step in steps.iter_mut() {
                let ctx = step.context.get_or_insert_with(serde_json::Map::new);
                for (k, v) in gc.iter() {
                    ctx.entry(k.clone()).or_insert_with(|| v.clone());
                }
            }
        }
        // Provenance del broker: cada step sabe si su contexto base
        // viene fresco o degradado (canonical/web) — antes se perdía.
        if let Some(prov) = &broker_provenance {
            for step in steps.iter_mut() {
                let ctx = step.context.get_or_insert_with(serde_json::Map::new);
                merge_context_provenance(ctx, "broker", prov.clone());
            }
        }

        // Briefing del oráculo (:8092 ByeBut Engine): una consulta
        // estratégica única por goal — el oráculo sabe qué enfoque
        // conviene y qué verificar contra el código real. Entra al
        // context de TODOS los steps y a la instruction de los
        // productores. Fail-open: si el motor no responde, los steps
        // corren sin briefing. BYEBUT_ORACLE_BRIEFING=off lo apaga.
        let oracle_on = std::env::var("BYEBUT_ORACLE_BRIEFING")
            .map(|v| !matches!(v.trim().to_ascii_lowercase().as_str(), "0" | "off" | "false" | "no"))
            .unwrap_or(true);
        if oracle_on {
            if let Some(briefing) =
                oracle_briefing(&request.goal, request.domain.as_deref()).await
            {
                for step in steps.iter_mut() {
                    step.context
                        .get_or_insert_with(serde_json::Map::new)
                        .insert("oracle_briefing".to_string(), serde_json::json!(briefing));
                    let is_generator = step
                        .agent_name
                        .as_deref()
                        .map(|a| {
                            a.contains("CodeGeneration")
                                || a.contains("Writer")
                                || a.contains("Documentation")
                        })
                        .unwrap_or(false);
                    if !is_generator {
                        continue;
                    }
                    if let Some(params) = step.parameters.as_mut() {
                        if let Some(serde_json::Value::String(instr)) =
                            params.get_mut("instruction")
                        {
                            instr.push_str(&format!(
                                "\n\nBRIEFING DEL ORÁCULO (:8092 — enfoque recomendado, verificar antes de afirmar):\n{briefing}"
                            ));
                        }
                    }
                }
            }
        }

        // Snapshot determinista de datos: si el goal referencia archivos
        // .jsonl/.json (p.ej. reports/delegation_loop.jsonl), se computan
        // agregados reales en Rust y se inyectan en la instrucción de los
        // steps generadores — los agentes no pueden leer archivos, sin esto
        // inventan números. Acotado: máx 2 archivos, 4000 líneas c/u.
        // El root es el workspace declarado por step_parameters (multi-repo).
        let goal_root = params_root(request.step_parameters.as_ref());
        if let Some(snapshot) = goal_data_snapshot(&request.goal, &goal_root) {
            for step in steps.iter_mut() {
                let is_generator = step
                    .agent_name
                    .as_deref()
                    .map(|a| {
                        a.contains("CodeGeneration")
                            || a.contains("Writer")
                            || a.contains("Documentation")
                    })
                    .unwrap_or(false);
                if !is_generator {
                    continue;
                }
                if let Some(params) = step.parameters.as_mut() {
                    if let Some(serde_json::Value::String(instr)) =
                        params.get_mut("instruction")
                    {
                        let suffix = format!("\n\nDATOS REALES (computados, usar tal cual):\n{snapshot}");
                        if instr.len() + suffix.len() > 1_950 {
                            let keep = 1_950usize.saturating_sub(suffix.len());
                            let mut end = keep.min(instr.len());
                            while !instr.is_char_boundary(end) {
                                end -= 1;
                            }
                            instr.truncate(end);
                        }
                        instr.push_str(&suffix);
                    }
                }
            }
        }

        // Dependencias implícitas no declaradas: advisory warnings para
        // el autor del plan/goal (steps que consumen resultados sin
        // depends_on). Se reporta en plan_only y en la ejecución.
        let dependency_warnings = implicit_dependency_warnings(&steps);

        // 2. Fase de revisión: devolver el plan sin ejecutar.
        if !request.auto_execute {
            return serde_json::json!({
                "success": true,
                "mode": "plan_only",
                "goal": request.goal,
                "plan": plan,
                "steps_planned": steps.len(),
                "dependency_warnings": dependency_warnings,
                "opportunity_id": request.opportunity_id,
                "strategy_assessment": goal_assessment,
                "duration_ms": started.elapsed().as_millis() as u64,
            });
        }

        // 2b. Cadena de providers de contenido: un step escritor
        // (PatchAgent/Writer) sin `edits`/`content`/`ops` no puede
        // inventarlo — se resuelve vía `content_provider` explícito u
        // oráculo :8092 antes de caer en non_executable honesto.
        // Solo corre con auto_execute (plan_only no gasta LLM).
        self.resolve_write_content_providers(&mut steps, &base_id, &request.goal)
            .await;

        // 3. Ejecutar el plan como pipeline secuencial.
        let steps_backup = steps.clone();
        let first_results = self.execute_pipeline_steps(steps, &base_id, false).await;

        // Auto-repair acotado: si el plan incluye agentes que pueden mutar
        // estado (writers) y alguna step falló (típicamente la verificación),
        // se reintenta una vez con el error real como contexto antes de
        // declarar el goal fallido. Planes puramente read-only NO reintentan:
        // sin writer nada cambia entre intentos y el re-run es determinista
        // (mismo input → mismo fallo). BYEBUT_REPAIR_ROUNDS controla las
        // rondas (default 1).
        let max_rounds = std::env::var("BYEBUT_REPAIR_ROUNDS")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(1);
        // Paso escritor primario del plan (WriteEngine: PatchAgent /
        // WorkspaceWriterAgent / DocumentWriterAgent; CodeGenerationAgent
        // queda por compat con planes explícitos legacy). El repair loop
        // lo usa para re-ejecutar el writer con el error real como
        // contexto — antes estaba pineado a CodeGenerationAgent y un plan
        // con solo PatchAgent/Writer hubiera panicado en unwrap().
        let writer_idx = steps_backup.iter().position(|s| {
            s.agent_name
                .as_deref()
                .map(|n| agent_is_writer(n) || n == "CodeGenerationAgent")
                .unwrap_or(false)
        });
        let plan_has_writer = writer_idx.is_some();
        // Goal read-only: aunque un writer se haya colado al plan, el
        // repair no debe respawnearlo ni hacer wiring de código — el
        // goal declaró que no se escriba nada.
        let goal_readonly = goal_declares_read_only(
            &request.goal,
            request.step_parameters.as_ref(),
        );
        let mut results = first_results;
        let mut repair_rounds = 0usize;

        for round in 0..max_rounds {
            if !plan_has_writer {
                break;
            }
            let failed_idxs: Vec<usize> = results
                .iter()
                .enumerate()
                .take(steps_backup.len())
                .filter(|(_, r)| {
                    !r.success
                        // Steps skipeados por dep rota ("skipped: ...")
                        // no se reparan: el problema es la dep, no el
                        // step — reintentarlo sería repetir el mismo
                        // skip o correr con inputs rotos.
                        && !r.error.as_deref().unwrap_or("").starts_with("skipped:")
                })
                .map(|(i, _)| i)
                .collect();
            if failed_idxs.is_empty() {
                break;
            }

            let errors: String = failed_idxs
                .iter()
                .map(|&i| {
                    format!(
                        "- {}: {}",
                        results[i].agent_name,
                        results[i].error.clone().unwrap_or_default()
                    )
                })
                .collect::<Vec<_>>()
                .join("\n");

            // repair_errors estructurado (BEC P0-3): los writers/oracle
            // reciben errores como datos, no como string opaco — cada
            // falla viaja con step_index/agent/message para que el retry
            // sepa QUÉ arreglo y no repita el mismo patch.
            let repair_errors_payload = serde_json::json!({
                "round": round + 1,
                "summary": errors,
                "failed_indexes": failed_idxs,
                "errors": failed_idxs.iter().map(|&i| serde_json::json!({
                    "step_index": i,
                    "agent": results[i].agent_name.clone(),
                    "error": results[i].error.clone().unwrap_or_default(),
                })).collect::<Vec<_>>(),
            });

            // Paso de reparación: el writer primario recibe el error real
            // como contexto (`repair_errors`/`repair_round`). Para
            // CodeGenerationAgent legacy además se reescribe `instruction`
            // con la orden de reparar wiring (pub mod, imports).
            let mut repair_steps: Vec<PipelineStepRequest> = Vec::new();
            let mut rerun_idxs: Vec<usize> = Vec::new();
            if let Some(wi) = writer_idx.filter(|_| !goal_readonly) {
                if let Some(cs) = steps_backup.get(wi) {
                let mut params = cs.parameters.clone().unwrap_or_default();
                // BEC P0-3: si el verify rechazó el contenido, hay que
                // strippear edits/content stale para que el resolver
                // regenere con repair_errors como contexto — si quedan,
                // el retry re-aplica el MISMO contenido y falla igual.
                if step_is_content_resolved(cs.agent_name.as_deref())
                    && error_is_verify_failure(results[wi].error.as_deref().unwrap_or(""))
                {
                    strip_writer_content(&mut params);
                }
                if cs.agent_name.as_deref() == Some("CodeGenerationAgent") {
                    let base_instruction = params
                        .get("instruction")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    let mut instruction = format!(
                        "{base_instruction}\n\nREPARACIÓN (ronda {}): la verificación anterior falló. Errores:\n{errors}\nCorregí los archivos para que compile y pasen los tests. Si el módulo nuevo no está declarado, agregá `pub mod <nombre>;` donde corresponda; si un test importa mal, corregí el import.",
                        round + 1
                    );
                    if instruction.len() > 1_800 {
                        let mut end = 1_800;
                        while !instruction.is_char_boundary(end) {
                            end -= 1;
                        }
                        instruction.truncate(end);
                    }
                    params.insert("instruction".to_string(), serde_json::json!(instruction));
                }
                params.insert(
                    "repair_errors".to_string(),
                    repair_errors_payload.clone(),
                );
                params.insert("repair_round".to_string(), serde_json::json!(round + 1));
                repair_steps.push(PipelineStepRequest {
                    task_id: Some(format!("{base_id}-repair{round}-writer")),
                    agent_name: cs.agent_name.clone(),
                    task_type: cs.task_type.clone(),
                    task: cs.task.clone(),
                    parameters: Some(params),
                    context: cs.context.clone(),
                    required_capability: cs.required_capability.clone(),
                    // depends_on del step original indexa sobre el array
                    // original — en repair_steps los índices no aplican.
                    depends_on: None,
                    context_from_results: false,
                });
                }
            }
            // Wiring determinista: los módulos src/*.rs nuevos necesitan
            // `pub mod` en lib.rs — codegen no puede editarlo (allowlist),
            // así que se despacha PatchAgent con el edit exacto. El root es
            // el workspace declarado por el goal (multi-repo), no siempre
            // el monorepo — un goal sobre AbisaliS no debe tocar lib.rs de
            // ByeBut.
            let repo_root = goal_root.clone();
            let mut wire_count = 0usize;
            let wiring_targets: Vec<(String, String)> = if goal_readonly {
                Vec::new()
            } else {
                infer_module_wiring(&request.goal)
            };
            for (lib_path, mod_name) in wiring_targets {
                let full = repo_root.join(&lib_path);
                let already = std::fs::read_to_string(&full)
                    .map(|c| c.contains(&format!("pub mod {mod_name};")))
                    .unwrap_or(true);
                if already {
                    continue;
                }
                let mut params = workspace_params_subset(request.step_parameters.as_ref());
                params.insert("file_path".to_string(), serde_json::json!(lib_path));
                params.insert(
                    "edits".to_string(),
                    serde_json::json!([{
                        "search": "pub mod subagents;",
                        "replace": format!("pub mod subagents;\npub mod {mod_name};")
                    }]),
                );
                repair_steps.push(PipelineStepRequest {
                    task_id: Some(format!("{base_id}-repair{round}-wire-{mod_name}")),
                    agent_name: Some("PatchAgent".to_string()),
                    task_type: Some("code_patch".to_string()),
                    task: None,
                    parameters: Some(params),
                    context: None,
                    required_capability: None,
                    depends_on: None,
                    context_from_results: false,
                });
                wire_count += 1;
            }
            // Re-ejecutar los steps fallidos que no son el writer primario
            // (tests, etc.). Cada reintento recibe `repair_errors` con la
            // causa real del intento anterior — reintentar a ciegas repite
            // el mismo fallo.
            for &i in &failed_idxs {
                if Some(i) == writer_idx {
                    continue;
                }
                // SILICON REJECTED es determinista: mismo agente + mismo
                // task_type → mismo grado → mismo rechazo. Reintentar
                // quema budget y siempre falla (goal c98b4322:
                // UnitTestAgent rechazado por grado C<B dos veces).
                if results[i]
                    .error
                    .as_deref()
                    .unwrap_or("")
                    .contains("SILICON REJECTED")
                {
                    continue;
                }
                rerun_idxs.push(i);
                let mut s = steps_backup[i].clone();
                s.task_id = Some(format!("{base_id}-repair{round}-step{i}"));
                // depends_on indexa sobre el array original — en
                // repair_steps los índices no aplican.
                s.depends_on = None;
                let mut params = s.parameters.clone().unwrap_or_default();
                if step_is_content_resolved(s.agent_name.as_deref())
                    && error_is_verify_failure(results[i].error.as_deref().unwrap_or(""))
                {
                    strip_writer_content(&mut params);
                }
                params.insert(
                    "repair_errors".to_string(),
                    repair_errors_payload.clone(),
                );
                params.insert("repair_round".to_string(), serde_json::json!(round + 1));
                s.parameters = Some(params);
                repair_steps.push(s);
            }

            // Re-resolución de contenido (BEC P0-3): los steps stripped
            // quedaron sin edits/content — el resolver los regenera vía
            // oráculo/provider CON el repair_errors como contexto.
            // Steps satisfechos (wire PatchAgent, tests) se saltean solos.
            self.resolve_write_content_providers(
                &mut repair_steps,
                &format!("{base_id}-repair{round}"),
                &request.goal,
            )
            .await;

            repair_rounds += 1;
            let repair_results = self
                .execute_pipeline_steps(repair_steps, &format!("{base_id}-repair{round}"), false)
                .await;

            // Merge: el resultado de cada step reparado reemplaza al intento
            // fallido original (reporte honesto del último estado).
            // Layout de repair_results: [writer?] + [wire×wire_count] + [rerun×M]
            // El writer solo se pusheó si !goal_readonly (guard de arriba) —
            // usar el mismo filtro acá o `pos` queda desalineado y los
            // resultados de rerun se asignan al índice del writer.
            let mut merged: HashMap<usize, SubagentResult> = HashMap::new();
            let mut pos = 0usize;
            if let Some(wi) = writer_idx.filter(|_| !goal_readonly) {
                if pos < repair_results.len() {
                    merged.insert(wi, repair_results[pos].clone());
                    pos += 1;
                }
            }
            pos += wire_count;
            for (j, &orig_idx) in rerun_idxs.iter().enumerate() {
                if let Some(res) = repair_results.get(pos + j) {
                    merged.insert(orig_idx, res.clone());
                }
            }
            let repaired_idxs: Vec<usize> = merged.keys().copied().collect();
            for (idx, res) in merged {
                if idx < results.len() {
                    results[idx] = res;
                }
            }

            // Re-correr descendientes de los steps que el repair dejó en
            // éxito: un consumidor del productor fallido quedó skipped:
            // (o conservó output stale) y sin este paso el goal puede
            // declarar éxito con la cadena rota — auditoría 2026-12-20.
            let repaired_ok: Vec<usize> = repaired_idxs
                .into_iter()
                .filter(|&i| results.get(i).map(|r| r.success).unwrap_or(false))
                .collect();
            if !repaired_ok.is_empty() {
                let affected = repair_descendants(&steps_backup, &repaired_ok);
                let runnable = runnable_descendants(&steps_backup, &affected, &results);
                if !runnable.is_empty() {
                    let runnable_vec: Vec<usize> = runnable.iter().copied().collect();
                    let mut pos_of: HashMap<usize, usize> = HashMap::new();
                    let mut desc_steps: Vec<PipelineStepRequest> = Vec::new();
                    for &i in &runnable_vec {
                        pos_of.insert(i, desc_steps.len());
                        let mut s = steps_backup[i].clone();
                        s.task_id = Some(format!("{base_id}-repair{round}-desc{i}"));
                        let mapped: Vec<usize> = step_dep_indices(&s, i, steps_backup.len())
                            .into_iter()
                            .filter(|&d| runnable.contains(&(d as usize)))
                            .map(|d| pos_of[&(d as usize)])
                            .collect();
                        s.depends_on = if mapped.is_empty() {
                            None
                        } else {
                            Some(mapped)
                        };
                        desc_steps.push(s);
                    }
                    let desc_results = self
                        .execute_pipeline_steps(
                            desc_steps,
                            &format!("{base_id}-repair{round}-desc"),
                            false,
                        )
                        .await;
                    for (j, &orig) in runnable_vec.iter().enumerate() {
                        if let Some(res) = desc_results.get(j) {
                            if orig < results.len() {
                                results[orig] = res.clone();
                            }
                        }
                    }
                }
            }
        }

        let summary = pipeline_summary(&results, started.elapsed().as_millis());
        let success = summary["all_succeeded"].as_bool().unwrap_or(false);

        serde_json::json!({
            "success": success,
            "mode": "goal_executed",
            "goal": request.goal,
            "plan": plan,
            "summary": summary,
            "results": results,
            "repair_rounds": repair_rounds,
            "dependency_warnings": dependency_warnings,
            "opportunity_id": request.opportunity_id,
            "strategy_assessment": goal_assessment,
            "duration_ms": started.elapsed().as_millis() as u64,
        })
    }
}

/// Extrae paths `.jsonl`/`.json` mencionados en el goal y computa agregados
/// reales (conteos, ok/fail, latencias por clave si el esquema los tiene).
/// Devuelve un string compacto para inyectar en instrucciones de generación.
/// Nunca inventa: si el archivo no existe o no parsea, no aporta datos.
fn goal_data_snapshot(goal: &str, root: &std::path::Path) -> Option<String> {
    let mut out = String::new();
    let mut found = 0usize;

    for token in goal.split_whitespace() {
        if found >= 2 || out.len() > 1_400 {
            break;
        }
        let path_str = token.trim_matches(|c: char| {
            matches!(c, '"' | '\'' | '(' | ')' | '[' | ']' | '{' | '}' | ',' | ';' | ':')
        });
        if !(path_str.ends_with(".jsonl")
            || path_str.ends_with(".json")
            || path_str.ends_with(".md")
            || path_str.ends_with(".txt"))
        {
            continue;
        }
        let path = root.join(path_str);
        if !path.is_file() {
            continue;
        }
        found += 1;
        let meta = std::fs::metadata(&path).ok();
        let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        out.push_str(&format!("\n== {path_str} ({size} bytes) ==\n"));

        if path_str.ends_with(".jsonl") {
            // Agregación por campo `mission`/`agent`/`ok`/`ms` si existen.
            let mut total = 0usize;
            let mut ok = 0usize;
            let mut ms_sum = 0u64;
            let mut ms_n = 0usize;
            let mut by_key: std::collections::BTreeMap<String, (usize, usize)> =
                std::collections::BTreeMap::new();
            if let Ok(content) = std::fs::read_to_string(&path) {
                for line in content.lines().take(4_000) {
                    let line = line.trim();
                    if line.is_empty() {
                        continue;
                    }
                    total += 1;
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                        let is_ok = v.get("ok").and_then(|b| b.as_bool()).unwrap_or(true);
                        if is_ok {
                            ok += 1;
                        }
                        if let Some(ms) = v.get("ms").and_then(|n| n.as_u64()) {
                            ms_sum += ms;
                            ms_n += 1;
                        }
                        // Las líneas del loop pueden anidar el payload en
                        // `detail` (JSON escapado) — desenvolver una capa.
                        let inner = v
                            .get("detail")
                            .and_then(|d| d.as_str())
                            .and_then(|s| serde_json::from_str::<serde_json::Value>(s).ok());
                        let pick = |k: &str| {
                            v.get(k)
                                .or_else(|| inner.as_ref().and_then(|i| i.get(k)))
                                .and_then(|s| s.as_str())
                        };
                        let key = pick("mission")
                            .or_else(|| pick("agent_name"))
                            .or_else(|| pick("agent"))
                            .or_else(|| pick("task_type"))
                            .unwrap_or("record")
                            .to_string();
                        let e = by_key.entry(key).or_insert((0, 0));
                        e.0 += 1;
                        if is_ok {
                            e.1 += 1;
                        }
                    }
                }
            }
            out.push_str(&format!(
                "lineas: {total}, ok: {ok}, fail: {}, avg_ms: {}\n",
                total.saturating_sub(ok),
                if ms_n > 0 { ms_sum / ms_n as u64 } else { 0 }
            ));
            for (k, (n, nok)) in by_key.iter().take(15) {
                out.push_str(&format!("  {k}: {n} runs ({nok} ok)\n"));
            }
        } else if path_str.ends_with(".md") || path_str.ends_with(".txt") {
            // Docs de texto: extraer estructura real (headings, tablas,
            // líneas con `backticks`) — el generador necesita los nombres
            // y task_types verdaderos, no un resumen inventado.
            if let Ok(content) = std::fs::read_to_string(&path) {
                let mut kept = 0usize;
                for line in content.lines() {
                    let t = line.trim();
                    let is_struct = t.starts_with('#')
                        || t.starts_with('|')
                        || (t.starts_with('-') || t.starts_with('*')) && t.contains('`')
                        || t.contains("task_type")
                        || t.contains("Agent");
                    if is_struct {
                        out.push_str(t);
                        out.push('\n');
                        kept += 1;
                        if kept >= 60 || out.len() > 1_600 {
                            break;
                        }
                    }
                }
                if kept == 0 {
                    // Doc sin estructura markdown: primeras líneas reales.
                    for line in content.lines().take(15) {
                        out.push_str(line.trim());
                        out.push('\n');
                    }
                }
            }
        } else {
            // .json: count top-level keys / array length.
            if let Ok(content) = std::fs::read_to_string(&path) {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&content) {
                    match &v {
                        serde_json::Value::Array(a) => {
                            out.push_str(&format!("array con {} elementos\n", a.len()));
                        }
                        serde_json::Value::Object(m) => {
                            out.push_str(&format!("objeto con {} claves: {}\n", m.len(),
                                m.keys().take(10).cloned().collect::<Vec<_>>().join(", ")));
                        }
                        _ => out.push_str("json escalar\n"),
                    }
                }
            }
        }
    }

    if found == 0 {
        None
    } else {
        Some(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plan_steps_map_assigned_agent_and_metadata() {
        let plan = serde_json::json!({
            "plan_id": "p1",
            "steps": [
                {
                    "step_id": "step_1",
                    "title": "Analyze requirements",
                    "description": "Create specification",
                    "assigned_agent": "CodeAnalysisAgent",
                    "priority": "high",
                    "acceptance_criteria": ["spec done"]
                },
                {
                    "step_id": "step_2",
                    "title": "Implement",
                    "description": "Write code",
                    "assigned_agent": "CodeGenerationAgent",
                    "priority": "critical",
                    "acceptance_criteria": []
                }
            ]
        });
        let mut extra = serde_json::Map::new();
        extra.insert("target_path".to_string(), serde_json::json!("."));

        let steps = plan_to_pipeline_steps(&plan, "g1", Some(&extra));
        assert_eq!(steps.len(), 2);
        assert_eq!(steps[0].agent_name.as_deref(), Some("CodeAnalysisAgent"));
        assert_eq!(steps[1].agent_name.as_deref(), Some("CodeGenerationAgent"));
        assert_eq!(steps[0].task_type.as_deref(), Some("plan_step"));
        assert!(steps[0].task_id.as_deref().unwrap().starts_with("g1-step_1"));
        let params = steps[0].parameters.as_ref().unwrap();
        // target_path se absolutiza contra el workspace root (fix del
        // bug "No files analyzed" por CWD relativo, 2026-11-19).
        let expected_root = std::fs::canonicalize(
            std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."),
        )
        .unwrap();
        let expected = expected_root.to_string_lossy().to_string();
        let expected = expected.strip_prefix("\\\\?\\").unwrap_or(&expected).to_string();
        assert_eq!(params["target_path"], serde_json::json!(expected));
        assert_eq!(params["step_title"], serde_json::json!("Analyze requirements"));
        assert_eq!(params["priority"], serde_json::json!("high"));
    }

    #[test]
    fn plan_without_steps_returns_empty() {
        let plan = serde_json::json!({"plan_id": "p2"});
        assert!(plan_to_pipeline_steps(&plan, "g2", None).is_empty());
    }

    #[test]
    fn step_without_agent_still_builds_task() {
        let step = PipelineStepRequest {
            task_id: None,
            agent_name: None,
            task_type: Some("security audit".to_string()),
            task: None,
            parameters: None,
            context: None,
            required_capability: None,
            depends_on: None,
            context_from_results: false,
        };
        let task = step.into_task("workflow", 0, "base");
        assert_eq!(task.task_type, "security audit");
        assert_eq!(task.task_id, "base-step-0");
        assert!(task.agent_name.is_none());
    }

    // ── FailurePropagator wiring (alloy JKL-M) ──────────────────────

    use crate::subagents::{Subagent, SubagentOrchestrator};
    use async_trait::async_trait;
    use serde_json::json;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    /// Agente mock para pipeline: `fail=true` devuelve SubagentResult
    /// failure; cuenta invocaciones para verificar que un step skipeado
    /// NUNCA ejecutó su future.
    struct PipeAgent {
        name: String,
        fail: bool,
        calls: Arc<AtomicUsize>,
    }

    #[async_trait]
    impl Subagent for PipeAgent {
        async fn execute(&self, task: &crate::subagents::Task) -> SubagentResult {
            self.calls.fetch_add(1, Ordering::SeqCst);
            if self.fail {
                SubagentResult::failure(
                    task.task_id.clone(),
                    self.name.clone(),
                    "mock failure".to_string(),
                    1,
                )
            } else {
                SubagentResult::success(
                    task.task_id.clone(),
                    self.name.clone(),
                    json!({"ok": true}),
                    1,
                )
            }
        }
        fn name(&self) -> String {
            self.name.clone()
        }
        fn capabilities(&self) -> Vec<String> {
            vec![]
        }
        fn priority(&self) -> u32 {
            0
        }
        fn clone_box(&self) -> Box<dyn Subagent> {
            Box::new(Self {
                name: self.name.clone(),
                fail: self.fail,
                calls: self.calls.clone(),
            })
        }
    }

    /// Orchestrator con dos agentes mock: "PipeOk" (éxito) y "PipeFail"
    /// (falla). Devuelve los contadores de invocación en orden.
    fn pipe_orch() -> (SubagentOrchestrator, Vec<Arc<AtomicUsize>>) {
        let mut orch = SubagentOrchestrator::new_without_predictor();
        let mut counters = Vec::new();
        for (name, fail) in [("PipeOk", false), ("PipeFail", true)] {
            let calls = Arc::new(AtomicUsize::new(0));
            orch.agents.insert(
                name.to_string(),
                Box::new(PipeAgent {
                    name: name.to_string(),
                    fail,
                    calls: calls.clone(),
                }),
            );
            counters.push(calls);
        }
        (orch, counters)
    }

    fn pipe_step(agent: &str, depends_on: Option<Vec<usize>>) -> PipelineStepRequest {
        PipelineStepRequest {
            task_id: None,
            agent_name: Some(agent.to_string()),
            task_type: Some("pipe_test".to_string()),
            task: None,
            parameters: None,
            context: None,
            required_capability: None,
            depends_on,
            context_from_results: false,
        }
    }

    #[tokio::test]
    async fn failed_dependency_skips_dependent_step_honestly() {
        let (orch, counters) = pipe_orch();
        // 0=ok, 1=fail, 2 depends_on[1] (skipea), 3 depends_on[0] (corre).
        let steps = vec![
            pipe_step("PipeOk", None),
            pipe_step("PipeFail", None),
            pipe_step("PipeOk", Some(vec![1])),
            pipe_step("PipeOk", Some(vec![0])),
        ];
        let results = orch.execute_pipeline_steps(steps, "t1", false).await;
        assert_eq!(results.len(), 4);
        assert!(results[0].success);
        assert!(!results[1].success);
        assert!(!results[2].success);
        assert!(
            results[2]
                .error
                .as_deref()
                .unwrap_or("")
                .starts_with("skipped:"),
            "step dependiente debe reportar skipped: {:?}",
            results[2].error
        );
        assert!(results[3].success, "dep en step 0 (ok) → corre");
        // Contadores: PipeOk corrió steps 0 y 3 = 2 veces; el skipeado
        // (step 2) NUNCA ejecutó su future.
        assert_eq!(counters[0].load(Ordering::SeqCst), 2);
        assert_eq!(counters[1].load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn skip_cascades_transitively_to_descendants() {
        let (orch, counters) = pipe_orch();
        // 0=fail → 1 depends_on[0] → 2 depends_on[1]: ambos skipeados;
        // 3 sin deps corre igual (hermano no afectado).
        let steps = vec![
            pipe_step("PipeFail", None),
            pipe_step("PipeOk", Some(vec![0])),
            pipe_step("PipeOk", Some(vec![1])),
            pipe_step("PipeOk", None),
        ];
        let results = orch.execute_pipeline_steps(steps, "t2", false).await;
        assert!(!results[0].success);
        assert!(results[1].error.as_deref().unwrap_or("").starts_with("skipped:"));
        assert!(results[2].error.as_deref().unwrap_or("").starts_with("skipped:"));
        assert!(results[3].success);
        // Solo step 0 (fail) y step 3 (ok) ejecutaron: 1 cada uno.
        assert_eq!(counters[1].load(Ordering::SeqCst), 1);
        assert_eq!(counters[0].load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn invalid_dep_indices_are_ignored() {
        let (orch, counters) = pipe_orch();
        // depends_on hacia adelante/self/fuera de rango → warn + ignorado:
        // step0 corre (y falla) a pesar de sus deps inválidas; step1
        // depende de step0 → skipea honesto.
        let steps = vec![
            pipe_step("PipeFail", Some(vec![5, 0])), // self + fuera de rango
            pipe_step("PipeOk", Some(vec![0])),     // dep válida → skipea
        ];
        let results = orch.execute_pipeline_steps(steps, "t3", false).await;
        assert!(!results[0].success, "deps inválidas no skipean: corre y falla");
        assert!(results[1].error.as_deref().unwrap_or("").starts_with("skipped:"));
        assert_eq!(counters[1].load(Ordering::SeqCst), 1, "PipeFail corrió una vez");
        assert_eq!(counters[0].load(Ordering::SeqCst), 0, "PipeOk nunca corrió");
    }

    #[tokio::test]
    async fn steps_without_depends_on_behave_as_before() {
        let (orch, _counters) = pipe_orch();
        // Sin depends_on: un fail no skipea a nadie — comportamiento
        // histórico intacto (stop_on_failure=false corre todo).
        let steps = vec![
            pipe_step("PipeFail", None),
            pipe_step("PipeOk", None),
        ];
        let results = orch.execute_pipeline_steps(steps, "t4", false).await;
        assert!(!results[0].success);
        assert!(results[1].success);
    }

    #[test]
    fn step_dep_indices_filters_invalid() {
        let step = pipe_step("A", Some(vec![0, 2, 9]));
        // index=2: dep 0 válida, 2=self inválida, 9>total inválida.
        assert_eq!(step_dep_indices(&step, 2, 3), vec![0]);
        assert!(step_dep_indices(&pipe_step("A", None), 0, 1).is_empty());
    }

    #[test]
    fn repair_descendants_finds_transitive_closure() {
        // 0=productor, 1 depends_on[0], 2 depends_on[1], 3 sin deps.
        let steps = vec![
            pipe_step("A", None),
            pipe_step("A", Some(vec![0])),
            pipe_step("A", Some(vec![1])),
            pipe_step("A", None),
        ];
        let affected = repair_descendants(&steps, &[0]);
        assert_eq!(affected.iter().copied().collect::<Vec<_>>(), vec![1, 2]);
        // Step sin hijos y set vacío no producen descendientes.
        assert!(repair_descendants(&steps, &[3]).is_empty());
        assert!(repair_descendants(&steps, &[]).is_empty());
    }

    #[test]
    fn runnable_descendants_skips_steps_with_unrepaired_failed_dep() {
        // 0 productor reparado; 1-2 cadena; 3 falló y NO se reparó;
        // 4 depende de 2 (ok) y de 3 (rota) → queda fuera del runnable.
        let steps = vec![
            pipe_step("A", None),
            pipe_step("A", Some(vec![0])),
            pipe_step("A", Some(vec![1])),
            pipe_step("A", None),
            pipe_step("A", Some(vec![2, 3])),
        ];
        let affected = repair_descendants(&steps, &[0]);
        assert_eq!(affected.iter().copied().collect::<Vec<_>>(), vec![1, 2, 4]);
        let results = vec![
            SubagentResult::success("t0".into(), "A".into(), json!({}), 1),
            SubagentResult::success("t1".into(), "A".into(), json!({}), 1),
            SubagentResult::success("t2".into(), "A".into(), json!({}), 1),
            SubagentResult::failure("t3".into(), "A".into(), "fail".into(), 1),
            SubagentResult::success("t4".into(), "A".into(), json!({}), 1),
        ];
        let runnable = runnable_descendants(&steps, &affected, &results);
        assert_eq!(runnable.iter().copied().collect::<Vec<_>>(), vec![1, 2]);
    }

    // ── Contract builders por agente (FIX P0) ──────────────────────

    #[test]
    fn patch_agent_step_gets_file_path_and_keeps_caller_edits() {
        let plan = serde_json::json!({
            "goal": "aplicar patch en rust-sidecar/src/lib.rs",
            "steps": [
                {
                    "step_id": "p1",
                    "description": "fix import en rust-sidecar/src/lib.rs",
                    "assigned_agent": "PatchAgent"
                }
            ]
        });
        let mut extra = serde_json::Map::new();
        extra.insert(
            "edits".to_string(),
            serde_json::json!([{"search": "old", "replace": "new"}]),
        );
        let steps = plan_to_pipeline_steps(&plan, "g", Some(&extra));
        let p = steps[0].parameters.as_ref().unwrap();
        assert_eq!(
            p["edits"],
            serde_json::json!([{"search": "old", "replace": "new"}])
        );
        // file_path inferido del goal/step — relativo (PatchAgent lo
        // exige relativo; la absolutización no toca file_path).
        let fp = p["file_path"].as_str().unwrap();
        assert!(fp.ends_with(".rs"), "file_path inferido: {fp}");
        assert!(!std::path::Path::new(fp).is_absolute());
        assert!(p.get("non_executable_reason").is_none());
    }

    #[test]
    fn patch_agent_step_without_edits_is_reassigned_to_codegen() {
        // Contrato vigente (~L371): PatchAgent sin edits[] no puede
        // ejecutar — un search/replace inventado corrompe archivos — así
        // que el pipeline lo REASIGNA a CodeGenerationAgent (greenfield)
        // en vez de marcarlo no-ejecutable. El marker non_executable_reason
        // quedó para el caso PatchAgent CON file_path pero sin edits tras
        // la reasignación (defensivo).
        let plan = serde_json::json!({
            "goal": "arreglar el módulo",
            "steps": [
                {
                    "step_id": "p2",
                    "description": "aplicar corrección",
                    "assigned_agent": "PatchAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "g", None);
        let s = &steps[0];
        assert_eq!(s.agent_name.as_deref(), Some("CodeGenerationAgent"));
        let p = s.parameters.as_ref().unwrap();
        assert!(p.get("instruction").is_some());
        assert!(p.get("non_executable_reason").is_none());
    }

    #[test]
    fn document_writer_step_gets_full_task_contract() {
        let plan = serde_json::json!({
            "goal": "escribir documentación de la API",
            "steps": [
                {
                    "step_id": "w1",
                    "title": "Docs API",
                    "description": "write docs/api.md con la referencia",
                    "assigned_agent": "WorkspaceWriterAgent"
                }
            ]
        });
        let mut extra = serde_json::Map::new();
        extra.insert(
            "content".to_string(),
            serde_json::json!("# API\ncontenido real del documento"),
        );
        let steps = plan_to_pipeline_steps(&plan, "g9", Some(&extra));
        let p = steps[0].parameters.as_ref().unwrap();
        assert_eq!(p["task_id"], serde_json::json!("g9-w1"));
        assert_eq!(p["file_path"], serde_json::json!("docs/api.md"));
        assert_eq!(p["mode"], serde_json::json!("Overwrite"));
        assert_eq!(
            p["content"],
            serde_json::json!("# API\ncontenido real del documento")
        );
        assert!(p["description"].as_str().unwrap().contains("Docs API"));
    }

    #[test]
    fn document_writer_does_not_invent_content() {
        let plan = serde_json::json!({
            "goal": "g",
            "steps": [
                {
                    "step_id": "w2",
                    "description": "write docs/x.md",
                    "assigned_agent": "DocumentWriterAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "g", None);
        let p = steps[0].parameters.as_ref().unwrap();
        // content NO se inventa — el serde del agente falla honesto.
        assert!(p.get("content").is_none());
        assert_eq!(p["task_id"], serde_json::json!("g-w2"));
        assert_eq!(p["mode"], serde_json::json!("Overwrite"));
    }

    #[test]
    fn warning_cleaner_step_gets_request_defaults() {
        let plan = serde_json::json!({
            "goal": "limpiar warnings del crate",
            "steps": [
                {
                    "step_id": "wc1",
                    "description": "run rustfmt and clippy --fix",
                    "assigned_agent": "WarningCleanerAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "g", None);
        let p = steps[0].parameters.as_ref().unwrap();
        assert_eq!(p["run_rustfmt"], serde_json::json!(true));
        assert_eq!(p["run_clippy_fix"], serde_json::json!(true));
        assert!(p["workspace_path"].as_str().unwrap().len() > 3);
        assert_eq!(p["file_path"], serde_json::json!("."));
    }

    #[tokio::test]
    async fn non_executable_marker_skips_step_without_running_agent() {
        let (orch, counters) = pipe_orch();
        let mut params = serde_json::Map::new();
        params.insert(
            "non_executable_reason".to_string(),
            json!("PatchAgent step no ejecutable: falta edits"),
        );
        let steps = vec![PipelineStepRequest {
            task_id: None,
            agent_name: Some("PipeOk".to_string()),
            task_type: Some("pipe_test".to_string()),
            task: None,
            parameters: Some(params),
            context: None,
            required_capability: None,
            depends_on: None,
            context_from_results: false,
        }];
        let results = orch.execute_pipeline_steps(steps, "t5", false).await;
        assert!(!results[0].success);
        assert!(
            results[0]
                .error
                .as_deref()
                .unwrap_or("")
                .starts_with("skipped:"),
            "step no ejecutable debe reportar skipped: {:?}",
            results[0].error
        );
        assert_eq!(
            counters[0].load(Ordering::SeqCst),
            0,
            "el agente NO debe ejecutarse"
        );
    }

    #[test]
    fn workspace_params_survive_into_synthetic_deliverable_step() {
        // Regresión multi-repo: el step sintético de cobertura se crea
        // con params propios — sin propagar `workspace` el writer
        // caía al repo primario y escribía el entregable en ByeBut
        // aunque el goal declarara otro workspace.
        let plan = serde_json::json!({
            "goal": "analizar el repo y crear documentación en docs/reporte.md",
            "steps": [
                {
                    "step_id": "a1",
                    "title": "Analizar",
                    "description": "relevar la estructura del proyecto",
                    "assigned_agent": "CodeAnalysisAgent"
                }
            ]
        });
        let mut extra = serde_json::Map::new();
        extra.insert("workspace".to_string(), serde_json::json!("byebut"));
        let steps = plan_to_pipeline_steps(&plan, "gw", Some(&extra));
        // El step sintético es el último (WorkspaceWriterAgent deliverable).
        let synth = steps
            .iter()
            .find(|s| s.task_id.as_deref().unwrap_or("").contains("deliverable"))
            .expect("debió anexarse step de cobertura");
        assert_eq!(synth.agent_name.as_deref(), Some("WorkspaceWriterAgent"));
        assert_eq!(
            synth.parameters.as_ref().unwrap()["workspace"],
            serde_json::json!("byebut")
        );
    }

    #[test]
    fn plan_dependencies_resolve_to_depends_on_indices() {
        // Regresión auditoría 2026-12-20: PlannedStep.dependencies son
        // step_ids pero plan_to_pipeline_steps emitía depends_on: None
        // siempre — el DAG del planner nunca llegaba al executor.
        let plan = serde_json::json!({
            "goal": "investigar y documentar",
            "steps": [
                {
                    "step_id": "inspect",
                    "title": "Inspeccionar repo",
                    "description": "relevar estructura",
                    "assigned_agent": "CodeAnalysisAgent"
                },
                {
                    "step_id": "write",
                    "title": "Escribir informe",
                    "description": "documentar hallazgos en docs/informe.md",
                    "assigned_agent": "CodeAnalysisAgent",
                    "dependencies": ["inspect", "ghost", "write"]
                },
                {
                    "step_id": "publish",
                    "title": "Publicar resumen",
                    "description": "generar resumen en docs/resumen.md",
                    "assigned_agent": "CodeAnalysisAgent",
                    "dependencies": ["write"]
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "gd", None);
        // Los 3 steps del plan (los sintéticos de cobertura van al final
        // con task_id "gd-deliverable-N" — excluirlos del assert).
        let get = |id: &str| {
            steps
                .iter()
                .find(|s| s.task_id.as_deref() == Some(&format!("gd-{id}")))
                .unwrap_or_else(|| panic!("step {id} presente"))
        };
        assert_eq!(get("inspect").depends_on, None);
        assert_eq!(get("write").depends_on, Some(vec![0]));
        assert_eq!(get("publish").depends_on, Some(vec![1]));
    }

    #[test]
    fn overlapping_writers_auto_serialized_case_insensitive() {
        let plan = serde_json::json!({
            "goal": "editar componente en dos pasos",
            "steps": [
                {
                    "step_id": "w1",
                    "title": "Primer patch",
                    "description": "editar landing-next/src/components/Foo.tsx",
                    "assigned_agent": "PatchAgent"
                },
                {
                    "step_id": "w2",
                    "title": "Segundo patch",
                    "description": "editar landing-next/src/components/foo.tsx",
                    "assigned_agent": "PatchAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "gs", None);
        assert_eq!(steps[0].depends_on, None);
        assert_eq!(steps[1].depends_on, Some(vec![0]));
    }

    #[test]
    fn summary_excludes_skipped_steps_from_all_succeeded() {
        // Regresión: un PatchAgent "skipped: non_executable" dentro de
        // un goal cuyo writer SÍ entregó marcaba el goal como failed.
        // Los skipped no son fallos del objetivo — pero un plan 100%
        // skipeado sigue siendo fracaso (executed == 0).
        let results = vec![
            SubagentResult::success(
                "t1".to_string(),
                "WorkspaceWriterAgent".to_string(),
                json!({"ok": true}),
                10,
            ),
            SubagentResult::failure(
                "t2".to_string(),
                "PatchAgent".to_string(),
                "skipped: falta parameters.edits[]".to_string(),
                0,
            ),
        ];
        let s = pipeline_summary(&results, 100);
        assert_eq!(s["skipped"], 1);
        assert_eq!(s["failed"], 0);
        assert_eq!(s["all_succeeded"], true);

        let all_skipped = vec![SubagentResult::failure(
            "t3".to_string(),
            "PatchAgent".to_string(),
            "skipped: non_executable".to_string(),
            0,
        )];
        assert_eq!(pipeline_summary(&all_skipped, 1)["all_succeeded"], false);

        let real_fail = vec![
            SubagentResult::success(
                "t4".to_string(),
                "WorkspaceWriterAgent".to_string(),
                json!({"ok": true}),
                10,
            ),
            SubagentResult::failure(
                "t5".to_string(),
                "UnitTestAgent".to_string(),
                "tests failed".to_string(),
                5,
            ),
        ];
        assert_eq!(pipeline_summary(&real_fail, 1)["all_succeeded"], false);
    }

    #[test]
    fn verification_coverage_appends_unittest_for_code_writers() {
        // Regresión goal 70cf8039: writer pisó api.test.ts y el goal
        // reportó success sin que nadie corriera la suite. Si el plan
        // escribe código sin step de test, se anexa UnitTestAgent.
        let plan = serde_json::json!({
            "goal": "expandir cobertura de tests en server/__tests__/",
            "steps": [
                {
                    "step_id": "w1",
                    "title": "Escribir test",
                    "description": "crear server/__tests__/coverage.test.ts",
                    "assigned_agent": "WorkspaceWriterAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "gv", None);
        let verify = steps
            .iter()
            .find(|s| s.agent_name.as_deref() == Some("UnitTestAgent"))
            .expect("debió anexarse UnitTestAgent de verificación");
        assert!(verify.task_id.as_deref().unwrap().contains("verify"));
        // depends_on apunta al writer (índice 0) — corre después.
        assert_eq!(verify.depends_on.as_ref().unwrap(), &vec![0usize]);

        // Plan de pura documentación: NO se anexa verify.
        let doc_plan = serde_json::json!({
            "goal": "crear documentación en docs/reporte.md",
            "steps": [
                {
                    "step_id": "d1",
                    "title": "Redactar informe",
                    "description": "escribir docs/reporte.md",
                    "assigned_agent": "WorkspaceWriterAgent"
                }
            ]
        });
        let doc_steps = plan_to_pipeline_steps(&doc_plan, "gd", None);
        assert!(doc_steps
            .iter()
            .all(|s| s.agent_name.as_deref() != Some("UnitTestAgent")));

        // Plan que YA trae un test agent: no duplica.
        let with_test = serde_json::json!({
            "goal": "fix en server/app.ts y correr tests",
            "steps": [
                {
                    "step_id": "w2",
                    "title": "Fix",
                    "description": "patch server/app.ts",
                    "assigned_agent": "PatchAgent"
                },
                {
                    "step_id": "t1",
                    "title": "Tests",
                    "description": "correr suite",
                    "assigned_agent": "UnitTestAgent"
                }
            ]
        });
        let test_steps = plan_to_pipeline_steps(&with_test, "gt", None);
        assert_eq!(
            test_steps
                .iter()
                .filter(|s| s.agent_name.as_deref() == Some("UnitTestAgent"))
                .count(),
            1
        );
    }

    #[test]
    fn writer_file_path_prefers_qualified_path_over_basename() {
        // Regresión goal 69aed830: título "Rewrite energypricewiring.test.ts"
        // (basename) + descripción "server/__tests__/energypricewiring.test.ts"
        // → first-match escribía en la RAÍZ del workspace.
        let plan = serde_json::json!({
            "goal": "arreglar los tests rotos del repo",
            "steps": [
                {
                    "step_id": "w1",
                    "title": "Rewrite energypricewiring.test.ts",
                    "description": "Rewrite server/__tests__/energypricewiring.test.ts completely with the api.test.ts pattern",
                    "assigned_agent": "WorkspaceWriterAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "gp", None);
        // El step tiene señales de código (.ts) → se reasigna a
        // CodeGenerationAgent; la preferencia qualified>basename ahora
        // se verifica en allowed_files (el basename pelado se descarta
        // cuando existe "dir/<mismo nombre>" en el mismo texto).
        let s = steps
            .iter()
            .find(|s| s.agent_name.as_deref() == Some("CodeGenerationAgent"))
            .expect("codegen step");
        let allowed = s.parameters.as_ref().unwrap()["allowed_files"]
            .as_array()
            .expect("allowed_files");
        let paths: Vec<&str> = allowed
            .iter()
            .filter_map(|p| p.get("path").and_then(|v| v.as_str()))
            .collect();
        assert!(
            paths.contains(&"server/__tests__/energypricewiring.test.ts"),
            "allowed_files: {paths:?}"
        );
        assert!(
            !paths.contains(&"energypricewiring.test.ts"),
            "basename desnudo no debe sobrevivir: {paths:?}"
        );
    }

    // ── Pasos omitidos / skipped (stop_on_failure) ─────────────────

    #[tokio::test]
    async fn stop_on_failure_marks_omitted_steps_instead_of_dropping_them() {
        let (orch, counters) = pipe_orch();
        // 0=ok, 1=fail → stop: step 2 NUNCA corre pero debe aparecer en
        // results como failure "not executed" (paridad con el path
        // paralelo — antes desaparecía y desalineaba results↔steps).
        let steps = vec![
            pipe_step("PipeOk", None),
            pipe_step("PipeFail", None),
            pipe_step("PipeOk", None),
        ];
        let results = orch.execute_pipeline_steps(steps, "t-stop", true).await;
        assert_eq!(results.len(), 3, "todo step declarado queda contabilizado");
        assert!(results[0].success);
        assert!(!results[1].success);
        assert!(!results[2].success);
        assert!(
            results[2]
                .error
                .as_deref()
                .unwrap_or("")
                .contains("not executed"),
            "step omitido debe declararse: {:?}",
            results[2].error
        );
        // El step 2 no ejecutó su agente.
        assert_eq!(counters[0].load(Ordering::SeqCst), 1, "PipeOk corrió solo step 0");
    }

    #[tokio::test]
    async fn stop_on_failure_false_still_runs_everything() {
        let (orch, _c) = pipe_orch();
        let steps = vec![
            pipe_step("PipeFail", None),
            pipe_step("PipeOk", None),
        ];
        let results = orch.execute_pipeline_steps(steps, "t-nostop", false).await;
        assert_eq!(results.len(), 2);
        assert!(!results[0].success);
        assert!(results[1].success, "sin stop_on_failure el pipeline continúa");
    }

    // ── Provenance del contexto de resultados ──────────────────────

    fn ctx_step() -> PipelineStepRequest {
        PipelineStepRequest {
            task_id: None,
            agent_name: Some("Sink".to_string()),
            task_type: None,
            task: None,
            parameters: None,
            context: None,
            required_capability: None,
            depends_on: None,
            context_from_results: true,
        }
    }

    #[test]
    fn results_context_provenance_absent_when_no_producers() {
        let mut step = ctx_step();
        inject_results_context(&mut step, &[]);
        let ctx = step.context.as_ref().unwrap();
        assert_eq!(ctx["previous_results"], serde_json::json!([]));
        // Sin productores no se fabrica assembled_context — el agente
        // no debe creer que recibió handoff.
        assert!(ctx.get("assembled_context").is_none());
        assert_eq!(
            ctx["context_provenance"]["results"]["status"],
            serde_json::json!("absent")
        );
    }

    #[test]
    fn results_context_provenance_ok_and_degraded() {
        let ok = SubagentResult::success("t0".into(), "Producer".into(), json!({"a": 1}), 1);
        let bad = SubagentResult::failure("t1".into(), "Broken".into(), "boom".into(), 1);
        let completed: Vec<(usize, &SubagentResult)> = vec![(0, &ok), (1, &bad)];

        let mut step = ctx_step();
        inject_results_context(&mut step, &completed);
        let prov = &step.context.as_ref().unwrap()["context_provenance"]["results"];
        assert_eq!(prov["status"], serde_json::json!("degraded"));
        assert_eq!(prov["failed_sources"], serde_json::json!([1]));

        // Solo productores sanos → ok.
        let ok2 = SubagentResult::success("t2".into(), "Producer".into(), json!({"b": 2}), 1);
        let completed_ok: Vec<(usize, &SubagentResult)> = vec![(0, &ok), (2, &ok2)];
        let mut step2 = ctx_step();
        inject_results_context(&mut step2, &completed_ok);
        assert_eq!(
            step2.context.as_ref().unwrap()["context_provenance"]["results"]["status"],
            serde_json::json!("ok")
        );
        // previous_result = último completado.
        assert_eq!(
            step2.context.as_ref().unwrap()["previous_result"],
            json!({"b": 2})
        );
    }

    #[test]
    fn broker_provenance_reports_degradation() {
        let degraded = SubagentResult::success(
            "t".into(),
            "ContextBrokerAgent".into(),
            json!({
                "assembled_context": "ctx",
                "canonical_degraded": "timeout",
                "web": {"degraded": "unreachable"},
            }),
            1,
        );
        let prov = broker_context_provenance(&degraded);
        assert_eq!(prov["status"], serde_json::json!("degraded"));
        assert_eq!(prov["canonical_degraded"], serde_json::json!("timeout"));
        assert_eq!(prov["web_degraded"], serde_json::json!("unreachable"));

        let fresh = SubagentResult::success(
            "t".into(),
            "ContextBrokerAgent".into(),
            json!({
                "assembled_context": "ctx",
                "canonical_degraded": "ok",
                "web": {"degraded": null},
            }),
            1,
        );
        assert_eq!(
            broker_context_provenance(&fresh)["status"],
            serde_json::json!("ok")
        );
    }

    // ── Dependencias implícitas no declaradas ──────────────────────

    #[test]
    fn implicit_deps_flags_context_without_depends_on() {
        // Step del medio con context_from_results y sin deps → warn.
        // El último step (síntesis) queda exento por diseño.
        let mut mid = pipe_step("PanelRagAgent", None);
        mid.context_from_results = true;
        let steps = vec![
            pipe_step("A", None),
            mid,
            pipe_step("InsightsAgent", None),
        ];
        let w = implicit_dependency_warnings(&steps);
        assert_eq!(w.len(), 1);
        assert_eq!(w[0]["kind"], serde_json::json!("context_without_deps"));
        assert_eq!(w[0]["step"], serde_json::json!(1));
    }

    #[test]
    fn implicit_deps_flags_step_reference_without_dep() {
        let mut consumer = pipe_step("B", None);
        let mut qm = serde_json::Map::new();
        qm.insert(
            "query".to_string(),
            serde_json::json!("resumí el resultado del STEP 0 por favor"),
        );
        consumer.parameters = Some(qm);
        let steps = vec![pipe_step("ProducerAgent", None), consumer];
        let w = implicit_dependency_warnings(&steps);
        assert!(
            w.iter().any(|x| x["kind"] == "implicit_reference"
                && x["producer_step"] == serde_json::json!(0)),
            "referencia a STEP 0 sin depends_on debe warn: {w:?}"
        );

        // Con depends_on declarado no hay warning de ese tipo.
        let mut declared = pipe_step("B", Some(vec![0]));
        let mut qm2 = serde_json::Map::new();
        qm2.insert(
            "query".to_string(),
            serde_json::json!("resumí el resultado del STEP 0 por favor"),
        );
        declared.parameters = Some(qm2);
        let steps2 = vec![pipe_step("ProducerAgent", None), declared];
        let w2 = implicit_dependency_warnings(&steps2);
        assert!(
            !w2.iter().any(|x| x["kind"] == "implicit_reference"),
            "depends_on declarado silencia el warning: {w2:?}"
        );
    }

    #[test]
    fn implicit_deps_boundary_avoids_step1_matching_step10() {
        // "STEP 10" no debe disparar warning como referencia a step 1.
        let mut consumer = pipe_step("B", None);
        let mut qm = serde_json::Map::new();
        qm.insert(
            "query".to_string(),
            serde_json::json!("mirá el STEP 10 del plan"),
        );
        consumer.parameters = Some(qm);
        let mut many: Vec<PipelineStepRequest> = (0..11)
            .map(|_| pipe_step("A", None))
            .collect();
        many.push(consumer);
        let w = implicit_dependency_warnings(&many);
        assert!(
            !w.iter().any(|x| x["producer_step"] == serde_json::json!(1)
                && x["step"] == serde_json::json!(11)),
            "STEP 10 no es referencia a step 1: {w:?}"
        );
    }

    // ── Goal read-only / diagnóstico (goal c98b4322, 2026-12-27) ──────

    #[test]
    fn read_only_goal_reassigns_writer_steps_to_analysts() {
        let plan = serde_json::json!({
            "goal": "DIAGNÓSTICO READ-ONLY: trazá el pipeline de absorción de conocimiento. NO escribas código, NO modifiques archivos — solo investigá y reportá.",
            "steps": [
                {
                    "step_id": "s1",
                    "title": "Analizar pipeline",
                    "description": "trazar harvest → synthesize → canonical",
                    "assigned_agent": "CodeGenerationAgent"
                },
                {
                    "step_id": "s2",
                    "title": "Cubrir docs",
                    "description": "generar informe del diagnóstico",
                    "assigned_agent": "WorkspaceWriterAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "g-ro", None);
        assert_eq!(steps.len(), 2, "read-only no anexa writers/tests: {steps:?}");
        for s in &steps {
            let name = s.agent_name.as_deref().unwrap_or("");
            assert!(
                !agent_is_writer(name) && name != "CodeGenerationAgent",
                "step read-only no puede quedar en agente escritor: {name}"
            );
        }
    }

    #[test]
    fn read_only_goal_via_mode_param() {
        let plan = serde_json::json!({
            "goal": "revisar el módulo de billing",
            "steps": [
                {
                    "step_id": "s1",
                    "description": "analizar routes/payments.ts",
                    "assigned_agent": "DocumentWriterAgent"
                }
            ]
        });
        let mut extra = serde_json::Map::new();
        extra.insert("mode".to_string(), serde_json::json!("diagnose"));
        let steps = plan_to_pipeline_steps(&plan, "g-ro2", Some(&extra));
        assert!(
            steps.iter().all(|s| {
                let n = s.agent_name.as_deref().unwrap_or("");
                !agent_is_writer(n)
            }),
            "mode:diagnose debe reasignar writers: {steps:?}"
        );
    }

    #[test]
    fn normal_goal_keeps_writer_steps() {
        // Sin marcadores read-only el comportamiento no cambia:
        // un step que pide producir sigue yendo a writer.
        let plan = serde_json::json!({
            "goal": "generar el informe de estado en docs/report.md",
            "steps": [
                {
                    "step_id": "s1",
                    "title": "Escribir informe",
                    "description": "generar docs/report.md con el estado del sistema",
                    "assigned_agent": "WorkspaceWriterAgent"
                }
            ]
        });
        let steps = plan_to_pipeline_steps(&plan, "g-norm", None);
        assert!(
            steps.iter().any(|s| agent_is_writer(s.agent_name.as_deref().unwrap_or(""))),
            "goal normal conserva writers: {steps:?}"
        );
    }

    #[test]
    fn goal_declares_read_only_markers() {
        assert!(goal_declares_read_only("DIAGNÓSTICO READ-ONLY del pipeline", None));
        assert!(goal_declares_read_only("audit: no escribas nada, solo analizá", None));
        assert!(goal_declares_read_only("investigate the auth flow, do not write", None));
        assert!(!goal_declares_read_only("generar documentación del API", None));
        assert!(!goal_declares_read_only("diagnosticá y documentá los hallazgos en docs/x.md", None));
        let mut p = serde_json::Map::new();
        p.insert("mode".to_string(), serde_json::json!("read_only"));
        assert!(goal_declares_read_only("cualquier texto", Some(&p)));
    }

    #[test]
    fn writer_selection_prioritizes_patch_agent_and_degrades_explicitly() {
        // Default (edición): PatchAgent gana incluso si ambos están en B.
        let s = select_writer_agent_with_grades(false, "B", "B", "B");
        assert_eq!(s.agent, "PatchAgent");
        assert!(!s.degraded);
        assert!(s.reason.is_none());

        // WorkspaceWriterAgent en D < B, PatchAgent en B → PatchAgent.
        let s = select_writer_agent_with_grades(false, "B", "D", "B");
        assert_eq!(s.agent, "PatchAgent");
        assert!(!s.degraded);

        // PatchAgent bajo piso y WorkspaceWriterAgent cumple piso → WorkspaceWriterAgent.
        let s = select_writer_agent_with_grades(false, "D", "B", "B");
        assert_eq!(s.agent, "WorkspaceWriterAgent");
        assert!(!s.degraded);

        // Creación de archivo nuevo → WorkspaceWriterAgent.
        let s = select_writer_agent_with_grades(true, "B", "D", "B");
        assert_eq!(s.agent, "WorkspaceWriterAgent");
        assert!(!s.degraded);

        // Ambos bajo piso → degradación explícita con razón estructurada.
        let s = select_writer_agent_with_grades(false, "D", "E", "B");
        assert_eq!(s.agent, "PatchAgent");
        assert!(s.degraded);
        let reason = s.reason.expect("debe incluir razón de degradación");
        assert!(reason.contains("PatchAgent=D"));
        assert!(reason.contains("WorkspaceWriterAgent=E"));

        let s_new = select_writer_agent_with_grades(true, "D", "E", "B");
        assert_eq!(s_new.agent, "WorkspaceWriterAgent");
        assert!(s_new.degraded);
        assert!(s_new.reason.is_some());
    }

    #[test]
    fn step_requests_new_file_detects_create_markers() {
        let mut p_create = serde_json::Map::new();
        p_create.insert("mode".to_string(), serde_json::json!("Create"));
        assert!(step_requests_new_file("editar algo", &p_create));

        let empty = serde_json::Map::new();
        assert!(step_requests_new_file("crear archivo nuevo docs/a.md", &empty));
        assert!(step_requests_new_file("create new file src/x.rs", &empty));
        assert!(!step_requests_new_file("actualizar docs/a.md con métricas", &empty));
    }
}
