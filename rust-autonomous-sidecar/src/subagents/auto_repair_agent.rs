//! Auto Repair Agent - Agente de Reparación Automática con integración SPARK
//!
//! Este módulo implementa un agente que utiliza SPARK Engine para:
//! - Análisis y optimización de patrones de rendimiento
//! - Detección de memory leaks y prevención de OOM
//! - Auto-reparación y circuit breaking preventivo

use super::{Subagent, SubagentResult, Task};
use crate::modules::spark_integration::SparkIntegration;
use async_trait::async_trait;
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

    fn workspace_root() -> std::path::PathBuf {
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
    }

    fn read_safe_file(rel: &str) -> Option<(String, String)> {
        if rel.is_empty() || rel.contains("..") {
            return None;
        }
        let p = std::path::Path::new(rel);
        if p.is_absolute() {
            return None;
        }
        let full = Self::workspace_root().join(p);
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

    fn apply_patches(file_path: &str, patches: &[serde_json::Value]) -> Result<usize, String> {
        let full_path = Self::workspace_root().join(file_path);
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
            let service_name = task
                .parameters
                .get("service_name")
                .and_then(|v| v.as_str())
                .unwrap_or("unknown");

            tracing::info!(
                service = service_name,
                "AutoRepairAgent: ejecutando restart de servicio caído"
            );

            // Ejecutar pm2 restart (Windows: powershell -Command)
            let output = crate::hidden_command::hidden_tokio_command("powershell")
                .args(&["-Command", &format!("pm2 restart {}", service_name)])
                .output()
                .await;

            match output {
                Ok(out) => {
                    let success = out.status.success();
                    let stdout = String::from_utf8_lossy(&out.stdout).to_string();
                    let stderr = String::from_utf8_lossy(&out.stderr).to_string();

                    tracing::info!(
                        service = service_name,
                        success = success,
                        "AutoRepairAgent: restart completado"
                    );

                    let result = serde_json::json!({
                        "repair_type": "service_restart",
                        "mode": mode,
                        "service_name": service_name,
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
                Err(e) => {
                    let error = format!("No se pudo ejecutar pm2 restart: {}", e);
                    tracing::error!(service = service_name, error = %e, "AutoRepairAgent: fallo crítico");
                    return SubagentResult::failure(
                        task.task_id.clone(),
                        self.name(),
                        error,
                        start.elapsed().as_millis() as u64,
                    );
                }
            }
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
        } else if let Some((path, disk)) = requested_file.and_then(Self::read_safe_file) {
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
            match Self::apply_patches(&file_label, &patch_proposals) {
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
}
