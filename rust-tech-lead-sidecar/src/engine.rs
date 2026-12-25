//! Engine — el núcleo LLM del Director Técnico.
//!
//! Dos llamadas por ciclo:
//! 1. `diagnose` — modelo rápido (audit tier): dado el agente + métricas +
//!    digest de código, produce diagnóstico + propuesta JSON.
//! 2. `propose`  — modelo code (code tier): dado el diagnóstico, produce
//!    edits quirúrgicos {search, replace} por archivo.
//!
//! Todo pasa por el mesh :8092 con task_type scoping para el routing
//! aprendido (audit → diagnose, code → propose).

use crate::config::Config;
use crate::observer::AgentHealth;
use rust_shared_modules::llm::ollama::{OllamaClient, OllamaConfig, LLM_TASK_TYPE};
use serde_json::Value;

pub struct Engine {
    diag_client: OllamaClient,
    code_client: OllamaClient,
    /// Reviewer local — Qwen 1.5B vía Ollama :11434 (instancia
    /// independiente del mesh :8092: mismo modelo, otro propósito).
    /// Pre-filtro de parches antes de la cola de aprobación humana.
    review_client: OllamaClient,
    http: reqwest::Client,
    /// Cliente dedicado al swarm (:9084/:8084) — el oráculo puede tardar
    /// ~90s por archivo (2 intentos × 45s), muy por encima del timeout
    /// de 30s del cliente http general.
    swarm_http: reqwest::Client,
    cfg: Config,
}

/// Resultado de diagnóstico de un agente.
#[derive(Debug)]
pub struct Diagnosis {
    pub agent: String,
    pub summary: String,
    pub risk: String, // low | medium | high
    pub signals: Vec<String>,
    pub raw: Value,
}

/// Una mejora propuesta sobre un archivo.
#[derive(Debug)]
pub struct ProposedEdit {
    pub file: String,
    pub rationale: String,
    pub search: String,
    pub replace: String,
}

/// Resultado de verify_diagnosis: verdict del LLM + evidencia citada.
#[derive(Debug)]
pub struct VerifyOutcome {
    pub verdict: String, // confirmed | rejected | unclear
    pub reason: String,
    pub evidence: Vec<String>,
}

impl Engine {
    pub fn new(cfg: Config) -> Self {
        let base = OllamaConfig {
            base_url: cfg.llm_url.clone(),
            model: cfg.diagnose_model.clone(),
            timeout: std::time::Duration::from_secs(180),
        };
        let code_cfg = OllamaConfig {
            model: cfg.code_model.clone(),
            ..base.clone()
        };
        let review_url = std::env::var("BYEBUT_TECHLEAD_REVIEW_URL")
            .unwrap_or_else(|_| "http://127.0.0.1:11434".to_string());
        let review_model = std::env::var("BYEBUT_TECHLEAD_REVIEW_MODEL")
            .unwrap_or_else(|_| "qwen2.5:1.5b-instruct".to_string());
        Self {
            diag_client: OllamaClient::new(base),
            code_client: OllamaClient::new(code_cfg),
            review_client: OllamaClient::new(OllamaConfig {
                base_url: review_url,
                model: review_model,
                timeout: std::time::Duration::from_secs(60),
            }),
            http: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()
                .unwrap_or_default(),
            swarm_http: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(150))
                .build()
                .unwrap_or_default(),
            cfg,
        }
    }

    /// Fase 1: diagnóstico del agente. Devuelve None si el LLM dice
    /// "sin mejoras claras" (honestidad > actividad).
    pub async fn diagnose(
        &self,
        agent: &str,
        health: &AgentHealth,
        digest: &str,
        recent_errors: &[Value],
        mission: &str,
    ) -> Result<Option<Diagnosis>, String> {
        let errors_excerpt: String = recent_errors
            .iter()
            .take(8)
            .map(|e| {
                format!(
                    "- {} | success={} | {}ms | kind={}",
                    e.get("task_type").and_then(|v| v.as_str()).unwrap_or("?"),
                    e.get("success").and_then(|v| v.as_bool()).unwrap_or(false),
                    e.get("execution_time_ms").and_then(|v| v.as_u64()).unwrap_or(0),
                    e.get("failure_kind").and_then(|v| v.as_str()).unwrap_or("-")
                )
            })
            .collect::<Vec<_>>()
            .join("\n");

        let prompt = format!(
            "Sos el Director Técnico del swarm ByeBut. Analizás al agente `{agent}`.\n\n\
             MÉTRICAS (ventana {}h):\n\
             - ejecuciones: {} (success={}, agent_errors={}, infra={}, caller={})\n\
             - success_rate atribuible: {:.1}%\n\
             - latencia promedio: {}ms\n\n\
             ERRORES RECIENTES:\n{}\n\n\
             CÓDIGO FUENTE (digest):\n{}\n{}\n\
             Respondé SOLO con JSON válido, sin texto extra:\n\
             {{\"diagnosis\":\"<qué está mal o qué se puede mejorar>\",\n\
             \"risk\":\"low|medium|high\",\n\
             \"improvement\":\"<descripción concreta de la mejora>\",\n\
             \"files\":[\"<path relativo al repo>\"],\n\
             \"no_improvement\":false}}\n\
             Si el agente está sano y no hay mejora clara, respondé\n\
             {{\"diagnosis\":\"sano\",\"no_improvement\":true}}",
            self.cfg.perf_window_hours,
            health.total,
            health.successes,
            health.agent_errors,
            health.infra_errors,
            health.caller_errors,
            health.attributable_rate * 100.0,
            health.avg_ms,
            if errors_excerpt.is_empty() { "(sin errores recientes)".to_string() } else { errors_excerpt },
            digest,
            if mission.trim().is_empty() {
                String::new()
            } else {
                format!(
                    "\nDIRECTIVA DE MISIÓN VIGENTE (roadmap de auditoría — priorizá diagnósticos que la avancen):\n{}\n",
                    mission.trim()
                )
            },
        );

        let system = "Sos un auditor de código Rust senior. Respondés SOLO JSON válido. Sé específico: citá funciones, patrones, líneas. No des opiniones vagas.";

        let result = LLM_TASK_TYPE
            .scope("techlead_diagnose".to_string(), async {
                self.diag_client
                    .generate_with_system(system, &prompt, 2048)
                    .await
            })
            .await;

        let text = result.map_err(|e| format!("LLM diagnose falló: {e}"))?;
        let json_str = crate::safety::extract_json(&text).ok_or("respuesta sin JSON")?;
        let v: Value = serde_json::from_str(json_str).map_err(|e| format!("JSON inválido: {e}"))?;

        if v.get("no_improvement").and_then(|x| x.as_bool()).unwrap_or(false) {
            return Ok(None);
        }

        let diagnosis = Diagnosis {
            agent: agent.to_string(),
            summary: v
                .get("diagnosis")
                .and_then(|x| x.as_str())
                .unwrap_or("?")
                .to_string(),
            risk: v
                .get("risk")
                .and_then(|x| x.as_str())
                .unwrap_or("medium")
                .to_string(),
            signals: vec![
                format!("success_rate={:.1}%", health.attributable_rate * 100.0),
                format!("agent_errors={}", health.agent_errors),
                format!("total={}", health.total),
            ],
            raw: v,
        };
        Ok(Some(diagnosis))
    }

    /// Fase 2: proponer edits quirúrgicos sobre los archivos del agente.
    /// Devuelve lista de ProposedEdit validados estructuralmente.
    ///
    /// Orden de intento:
    /// 1. **Swarm oracle** — `POST {swarm}/api/v1/subagents/patch-edits`
    ///    delega en `oracle_patch_edits` de goal_pipeline (prompt probado,
    ///    anchor-check exactly-once, retry con feedback, modelo rápido
    ///    `BYEBUT_ORACLE_MODEL`). Es la capacidad del swarm, no un LLM
    ///    propose paralelo.
    /// 2. **LLM directo** (fallback) — si ningún sidecar del swarm
    ///    responde o el oráculo no produce edits.
    pub async fn propose_edits(
        &self,
        agent: &str,
        diagnosis: &Diagnosis,
        file_contents: &[(String, String)], // (rel_path, excerpt con números de línea)
        feedback: Option<&str>,
    ) -> Result<Vec<ProposedEdit>, String> {
        if let Some(edits) = self
            .propose_via_swarm(agent, diagnosis, file_contents, feedback)
            .await
        {
            if !edits.is_empty() {
                return Ok(edits);
            }
        }
        self.propose_via_llm(agent, diagnosis, file_contents, feedback)
            .await
    }

    /// Propone edits vía el oráculo del swarm (patch-edits endpoint).
    /// Devuelve None si el swarm no responde o no produce edits válidos
    /// (el caller cae al fallback LLM).
    async fn propose_via_swarm(
        &self,
        agent: &str,
        diagnosis: &Diagnosis,
        file_contents: &[(String, String)],
        feedback: Option<&str>,
    ) -> Option<Vec<ProposedEdit>> {
        let improvement = diagnosis
            .raw
            .get("improvement")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let mut instruction = format!(
            "Agente `{agent}` del swarm. Diagnóstico: {}. Mejora a implementar: {}",
            diagnosis.summary, improvement
        );
        if let Some(f) = feedback {
            instruction.push_str(&format!("\nFeedback del intento anterior: {f}"));
        }

        // El swarm exige X-Sidecar-Key cuando SIDECAR_API_KEY está
        // configurada (sidecar_api_key_guard). Misma env var que pm2
        // inyecta al sidecar.
        let sidecar_key = std::env::var("SIDECAR_API_KEY").ok();
        // VC del swarm (BYEBUT_AGENT_VC_MODE=enforce → x-agent-vc
        // obligatorio para scope subagents:execute).
        let agent_vc = std::env::var("BYEBUT_AGENT_VC").ok();
        let mut out: Vec<ProposedEdit> = Vec::new();
        'outer: for (path, excerpt) in file_contents.iter().take(self.cfg.max_files_per_agent) {
            for base in &self.cfg.swarm_urls {
                let url = format!("{base}/api/v1/subagents/patch-edits");
                let body = serde_json::json!({
                    "file_path": path,
                    "instruction": instruction,
                    "excerpt": excerpt,
                });
                let mut req = self
                    .swarm_http
                    .post(&url)
                    .json(&body)
                    .timeout(std::time::Duration::from_secs(150));
                if let Some(k) = &sidecar_key {
                    req = req.header("x-sidecar-key", k);
                }
                if let Some(v) = &agent_vc {
                    req = req.header("x-agent-vc", v);
                }
                let req = rust_shared_modules::sidecar_auth::sign_reqwest(
                    req,
                    "POST",
                    "/api/v1/subagents/patch-edits",
                );
                let resp = match req.send().await {
                    Ok(r) if r.status().is_success() => r,
                    _ => continue, // probar siguiente sidecar
                };
                let v: serde_json::Value = match resp.json().await {
                    Ok(v) => v,
                    Err(_) => continue,
                };
                if let Some(arr) = v.get("edits").and_then(|e| e.as_array()) {
                    for e in arr.iter().take(self.cfg.max_edits_per_file) {
                        let (Some(s), Some(r)) = (
                            e.get("search").and_then(|x| x.as_str()),
                            e.get("replace")
                                .or_else(|| e.get("replace_with"))
                                .or_else(|| e.get("new"))
                                .and_then(|x| x.as_str()),
                        ) else {
                            continue;
                        };
                        out.push(ProposedEdit {
                            file: path.clone(),
                            rationale: e
                                .get("rationale")
                                .and_then(|x| x.as_str())
                                .unwrap_or("oracle patch")
                                .to_string(),
                            search: s.to_string(),
                            replace: r.to_string(),
                        });
                    }
                    continue 'outer; // este archivo ya tiene edits del swarm
                }
            }
        }
        if out.is_empty() {
            None
        } else {
            Some(out)
        }
    }

    /// Fallback: proponer edits con el LLM directo del mesh (:8092).
    async fn propose_via_llm(
        &self,
        agent: &str,
        diagnosis: &Diagnosis,
        file_contents: &[(String, String)],
        feedback: Option<&str>,
    ) -> Result<Vec<ProposedEdit>, String> {
        let files_block: String = file_contents
            .iter()
            .map(|(p, c)| format!("### {p}\n```rust\n{c}\n```"))
            .collect::<Vec<_>>()
            .join("\n\n");

        let prompt = format!(
            "Sos el Director Técnico del swarm ByeBut.\n\n\
             AGENTE: {agent}\n\
             DIAGNÓSTICO: {}\n\
             RIESGO: {}\n\n\
             ARCHIVOS CANDIDATOS (excerpt con números de línea):\n\n{}\n{}\n\
             Generá edits quirúrgicos search/replace que implementen la mejora.\n\
             REGLAS DURAS:\n\
             - `search` debe ser texto EXACTO copiado del archivo (incluye indentación).\n\
             - `replace` es el texto nuevo completo que reemplaza a `search`.\n\
             - Máximo {} edits por archivo, {} archivos.\n\
             - No cambies firmas públicas ni contratos — mejoras internas.\n\
             - Respondé SOLO JSON:\n\
             {{\"edits\":[{{\"file\":\"<path relativo>\",\"rationale\":\"...\",\
             \"search\":\"...\",\"replace\":\"...\"}}]}}",
            diagnosis.summary,
            diagnosis.risk,
            files_block,
            feedback.map(|f| format!(
                "\nFEEDBACK DEL INTENTO ANTERIOR — estos `search` NO aparecen literalmente en los archivos; regenerá TODO el set de edits copiando el texto EXACTO del excerpt (con indentación y EOL correctos):\n{f}\n"
            )).unwrap_or_default(),
            self.cfg.max_edits_per_file,
            self.cfg.max_files_per_agent,
        );

        let system = "Sos un cirujano de código Rust. Generás patches mínimos y exactos. JSON válido solamente.";

        let result = LLM_TASK_TYPE
            .scope("techlead_codegen".to_string(), async {
                self.code_client
                    .generate_with_system(system, &prompt, 4096)
                    .await
            })
            .await
            .map_err(|e| format!("LLM propose falló: {e}"))?;

        let json_str = crate::safety::extract_json(&result).ok_or("propuesta sin JSON")?;
        let v: Value = serde_json::from_str(json_str).map_err(|e| format!("JSON inválido: {e}"))?;

        let mut out = Vec::new();
        if let Some(edits) = v.get("edits").and_then(|e| e.as_array()) {
            for e in edits {
                let file = e.get("file").and_then(|f| f.as_str()).unwrap_or("").to_string();
                let rationale = e
                    .get("rationale")
                    .and_then(|r| r.as_str())
                    .unwrap_or("")
                    .to_string();
                // Un edit puede traer search/replace directo o un array.
                if let (Some(s), Some(r)) = (
                    e.get("search").and_then(|x| x.as_str()),
                    e.get("replace").and_then(|x| x.as_str()),
                ) {
                    out.push(ProposedEdit {
                        file: file.clone(),
                        rationale: rationale.clone(),
                        search: s.to_string(),
                        replace: r.to_string(),
                    });
                }
            }
        }
        Ok(out)
    }

    /// Fase 1.5: verificación del diagnóstico contra el código real.
    /// El LLM debe CITAR evidencia literal del archivo (snippet exacto).
    /// cycle.rs valida que la evidencia exista verbatim en el fuente —
    /// si el modelo alucina la causa (pasó con OutputTransformerAgent y
    /// DuoOrchestrator el 2026-12-17), se descarta antes de gastar tokens
    /// en propose.
    pub async fn verify_diagnosis(
        &self,
        agent: &str,
        diagnosis: &Diagnosis,
        file_content: &str,
    ) -> Result<VerifyOutcome, String> {
        // Presupuesto: ~20KB de contexto alcanza para citar evidencia.
        let excerpt: String = file_content.chars().take(20_000).collect();
        let prompt = format!(
            "Sos un revisor de diagnósticos de código Rust.\n\n\
             AGENTE: {agent}\n\
             DIAGNÓSTICO PREVIO: {}\n\
             MEJORA PROPUESTA: {}\n\
             RIESGO DECLARADO: {}\n\n\
             ARCHIVO FUENTE (primeros 20K chars):\n```rust\n{excerpt}\n```\n\n\
             Tu tarea: ¿el diagnóstico describe un problema REAL y LOCALIZABLE\n\
             en este código? Respondé SOLO JSON válido:\n\
             {{\"verdict\":\"confirmed|rejected|unclear\",\n\
             \"evidence\":[\"<snippet EXACTO copiado del archivo que prueba el problema>\"],\n\
             \"reason\":\"<1-2 líneas>\"}}\n\
             REGLAS:\n\
             - evidence debe ser texto literal del archivo (podés truncar, pero\n\
               cada string debe aparecer verbatim — nada de paráfrasis).\n\
             - Si el problema ya está resuelto en el código visible, verdict=rejected.\n\
             - Si el diagnóstico es vago o la causa no es verificable en el código,\n\
               verdict=unclear.",
            diagnosis.summary,
            diagnosis
                .raw
                .get("improvement")
                .and_then(|v| v.as_str())
                .unwrap_or(""),
            diagnosis.risk,
            excerpt = excerpt,
        );

        let system = "Sos un auditor implacable. JSON válido solamente. La evidencia debe ser literal del código.";
        let result = LLM_TASK_TYPE
            .scope("techlead_verify".to_string(), async {
                self.diag_client
                    .generate_with_system(system, &prompt, 1024)
                    .await
            })
            .await
            .map_err(|e| format!("LLM verify falló: {e}"))?;

        let json_str = crate::safety::extract_json(&result).ok_or("verify sin JSON")?;
        let v: Value = serde_json::from_str(json_str).map_err(|e| format!("JSON inválido: {e}"))?;

        let verdict = v
            .get("verdict")
            .and_then(|x| x.as_str())
            .unwrap_or("unclear")
            .to_string();
        let reason = v
            .get("reason")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .to_string();
        let evidence: Vec<String> = v
            .get("evidence")
            .and_then(|e| e.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| x.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| s.len() >= 10)
                    .collect()
            })
            .unwrap_or_default();

        Ok(VerifyOutcome {
            verdict,
            reason,
            evidence,
        })
    }

    /// Review de parche con el Qwen 1.5B local (Ollama :11434) —
    /// pre-filtro ANTES de la cola de aprobación humana.
    ///
    /// El reviewer no juzga calidad estética: caza las clases de fallo
    /// que ya observamos en vivo (2026-12-17, 11/11 propuestas malas):
    /// dead code (fn agregada sin call site), métodos/structs
    /// duplicados, slices por bytes que panican en UTF-8, placeholders
    /// que enmascaran errores reales, cambios de firma pública.
    ///
    /// Devuelve `Ok((true, _))` = pasar, `Ok((false, issues))` = rechazado
    /// por el reviewer, `Err` = reviewer caído → fail-open (no gatea
    /// disponibilidad; el humano sigue siendo el gate final).
    pub async fn review_patch(
        &self,
        agent: &str,
        diagnosis_summary: &str,
        edits_block: &str,
    ) -> Result<(bool, Vec<String>), String> {
        let prompt = format!(
            "Sos un revisor de parches de código Rust.\n\n\
             AGENTE: {agent}\nDIAGNÓSTICO: {diagnosis_summary}\n\n\
             PROPUESTA DE EDITS (search/replace):\n{edits_block}\n\n\
             Evaluá SOLO estos fallos concretos:\n\
             1. dead_code: agrega función/método/helper que nada llama.\n\
             2. duplicate: duplica un método, struct o brazo de match ya existente.\n\
             3. utf8_panic: slice por bytes tipo &s[..N] o &s[a..b] que puede cortar un char multibyte.\n\
             4. placeholder_mask: inyecta valores fake/placeholder que ocultan el error real.\n\
             5. signature_change: cambia firmas públicas, structs o contratos.\n\
             6. unrelated: el edit no implementa el diagnóstico declarado.\n\n\
             Respondé SOLO JSON: {{\"ok\":true|false,\"issues\":[\"<fallo>: <detalle>\"]}}\n\
             ok=true solo si NO hay ninguno de los fallos 1-6. Sé estricto: ante la duda, ok=false."
        );
        let system = "Revisor de parches Rust. JSON válido solamente. Estricto.";
        let result = LLM_TASK_TYPE
            .scope("techlead_review".to_string(), async {
                self.review_client
                    .generate_with_system(system, &prompt, 512)
                    .await
            })
            .await
            .map_err(|e| format!("review LLM falló: {e}"))?;
        let json_str = crate::safety::extract_json(&result).ok_or("review sin JSON")?;
        let v: serde_json::Value =
            serde_json::from_str(json_str).map_err(|e| format!("review JSON inválido: {e}"))?;
        let ok = v.get("ok").and_then(|x| x.as_bool()).unwrap_or(false);
        let issues = v
            .get("issues")
            .and_then(|x| x.as_array())
            .map(|a| {
                a.iter()
                    .filter_map(|i| i.as_str().map(|s| s.to_string()))
                    .collect()
            })
            .unwrap_or_default();
        Ok((ok, issues))
    }

    /// Ping al mesh LLM (para /health).
    pub async fn ping_llm(&self) -> bool {
        self.http
            .get(format!("{}/health", self.cfg.llm_url))
            .timeout(std::time::Duration::from_secs(3))
            .send()
            .await
            .map(|r| r.status().is_success())
            .unwrap_or(false)
    }
}
