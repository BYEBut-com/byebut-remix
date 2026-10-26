use byebut_sidecar::autonomous::subagents::{
    parse_generated_files, AllowedCodeFile, CodeGenerationAgent, DocumentWriteTask, Subagent, Task,
    WorkspaceWriterAgent, WriteMode, WriteStatus,
};
use byebut_sidecar::modules::ollama_client::{OllamaClient, MAX_GENERATION_TOKENS};
use std::fs;
use std::path::PathBuf;

fn test_root() -> PathBuf {
    let root = std::env::temp_dir().join(format!(
        "code-generation-agent-integration-{}",
        uuid::Uuid::new_v4()
    ));
    fs::create_dir_all(root.join("src")).unwrap();
    root
}

fn allowed_file(path: &str, mode: WriteMode) -> Vec<AllowedCodeFile> {
    vec![AllowedCodeFile {
        path: path.to_string(),
        mode,
    }]
}

#[tokio::test]
async fn writes_validated_json_to_an_allowlisted_path() {
    let root = test_root();
    let allowed = allowed_file("src/generated.rs", WriteMode::Create);
    let output = serde_json::json!({
        "files": [{
            "path": "src/generated.rs",
            "content": "pub fn generated() -> bool { true }\n"
        }]
    })
    .to_string();
    let files = parse_generated_files(&output, &allowed).unwrap();
    let writer = WorkspaceWriterAgent::new_workspace(&root).unwrap();

    let result = writer
        .write_document(DocumentWriteTask {
            task_id: "validated-code-write".to_string(),
            file_path: files[0].path.clone(),
            content: files[0].content.clone(),
            mode: allowed[0].mode,
            description: "Prueba de escritura del código validado".to_string(),
        })
        .await;

    assert_eq!(result.status, WriteStatus::Success);
    assert_eq!(
        fs::read_to_string(root.join("src/generated.rs")).unwrap(),
        files[0].content
    );
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn rejects_model_path_outside_the_caller_allowlist() {
    let allowed = allowed_file("src/allowed.rs", WriteMode::Create);
    let output = r#"{"files":[{"path":"src/not-allowed.rs","content":"fn generated() {}"}]}"#;

    assert!(parse_generated_files(output, &allowed)
        .unwrap_err()
        .contains("allowlist"));
}

#[test]
fn rejects_sensitive_paths() {
    let allowed = allowed_file("src/allowed.rs", WriteMode::Create);
    let output = r#"{"files":[{"path":".env.local","content":"SECRET=value"}]}"#;

    assert!(parse_generated_files(output, &allowed)
        .unwrap_err()
        .contains("sensible"));
}

#[test]
fn rejects_supabase_migration_paths() {
    let allowed = allowed_file("src/allowed.rs", WriteMode::Create);
    let output = r#"{"files":[{"path":"supabase/migrations/next.sql","content":"SELECT 1;"}]}"#;

    assert!(parse_generated_files(output, &allowed)
        .unwrap_err()
        .contains("sensible"));
}

#[test]
fn rejects_traversal_paths() {
    let allowed = allowed_file("src/allowed.rs", WriteMode::Create);
    let output = r#"{"files":[{"path":"../outside.rs","content":"fn generated() {}"}]}"#;

    assert!(parse_generated_files(output, &allowed)
        .unwrap_err()
        .contains("traversal"));
}

#[test]
fn rejects_build_artifacts_and_dependency_manifests() {
    let allowed = allowed_file("src/allowed.rs", WriteMode::Create);
    for path in ["build/generated.rs", "Cargo.toml", "package.json"] {
        let output = serde_json::json!({
            "files": [{ "path": path, "content": "not allowed" }]
        })
        .to_string();
        assert!(parse_generated_files(&output, &allowed).is_err(), "{path}");
    }
}

#[tokio::test]
async fn ollama_token_limit_rejects_values_above_the_cap_without_network() {
    let client = OllamaClient::default();
    assert!(client
        .generate_with_max_tokens("no request should be sent", MAX_GENERATION_TOKENS + 1)
        .await
        .is_err());
}

#[test]
fn rejects_incomplete_json_and_append_mode() {
    let allowed = allowed_file("src/allowed.rs", WriteMode::Create);
    assert!(parse_generated_files(r#"{"files":["#, &allowed)
        .unwrap_err()
        .contains("JSON"));

    let append = allowed_file("src/allowed.rs", WriteMode::Append);
    assert!(parse_generated_files(
        r#"{"files":[{"path":"src/allowed.rs","content":"fn generated() {}"}]}"#,
        &append
    )
    .unwrap_err()
    .contains("Append"));
}

#[test]
fn exposes_local_generation_and_preserves_workspace_writer_capabilities() {
    let root = test_root();
    let code_generator = CodeGenerationAgent::new(&root).unwrap();
    let code_capabilities = code_generator.capabilities();
    assert!(code_capabilities.contains(&"local_code_generation".to_string()));
    assert!(code_capabilities.contains(&"code_write".to_string()));

    let writer = WorkspaceWriterAgent::new_workspace(&root).unwrap();
    let writer_capabilities = writer.capabilities();
    for capability in [
        "document_write",
        "file_write_restricted",
        "markdown_write",
        "code_write",
        "workspace_write",
    ] {
        assert!(writer_capabilities.contains(&capability.to_string()));
    }
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn task_must_request_the_local_code_generation_capability() {
    let root = test_root();
    let agent = CodeGenerationAgent::new(&root).unwrap();
    let task = Task::new(
        "Generar un archivo permitido",
        serde_json::json!({
            "instruction": "Crear una función",
            "allowed_files": [{
                "path": "src/generated.rs",
                "mode": "Create"
            }]
        }),
        1,
    );

    let result = agent.execute(&task).await;

    assert!(!result.success);
    assert!(result
        .error
        .as_deref()
        .unwrap_or_default()
        .contains("local_code_generation"));
    assert!(!root.join("src/generated.rs").exists());
    fs::remove_dir_all(root).unwrap();
}
