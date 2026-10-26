use byebut_sidecar::autonomous::subagents::{
    DocumentWriterAgent, SubagentOrchestrator, Task, WorkspaceWriterAgent, WriteMode, WriteStatus,
};
use std::fs;
use std::path::PathBuf;

fn test_root() -> PathBuf {
    let root = std::env::temp_dir().join(format!(
        "document-writer-integration-{}",
        uuid::Uuid::new_v4()
    ));
    fs::create_dir_all(root.join("docs")).unwrap();
    fs::create_dir_all(root.join("src")).unwrap();
    fs::create_dir_all(root.join("supabase").join("migrations")).unwrap();
    root
}

#[tokio::test]
async fn orchestrator_executes_document_write_for_an_authorized_path() {
    let root = test_root();
    let target = root.join("docs").join("prompt.md");
    fs::write(&target, "old content").unwrap();

    let agent = DocumentWriterAgent::new(&root, vec!["docs/prompt.md".to_string()]).unwrap();
    let orchestrator = SubagentOrchestrator::new(1);
    orchestrator.register_subagent(Box::new(agent)).await;

    let mut task = Task::new(
        "Actualizar documento permitido",
        serde_json::json!({
            "task_id": "authorized-write",
            "file_path": "docs/prompt.md",
            "content": "updated content",
            "mode": WriteMode::Overwrite,
            "description": "Prueba de escritura autorizada"
        }),
        2,
    );
    task.required_capability = Some("document_write".to_string());

    let result = orchestrator.execute_direct(task).await;

    assert!(result.success, "{:?}", result.error);
    assert_eq!(result.subagent_name, "DocumentWriterAgent");
    assert_eq!(fs::read_to_string(&target).unwrap(), "updated content");
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn rejects_paths_outside_the_project_root() {
    let root = test_root();
    let outside = root.parent().unwrap().join(format!(
        "{}-outside.md",
        root.file_name().unwrap().to_string_lossy()
    ));
    let agent = DocumentWriterAgent::new(&root, vec!["docs/prompt.md".to_string()]).unwrap();

    let result = agent
        .write_document(byebut_sidecar::autonomous::subagents::DocumentWriteTask {
            task_id: "outside-write".to_string(),
            file_path: format!("../{}", outside.file_name().unwrap().to_string_lossy()),
            content: "must not be written".to_string(),
            mode: WriteMode::Create,
            description: "Prueba de rechazo fuera de raíz".to_string(),
        })
        .await;

    assert_eq!(result.status, WriteStatus::FileNotAllowed);
    assert!(!outside.exists());
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn create_mode_never_overwrites_an_existing_file() {
    let root = test_root();
    let target = root.join("docs").join("existing.md");
    fs::write(&target, "preserve").unwrap();
    let agent = DocumentWriterAgent::new(&root, vec!["docs/existing.md".to_string()]).unwrap();

    let result = agent
        .write_document(byebut_sidecar::autonomous::subagents::DocumentWriteTask {
            task_id: "create-existing".to_string(),
            file_path: "docs/existing.md".to_string(),
            content: "do not replace".to_string(),
            mode: WriteMode::Create,
            description: "Prueba de creación exclusiva".to_string(),
        })
        .await;

    assert_eq!(result.status, WriteStatus::FileAlreadyExists);
    assert_eq!(fs::read_to_string(&target).unwrap(), "preserve");
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn append_mode_preserves_existing_content_and_adds_a_separator() {
    let root = test_root();
    let target = root.join("docs").join("append.md");
    fs::write(&target, "first line").unwrap();
    let agent = DocumentWriterAgent::new(&root, vec!["docs/append.md".to_string()]).unwrap();

    let result = agent
        .write_document(byebut_sidecar::autonomous::subagents::DocumentWriteTask {
            task_id: "append-content".to_string(),
            file_path: "docs/append.md".to_string(),
            content: "second line".to_string(),
            mode: WriteMode::Append,
            description: "Prueba de adición atómica".to_string(),
        })
        .await;

    assert_eq!(result.status, WriteStatus::Success);
    assert_eq!(
        fs::read_to_string(&target).unwrap(),
        "first line\nsecond line"
    );
    fs::remove_dir_all(root).unwrap();
}

#[tokio::test]
async fn workspace_writer_can_write_code_and_rejects_sensitive_or_external_paths() {
    let root = test_root();
    let source = root.join("src").join("feature.rs");
    let env_file = root.join(".env.local");
    fs::write(&env_file, "KEEP_ME=secret").unwrap();

    let agent = WorkspaceWriterAgent::new_workspace(&root).unwrap();
    let mut task = Task::new(
        "Escribir archivo de código permitido",
        serde_json::json!({
            "task_id": "workspace-code-write",
            "file_path": "src/feature.rs",
            "content": "pub fn feature() {}",
            "mode": WriteMode::Create,
            "description": "Prueba de escritura de código dentro del repositorio"
        }),
        2,
    );
    task.required_capability = Some("code_write".to_string());
    let orchestrator = SubagentOrchestrator::new(1);
    orchestrator.register_subagent(Box::new(agent)).await;

    let result = orchestrator.execute_direct(task).await;
    assert!(result.success, "{:?}", result.error);
    assert_eq!(result.subagent_name, "WorkspaceWriterAgent");
    assert_eq!(fs::read_to_string(&source).unwrap(), "pub fn feature() {}");

    let agent = WorkspaceWriterAgent::new_workspace(&root).unwrap();
    let rejected = agent
        .write_document(byebut_sidecar::autonomous::subagents::DocumentWriteTask {
            task_id: "workspace-secret-write".to_string(),
            file_path: ".env.local".to_string(),
            content: "OVERWRITE=not-allowed".to_string(),
            mode: WriteMode::Overwrite,
            description: "Intento de escritura de archivo de entorno".to_string(),
        })
        .await;
    assert_eq!(rejected.status, WriteStatus::FileNotAllowed);
    assert_eq!(fs::read_to_string(&env_file).unwrap(), "KEEP_ME=secret");

    let rejected = agent
        .write_document(byebut_sidecar::autonomous::subagents::DocumentWriteTask {
            task_id: "workspace-migration-write".to_string(),
            file_path: "supabase/migrations/new.sql".to_string(),
            content: "CREATE TABLE unsafe_change (id integer);".to_string(),
            mode: WriteMode::Create,
            description: "Intento de escritura de migración".to_string(),
        })
        .await;
    assert_eq!(rejected.status, WriteStatus::FileNotAllowed);
    assert!(!root.join("supabase/migrations/new.sql").exists());

    let outside = root.parent().unwrap().join("outside-workspace.rs");
    let rejected = agent
        .write_document(byebut_sidecar::autonomous::subagents::DocumentWriteTask {
            task_id: "workspace-outside-write".to_string(),
            file_path: format!("../{}", outside.file_name().unwrap().to_string_lossy()),
            content: "must not be written".to_string(),
            mode: WriteMode::Create,
            description: "Intento de escritura fuera del repositorio".to_string(),
        })
        .await;
    assert_eq!(rejected.status, WriteStatus::FileNotAllowed);
    assert!(!outside.exists());
    fs::remove_dir_all(root).unwrap();
}
