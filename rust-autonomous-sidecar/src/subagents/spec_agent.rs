//! SpecAgent — DaVinci · dominio estrategia.
//!
//! Generado por scripts/agent-forge.mjs (Fase 5, docs/FRACTAL_PANTEON.md)
//! y completado a mano: escribe specs de implementación en `docs/specs/`
//! y propone capacidades nuevas que el repo no tiene (modo `invent`).
//!
//! Parameters:
//!   brief | topic | title (string, req en spec/invent) — qué spec escribir
//!   mode   (string) — "spec" (default) | "invent" | "review"
//!   context (string) — contexto libre adicional
//!   read_paths | read_files (array|string) — archivos del repo a citar
//!   spec_path (string) — en mode=review: spec existente a criticar
//!   write   (bool)   — false = devuelve el markdown sin persistir
//!   write_paths (array|string) — requerido para persistir; debe cubrir
//!     docs/specs/ (el agente igual se autoconfine a ese dir)
//!   max_tokens (int) — default 3000
//!
//! Output: { spec_path, slug, mode, llm_used, bytes, warnings[] }
//! Sin LLM (:8092 caído) escribe un borrador determinista marcado
//! honestamente — nunca contenido fabricado que parezca verificado.

use super::predictions::{acquire_llm_permit, byebut_llm_client};
use rust_shared_modules::llm::ollama::OllamaClient;
use super::staff_analysts::repo_root;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde_json::json;
use std::path::Path;

const SPECS_DIR: &str = "docs/specs";
const MAX_CONTEXT_FILES: usize = 8;
const MAX_FILE_CHARS: usize = 6_000;
const MAX_FACTS_CHARS: usize = 14_000;

pub struct SpecAgent;

impl SpecAgent {
    pub fn new() -> Self {
        Self
    }
}

impl Default for SpecAgent {
    fn default() -> Self {
        Self::new()
    }
}

fn param_str(task: &Task, key: &str) -> Option<String> {
    task.parameters
        .get(key)
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn param_bool(task: &Task, key: &str, default: bool) -> bool {
    task.parameters
        .get(key)
        .and_then(|v| v.as_bool())
        .unwrap_or(default)
}

/// Acepta array de strings o string separado por comas.
fn param_paths(task: &Task, keys: &[&str]) -> Vec<String> {
    let mut out = Vec::new();
    for key in keys {
        match task.parameters.get(*key) {
            Some(serde_json::Value::Array(items)) => {
                out.extend(items.iter().filter_map(|v| v.as_str().map(str::to_string)));
            }
            Some(serde_json::Value::String(s)) => {
                out.extend(s.split(',').map(|p| p.trim().to_string()).filter(|p| !p.is_empty()));
            }
            _ => {}
        }
    }
    out.sort();
    out.dedup();
    out
}

fn slugify(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut last_dash = true;
    for c in s.chars().flat_map(char::to_lowercase) {
        if c.is_ascii_alphanumeric() {
            out.push(c);
            last_dash = false;
        } else if !last_dash {
            out.push('-');
            last_dash = true;
        }
    }
    let trimmed = out.trim_matches('-');
    if trimmed.is_empty() {
        "spec".to_string()
    } else {
        trimmed.chars().take(60).collect()
    }
}

/// Lee un archivo del repo solo si queda confinado al root (anti path traversal).
fn read_confined(root: &Path, rel: &str, max_chars: usize) -> Result<String, String> {
    let rel_clean = rel.trim().trim_start_matches(['/', '\\']);
    if rel_clean.contains("..") {
        return Err(format!("path fuera del repo: {rel}"));
    }
    let path = root.join(rel_clean);
    let canon = path.canonicalize().map_err(|e| format!("{rel}: {e}"))?;
    let root_canon = root.canonicalize().map_err(|e| e.to_string())?;
    if !canon.starts_with(&root_canon) {
        return Err(format!("path fuera del repo: {rel}"));
    }
    let raw = std::fs::read_to_string(&canon).map_err(|e| format!("{rel}: {e}"))?;
    Ok(raw.chars().take(max_chars).collect())
}

/// Contexto de archivos declarados por el caller (read_paths/read_files).
fn gather_context(root: &Path, paths: &[String]) -> (Vec<String>, Vec<String>) {
    let mut blocks = Vec::new();
    let mut warnings = Vec::new();
    for rel in paths.iter().take(MAX_CONTEXT_FILES) {
        match read_confined(root, rel, MAX_FILE_CHARS) {
            Ok(content) => blocks.push(format!("### {rel}\n```\n{content}\n```")),
            Err(e) => warnings.push(e),
        }
    }
    (blocks, warnings)
}

/// facts.json = catálogo vivo de routes/services/agents/env_vars.
/// En mode=invent es la evidencia primaria de "esto ya existe / no existe".
fn facts_summary(root: &Path) -> Option<String> {
    let raw = std::fs::read_to_string(root.join(".harness/facts.json")).ok()?;
    Some(raw.chars().take(MAX_FACTS_CHARS).collect())
}

fn build_prompt(task: &Task, mode: &str, title: &str, context_blocks: &[String], facts: Option<&str>, spec_content: Option<&str>) -> String {
    let extra = param_str(task, "context").unwrap_or_default();
    let mut prompt = String::new();

    match mode {
        "invent" => {
            prompt.push_str(&format!(
                "Escribí una SPEC de una capacidad nueva para el repo ByeBut que \"{title}\".\n\n\
                 REGLA DE HONESTIDAD: antes de afirmar que la capacidad NO existe, revisá la evidencia del catálogo del repo (routes, services, agents, env_vars) y listá en la sección 'Evidencia de ausencia' las keywords concretas que buscaste y no encontraste. Si la evidencia es ambigua, declará la spec como 'propuesta a verificar', no como novedad confirmada.\n\n"
            ));
        }
        "review" => {
            prompt.push_str(&format!(
                "Revisá críticamente la siguiente spec \"{title}\" contra el contexto del repo. Evaluá: ¿el criterio de verificación es ejecutable? ¿faltan contratos (endpoints/tablas/env vars)? ¿riesgos omitidos? ¿claims honestos o hype? Entregá una review en markdown con secciones: Veredicto, Fortalezas, Debilidades, Cambios requeridos antes de implementar, Score 1-10.\n\n\
                 --- SPEC A REVISAR ---\n{spec}\n--- FIN SPEC ---\n\n",
                spec = spec_content.unwrap_or("(spec no provista)")
            ));
        }
        _ => {
            prompt.push_str(&format!(
                "Escribí una SPEC de implementación para \"{title}\" en el repo ByeBut (monorepo Next.js + Express + Rust sidecars + Python, Uruguay/UYU/Mercado Pago).\n\n"
            ));
        }
    }

    if !context_blocks.is_empty() {
        prompt.push_str("\n## Contexto del repo (archivos citados)\n\n");
        prompt.push_str(&context_blocks.join("\n\n"));
        prompt.push('\n');
    }
    if let Some(f) = facts {
        prompt.push_str("\n## Catálogo vivo del repo (.harness/facts.json, truncado)\n\n```json\n");
        prompt.push_str(f);
        prompt.push_str("\n```\n");
    }
    if !extra.is_empty() {
        prompt.push_str(&format!("\n## Contexto adicional del caller\n\n{extra}\n"));
    }

    prompt.push_str(&format!(
        "\n## Formato de salida (markdown)\n\n\
         # <título>\n\n\
         - **Estado**: draft | propuesta-a-verificar\n\
         - **Modo**: {mode}\n\
         - **Autor**: SpecAgent (DaVinci) — task `{task_id}` · {date}\n\n\
         ## Objetivo\n\n## Contexto y evidencia\n\n## Diseño\n\n\
         (contratos: endpoints, tablas, env vars, sidecars involucrados)\n\n\
         ## Archivos a tocar\n\n## Criterio de verificación\n\n\
         (comando o test concreto que prueba que la implementación anda — sin esto la spec no es implementable)\n\n\
         ## Riesgos\n\n## Lentes (wiring / freshness / claims)\n\n\
         ## Fuera de alcance\n\n## Próximos pasos\n\n\
         Escribí SOLO el markdown de la spec, sin preámbulos ni texto fuera del documento. Español rioplatense.",
        mode = mode,
        task_id = task.task_id,
        date = chrono::Local::now().format("%Y-%m-%d"),
    ));
    prompt
}

/// Secciones que una spec completa DEBE tener. Si faltan, el output del
/// LLM quedó truncado (cap de tokens del modelo ~2K) y se dispara una
/// llamada de continuación en vez de persistir una spec mutilada.
const REQUIRED_SPEC_SECTIONS: &[&str] = &["## Objetivo", "## Criterio de verificación", "## Próximos pasos"];
const REQUIRED_REVIEW_SECTIONS: &[&str] = &["## Veredicto", "## Cambios requeridos"];

fn required_sections(mode: &str) -> &'static [&'static str] {
    if mode == "review" { REQUIRED_REVIEW_SECTIONS } else { REQUIRED_SPEC_SECTIONS }
}

fn missing_sections(body: &str, mode: &str) -> Vec<&'static str> {
    // El modelo a veces emite `##  Objetivo` (doble espacio) o NBSP entre
    // el header y el título — contains() literal falla y la spec se marca
    // incompleta teniendo todas las secciones. Se normaliza whitespace
    // (incluye NBSP) a un solo espacio antes de comparar.
    let norm = body.split_whitespace().collect::<Vec<_>>().join(" ");
    required_sections(mode)
        .iter()
        .copied()
        .filter(|h| {
            let found = if mode == "review" {
                // La review no exige formato `## ` estricto: basta que el
                // título de la sección aparezca (evita falsos positivos
                // si el modelo usa ### o negrita).
                norm.to_lowercase().contains(&h[3..].to_lowercase())
            } else {
                norm.contains(h)
            };
            !found
        })
        .collect()
}

/// Segunda pasada: pide al LLM SOLO las secciones faltantes y las
/// concatena al cuerpo parcial. Devuelve (body_completo, complete).
async fn continue_truncated(
    client: &OllamaClient,
    system: &str,
    partial: &str,
    missing: &[&str],
    mode: &str,
) -> (String, bool) {
    let list = missing.join(", ");
    let prompt = format!(
        "La spec anterior quedó truncada por límite de tokens. Acá está el texto generado hasta ahora:\n\n\
         --- INICIO PARCIAL ---\n{partial}\n--- FIN PARCIAL ---\n\n\
         Generá ÚNICAMENTE las secciones que faltan, en markdown, empezando directamente con el primer header faltante. \
         Si la última sección del parcial quedó cortada a mitad, completala brevemente antes de seguir. \
         No repitas secciones ya escritas ni agregues preámbulo. \
         No escribas comentarios meta sobre el documento (ej. 'el parcial ya incluye...', 'no hay truncamiento...'): \
         emití SOLO el markdown de las secciones pedidas. Secciones faltantes: {list}.\n\
         Español rioplatense, conciso."
    );
    match client.generate_with_system(system, &prompt, 1800).await {
        Ok(cont) => {
            let cont = cont.trim().to_string();
            if cont.is_empty() {
                return (partial.to_string(), false);
            }
            let combined = format!("{}\n\n{}", partial.trim_end(), cont);
            // Re-chequeo contra TODAS las requeridas (la continuación pudo
            // venir incompleta también).
            let complete = missing_sections(&combined, mode).is_empty();
            (combined, complete)
        }
        Err(_) => (partial.to_string(), false),
    }
}

/// Borrador determinista cuando el LLM no responde: honesto, nunca fabrica contenido.
fn draft_body(task: &Task, mode: &str, title: &str) -> String {
    format!(
        "# {title}\n\n\
         > ⚠️ **BORRADOR AUTOMÁTICO — LLM :8092 no disponible**\n>\
         > SpecAgent (DaVinci) no pudo generar el cuerpo con el oráculo.\n>\
         > Completar manualmente o re-ejecutar cuando :8092 esté arriba.\n\n\
         - **Estado**: draft\n- **Modo**: {mode}\n- **Autor**: SpecAgent (DaVinci) — task `{task_id}`\n\n\
         ## Objetivo\n\n{brief}\n\n\
         ## Contexto y evidencia\n\n_Pendiente — recopilar del repo._\n\n\
         ## Diseño\n\n_Pendiente._\n\n\
         ## Archivos a tocar\n\n_Pendiente._\n\n\
         ## Criterio de verificación\n\n_Pendiente — definir el comando/test que prueba la implementación._\n\n\
         ## Riesgos\n\n_Pendiente._\n\n\
         ## Lentes (wiring / freshness / claims)\n\n_Pendiente._\n\n\
         ## Fuera de alcance\n\n_Pendiente._\n\n\
         ## Próximos pasos\n\n1. Completar este borrador.\n2. Re-ejecutar SpecAgent con el LLM disponible para una spec completa.\n",
        task_id = task.task_id,
        brief = param_str(task, "brief").or_else(|| param_str(task, "topic")).unwrap_or_else(|| title.to_string()),
    )
}

/// ¿Algún write_path declarado cubre docs/specs/ (o un subdir)?
fn write_paths_cover_specs(task: &Task) -> bool {
    param_paths(task, &["write_paths", "write_path", "target_path"])
        .iter()
        .any(|p| {
            let p = p.trim_end_matches(['*', '/']);
            p == SPECS_DIR || p.starts_with(&format!("{SPECS_DIR}/")) || SPECS_DIR.starts_with(p)
        })
}

/// Escribe el markdown final en docs/specs/ (o subdir reviews/). Devuelve path relativo.
fn persist_spec(root: &Path, task: &Task, mode: &str, title: &str, body: &str) -> Result<(String, usize), String> {
    let now = chrono::Local::now();
    let date = now.format("%Y-%m-%d").to_string();
    let slug = slugify(title);
    let subdir = if mode == "review" { "reviews" } else { "" };
    let dir_rel = if subdir.is_empty() {
        SPECS_DIR.to_string()
    } else {
        format!("{SPECS_DIR}/{subdir}")
    };
    let dir = root.join(&dir_rel);
    std::fs::create_dir_all(&dir).map_err(|e| format!("mkdir {}: {e}", dir.display()))?;

    let suffix = if mode == "review" { "-review" } else { "" };
    let mut path = dir.join(format!("{date}-{slug}{suffix}.md"));
    if path.exists() {
        path = dir.join(format!("{date}-{slug}{suffix}-{}.md", now.format("%H%M%S")));
    }

    // Defensa en profundidad: el path final debe quedar dentro de docs/specs/.
    let canon_dir = dir.canonicalize().map_err(|e| e.to_string())?;
    let specs_root = root.join(SPECS_DIR).canonicalize().map_err(|e| e.to_string())?;
    if !canon_dir.starts_with(&specs_root) {
        return Err("path de escritura fuera de docs/specs/".to_string());
    }

    let doc = format!(
        "{body}\n\n---\n\n*Generado por SpecAgent (DaVinci) — task `{}` · {}*\n",
        task.task_id,
        now.format("%Y-%m-%d %H:%M")
    );
    std::fs::write(&path, &doc).map_err(|e| format!("write {}: {e}", path.display()))?;

    let rel = path
        .strip_prefix(root)
        .unwrap_or(&path)
        .to_string_lossy()
        .replace('\\', "/");
    Ok((rel, doc.len()))
}

#[async_trait]
impl Subagent for SpecAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let mut warnings: Vec<String> = Vec::new();
        let root = repo_root();

        let mode = param_str(task, "mode").unwrap_or_else(|| "spec".into());
        if !["spec", "invent", "review"].contains(&mode.as_str()) {
            return SubagentResult {
                task_id: task.task_id.clone(),
                agent_name: self.name(),
                success: false,
                result: json!({ "agent": self.name(), "error": format!("mode inválido: {mode} (spec|invent|review)") }),
                execution_time_ms: start.elapsed().as_millis() as u64,
                error: Some(format!("invalid_mode: {mode}")),
            };
        }

        let title = param_str(task, "brief")
            .or_else(|| param_str(task, "topic"))
            .or_else(|| param_str(task, "title"))
            .unwrap_or_else(|| match mode.as_str() {
                "review" => "review-de-spec".to_string(),
                "invent" => "capacidad-nueva".to_string(),
                _ => "spec-sin-titulo".to_string(),
            });

        // Contexto: archivos citados + facts.json (evidencia de qué existe).
        let read_paths = param_paths(task, &["read_paths", "read_files", "context_files"]);
        let (ctx_blocks, ctx_warnings) = gather_context(&root, &read_paths);
        warnings.extend(ctx_warnings);
        let facts = if mode == "review" { None } else { facts_summary(&root) };

        // mode=review: leer la spec a criticar (confined a docs/).
        let spec_content = if mode == "review" {
            match param_str(task, "spec_path") {
                Some(p) => match read_confined(&root, &p, 20_000) {
                    Ok(c) => Some(c),
                    Err(e) => {
                        warnings.push(format!("spec_path: {e}"));
                        None
                    }
                },
                None => {
                    warnings.push("mode=review sin spec_path — se revisa solo el título".to_string());
                    None
                }
            }
        } else {
            None
        };

        // Generación LLM con fallback honesto.
        let prompt = build_prompt(task, &mode, &title, &ctx_blocks, facts.as_deref(), spec_content.as_deref());
        let system = "Sos SpecAgent (DaVinci), arquitecto de specs del repo ByeBut. Escribís specs precisas en español rioplatense. Nunca inventes evidencia: lo que no está en el contexto se declara como supuesto.";
        let max_tokens = task
            .parameters
            .get("max_tokens")
            .and_then(|v| v.as_u64())
            .unwrap_or(3000) as usize;

        let _permit = acquire_llm_permit().await;
        let client = byebut_llm_client();
        let mut spec_complete = true;
        let (body, llm_used) = match client.generate_with_system(system, &prompt, max_tokens).await {
            Ok(raw) => {
                let trimmed = raw.trim().to_string();
                if trimmed.is_empty() {
                    spec_complete = false;
                    (draft_body(task, &mode, &title), false)
                } else {
                    // Anti-truncamiento: si el modelo cortó por cap de
                    // tokens, pedir solo las secciones faltantes y
                    // concatenar — nunca persistir una spec mutilada.
                    let missing = missing_sections(&trimmed, &mode);
                    if missing.is_empty() {
                        (trimmed, true)
                    } else {
                        let (continued, complete) =
                            continue_truncated(&client, system, &trimmed, &missing, &mode).await;
                        spec_complete = complete;
                        if !complete {
                            warnings.push(format!(
                                "spec incompleta tras continuación: faltan secciones {}",
                                missing_sections(&continued, &mode).join(", ")
                            ));
                        }
                        (continued, true)
                    }
                }
            }
            Err(e) => {
                spec_complete = false;
                warnings.push(format!("LLM :8092 no disponible: {e}"));
                (draft_body(task, &mode, &title), false)
            }
        };

        // Persistencia: solo si el caller declaró write_paths que cubren
        // docs/specs/ y no pidió write=false. La médula ya gateó el intent.
        let want_write = param_bool(task, "write", true);
        let mut spec_path = None;
        let mut bytes = body.len();
        if want_write {
            if write_paths_cover_specs(task) {
                match persist_spec(&root, task, &mode, &title, &body) {
                    Ok((rel, len)) => {
                        spec_path = Some(rel);
                        bytes = len;
                    }
                    Err(e) => {
                        warnings.push(format!("persist: {e}"));
                        spec_path = None;
                    }
                }
            } else {
                warnings.push(
                    "write_paths ausente o no cubre docs/specs/ — spec devuelta en result.spec_markdown sin persistir"
                        .to_string(),
                );
            }
        } else {
            warnings.push("write=false — spec devuelta sin persistir".to_string());
        }

        let mut result = json!({
            "agent": self.name(),
            "figure": "DaVinci",
            "domain": "estrategia",
            "mode": mode,
            "title": title,
            "llm_used": llm_used,
            "spec_complete": spec_complete,
            "spec_path": spec_path,
            "bytes": bytes,
            "warnings": warnings,
        });
        if spec_path.is_none() {
            // Sin persistir: incluir el markdown para que el caller lo use.
            result["spec_markdown"] = json!(body);
        }

        SubagentResult {
            task_id: task.task_id.clone(),
            agent_name: self.name(),
            success: true,
            result,
            execution_time_ms: start.elapsed().as_millis() as u64,
            error: None,
        }
    }

    fn name(&self) -> String {
        "SpecAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec!["spec_write".into(), "spec_review".into(), "capability_invent".into(), "spec_from_pendiente".into()]
    }

    fn priority(&self) -> u32 {
        2
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(SpecAgent::new())
    }
}
