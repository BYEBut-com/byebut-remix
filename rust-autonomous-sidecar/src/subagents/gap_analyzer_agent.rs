/**
 * GapAnalyzerAgent - Analiza gaps con priorización automática
 */

use super::workspace_registry::task_root;
use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct GapAnalyzerRequest {
    pub asset_id: String,
    pub code_files: Vec<String>,
    pub test_files: Vec<String>,
    pub doc_files: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GapAnalysis {
    pub asset_id: String,
    pub gaps: Vec<DetectedGap>,
    pub total_gaps: usize,
    pub analysis_duration_ms: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DetectedGap {
    pub category: String,
    pub gap_description: String,
    pub severity: String,
    pub estimated_effort_hours: f64,
    pub estimated_cost_usd: f64,
}

pub struct GapAnalyzerAgent;

impl Default for GapAnalyzerAgent {
    fn default() -> Self {
        Self::new()
    }
}

impl GapAnalyzerAgent {
    pub fn new() -> Self {
        Self
    }

    pub fn analyze(&self, req: GapAnalyzerRequest) -> GapAnalysis {
        let start = std::time::Instant::now();
        let mut gaps = Vec::new();

        // Analizar gaps de desarrollo (código sin tests)
        let code_without_tests = self.find_code_without_tests(&req.code_files, &req.test_files);
        for file in code_without_tests {
            gaps.push(DetectedGap {
                category: "dev".to_string(),
                gap_description: format!("Código sin tests: {}", file),
                severity: "medium".to_string(),
                estimated_effort_hours: 4.0,
                estimated_cost_usd: 200.0,
            });
        }

        // Analizar gaps de documentación
        let undocumented = self.find_undocumented(&req.code_files, &req.doc_files);
        for file in undocumented {
            gaps.push(DetectedGap {
                category: "prod".to_string(),
                gap_description: format!("Falta documentación: {}", file),
                severity: "low".to_string(),
                estimated_effort_hours: 2.0,
                estimated_cost_usd: 100.0,
            });
        }

        // Analizar gaps de producción (endpoints sin auth)
        let unprotected_endpoints = self.find_unprotected_endpoints(&req.code_files);
        for endpoint in unprotected_endpoints {
            gaps.push(DetectedGap {
                category: "prod".to_string(),
                gap_description: format!("Endpoint sin auth: {}", endpoint),
                severity: "critical".to_string(),
                estimated_effort_hours: 8.0,
                estimated_cost_usd: 400.0,
            });
        }

        let duration_ms = start.elapsed().as_millis() as u64;
        let total_gaps = gaps.len();

        // Ordenar por severidad
        gaps.sort_by(|a, b| {
            let severity_order = |s: &str| match s {
                "critical" => 0,
                "high" => 1,
                "medium" => 2,
                "low" => 3,
                _ => 4,
            };
            severity_order(&a.severity).cmp(&severity_order(&b.severity))
        });

        GapAnalysis {
            asset_id: req.asset_id,
            gaps,
            total_gaps,
            analysis_duration_ms: duration_ms,
        }
    }

    fn find_code_without_tests(&self, code_files: &[String], test_files: &[String]) -> Vec<String> {
        let test_basenames: Vec<String> = test_files
            .iter()
            .filter_map(|f| f.split('/').next_back())
            .filter_map(|f| f.strip_suffix(".test.ts").or_else(|| f.strip_suffix(".test.rs")))
            .map(|s| s.to_string())
            .collect();

        code_files
            .iter()
            .filter(|f| {
                let basename = f.split('/').next_back().unwrap_or_default();
                let stem = basename.strip_suffix(".ts").or_else(|| basename.strip_suffix(".rs")).unwrap_or_default();
                !test_basenames.contains(&stem.to_string())
            })
            .cloned()
            .collect()
    }

    fn find_undocumented(&self, code_files: &[String], doc_files: &[String]) -> Vec<String> {
        // Simplificado: detectar archivos sin docstring al inicio
        code_files
            .iter()
            .filter(|f| f.ends_with(".rs") || f.ends_with(".ts"))
            .filter(|f| !doc_files.contains(f))
            .cloned()
            .collect()
    }

    fn find_unprotected_endpoints(&self, code_files: &[String]) -> Vec<String> {
        // Simplificado: detectar routes sin requireAuth
        code_files
            .iter()
            .filter(|f| f.contains("routes/") && f.ends_with(".ts"))
            .filter(|f| !f.contains("auth") && !f.contains("public"))
            .cloned()
            .collect()
    }
}

fn scan_dir_for_gap_inputs(
    root: &std::path::Path,
    dir_rel: &str,
    max_files: usize,
) -> (Vec<String>, Vec<String>, Vec<String>) {
    let mut code_files = Vec::new();
    let mut test_files = Vec::new();
    let mut doc_files = Vec::new();
    if dir_rel.contains("..") || std::path::Path::new(dir_rel).is_absolute() {
        return (code_files, test_files, doc_files);
    }
    let start_dir = root.join(dir_rel);
    if !start_dir.is_dir() {
        return (code_files, test_files, doc_files);
    }
    let mut stack = vec![start_dir];
    while let Some(dir) = stack.pop() {
        if code_files.len() + test_files.len() + doc_files.len() >= max_files {
            break;
        }
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            let p = entry.path();
            let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if p.is_dir() {
                if !matches!(name, "target" | "node_modules" | ".git" | "_attic" | ".next") {
                    stack.push(p);
                }
                continue;
            }
            let rel = p
                .strip_prefix(&root)
                .unwrap_or(&p)
                .to_string_lossy()
                .replace('\\', "/");
            if rel.ends_with(".md") {
                doc_files.push(rel);
            } else if rel.contains("test") || rel.contains("__tests__") {
                test_files.push(rel);
            } else if matches!(
                p.extension().and_then(|e| e.to_str()),
                Some("rs" | "ts" | "tsx" | "js")
            ) {
                code_files.push(rel);
            }
        }
    }
    (code_files, test_files, doc_files)
}

#[async_trait]
impl Subagent for GapAnalyzerAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();
        let asset_id = task
            .parameters
            .get("asset_id")
            .and_then(|v| v.as_str())
            .unwrap_or("workspace-default")
            .to_string();
        let arr_str = |key: &str| -> Vec<String> {
            task.parameters
                .get(key)
                .and_then(|v| v.as_array())
                .map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect())
                .unwrap_or_default()
        };
        let mut code_files = arr_str("code_files");
        let mut test_files = arr_str("test_files");
        let mut doc_files = arr_str("doc_files");
        if code_files.is_empty() && test_files.is_empty() && doc_files.is_empty() {
            let target_dir = task
                .parameters
                .get("target_dir")
                .and_then(|v| v.as_str())
                .unwrap_or("server/routes");
            let max_files = task
                .parameters
                .get("max_files")
                .and_then(|v| v.as_u64())
                .unwrap_or(200)
                .clamp(1, 500) as usize;
            let (c, t, d) = scan_dir_for_gap_inputs(&task_root(task), target_dir, max_files);
            code_files = c;
            test_files = t;
            doc_files = d;
        }
        let analysis = self.analyze(GapAnalyzerRequest {
            asset_id,
            code_files,
            test_files,
            doc_files,
        });
        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            serde_json::json!({
                "agent": "GapAnalyzerAgent",
                "asset_id": analysis.asset_id,
                "total_gaps": analysis.total_gaps,
                "gaps": analysis.gaps,
                "analysis_duration_ms": analysis.analysis_duration_ms,
                "next_step": {"agent_name": "UnitTestAgent", "reason": "cubrir archivos detectados sin tests"},
            }),
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "GapAnalyzerAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "gap_analysis".to_string(),
            "coverage_gaps".to_string(),
            "doc_gaps".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        4
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(GapAnalyzerAgent::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_gap_analysis() {
        let agent = GapAnalyzerAgent::new();
        let req = GapAnalyzerRequest {
            asset_id: "test-asset".to_string(),
            code_files: vec!["src/foo.ts".to_string()],
            test_files: vec![],
            doc_files: vec![],
        };
        let response = agent.analyze(req);
        assert_eq!(response.asset_id, "test-asset");
        assert!(response.total_gaps > 0);
    }
}
