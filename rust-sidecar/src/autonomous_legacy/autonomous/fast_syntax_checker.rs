use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, RwLock};
use std::time::Instant;

use walkdir::WalkDir;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CheckMode {
    SyntaxOnly,
    FullCheck,
}

#[derive(Debug, Clone)]
pub struct CheckResult {
    pub mode: CheckMode,
    pub files_scanned: usize,
    pub cache_hits: usize,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
    pub duration_ms: u128,
}

impl CheckResult {
    pub fn is_clean(&self) -> bool {
        self.errors.is_empty()
    }
}

#[derive(Debug, Clone)]
struct CachedFileResult {
    hash: u64,
    valid: bool,
    errors: Vec<String>,
    warnings: Vec<String>,
}

pub struct FastSyntaxChecker {
    root_dir: PathBuf,
    cache: Arc<RwLock<std::collections::HashMap<String, CachedFileResult>>>,
}

impl FastSyntaxChecker {
    pub fn new(root_dir: impl AsRef<Path>) -> Self {
        Self {
            root_dir: root_dir.as_ref().to_path_buf(),
            cache: Arc::new(RwLock::new(std::collections::HashMap::new())),
        }
    }

    pub fn validate_workspace(&self, mode: CheckMode) -> CheckResult {
        let start = Instant::now();
        let mut files_scanned = 0usize;
        let mut cache_hits = 0usize;
        let mut errors = Vec::new();
        let mut warnings = Vec::new();

        for file in self.iter_rust_files() {
            files_scanned += 1;
            let path = file.to_string_lossy().to_string();
            let content = match std::fs::read_to_string(&file) {
                Ok(content) => content,
                Err(err) => {
                    errors.push(format!("{}: failed to read file: {}", file.display(), err));
                    continue;
                }
            };

            let hash = hash_content(&content);
            let cached = {
                self.cache
                    .read()
                    .map(|cache| cache.get(&path).cloned())
                    .unwrap_or(None)
            };

            let file_result = if let Some(cached_result) = cached {
                if cached_result.hash == hash {
                    cache_hits += 1;
                    cached_result
                } else {
                    Self::parse_file(&file, &content)
                }
            } else {
                Self::parse_file(&file, &content)
            };

            let file_errors = file_result.errors.clone();
            let file_warnings = file_result.warnings.clone();

            if !file_errors.is_empty() {
                errors.extend(file_errors);
            }
            if !file_warnings.is_empty() {
                warnings.extend(file_warnings);
            }

            if !file_result.valid {
                continue;
            }

            if mode == CheckMode::FullCheck {
                let cargo_errors = self.run_cargo_check();
                if !cargo_errors.is_empty() {
                    errors.extend(cargo_errors);
                }
                break;
            }

            self.cache
                .write()
                .map(|mut cache| {
                    cache.insert(path, file_result.clone());
                })
                .ok();
        }

        if mode == CheckMode::FullCheck {
            self.cache
                .write()
                .map(|mut cache| {
                    cache.clear();
                })
                .ok();
        }

        CheckResult {
            mode,
            files_scanned,
            cache_hits,
            errors,
            warnings,
            duration_ms: start.elapsed().as_millis(),
        }
    }

    fn iter_rust_files(&self) -> Vec<PathBuf> {
        let mut files = Vec::new();

        for entry in WalkDir::new(&self.root_dir)
            .into_iter()
            .filter_entry(|entry| {
                let path = entry.path();
                !path.components().any(|component| {
                    let s = component.as_os_str().to_string_lossy();
                    s == "target" || s == ".git" || s == "node_modules" || s == "dist"
                })
            })
        {
            let Ok(entry) = entry else {
                continue;
            };

            let path = entry.path();
            if path.is_file() && path.extension().and_then(|ext| ext.to_str()) == Some("rs") {
                files.push(path.to_path_buf());
            }
        }

        files.sort();
        files
    }

    fn parse_file(file: &Path, content: &str) -> CachedFileResult {
        match syn::parse_file(content) {
            Ok(_) => {
                let result = CachedFileResult {
                    hash: hash_content(content),
                    valid: true,
                    errors: Vec::new(),
                    warnings: Vec::new(),
                };
                result
            }
            Err(err) => {
                let message = format!("{}: {}", file.display(), err);
                CachedFileResult {
                    hash: hash_content(content),
                    valid: false,
                    errors: vec![message],
                    warnings: Vec::new(),
                }
            }
        }
    }

    fn run_cargo_check(&self) -> Vec<String> {
        let output = Command::new("cargo")
            .args(["check", "--message-format=short"])
            .current_dir(&self.root_dir)
            .output();

        let Ok(result) = output else {
            return vec![format!("cargo check failed to start in {}", self.root_dir.display())];
        };

        if result.status.success() {
            return Vec::new();
        }

        let stderr = String::from_utf8_lossy(&result.stderr);
        let stdout = String::from_utf8_lossy(&result.stdout);

        let mut lines = Vec::new();
        for line in stderr.lines().chain(stdout.lines()) {
            if line.contains("error") || line.contains("warning") || line.contains("Failed") {
                lines.push(line.to_string());
            }
        }

        lines
    }
}

fn hash_content(content: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    content.hash(&mut hasher);
    hasher.finish()
}
