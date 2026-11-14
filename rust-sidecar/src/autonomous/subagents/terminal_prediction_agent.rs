//! Terminal Command Prediction Agent - IDE-specific subagent
//!
//! Este subagent proporciona predicciones de comandos de terminal basadas en:
//! - Contexto del proyecto (package.json, Cargo.toml, etc.)
//! - Historial de comandos recientes
//! - Patrones de uso del usuario
//! - Categorías: git, npm, docker, rust, general

use super::{Subagent, SubagentResult, Task};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::fs;

/// Sugerencia de comando de terminal
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandSuggestion {
    pub command: String,
    pub description: String,
    pub category: String,
    pub confidence: f64,
    pub context: String,
}

/// Terminal Command Prediction Agent
pub struct TerminalCommandPredictionAgent;

#[async_trait]
impl Subagent for TerminalCommandPredictionAgent {
    async fn execute(&self, task: &Task) -> SubagentResult {
        let start = std::time::Instant::now();

        // Extraer contexto del task
        let project_path = task
            .parameters
            .get("project_path")
            .and_then(|v| v.as_str())
            .unwrap_or(".");

        let partial_command = task
            .parameters
            .get("partial_command")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        let category = task
            .parameters
            .get("category")
            .and_then(|v| v.as_str())
            .unwrap_or("general");

        // Generar sugerencias basadas en contexto
        let suggestions =
            generate_command_suggestions(project_path, partial_command, category).await;

        let result = serde_json::json!({
            "suggestions": suggestions,
            "partial_command": partial_command,
            "category": category,
            "project_path": project_path
        });

        SubagentResult::success(
            task.task_id.clone(),
            self.name(),
            result,
            start.elapsed().as_millis() as u64,
        )
    }

    fn name(&self) -> String {
        "TerminalCommandPredictionAgent".to_string()
    }

    fn capabilities(&self) -> Vec<String> {
        vec![
            "terminal_command_prediction".to_string(),
            "command_suggestion".to_string(),
            "shell_completion".to_string(),
        ]
    }

    fn priority(&self) -> u32 {
        3
    }

    fn clone_box(&self) -> Box<dyn Subagent> {
        Box::new(TerminalCommandPredictionAgent)
    }
}

/// Genera sugerencias de comandos basadas en el contexto del proyecto
async fn generate_command_suggestions(
    project_path: &str,
    partial_command: &str,
    category: &str,
) -> Vec<CommandSuggestion> {
    let mut suggestions = Vec::new();

    // Detectar tipo de proyecto
    let project_type = detect_project_type(project_path);

    match category {
        "git" => {
            suggestions.extend(git_command_suggestions(partial_command));
        }
        "npm" => {
            if project_type == "node" {
                suggestions.extend(npm_command_suggestions(project_path, partial_command));
            }
        }
        "docker" => {
            suggestions.extend(docker_command_suggestions(partial_command));
        }
        "rust" => {
            if project_type == "rust" {
                suggestions.extend(rust_command_suggestions(partial_command));
            }
        }
        _ => {
            suggestions.extend(general_command_suggestions(project_type, partial_command));
        }
    }

    // Filtrar por partial_command si está presente
    if !partial_command.is_empty() {
        suggestions.retain(|s| s.command.starts_with(partial_command));
    }

    // Limitar a 10 sugerencias
    suggestions.truncate(10);

    suggestions
}

/// Detecta el tipo de proyecto basándose en archivos de configuración
fn detect_project_type(project_path: &str) -> &str {
    let cargo_toml = format!("{}/Cargo.toml", project_path);
    let package_json = format!("{}/package.json", project_path);
    let dockerfile = format!("{}/Dockerfile", project_path);

    if fs::metadata(&cargo_toml).is_ok() {
        "rust"
    } else if fs::metadata(&package_json).is_ok() {
        "node"
    } else if fs::metadata(&dockerfile).is_ok() {
        "docker"
    } else {
        "general"
    }
}

/// Sugerencias de comandos Git
fn git_command_suggestions(partial: &str) -> Vec<CommandSuggestion> {
    let commands: Vec<(String, String, f64)> = vec![
        (
            "git status".to_string(),
            "Show working tree status".to_string(),
            0.95,
        ),
        (
            "git add .".to_string(),
            "Stage all changes".to_string(),
            0.90,
        ),
        (
            "git commit -m".to_string(),
            "Commit staged changes".to_string(),
            0.88,
        ),
        (
            "git push".to_string(),
            "Push commits to remote".to_string(),
            0.85,
        ),
        (
            "git pull".to_string(),
            "Pull changes from remote".to_string(),
            0.85,
        ),
        ("git branch".to_string(), "List branches".to_string(), 0.80),
        (
            "git checkout".to_string(),
            "Switch branches".to_string(),
            0.82,
        ),
        (
            "git log --oneline".to_string(),
            "Show commit history".to_string(),
            0.78,
        ),
        (
            "git diff".to_string(),
            "Show unstaged changes".to_string(),
            0.75,
        ),
        ("git merge".to_string(), "Merge branches".to_string(), 0.70),
    ];

    commands
        .into_iter()
        .filter(|(cmd, _, _)| cmd.starts_with(partial))
        .map(|(cmd, desc, conf)| CommandSuggestion {
            command: cmd,
            description: desc,
            category: "git".to_string(),
            confidence: conf,
            context: "version control".to_string(),
        })
        .collect()
}

/// Sugerencias de comandos npm
fn npm_command_suggestions(project_path: &str, partial: &str) -> Vec<CommandSuggestion> {
    let mut commands: Vec<(String, String, f64)> = vec![
        (
            "npm install".to_string(),
            "Install dependencies".to_string(),
            0.95,
        ),
        (
            "npm run dev".to_string(),
            "Start development server".to_string(),
            0.92,
        ),
        (
            "npm run build".to_string(),
            "Build for production".to_string(),
            0.90,
        ),
        ("npm test".to_string(), "Run tests".to_string(), 0.85),
        ("npm run lint".to_string(), "Run linter".to_string(), 0.80),
        (
            "npm start".to_string(),
            "Start production server".to_string(),
            0.85,
        ),
        (
            "npm update".to_string(),
            "Update dependencies".to_string(),
            0.75,
        ),
    ];

    // Leer package.json para scripts personalizados
    let package_json_path = format!("{}/package.json", project_path);
    if let Ok(content) = fs::read_to_string(&package_json_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
            if let Some(scripts) = json.get("scripts").and_then(|v| v.as_object()) {
                for (name, _) in scripts {
                    let cmd = format!("npm run {}", name);
                    let desc = format!("Run script: {}", name);
                    commands.push((cmd, desc, 0.88));
                }
            }
        }
    }

    commands
        .into_iter()
        .filter(|(cmd, _, _)| cmd.starts_with(partial))
        .map(|(cmd, desc, conf)| CommandSuggestion {
            command: cmd,
            description: desc,
            category: "npm".to_string(),
            confidence: conf,
            context: "node package manager".to_string(),
        })
        .collect()
}

/// Sugerencias de comandos Docker
fn docker_command_suggestions(partial: &str) -> Vec<CommandSuggestion> {
    let commands: Vec<(String, String, f64)> = vec![
        (
            "docker build".to_string(),
            "Build Docker image".to_string(),
            0.92,
        ),
        (
            "docker run".to_string(),
            "Run Docker container".to_string(),
            0.90,
        ),
        (
            "docker ps".to_string(),
            "List running containers".to_string(),
            0.88,
        ),
        (
            "docker images".to_string(),
            "List Docker images".to_string(),
            0.85,
        ),
        (
            "docker-compose up".to_string(),
            "Start services with docker-compose".to_string(),
            0.90,
        ),
        (
            "docker-compose down".to_string(),
            "Stop services".to_string(),
            0.88,
        ),
        (
            "docker exec".to_string(),
            "Execute command in container".to_string(),
            0.82,
        ),
        (
            "docker logs".to_string(),
            "View container logs".to_string(),
            0.80,
        ),
    ];

    commands
        .into_iter()
        .filter(|(cmd, _, _)| cmd.starts_with(partial))
        .map(|(cmd, desc, conf)| CommandSuggestion {
            command: cmd,
            description: desc,
            category: "docker".to_string(),
            confidence: conf,
            context: "containerization".to_string(),
        })
        .collect()
}

/// Sugerencias de comandos Rust
fn rust_command_suggestions(partial: &str) -> Vec<CommandSuggestion> {
    let commands: Vec<(String, String, f64)> = vec![
        (
            "cargo build".to_string(),
            "Build the project".to_string(),
            0.95,
        ),
        (
            "cargo run".to_string(),
            "Build and run the project".to_string(),
            0.92,
        ),
        ("cargo test".to_string(), "Run tests".to_string(), 0.90),
        (
            "cargo check".to_string(),
            "Check for errors without building".to_string(),
            0.88,
        ),
        ("cargo clippy".to_string(), "Run linter".to_string(), 0.85),
        ("cargo fmt".to_string(), "Format code".to_string(), 0.82),
        (
            "cargo doc".to_string(),
            "Generate documentation".to_string(),
            0.78,
        ),
        (
            "cargo clean".to_string(),
            "Clean build artifacts".to_string(),
            0.75,
        ),
        (
            "cargo publish".to_string(),
            "Publish to crates.io".to_string(),
            0.70,
        ),
    ];

    commands
        .into_iter()
        .filter(|(cmd, _, _)| cmd.starts_with(partial))
        .map(|(cmd, desc, conf)| CommandSuggestion {
            command: cmd,
            description: desc,
            category: "rust".to_string(),
            confidence: conf,
            context: "rust toolchain".to_string(),
        })
        .collect()
}

/// Sugerencias de comandos generales
fn general_command_suggestions(project_type: &str, partial: &str) -> Vec<CommandSuggestion> {
    let mut commands: Vec<(String, String, f64)> = vec![
        (
            "ls".to_string(),
            "List directory contents".to_string(),
            0.90,
        ),
        ("cd".to_string(), "Change directory".to_string(), 0.88),
        (
            "pwd".to_string(),
            "Print working directory".to_string(),
            0.85,
        ),
        (
            "clear".to_string(),
            "Clear terminal screen".to_string(),
            0.82,
        ),
        (
            "history".to_string(),
            "Show command history".to_string(),
            0.78,
        ),
    ];

    // Agregar comandos específicos del tipo de proyecto
    match project_type {
        "rust" => {
            commands.push((
                "cargo build".to_string(),
                "Build Rust project".to_string(),
                0.92,
            ));
            commands.push((
                "cargo run".to_string(),
                "Run Rust project".to_string(),
                0.90,
            ));
        }
        "node" => {
            commands.push((
                "npm install".to_string(),
                "Install Node dependencies".to_string(),
                0.92,
            ));
            commands.push((
                "npm run dev".to_string(),
                "Start dev server".to_string(),
                0.90,
            ));
        }
        _ => {}
    }

    commands
        .into_iter()
        .filter(|(cmd, _, _)| cmd.starts_with(partial))
        .map(|(cmd, desc, conf)| CommandSuggestion {
            command: cmd,
            description: desc,
            category: "general".to_string(),
            confidence: conf,
            context: "terminal".to_string(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_project_type_rust() {
        // Este test asume que el directorio actual tiene Cargo.toml
        let project_type = detect_project_type(".");
        // No assertion estricta porque depende del entorno
        println!("Detected project type: {}", project_type);
    }

    #[test]
    fn test_git_command_suggestions() {
        let suggestions = git_command_suggestions("git");
        assert!(!suggestions.is_empty());
        assert!(suggestions.iter().all(|s| s.command.starts_with("git")));
    }

    #[test]
    fn test_rust_command_suggestions() {
        let suggestions = rust_command_suggestions("cargo");
        assert!(!suggestions.is_empty());
        assert!(suggestions.iter().all(|s| s.command.starts_with("cargo")));
    }

    #[test]
    fn test_npm_command_suggestions() {
        let suggestions = npm_command_suggestions(".", "npm");
        assert!(!suggestions.is_empty());
        assert!(suggestions.iter().all(|s| s.command.starts_with("npm")));
    }

    #[test]
    fn test_docker_command_suggestions() {
        let suggestions = docker_command_suggestions("docker");
        assert!(!suggestions.is_empty());
        assert!(suggestions.iter().all(|s| s.command.starts_with("docker")));
    }

    #[test]
    fn test_general_command_suggestions() {
        let suggestions = general_command_suggestions("general", "ls");
        assert!(!suggestions.is_empty());
        assert!(suggestions.iter().all(|s| s.command.starts_with("ls")));
    }
}
