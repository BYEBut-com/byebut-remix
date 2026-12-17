//! Patcher — aplica edits search/replace con backup content-addressed.
//!
//! Reglas:
//! - `search` debe matchear EXACTAMENTE UNA vez en el archivo
//!   (o `all:true` para múltiples — no usado por TECH_LEAD por defecto).
//! - Backup previo en `.agents/data/techlead_backups/<sha256>.bak`.
//! - Auditoría append-only en `.agents/data/techlead/audit.jsonl`.
//! - EOL-tolerant: normaliza \r\n ↔ \n al comparar.

use serde_json::json;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

/// Resultado de aplicar un set de edits a un archivo.
pub struct PatchResult {
    pub applied: bool,
    pub backup_path: Option<String>,
    pub diff_summary: String,
    pub error: Option<String>,
}

fn backup_dir(root: &Path) -> PathBuf {
    root.join(".agents/data/techlead_backups")
}

fn audit_path(root: &Path) -> PathBuf {
    root.join(".agents/data/techlead/audit.jsonl")
}

/// Normaliza EOL para comparación (search puede venir con \n y el
/// archivo tener \r\n en Windows).
fn normalize_eol(s: &str) -> String {
    s.replace("\r\n", "\n")
}

/// Cuenta ocurrencias de `needle` en `haystack` (EOL-tolerant).
fn count_occurrences(haystack: &str, needle: &str) -> usize {
    let h = normalize_eol(haystack);
    let n = normalize_eol(needle);
    if n.is_empty() {
        return 0;
    }
    h.matches(&n).count()
}

/// Aplica UN edit search/replace a un archivo. Backup automático.
/// `dry_run=true` calcula el resultado sin escribir.
pub fn apply_edit(
    root: &Path,
    file: &Path,
    search: &str,
    replace: &str,
    rationale: &str,
    dry_run: bool,
) -> PatchResult {
    let content = match fs::read_to_string(file) {
        Ok(c) => c,
        Err(e) => {
            return PatchResult {
                applied: false,
                backup_path: None,
                diff_summary: String::new(),
                error: Some(format!("read fallo: {e}")),
            }
        }
    };

    let occurrences = count_occurrences(&content, search);
    if occurrences == 0 {
        return PatchResult {
            applied: false,
            backup_path: None,
            diff_summary: String::new(),
            error: Some("search no encontrado en el archivo".to_string()),
        };
    }
    if occurrences > 1 {
        return PatchResult {
            applied: false,
            backup_path: None,
            diff_summary: String::new(),
            error: Some(format!(
                "search matchea {occurrences} veces — ambiguo, se requiere contexto más largo"
            )),
        };
    }

    // Reemplazo EOL-tolerant: intentar con el EOL original del archivo.
    let file_eol = if content.contains("\r\n") { "\r\n" } else { "\n" };
    let search_norm = normalize_eol(search);
    let replace_norm = normalize_eol(replace);
    let (search_eol, replace_eol) = if file_eol == "\r\n" {
        (
            search_norm.replace('\n', "\r\n"),
            replace_norm.replace('\n', "\r\n"),
        )
    } else {
        (search_norm.clone(), replace_norm.clone())
    };

    // Verificar que el search_eol existe tal cual.
    if !content.contains(&search_eol) {
        // Fallback: el archivo mezcla EOLs — buscar la forma normalizada
        // y reemplazar por índice de la forma normalizada.
        return apply_via_normalized(&content, &search_norm, &replace_norm, file, root, rationale, dry_run);
    }

    let new_content = content.replacen(&search_eol, &replace_eol, 1);
    let diff_summary = summarize_diff(&content, &new_content);

    if dry_run {
        return PatchResult {
            applied: true,
            backup_path: None,
            diff_summary,
            error: None,
        };
    }

    // Backup content-addressed.
    let backup_path = make_backup(root, file, &content);

    if let Err(e) = fs::write(file, &new_content) {
        return PatchResult {
            applied: false,
            backup_path: None,
            diff_summary,
            error: Some(format!("write fallo: {e}")),
        };
    }

    audit(root, file, "patch_applied", rationale, &diff_summary, &backup_path.to_string_lossy());

    PatchResult {
        applied: true,
        backup_path: Some(backup_path.to_string_lossy().to_string()),
        diff_summary,
        error: None,
    }
}

/// Fallback para archivos con EOLs mixtos: normaliza todo a \n,
/// reemplaza, y escribe con el EOL dominante.
fn apply_via_normalized(
    content: &str,
    search_norm: &str,
    replace_norm: &str,
    file: &Path,
    root: &Path,
    rationale: &str,
    dry_run: bool,
) -> PatchResult {
    let normalized = normalize_eol(content);
    if !normalized.contains(search_norm) {
        return PatchResult {
            applied: false,
            backup_path: None,
            diff_summary: String::new(),
            error: Some("search no encontrado (EOL normalizado)".to_string()),
        };
    }
    let new_norm = normalized.replacen(search_norm, replace_norm, 1);
    // Restaurar EOL dominante.
    let dominant = if content.contains("\r\n") { "\r\n" } else { "\n" };
    let new_content = if dominant == "\r\n" {
        new_norm.replace('\n', "\r\n")
    } else {
        new_norm
    };
    let diff_summary = summarize_diff(content, &new_content);
    if dry_run {
        return PatchResult {
            applied: true,
            backup_path: None,
            diff_summary,
            error: None,
        };
    }
    let backup_path = make_backup(root, file, content);
    if let Err(e) = fs::write(file, &new_content) {
        return PatchResult {
            applied: false,
            backup_path: None,
            diff_summary,
            error: Some(format!("write fallo: {e}")),
        };
    }
    audit(root, file, "patch_applied_eolmix", rationale, &diff_summary, &backup_path.to_string_lossy());
    PatchResult {
        applied: true,
        backup_path: Some(backup_path.to_string_lossy().to_string()),
        diff_summary,
        error: None,
    }
}

fn make_backup(root: &Path, file: &Path, content: &str) -> PathBuf {
    let dir = backup_dir(root);
    let _ = fs::create_dir_all(&dir);
    let hash = format!("{:x}", Sha256::digest(content.as_bytes()));
    let name = format!("{}.{}.bak", file.file_name().unwrap_or_default().to_string_lossy(), &hash[..16]);
    let path = dir.join(name);
    // First-write-wins: si ya existe, no pisar.
    if !path.exists() {
        let _ = fs::write(&path, content);
    }
    path
}

/// Resumen de diff: líneas agregadas/eliminadas (aprox).
fn summarize_diff(old: &str, new: &str) -> String {
    let old_lines: Vec<&str> = old.lines().collect();
    let new_lines: Vec<&str> = new.lines().collect();
    let added = new_lines.iter().filter(|l| !old_lines.contains(l)).count();
    let removed = old_lines.iter().filter(|l| !new_lines.contains(l)).count();
    format!("+{added}/-{removed} líneas (aprox)")
}

/// Append a audit.jsonl.
fn audit(root: &Path, file: &Path, action: &str, rationale: &str, diff: &str, backup: &str) {
    let dir = root.join(".agents/data/techlead");
    let _ = fs::create_dir_all(&dir);
    let path = audit_path(root);
    let rec = json!({
        "ts": chrono::Utc::now().to_rfc3339(),
        "action": action,
        "file": file.to_string_lossy(),
        "rationale": rationale,
        "diff": diff,
        "backup": backup,
    });
    if let Ok(line) = serde_json::to_string(&rec) {
        use std::io::Write;
        if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(&path) {
            let _ = writeln!(f, "{line}");
        }
    }
}

/// Restaura un archivo desde su backup (para rollback manual).
pub fn restore(_root: &Path, backup_path: &str, target: &Path) -> Result<(), String> {
    let content = fs::read_to_string(backup_path).map_err(|e| e.to_string())?;
    fs::write(target, content).map_err(|e| e.to_string())
}
