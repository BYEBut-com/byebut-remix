//! Git Operations Module
//! Provides real Git operations using git2 crate.

use crate::api::agent::AgentAuth;
use actix_web::{post, web, HttpResponse, Responder};
use git2::{BranchType, Repository};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tracing::{error, info};

#[derive(Debug, Serialize, Deserialize)]
pub struct CloneRequest {
    pub repo_url: String,
    pub dest_path: String,
    #[serde(default)]
    pub branch: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CloneResult {
    pub repo_url: String,
    pub dest_path: String,
    pub success: bool,
    pub branch: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CommitRequest {
    pub repo_path: String,
    pub message: String,
    #[serde(default)]
    pub author_name: Option<String>,
    #[serde(default)]
    pub author_email: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CommitResult {
    pub repo_path: String,
    pub commit_hash: String,
    pub success: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PushRequest {
    pub repo_path: String,
    #[serde(default)]
    pub remote: Option<String>,
    #[serde(default)]
    pub branch: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PushResult {
    pub repo_path: String,
    pub remote: String,
    pub branch: String,
    pub success: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BranchRequest {
    pub repo_path: String,
    pub branch_name: String,
    #[serde(default)]
    pub create: Option<bool>,
    #[serde(default)]
    pub checkout: Option<bool>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BranchResult {
    pub repo_path: String,
    pub branch_name: String,
    pub success: bool,
    pub checked_out: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatusRequest {
    pub repo_path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct StatusResult {
    pub repo_path: String,
    pub branch: String,
    pub ahead: usize,
    pub behind: usize,
    pub staged_files: Vec<String>,
    pub unstaged_files: Vec<String>,
}

/// Git operations handler
pub struct GitOperations;

impl GitOperations {
    /// Clone a repository
    pub fn clone_repo(
        repo_url: &str,
        dest_path: &str,
        branch_name: Option<&str>,
    ) -> Result<CloneResult, String> {
        info!("Cloning repo: {} to {}", repo_url, dest_path);

        let mut builder = git2::build::RepoBuilder::new();

        if let Some(bn) = branch_name {
            builder.branch(bn);
        }

        let dest = PathBuf::from(dest_path);
        let repo = builder
            .clone(repo_url, &dest)
            .map_err(|e| format!("Failed to clone repository: {}", e))?;

        let current_branch = repo
            .head()
            .ok()
            .and_then(|head| head.shorthand().map(|s| s.to_string()));

        Ok(CloneResult {
            repo_url: repo_url.to_string(),
            dest_path: dest_path.to_string(),
            success: true,
            branch: current_branch.or(branch_name.map(|s| s.to_string())),
        })
    }

    /// Commit changes
    pub fn commit(
        repo_path: &str,
        message: &str,
        author_name: Option<&str>,
        author_email: Option<&str>,
    ) -> Result<CommitResult, String> {
        info!("Committing in repo: {}", repo_path);

        let repo = Repository::open(PathBuf::from(repo_path))
            .map_err(|e| format!("Failed to open repository: {}", e))?;

        let mut index = repo
            .index()
            .map_err(|e| format!("Failed to get index: {}", e))?;

        let tree_id = index
            .write_tree()
            .map_err(|e| format!("Failed to write tree: {}", e))?;

        let tree = repo
            .find_tree(tree_id)
            .map_err(|e| format!("Failed to find tree: {}", e))?;

        let head = repo
            .head()
            .map_err(|e| format!("Failed to get HEAD: {}", e))?;

        let head_oid = head
            .target()
            .ok_or_else(|| "HEAD no apunta a ningún commit (rama unborn)".to_string())?;
        let parent_commit = repo
            .find_commit(head_oid)
            .map_err(|e| format!("Failed to find parent commit: {}", e))?;

        let sig = repo
            .signature()
            .or_else(|_| {
                git2::Signature::now(
                    author_name.unwrap_or("ByeBut Agent"),
                    author_email.unwrap_or("agent@byebut.com"),
                )
            })
            .map_err(|e| format!("Failed to create signature: {}", e))?;

        let commit_id = repo
            .commit(Some("HEAD"), &sig, &sig, message, &tree, &[&parent_commit])
            .map_err(|e| format!("Failed to create commit: {}", e))?;

        Ok(CommitResult {
            repo_path: repo_path.to_string(),
            commit_hash: commit_id.to_string(),
            success: true,
        })
    }

    /// Push to remote
    pub fn push(
        repo_path: &str,
        remote: Option<&str>,
        branch_name: Option<&str>,
    ) -> Result<PushResult, String> {
        info!("Pushing from repo: {}", repo_path);

        let repo = Repository::open(PathBuf::from(repo_path))
            .map_err(|e| format!("Failed to open repository: {}", e))?;

        let remote_name = remote.unwrap_or("origin");
        let mut remote_obj = repo
            .find_remote(remote_name)
            .map_err(|e| format!("Failed to find remote: {}", e))?;

        let branch_name_str = branch_name.unwrap_or("main");
        let _head = repo
            .head()
            .map_err(|e| format!("Failed to get HEAD: {}", e))?;

        remote_obj
            .push(
                &[format!(
                    "refs/heads/{}:refs/heads/{}",
                    branch_name_str, branch_name_str
                )],
                None,
            )
            .map_err(|e| format!("Failed to push: {}", e))?;

        Ok(PushResult {
            repo_path: repo_path.to_string(),
            remote: remote_name.to_string(),
            branch: branch_name_str.to_string(),
            success: true,
        })
    }

    /// Create or checkout branch
    pub fn branch(
        repo_path: &str,
        branch_name: &str,
        create: bool,
        checkout: bool,
    ) -> Result<BranchResult, String> {
        info!(
            "Branch operation in repo: {} (branch: {}, create: {}, checkout: {})",
            repo_path, branch_name, create, checkout
        );

        let repo = Repository::open(PathBuf::from(repo_path))
            .map_err(|e| format!("Failed to open repository: {}", e))?;

        let mut checked_out = false;

        if create {
            let head = repo
                .head()
                .map_err(|e| format!("Failed to get HEAD: {}", e))?;
            let target = head
                .target()
                .ok_or_else(|| "HEAD no apunta a ningún commit (rama unborn)".to_string())?;
            let commit = repo
                .find_commit(target)
                .map_err(|e| format!("Failed to find HEAD commit: {}", e))?;

            repo.branch(branch_name, &commit, false)
                .map_err(|e| format!("Failed to create branch: {}", e))?;
        }

        if checkout {
            let obj = repo
                .revparse_single(&format!("refs/heads/{}", branch_name))
                .map_err(|e| format!("Failed to find branch: {}", e))?;

            repo.checkout_tree(&obj, None)
                .map_err(|e| format!("Failed to checkout tree: {}", e))?;

            repo.set_head(&format!("refs/heads/{}", branch_name))
                .map_err(|e| format!("Failed to set HEAD: {}", e))?;

            checked_out = true;
        }

        Ok(BranchResult {
            repo_path: repo_path.to_string(),
            branch_name: branch_name.to_string(),
            success: true,
            checked_out,
        })
    }

    /// Get repository status
    pub fn status(repo_path: &str) -> Result<StatusResult, String> {
        info!("Getting status of repo: {}", repo_path);

        let repo = Repository::open(PathBuf::from(repo_path))
            .map_err(|e| format!("Failed to open repository: {}", e))?;

        let head = repo
            .head()
            .map_err(|e| format!("Failed to get HEAD: {}", e))?;

        let branch_name = head.shorthand().unwrap_or("HEAD").to_string();

        let statuses = repo
            .statuses(None)
            .map_err(|e| format!("Failed to get statuses: {}", e))?;

        let mut staged_files = Vec::new();
        let mut unstaged_files = Vec::new();

        for entry in statuses.iter() {
            let path = entry
                .path()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_else(|| "<non-utf8-path>".to_string());
            let entry_status = entry.status();

            if entry_status.intersects(
                git2::Status::INDEX_NEW
                    | git2::Status::INDEX_MODIFIED
                    | git2::Status::INDEX_DELETED,
            ) {
                staged_files.push(path.clone());
            }
            if entry_status.intersects(
                git2::Status::WT_NEW | git2::Status::WT_MODIFIED | git2::Status::WT_DELETED,
            ) {
                unstaged_files.push(path);
            }
        }

        // Get ahead/behind counts
        let (ahead, behind) = if let Some(head_oid) = head.target() {
            repo.find_commit(head_oid)
                .map_err(|e| format!("Failed to find HEAD commit: {}", e))?;
            if let Ok(local_branch) = repo.find_branch(&branch_name, BranchType::Local) {
                if let Ok(upstream) = local_branch.upstream() {
                    let upstream_oid = upstream
                        .get()
                        .target()
                        .ok_or_else(|| "Upstream branch sin commit target".to_string())?;
                    let (a, b) = repo
                        .graph_ahead_behind(head_oid, upstream_oid)
                        .map_err(|e| format!("Failed to compute ahead/behind: {}", e))?;
                    (a, b)
                } else {
                    (0, 0)
                }
            } else {
                (0, 0)
            }
        } else {
            (0, 0)
        };

        Ok(StatusResult {
            repo_path: repo_path.to_string(),
            branch: branch_name,
            ahead,
            behind,
            staged_files,
            unstaged_files,
        })
    }
}

#[post("/clone")]
async fn clone_repo(_auth: AgentAuth, req: web::Json<CloneRequest>) -> impl Responder {
    let branch_name = req.branch.as_deref();

    match GitOperations::clone_repo(&req.repo_url, &req.dest_path, branch_name) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Clone failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "repo_url": req.repo_url
            }))
        }
    }
}

#[post("/commit")]
async fn commit(_auth: AgentAuth, req: web::Json<CommitRequest>) -> impl Responder {
    let author_name = req.author_name.as_deref();
    let author_email = req.author_email.as_deref();

    match GitOperations::commit(&req.repo_path, &req.message, author_name, author_email) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Commit failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "repo_path": req.repo_path
            }))
        }
    }
}

#[post("/push")]
async fn push(_auth: AgentAuth, req: web::Json<PushRequest>) -> impl Responder {
    let remote = req.remote.as_deref();
    let branch_name = req.branch.as_deref();

    match GitOperations::push(&req.repo_path, remote, branch_name) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Push failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "repo_path": req.repo_path
            }))
        }
    }
}

#[post("/branch")]
async fn branch(_auth: AgentAuth, req: web::Json<BranchRequest>) -> impl Responder {
    let create = req.create.unwrap_or(false);
    let checkout = req.checkout.unwrap_or(false);

    match GitOperations::branch(&req.repo_path, &req.branch_name, create, checkout) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Branch operation failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "repo_path": req.repo_path
            }))
        }
    }
}

#[post("/status")]
async fn status(_auth: AgentAuth, req: web::Json<StatusRequest>) -> impl Responder {
    match GitOperations::status(&req.repo_path) {
        Ok(result) => HttpResponse::Ok().json(result),
        Err(e) => {
            error!("Status failed: {}", e);
            HttpResponse::InternalServerError().json(serde_json::json!({
                "error": e,
                "repo_path": req.repo_path
            }))
        }
    }
}

pub fn config(cfg: &mut web::ServiceConfig) {
    cfg.service(clone_repo)
        .service(commit)
        .service(push)
        .service(branch)
        .service(status);
}
