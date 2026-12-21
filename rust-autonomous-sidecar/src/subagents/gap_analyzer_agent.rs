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
    pub estimated_effort_hours: Option<f64>,
    pub estimated_cost_usd: Option<f64>,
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
                gap_description: format!("Sin archivo de test asociado por nombre: {}", file),
                severity: "medium".to_string(),
                estimated_effort_hours: None,
                estimated_cost_usd: None,
            });
        }

        let undocumented = self.find_undocumented(&req.code_files, &req.doc_files);
        for file in undocumented {
            gaps.push(DetectedGap {
                category: "prod".to_string(),
                gap_description: format!("Sin archivo Markdown asociado por nombre: {}", file),
                severity: "low".to_string(),
                estimated_effort_hours: None,
                estimated_cost_usd: None,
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
            .filter_map(|file| test_file_stem(file))
            .map(|s| s.to_string())
            .collect();

        code_files
            .iter()
            .filter(|file| source_file_stem(file).is_some_and(|stem| !test_basenames.contains(&stem.to_string())))
            .cloned()
            .collect()
    }

    fn find_undocumented(&self, code_files: &[String], doc_files: &[String]) -> Vec<String> {
        let documented_stems: Vec<String> = doc_files
            .iter()
            .filter_map(|file| file_name(file).strip_suffix(".md"))
            .map(str::to_string)
            .collect();

        code_files
            .iter()
            .filter(|file| {
                source_file_stem(file)
                    .is_some_and(|stem| !documented_stems.contains(&stem.to_string()))
            })
            .cloned()
            .collect()
    }
}

fn file_name(path: &str) -> &str {
    path.rsplit(|character| character == '/' || character == '\\')
        .next()
        .unwrap_or(path)
}

fn source_file_stem(path: &str) -> Option<&str> {
    let name = file_name(path);
    if name.ends_with(".d.ts") || is_test_file(path) {
        return None;
    }

    [".tsx", ".ts", ".jsx", ".js", ".rs"]
        .iter()
        .find_map(|suffix| name.strip_suffix(suffix))
}

fn test_file_stem(path: &str) -> Option<&str> {
    let name = file_name(path);
    for suffix in [
        ".test.tsx",
        ".spec.tsx",
        ".test.ts",
        ".spec.ts",
        ".test.jsx",
        ".spec.jsx",
        ".test.js",
        ".spec.js",
        ".test.rs",
        ".spec.rs",
        "_test.rs",
    ] {
        if let Some(stem) = name.strip_suffix(suffix) {
            return Some(stem);
        }
    }

    if path
        .split(|character| character == '/' || character == '\\')
        .any(|part| matches!(part, "test" | "tests" | "__tests__"))
    {
        return [".tsx", ".ts", ".jsx", ".js", ".rs"]
            .iter()
            .find_map(|suffix| name.strip_suffix(suffix));
    }

    None
}

fn is_test_file(path: &str) -> bool {
    test_file_stem(path).is_some()
        || file_name(path).starts_with("test_")
        || file_name(path).contains("_test.")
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
            } else if is_test_file(&rel) {
                test_files.push(rel);
            } else if matches!(
                p.extension().and_then(|e| e.to_str()),
                Some("rs" | "ts" | "tsx" | "js" | "jsx")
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
                "next_step": {"agent_name": "UnitTestAgent", "reason": "revisar archivos sin test asociado por nombre"},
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

    #[test]
    fn test_gap_analysis_matches_tsx_tests_and_does_not_infer_auth_from_paths() {
        let agent = GapAnalyzerAgent::new();
        let response = agent.analyze(GapAnalyzerRequest {
            asset_id: "tsx-fixture".to_string(),
            code_files: vec![
                "src/components/Panel.tsx".to_string(),
                "src/routes/payments.ts".to_string(),
                "src/types.d.ts".to_string(),
            ],
            test_files: vec!["src/components/Panel.spec.tsx".to_string()],
            doc_files: vec![
                "docs/Panel.md".to_string(),
                "docs/payments.md".to_string(),
            ],
        });

        assert_eq!(response.total_gaps, 1);
        assert_eq!(
            response.gaps[0].gap_description,
            "Sin archivo de test asociado por nombre: src/routes/payments.ts"
        );
        assert_eq!(response.gaps[0].estimated_effort_hours, None);
        assert_eq!(response.gaps[0].estimated_cost_usd, None);
    }

    #[test]
    fn test_directory_and_backslash_paths_match_test_files() {
        let agent = GapAnalyzerAgent::new();
        let files_without_tests = agent.find_code_without_tests(
            &["src\\components\\Panel.tsx".to_string()],
            &["src\\components\\__tests__\\Panel.tsx".to_string()],
        );

        assert!(files_without_tests.is_empty());
    }
}
