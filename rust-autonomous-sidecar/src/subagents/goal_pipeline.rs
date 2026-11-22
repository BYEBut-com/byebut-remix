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

use super::{SubagentOrchestrator, SubagentResult, Task};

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
    let repo_root = std::fs::canonicalize(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."),
    )
    .unwrap_or_else(|_| std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".."));

    steps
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
            let agent_name = step
                .get("assigned_agent")
                .and_then(|v| v.as_str())
                .map(str::to_string);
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
            // en 0ms (visto en goal d2d11ca8, 2026-11-19). Se infiere del
            // goal/step: primero strings entre comillas/backticks, después
            // tokens con pinta de archivo (contienen '.'), que es lo que
            // un goal de auditoría normalmente nombra ("llms.txt",
            // "sitemap.ts").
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
                if let Some(pat) = infer_inspector_pattern(goal_text, desc_text) {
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
                // allowed_files: del caller o inferido del goal/step.
                // Además se agregan los paths a la instrucción — si el
                // modelo inventa otro nombre de archivo, la allowlist lo
                // rechaza y el step falla (visto en goal-fast-e2e-2).
                let allowed_value = parameters
                    .get("allowed_files")
                    .cloned()
                    .or_else(|| {
                        let goal_text = plan
                            .get("goal")
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        let desc_text = step
                            .get("description")
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        infer_allowed_files(goal_text, desc_text)
                    });
                let mut instruction_text = instruction
                    .as_str()
                    .unwrap_or("Implement the solution")
                    .to_string();
                if let Some(allowed) = &allowed_value {
                    if let Some(paths) = allowed.as_array() {
                        let list: Vec<&str> = paths
                            .iter()
                            .filter_map(|p| p.get("path").and_then(|v| v.as_str()))
                            .collect();
                        if !list.is_empty() {
                            instruction_text.push_str(&format!(
                                "\n\nAllowed output paths (use EXACTLY these filenames, no others): {}",
                                list.join(", ")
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
                parameters = codegen_params;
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
            PipelineStepRequest {
                task_id: step_id.or_else(|| Some(format!("{base_id}-step-{i}"))),
                agent_name,
                task_type: Some("plan_step".to_string()),
                task: None,
                parameters: Some(parameters),
                context: None,
                required_capability,
            }
        })
        .collect()
}

/// Infiere `allowed_files` para CodeGenerationAgent desde paths mencionados
/// en el goal o la descripción del step. Solo acepta rutas relativas al
/// workspace sin traversal — el writer aplica sus propias guardas.
fn infer_allowed_files(goal: &str, description: &str) -> Option<serde_json::Value> {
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
        if !paths.iter().any(|p| p == token) {
            paths.push(token.to_string());
        }
        if paths.len() >= 5 {
            break;
        }
    }
    if paths.is_empty() {
        return None;
    }
    Some(serde_json::json!(paths
        .iter()
        .map(|p| serde_json::json!({"path": p, "mode": "Overwrite"}))
        .collect::<Vec<_>>()))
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

/// Resumen agregado de una corrida de pipeline.
fn pipeline_summary(results: &[SubagentResult], elapsed_ms: u128) -> serde_json::Value {
    let total = results.len();
    let succeeded = results.iter().filter(|r| r.success).count();
    serde_json::json!({
        "total_steps": total,
        "succeeded": succeeded,
        "failed": total - succeeded,
        "duration_ms": elapsed_ms,
        "all_succeeded": succeeded == total && total > 0,
    })
}

impl SubagentOrchestrator {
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
        let mut results = Vec::with_capacity(steps.len());
        for (index, step) in steps.into_iter().enumerate() {
            let task = step.into_task("workflow", index, base_id);
            tracing::info!(
                "pipeline step {}/{} → agent={:?} type={}",
                index + 1,
                results.capacity(),
                task.agent_name,
                task.task_type
            );
            let result = self.execute(&task).await;
            // Visibilidad: sin este evento los steps de misión/pipeline
            // eran invisibles en /events (parecían stall — F13).
            crate::event_hub::publish_agent_completed(
                &task.task_id,
                &result.agent_name,
                &task.task_type,
                result.success,
                result.execution_time_ms,
                None,
                None,
                Some(serde_json::json!({"via": "pipeline_step"})),
            );
            let failed = !result.success;
            results.push(result);
            if failed && stop_on_failure {
                tracing::warn!("pipeline step {} failed — stopping (stop_on_failure)", index + 1);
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

        // Snapshot determinista de datos: si el goal referencia archivos
        // .jsonl/.json (p.ej. reports/delegation_loop.jsonl), se computan
        // agregados reales en Rust y se inyectan en la instrucción de los
        // steps generadores — los agentes no pueden leer archivos, sin esto
        // inventan números. Acotado: máx 2 archivos, 4000 líneas c/u.
        if let Some(snapshot) = goal_data_snapshot(&request.goal) {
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

        // 2. Fase de revisión: devolver el plan sin ejecutar.
        if !request.auto_execute {
            return serde_json::json!({
                "success": true,
                "mode": "plan_only",
                "goal": request.goal,
                "plan": plan,
                "steps_planned": steps.len(),
                "opportunity_id": request.opportunity_id,
                "strategy_assessment": goal_assessment,
                "duration_ms": started.elapsed().as_millis() as u64,
            });
        }

        // 3. Ejecutar el plan como pipeline secuencial.
        let steps_backup = steps.clone();
        let first_results = self.execute_pipeline_steps(steps, &base_id, false).await;

        // Auto-repair acotado: si el plan incluye generación de código y
        // alguna step falló (típicamente la verificación), se reintenta una
        // vez con el error real como contexto antes de declarar el goal
        // fallido. BYEBUT_REPAIR_ROUNDS controla las rondas (default 1).
        let max_rounds = std::env::var("BYEBUT_REPAIR_ROUNDS")
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .unwrap_or(1);
        let codegen_idx = steps_backup
            .iter()
            .position(|s| s.agent_name.as_deref() == Some("CodeGenerationAgent"));
        let mut results = first_results;
        let mut repair_rounds = 0usize;

        for round in 0..max_rounds {
            if codegen_idx.is_none() {
                break;
            }
            let failed_idxs: Vec<usize> = results
                .iter()
                .enumerate()
                .take(steps_backup.len())
                .filter(|(_, r)| !r.success)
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

            // Paso de reparación: codegen con el error real + instrucción de
            // reparar wiring (pub mod, imports) además del código.
            let mut repair_steps: Vec<PipelineStepRequest> = Vec::new();
            let mut rerun_idxs: Vec<usize> = Vec::new();
            if let Some(cs) = steps_backup.get(codegen_idx.unwrap()) {
                let mut params = cs.parameters.clone().unwrap_or_default();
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
                repair_steps.push(PipelineStepRequest {
                    task_id: Some(format!("{base_id}-repair{round}-codegen")),
                    agent_name: Some("CodeGenerationAgent".to_string()),
                    task_type: cs.task_type.clone(),
                    task: cs.task.clone(),
                    parameters: Some(params),
                    context: cs.context.clone(),
                    required_capability: cs.required_capability.clone(),
                });
            }
            // Wiring determinista: los módulos src/*.rs nuevos necesitan
            // `pub mod` en lib.rs — codegen no puede editarlo (allowlist),
            // así que se despacha PatchAgent con el edit exacto.
            let repo_root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
            let mut wire_count = 0usize;
            for (lib_path, mod_name) in infer_module_wiring(&request.goal) {
                let full = repo_root.join(&lib_path);
                let already = std::fs::read_to_string(&full)
                    .map(|c| c.contains(&format!("pub mod {mod_name};")))
                    .unwrap_or(true);
                if already {
                    continue;
                }
                let mut params = serde_json::Map::new();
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
                });
                wire_count += 1;
            }
            // Re-ejecutar los steps fallidos que no son codegen (tests, etc.)
            for &i in &failed_idxs {
                if Some(i) == codegen_idx {
                    continue;
                }
                rerun_idxs.push(i);
                let mut s = steps_backup[i].clone();
                s.task_id = Some(format!("{base_id}-repair{round}-step{i}"));
                repair_steps.push(s);
            }

            repair_rounds += 1;
            let repair_results = self
                .execute_pipeline_steps(repair_steps, &format!("{base_id}-repair{round}"), false)
                .await;

            // Merge: el resultado de cada step reparado reemplaza al intento
            // fallido original (reporte honesto del último estado).
            // Layout de repair_results: [codegen?] + [wire×wire_count] + [rerun×M]
            let mut merged: HashMap<usize, SubagentResult> = HashMap::new();
            let mut pos = 0usize;
            if codegen_idx.is_some() && pos < repair_results.len() {
                merged.insert(codegen_idx.unwrap(), repair_results[pos].clone());
                pos += 1;
            }
            pos += wire_count;
            for (j, &orig_idx) in rerun_idxs.iter().enumerate() {
                if let Some(res) = repair_results.get(pos + j) {
                    merged.insert(orig_idx, res.clone());
                }
            }
            for (idx, res) in merged {
                if idx < results.len() {
                    results[idx] = res;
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
fn goal_data_snapshot(goal: &str) -> Option<String> {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()?
        .to_path_buf();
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
        };
        let task = step.into_task("workflow", 0, "base");
        assert_eq!(task.task_type, "security audit");
        assert_eq!(task.task_id, "base-step-0");
        assert!(task.agent_name.is_none());
    }
}
