//! Cross-Language Build Artifact Storage (Rust + Node.js)
//!
//! Patent Claim #3: Unified cache system for cross-language build artifacts
//! - Language-specific adapters for Rust (Cargo) and Node.js (Next.js)
//! - Environment-aware cache key generation considering source tree, build environment, compiler version
//! - Content-addressed storage of build artifacts with compression
//! - Language-specific restoration strategies (binary for Rust, symlink for Node.js)
//! - Enabling cache sharing across different programming languages and build tools

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;

// Re-export walkdir for RustAdapter
pub use walkdir;

/// Supported languages
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Language {
    Rust,
    NodeJS,
    NextJS,
    Go,
    Python,
}

/// Build artifact type
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ArtifactType {
    Binary,
    Library,
    NodeModule,
    WebpackAsset,
    PythonWheel,
}

/// Cache key for build artifacts
#[derive(Debug, Clone, Serialize, Deserialize, Hash, PartialEq, Eq)]
pub struct CacheKey {
    pub language: Language,
    pub artifact_type: ArtifactType,
    pub source_hash: String,
    pub env_hash: String,
    pub compiler_version: String,
    pub args_hash: String,
}

/// Cargo build plan (Rust)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CargoBuildPlan {
    pub workspace_root: PathBuf,
    pub cache_dir: PathBuf,
    pub target_dir: PathBuf,
    pub cache_key: String,
    pub reused_target_dir: bool,
}

/// Node package metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackageMetadata {
    pub name: String,
    pub version: String,
    pub integrity: String, // SHA-256 checksum
    pub file_count: usize,
    pub total_size_bytes: u64,
    pub files: Vec<PackageFile>,
}

/// Package file metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackageFile {
    pub relative_path: String,
    pub content_hash: String, // BLAKE3 per file
    pub size_bytes: u64,
    pub executable: bool,
}

/// Cross-language adapter
pub struct CrossLanguageAdapter {
    /// Language-specific adapters
    adapters: HashMap<Language, Box<dyn LanguageAdapter>>,
}

/// Trait for language-specific operations
pub trait LanguageAdapter: Send + Sync {
    /// Generate cache key
    fn generate_cache_key(&self, root: &Path) -> Result<CacheKey, Box<dyn std::error::Error>>;
    
    /// Restore artifact from cache
    fn restore_artifact(&self, cache_key: &CacheKey, cache_dir: &Path) -> Result<(), Box<dyn std::error::Error>>;
    
    /// Store artifact to cache
    fn store_artifact(&self, cache_key: &CacheKey, artifact: &[u8], cache_dir: &Path) -> Result<(), Box<dyn std::error::Error>>;
}

/// Rust adapter implementation
struct RustAdapter;

impl RustAdapter {
    fn hash_source_tree(&self, root: &Path) -> Result<String, Box<dyn std::error::Error>> {
        use blake3::Hasher;
        
        let mut hasher = Hasher::new();
        
        // Walk directory and hash all source files
        for entry in walkdir::WalkDir::new(root) {
            let entry = entry?;
            let path = entry.path();
            
            if path.is_file() {
                if let Some(ext) = path.extension() {
                    if ext == "rs" || ext == "toml" {
                        let contents = std::fs::read(&path)?;
                        hasher.update(&contents);
                    }
                }
            }
        }
        
        Ok(hasher.finalize().to_hex().to_string())
    }
    
    fn hash_environment(&self) -> String {
        use blake3::Hasher;
        
        let mut hasher = Hasher::new();
        
        // Hash relevant environment variables
        let env_vars = vec![
            "RUSTFLAGS",
            "CARGO_BUILD_RUSTFLAGS",
            "CARGO_TARGET_DIR",
            "CARGO_INCREMENTAL",
        ];
        
        for var in env_vars {
            if let Ok(value) = std::env::var(var) {
                hasher.update(var.as_bytes());
                hasher.update(b"=");
                hasher.update(value.as_bytes());
            }
        }
        
        hasher.finalize().to_hex().to_string()
    }
    
    fn get_rustc_version(&self) -> Result<String, Box<dyn std::error::Error>> {
        let output = Command::new("rustc")
            .arg("-Vv")
            .output()?;
        
        let version_str = String::from_utf8_lossy(&output.stdout);
        // Extract version from output
        Ok(version_str.lines().next().unwrap_or("unknown").to_string())
    }
}

impl LanguageAdapter for RustAdapter {
    fn generate_cache_key(&self, root: &Path) -> Result<CacheKey, Box<dyn std::error::Error>> {
        // Hash source tree
        let source_hash = self.hash_source_tree(root)?;
        
        // Hash build environment variables
        let env_hash = self.hash_environment();
        
        // Hash compiler version
        let compiler_version = self.get_rustc_version()?;
        
        // Hash Cargo arguments (if any)
        let args_hash = String::from("default"); // TODO: actual args
        
        Ok(CacheKey {
            language: Language::Rust,
            artifact_type: ArtifactType::Binary,
            source_hash,
            env_hash,
            compiler_version,
            args_hash,
        })
    }
    
    fn restore_artifact(&self, cache_key: &CacheKey, cache_dir: &Path) -> Result<(), Box<dyn std::error::Error>> {
        // Restore binary artifacts by copying from cache
        let cache_path = cache_dir.join(cache_key.source_hash.as_str());
        
        if !cache_path.exists() {
            return Err("Cached artifact not found".into());
        }
        
        // TODO: Copy to target directory
        Ok(())
    }
    
    fn store_artifact(&self, cache_key: &CacheKey, artifact: &[u8], cache_dir: &Path) -> Result<(), Box<dyn std::error::Error>> {
        let cache_path = cache_dir.join(cache_key.source_hash.as_str());
        
        // Ensure directory exists
        if let Some(parent) = cache_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        
        std::fs::write(&cache_path, artifact)?;
        Ok(())
    }
}

/// Node.js adapter implementation
struct NodeJSAdapter;

impl NodeJSAdapter {
    fn hash_package_json(&self, root: &Path) -> Result<String, Box<dyn std::error::Error>> {
        use blake3::Hasher;
        
        let mut hasher = Hasher::new();
        
        // Hash package.json and package-lock.json
        for file in ["package.json", "package-lock.json"] {
            let path = root.join(file);
            if path.exists() {
                let contents = std::fs::read(&path)?;
                hasher.update(&contents);
            }
        }
        
        Ok(hasher.finalize().to_hex().to_string())
    }
}

impl LanguageAdapter for NodeJSAdapter {
    fn generate_cache_key(&self, root: &Path) -> Result<CacheKey, Box<dyn std::error::Error>> {
        // Hash package.json and lock files
        let source_hash = self.hash_package_json(root)?;
        
        let env_hash = String::from("node-env"); // TODO: actual env hash
        let compiler_version = String::from("nodejs"); // TODO: get Node version
        let args_hash = String::from("default");
        
        Ok(CacheKey {
            language: Language::NodeJS,
            artifact_type: ArtifactType::NodeModule,
            source_hash,
            env_hash,
            compiler_version,
            args_hash,
        })
    }
    
    fn restore_artifact(&self, cache_key: &CacheKey, cache_dir: &Path) -> Result<(), Box<dyn std::error::Error>> {
        // Restore using symlinks
        let cache_path = cache_dir.join(cache_key.source_hash.as_str());
        
        if !cache_path.exists() {
            return Err("Cached node_modules not found".into());
        }
        
        // TODO: Create symlinks to project
        Ok(())
    }
    
    fn store_artifact(&self, cache_key: &CacheKey, artifact: &[u8], cache_dir: &Path) -> Result<(), Box<dyn std::error::Error>> {
        let cache_path = cache_dir.join(cache_key.source_hash.as_str());
        
        if let Some(parent) = cache_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        
        std::fs::write(&cache_path, artifact)?;
        Ok(())
    }
}

impl CrossLanguageAdapter {
    /// Create new cross-language adapter
    pub fn new() -> Result<Self, Box<dyn std::error::Error>> {
        let mut adapters: HashMap<Language, Box<dyn LanguageAdapter>> = HashMap::new();
        
        adapters.insert(Language::Rust, Box::new(RustAdapter));
        adapters.insert(Language::NodeJS, Box::new(NodeJSAdapter));
        
        Ok(Self { adapters })
    }
    
    /// Get adapter for language
    pub fn adapter(&self, language: Language) -> Option<&dyn LanguageAdapter> {
        self.adapters.get(&language).map(|a| a.as_ref())
    }
    
    /// Generate cache key for language
    pub fn generate_cache_key(&self, language: Language, root: &Path) -> Result<CacheKey, Box<dyn std::error::Error>> {
        if let Some(adapter) = self.adapter(language) {
            adapter.generate_cache_key(root)
        } else {
            Err(format!("No adapter for language {:?}", language).into())
        }
    }
}
