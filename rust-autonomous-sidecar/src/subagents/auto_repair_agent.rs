//! Auto Repair Agent - Agente de Reparación Automática con integración SPARK
//!
//! Este módulo implementa un agente que utiliza SPARK Engine para:
//! - Análisis y optimización de patrones de rendimiento
//! - Detección de memory leaks y prevención de OOM
//! - Auto-reparación y circuit breaking preventivo

use super::workspace_registry::task_root;
use super::{Subagent, SubagentResult, Task};
use crate::modules::spark_integration::SparkIntegration;
use async_trait::async_trait;
use std::path::Path;
use std::sync::Arc;

pub struct AutoRepairAgent {
    spark: Arc<SparkIntegration>,
}

impl std::fmt::Debug for AutoRepairAgent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AutoRepairAgent").finish()
    }
}

impl Clone for AutoRepairAgent {
    fn clone(&self) -> Self {
        Self {
            spark: Arc::clone(&self.spark),
        }
    }
}

impl AutoRepairAgent {
    pub fn new() -> Self {
        Self {
            spark: Arc::new(SparkIntegration::new()),
        }
    }

    fn read_safe_file(root: &Path, rel: &str) -> Option<(String, String)> {
        if rel.is_empty() || rel.contains("..") {
            return None;
        }
        let p = Path::new(rel);
        if p.is_absolute() {
            return None;
        }
        let full = root.join(p);
        let content = std::fs::read_to_string(&full).ok()?;
        let capped: String = content.chars().take(64_000).collect();
        Some((rel.to_string(), capped))
    }

    fn build_patch_proposals(file_label: &str, content: &str) -> Vec<serde_json::Value> {
        let mut patches = Vec::new();
        let lines: Vec<&str> = content.lines().collect();
        for (idx, line) in lines.iter().enumerate() {
            if patches.len() >= 10 {
                break;
            }
            let trimmed = line.trim();
            if trimmed.starts_with("//") {
                continue;
            }
            if trimmed.contains(".unwrap()") {
                // Generar formato {search, replace} compatible con PatchAgent
                let search = line.to_string();
                let replace = line.replace(".unwrap()", ".ok().unwrap_or_default()");
                patches.push(serde_json::json!({
                    "search": search,
                    "replace": replace,
                    "pattern": "unwrap_in_production",
                    "severity": "medium",
                    "file_path": file_label,
                    "line": idx + 1,
                }));
            } else if trimmed.contains("TODO:") || trimmed.contains("FIXME:") {
                // Marcar como issue pero no aplicar parche (requiere contexto)
                patches.push(serde_json::json!({
                    "search": line,
                    "replace": line,
                    "pattern": "todo_marker",
                    "severity": "low",
                    "file_path": file_label,
                    "line": idx + 1,
                    "action": "track_issue",
                }));
            }
        }
        patches
    }

    fn parse_service_names(service_name: &str) -> Result<Vec<&str>, &'static str> {
        if service_name.len() > 2048 {
            return Err("service_name excede el límite permitido");
        }
        let names: Vec<&str> = service_name.split_whitespace().collect();
        if names.is_empty() || names.len() > 16 {
            return Err("service_name requiere entre 1 y 16 nombres PM2");
        }
        for name in &names {
            let mut bytes = name.bytes();
            if !bytes
                .next()
                .is_some_and(|byte| byte.is_ascii_alphanumeric())
                || !bytes
                    .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
                || name.len() > 128
            {
                return Err("service_name contiene un nombre PM2 inválido");
            }
        }
        Ok(names)
    }

    fn apply_patches(
        root: &Path,
        file_path: &str,
        patches: &[serde_json::Value],
    ) -> Result<usize, String> {
        let full_path = root.join(file_path);
        let mut content = std::fs::read_to_string(&full_path)
            .map_err(|e| format!("no se pudo leer {file_path}: {e}"))?;

        let mut applied = 0;
        for patch in patches {
            let search = patch.get("search")
                .and_then(|v| v.as_str())
                .ok_or("patch sin search")?;
            let replace = patch.get("replace")
                .and_then(|v| v.as_str())
                .ok_or("patch sin replace")?;

            if content.contains(search) {
                content = content.replace(search, replace);
                applied += 1;
            }
        }

        if applied > 0 {
            std::fs::write(&full_path, content)
                .map_err(|e| format!("no se pudo escribir {file_path}: {e}"))?;
        }

        Ok(applied)
    }

    /// verify_repair: aplica patches (o `content`) a `file_path`, verifica
    /// el candidato con rustfmt (parser determinista) y solo escribe si
    /// parsea. Publica `repair.verify` al event hub con el veredicto.
    async fn verify_repair(&self, task: &Task, start: std::time::Instant) -> SubagentResult {
        let fail = |msg: String| {
            Self::publish_verify_event(task, &self.name(), false, &msg);
            SubagentResult::failure(
                task.task_id.clone(),
                self.name(),
                msg,
                start.elapsed().as_millis() as u64,
            )
        };

        let rel = match task.parameters.get("file_path").and_then(|v| v.as_str()) {
            Some(p) if !p.is_empty() => p.to_string(),
            _ => return fail("verify_repair requiere parameters.file_path".to_string()),
        };
        if !rel.ends_with(".rs") {
            return fail(format!(
                "verify_repair v1 solo verifica .rs (rustfmt): {rel}"
            ));
        }
        let root = task_root(task);
        let (label, original) = match Self::read_safe_file(&root, &rel) {
            Some(v) => v,
            None => return fail(format!("no se pudo leer {rel} de forma segura")),
        };

        // Candidato: `content` completo o patches search/replace.
        let candidate = if let Some(content) = task.parameters.get("content").and_then(|v| v.as_str()) {
            content.to_string()
        } else {
            let patches = task
                .parameters
                .get("patches")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            if patches.is_empty() {
                return fail("verify_repair requiere parameters.content o parameters.patches[]".to_string());
            }
            let mut c = original.clone();
            let mut applied = 0usize;
            for patch in &patches {
                let (Some(search), Some(replace)) = (
                    patch.get("search").and_then(|v| v.as_str()),
                    patch.get("replace").and_then(|v| v.as_str()),
                ) else {
                    continue;
                };
                if c.contains(search) {
                    c = c.replacen(search, replace, 1);
                    applied += 1;
                }
            }
            if applied == 0 {
                return fail("ningún patch matcheó el contenido actual".to_string());
            }
            c
        };

        // Verificación determinista ANTES de escribir: rustfmt parsea el
        // archivo — exit != 0 = error de sintaxis real, no formato.
        let tmp = std::env::temp_dir().join(format!("byebut_verify_{}.rs", uuid::Uuid::new_v4()));
        if let Err(e) = std::fs::write(&tmp, &candidate) {
            return fail(format!("no se pudo escribir candidato temporal: {e}"));
        }
        let verify = crate::hidden_command::hidden_tokio_command("rustfmt")
            .args(["--emit", "stdout"])
            .arg(&tmp)
            .output()
            .await;
        let _ = std::fs::remove_file(&tmp);

        let verified = match verify {
            Ok(out) if out.status.success() => true,
            Ok(out) => {
                let stderr = String::from_utf8_lossy(&out.stderr).to_string();
                return fail(format!("verify_repair: sintaxis inválida tras el patch — {stderr}"));
            }
            Err(e) => {
                return fail(format!("verify_repair: rustfmt no disponible ({e}) — fail-closed, no se escribe"));
            }
        };
        debug_assert!(verified);

        let full = root.join(&label);
        if let Err(e) = std::fs::write(&full, &candidate) {
            return fail(format!("verify pasó pero no se pudo escribir {label}: {e}"));
        }

        Self::publish_verify_event(task, &self.name(), true, "rustfmt parse OK");
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            serde_json::json!({
                "repair_type": "verify_repair",
                "file_path": label,
                "verified": true,
                "verifier": "rustfmt --emit stdout",
                "execution_time_ms": start.elapsed().as_millis() as u64,
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn publish_verify_event(task: &Task, agent: &str, ok: bool, detail: &str) {
        crate::event_hub::publish_custom(rust_shared_modules::events::AgentEvent {
            event: "repair.verify".to_string(),
            source: "rust-autonomous-sidecar".to_string(),
            task_id: Some(task.task_id.clone()),
            agent_name: Some(agent.to_string()),
            task_type: Some(task.task_type.clone()),
            success: Some(ok),
            execution_time_ms: None,
            wall_time_ms: None,
            repo: None,
            payload: serde_json::json!({
                "mode": "verify_repair",
                "file_path": task.parameters.get("file_path"),
                "detail": detail,
            }),
            timestamp: chrono::Utc::now().to_rfc3339(),
        });
    }
}

impl Default for AutoRepairAgent {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Subagent for AutoRepairAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        let mode = task
            .parameters
            .get("mode")
            .and_then(|v| v.as_str())
            .unwrap_or("scan");

        // ─── MODE: RESTART_SERVICE (uptime auto-healing) ───────────────────
        if mode == "restart_service" {
            let service_name = match task
                .parameters
                .get("service_name")
                .and_then(|v| v.as_str())
            {
                Some(name) => name,
                None => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        "restart_service requiere service_name".to_string(),
                        start.elapsed().as_millis() as u64,
                    );
                }
            };
            let names = match Self::parse_service_names(service_name) {
                Ok(names) => names,
                Err(reason) => {
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        reason.to_string(),
                        start.elapsed().as_millis() as u64,
                    );
                }
            };

            tracing::info!(
                service = service_name,
                "AutoRepairAgent: ejecutando restart de servicio caído"
            );

            // service_name puede traer varios procesos separados por
            // espacio (p.ej. slots blue-green del sidecar autónomo) —
            // se reinician todos y el éxito exige que TODOS respondan.
            let mut all_ok = true;
            let mut stdout = String::new();
            let mut stderr = String::new();
            for name in &names {
                let output = if cfg!(windows) {
                    let mut command = crate::hidden_command::hidden_tokio_command("cmd");
                    command.args(["/c", "pm2", "restart", *name]);
                    command.output().await
                } else {
                    let mut command = crate::hidden_command::hidden_tokio_command("pm2");
                    command.args(["restart", *name]);
                    command.output().await
                };
                match output {
                    Ok(out) => {
                        all_ok &= out.status.success();
                        stdout.push_str(&String::from_utf8_lossy(&out.stdout));
                        stderr.push_str(&String::from_utf8_lossy(&out.stderr));
                    }
                    Err(e) => {
                        all_ok = false;
                        stderr.push_str(&format!("spawn falló para {name}: {e}\n"));
                    }
                }
            }
            let success = all_ok && !names.is_empty();

            tracing::info!(
                service = service_name,
                success = success,
                "AutoRepairAgent: restart completado"
            );

            let result = serde_json::json!({
                "repair_type": "service_restart",
                "mode": mode,
                "service_name": service_name,
                "services_restarted": names,
                "success": success,
                "stdout": stdout,
                "stderr": stderr,
                "execution_time_ms": start.elapsed().as_millis() as u64,
                "timestamp": chrono::Utc::now().to_rfc3339()
            });

            if success {
                return SubagentResult::success(
                    task.task_id.clone(),
                    self.name(),
                    result,
                    start.elapsed().as_millis() as u64,
                );
            } else {
                return SubagentResult::failure(
                    task.task_id.clone(),
                    self.name(),
                    format!("pm2 restart falló: {}", stderr),
                    start.elapsed().as_millis() as u64,
                );
            }
        }

        // ─── MODE: VERIFY_REPAIR (verify→repair→verify determinista) ─────
        // No es retry ciego: el candidato se verifica ANTES de tocar disco
        // (rustfmt = parser real de Rust) y solo se escribe si parsea.
        // Cada intento publica `repair.verify` al event hub.
        if mode == "verify_repair" {
            return self.verify_repair(task, start).await;
        }

        // ─── MODE: SCAN/PROPOSE/APPLY (código SPARK existente) ─────────────

        // parameters.proposal (ImprovementDiscoveryAgent): {pattern_id,
        // evidence:{files:[...]}} → propone patches sobre evidence.files[0]
        // cuando no hay file_path explícito (loop scan→propose→patch→verify).
        let proposal_file = task
            .parameters
            .get("proposal")
            .and_then(|p| {
                p.get("files")
                    .or_else(|| p.get("evidence").and_then(|e| e.get("files")))
            })
            .and_then(|f| f.as_array())
            .and_then(|a| a.first())
            .and_then(|v| v.as_str())
            // files[] de proposals viene anotado ("path (N unwrap/expect)")
            // → quedarse con el path limpio antes de read_safe_file.
            .map(|s| s.split(" (").next().unwrap_or(s).to_string());

        let auto_apply = matches!(mode, "apply" | "pipeline" | "full");
        let root = task_root(task);

        let target_path = task
            .parameters
            .get("target_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let requested_file = task
            .parameters
            .get("file_path")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or(proposal_file);
        let requested_file = requested_file.as_deref();

        let (file_label, code_content, content_source) = if let Some(inline) = task
            .parameters
            .get("content")
            .and_then(|v| v.as_str())
        {
            (
                requested_file.unwrap_or("inline.rs").to_string(),
                inline.to_string(),
                "inline",
            )
        } else if let Some((path, disk)) = requested_file.and_then(|f| Self::read_safe_file(&root, f)) {
            (path, disk, "workspace_file")
        } else {
            (
                requested_file.unwrap_or("src/lib.rs").to_string(),
                "// Auto-repair source inspection".to_string(),
                "default_placeholder",
            )
        };

        // Pipeline SPARK: analyze -> propose patches (determinista, sin mutar disco directo)
        let findings = self.spark.optimize_code(&file_label, &code_content);
        let circuit = self.spark.circuit_status();
        let (leak, oom) = self.spark.evaluate_system(1024 * 1024 * 20, 1024 * 1024 * 512);
        let patch_proposals = if matches!(mode, "propose" | "pipeline" | "full" | "apply") {
            Self::build_patch_proposals(&file_label, &code_content)
        } else {
            Vec::new()
        };

        // Aplicar parches si mode=apply y hay un archivo real en disco
        let auto_applied_fixes = if auto_apply && content_source == "workspace_file" {
            match Self::apply_patches(&root, &file_label, &patch_proposals) {
                Ok(count) => count,
                Err(e) => {
                    tracing::error!(error = %e, "falló auto-apply de parches");
                    0
                }
            }
        } else {
            0
        };

        let result = serde_json::json!({
            "repair_type": "auto_repair_with_spark",
            "mode": mode,
            "target_path": target_path,
            "file_path": file_label,
            "content_source": content_source,
            "optimization_findings": findings,
            "suggested_patches": patch_proposals,
            "circuit_breaker_status": circuit,
            "leak_assessment": leak,
            "oom_prediction": oom,
            "auto_applied_fixes": auto_applied_fixes,
            "proposed_fixes_count": findings.len() + patch_proposals.len(),
            "auto_apply_enabled": auto_apply,
            "next_step": if !patch_proposals.is_empty() && auto_applied_fixes == 0 {
                serde_json::json!({"agent_name": "PatchAgent", "reason": "aplicar parches propuestos con compiler verification"})
            } else {
                serde_json::Value::Null
            },
            "timestamp": chrono::Utc::now().to_rfc3339()
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }


    fn name(&self) -> String {
        "AutoRepairAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "repair".to_string(),
            "fix".to_string(),
            "auto_repair".to_string(),
            "spark_integration".to_string(),
            "leak_detection".to_string(),
            "oom_prevention".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        5
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(self.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_patch_proposals_detects_unwrap() {
        let patches = AutoRepairAgent::build_patch_proposals("src/api.rs", "let x = foo().unwrap();\n");
        assert_eq!(patches.len(), 1);
        assert_eq!(patches[0]["pattern"], "unwrap_in_production");
    }

    #[test]
    fn parses_multiple_safe_pm2_names() {
        assert_eq!(
            AutoRepairAgent::parse_service_names("byebut-api byebut-autonomous-sidecar").unwrap(),
            vec!["byebut-api", "byebut-autonomous-sidecar"]
        );
    }

    #[test]
    fn rejects_shell_syntax_and_option_names() {
        assert!(AutoRepairAgent::parse_service_names("api; whoami").is_err());
        assert!(AutoRepairAgent::parse_service_names("--all").is_err());
        assert!(AutoRepairAgent::parse_service_names(" ").is_err());
    }
}
