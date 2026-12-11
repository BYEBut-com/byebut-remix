use crate::bicc::BICC;
use anyhow::{bail, Context, Result};
use fs2::FileExt;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::ffi::OsString;
use std::fs::{self, File, OpenOptions};
use std::path::{Component, Path, PathBuf};

use walkdir::WalkDir;

const BUILD_ENV_INPUTS: [&str; 20] = [
    "AR",
    "CC",
    "CFLAGS",
    "CARGO_BUILD_TARGET",
    "CARGO_INCREMENTAL",
    "CARGO_ENCODED_RUSTFLAGS",
    "CARGO_PROFILE",
    "CARGO_HOME",
    "CPPFLAGS",
    "CXX",
    "CXXFLAGS",
    "LDFLAGS",
    "OPENSSL_DIR",
    "OPENSSL_INCLUDE_DIR",
    "OPENSSL_LIB_DIR",
    "PKG_CONFIG_PATH",
    "RUSTC",
    "RUSTFLAGS",
    "RUSTDOC",
    "RUSTUP_TOOLCHAIN",
];
const ARTIFACT_CACHE_VERSION: u32 = 1;
const MAX_ARTIFACT_FILES: usize = 100_000;
const MAX_ARTIFACT_FILE_BYTES: u64 = 512 * 1024 * 1024;
const MAX_ARTIFACT_SET_BYTES: u64 = 1 << 40;
const MAX_ARTIFACT_MANIFEST_BYTES: usize = 64 * 1024 * 1024;

#[derive(Debug, Deserialize, Serialize)]
struct ArtifactManifest {
    version: u32,
    entries: Vec<ArtifactEntry>,
}

#[derive(Debug, Deserialize, Serialize)]
struct ArtifactEntry {
    path: String,
    content_key: String,
    size_bytes: u64,
    executable: bool,
}

pub fn parse_cache_uri(uri: &str) -> Result<[u8; 32]> {
    let key = uri
        .strip_prefix("bicc://")
        .context("BICC cache URI must use the bicc:// scheme")?;
    if !key.is_ascii() || key.len() != 64 || !key.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        bail!("BICC cache URI must contain a 32-byte hexadecimal key");
    }
    let mut bytes = [0_u8; 32];
    for (index, byte) in bytes.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&key[index * 2..index * 2 + 2], 16)
            .context("BICC cache URI contains invalid hexadecimal data")?;
    }
    Ok(bytes)
}

/// Reproducible build-cache identity and target directory for one Cargo invocation.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CargoBuildPlan {
    pub workspace_root: PathBuf,
    pub cache_dir: PathBuf,
    pub target_dir: PathBuf,
    pub cache_uri: String,
    pub reused_target_dir: bool,
}

pub fn build_plan(
    workspace: impl AsRef<Path>,
    cargo_args: &[OsString],
    cache_dir: Option<&Path>,
) -> Result<CargoBuildPlan> {
    let metadata = crate::hidden_command::hidden_command("cargo")
        .args(["metadata", "--format-version", "1"])
        .current_dir(workspace.as_ref())
        .output()
        .context("Failed to run cargo metadata while preparing the BICC build key")?;
    if !metadata.status.success() {
        bail!(
            "cargo metadata failed: {}",
            String::from_utf8_lossy(&metadata.stderr).trim()
        );
    }
    let metadata: serde_json::Value =
        serde_json::from_slice(&metadata.stdout).context("Cargo returned invalid metadata JSON")?;
    let workspace_root = PathBuf::from(
        metadata["workspace_root"]
            .as_str()
            .context("Cargo metadata omitted workspace_root")?,
    )
    .canonicalize()
    .context("Failed to resolve Cargo workspace root")?;
    let cache_dir = cache_dir
        .map(Path::to_path_buf)
        .or_else(|| std::env::var_os("BICC_CACHE_DIR").map(PathBuf::from))
        .unwrap_or_else(|| workspace_root.join(".bicc-cache"));
    let cache_dir = resolve_path(&cache_dir)?;
    if cache_dir == workspace_root {
        bail!("BICC cache directory cannot be the Cargo workspace root");
    }

    let mut hash = blake3::Hasher::new();
    hash.update(b"byebut-bicc-cargo-build-v1\0");
    hash_path_tree(&mut hash, &workspace_root, &cache_dir)?;
    let mut target_hash = blake3::Hasher::new();
    target_hash.update(b"byebut-bicc-cargo-target-v1\0");
    target_hash.update(workspace_root.to_string_lossy().as_bytes());

    let packages = metadata["packages"]
        .as_array()
        .context("Cargo metadata omitted package list")?;
    let mut local_package_roots = packages
        .iter()
        .filter(|package| package["source"].is_null())
        .filter_map(|package| package["manifest_path"].as_str())
        .map(|manifest| PathBuf::from(manifest).parent().map(Path::to_path_buf))
        .collect::<Option<Vec<_>>>()
        .context("Local Cargo package has no manifest parent directory")?;
    local_package_roots.sort();
    local_package_roots.dedup();
    for path in local_package_roots {
        if !is_within(&path, &workspace_root) {
            hash_path_tree(&mut hash, &path, &cache_dir)?;
        }
    }

    for arg in cargo_args {
        hash.update(b"arg\0");
        hash.update(arg.to_string_lossy().as_bytes());
        hash.update(b"\0");
        target_hash.update(b"arg\0");
        target_hash.update(arg.to_string_lossy().as_bytes());
        target_hash.update(b"\0");
    }

    let rustc = std::env::var_os("RUSTC").unwrap_or_else(|| OsString::from("rustc"));
    let rustc_version = crate::hidden_command::hidden_command(&rustc).arg("-Vv").output().with_context(|| {
        format!(
            "Failed to query Rust compiler at {}",
            rustc.to_string_lossy()
        )
    })?;
    if !rustc_version.status.success() {
        bail!(
            "Rust compiler version query failed: {}",
            String::from_utf8_lossy(&rustc_version.stderr).trim()
        );
    }
    hash.update(b"rustc\0");
    hash.update(&rustc_version.stdout);
    target_hash.update(b"rustc\0");
    target_hash.update(&rustc_version.stdout);

    let mut environment = BTreeMap::<String, OsString>::new();
    for name in BUILD_ENV_INPUTS {
        if let Some(value) = std::env::var_os(name) {
            environment.insert(name.to_string(), value);
        }
    }
    for (name, value) in std::env::vars_os() {
        let name_lossy = name.to_string_lossy();
        if name_lossy.starts_with("CARGO_PROFILE_") && !contains_sensitive_name(&name_lossy) {
            environment.insert(name_lossy.into_owned(), value);
        }
    }
    for (name, value) in environment {
        hash.update(name.as_bytes());
        hash.update(b"=");
        hash.update(value.to_string_lossy().as_bytes());
        hash.update(b"\0");
        target_hash.update(name.as_bytes());
        target_hash.update(b"=");
        target_hash.update(value.to_string_lossy().as_bytes());
        target_hash.update(b"\0");
    }

    let key = hash.finalize().to_hex().to_string();
    let target_namespace = target_hash.finalize().to_hex().to_string();
    let target_dir = cache_dir
        .join("cargo")
        .join(target_namespace)
        .join("target");
    Ok(CargoBuildPlan {
        workspace_root,
        reused_target_dir: target_dir.is_dir(),
        target_dir,
        cache_dir,
        cache_uri: format!("bicc://{key}"),
    })
}

pub fn run_build(args: impl IntoIterator<Item = OsString>) -> Result<i32> {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .context("Failed to start the BICC Cargo runtime")?
        .block_on(run_build_async(args))
}

pub async fn run_build_async(args: impl IntoIterator<Item = OsString>) -> Result<i32> {
    // `cargo bicc build ...` invokes this binary as `cargo-bicc bicc build ...`:
    // Cargo prepends the subcommand name, so drop a leading "bicc" if present.
    let raw_args: Vec<OsString> = args.into_iter().collect();
    let args: &[OsString] = if raw_args.first().is_some_and(|arg| arg == "bicc") {
        &raw_args[1..]
    } else {
        &raw_args
    };
    let mut args = args.iter().cloned();
    let command = args
        .next()
        .context("Expected `cargo bicc build [OPTIONS]`")?;
    if command == "--help" || command == "-h" {
        println!("Usage: cargo bicc build [CARGO BUILD OPTIONS] [--cache-dir PATH] [--plan-only]");
        return Ok(0);
    }
    if command != "build" {
        bail!(
            "BICC currently wraps `cargo build` only; received `{}`",
            command.to_string_lossy()
        );
    }

    let mut cache_dir = None;
    let mut plan_only = false;
    let mut cargo_args = Vec::new();
    let mut iter = args.peekable();
    while let Some(arg) = iter.next() {
        if arg == "--cache-dir" {
            let path = iter.next().context("`--cache-dir` requires a path")?;
            cache_dir = Some(PathBuf::from(path));
        } else if arg == "--plan-only" {
            plan_only = true;
        } else if arg == "--target-dir" || arg.to_string_lossy().starts_with("--target-dir=") {
            bail!("Pass `--cache-dir` to BICC; direct `--target-dir` overrides are unsupported");
        } else {
            cargo_args.push(arg);
        }
    }

    let current_dir = std::env::current_dir().context("Failed to read current directory")?;
    let mut plan = build_plan(&current_dir, &cargo_args, cache_dir.as_deref())?;
    let _build_lock = acquire_build_lock(&plan)?;
    plan.reused_target_dir = plan.target_dir.is_dir();
    println!("BICC build key: {}", plan.cache_uri);
    println!("Cargo target directory: {}", plan.target_dir.display());
    if plan.reused_target_dir {
        println!(
            "Reusing the existing Cargo target directory; Cargo validates individual artifacts."
        );
    }
    if plan_only {
        return Ok(0);
    }

    let _artifact_lock = match acquire_artifact_store_lock(&plan.cache_dir) {
        Ok(lock) => Some(lock),
        Err(error) => {
            eprintln!(
                "cargo-bicc: artifact cache lock unavailable; continuing with Cargo: {error:#}"
            );
            None
        }
    };
    let artifact_cache = if _artifact_lock.is_some() {
        match BICC::new(plan.cache_dir.join("artifact-store")).await {
            Ok(cache) => Some(cache),
            Err(error) => {
                eprintln!(
                    "cargo-bicc: artifact cache unavailable; continuing with Cargo: {error:#}"
                );
                None
            }
        }
    } else {
        None
    };
    if let Some(cache) = &artifact_cache {
        match restore_artifacts(cache, &plan).await {
            Ok(true) => println!("BICC artifact cache: restored build artifacts"),
            Ok(false) => println!("BICC artifact cache: no reusable artifact set"),
            Err(error) => {
                eprintln!("cargo-bicc: artifact restore failed; building normally: {error:#}")
            }
        }
    }
    fs::create_dir_all(&plan.target_dir).context("Failed to create BICC Cargo target directory")?;
    // Run the inner build from the caller's directory, not the workspace
    // root: `cargo build` inside a member crate only builds that crate,
    // matching plain Cargo semantics. From the workspace root it still
    // builds every member unless -p/--workspace narrows it.
    let status = crate::hidden_command::hidden_command("cargo")
        .args(cargo_build_args(&cargo_args, &plan.target_dir))
        .current_dir(&current_dir)
        .status()
        .context("Failed to start cargo build")?;
    if status.success() {
        if let Some(cache) = &artifact_cache {
            if let Err(error) = store_artifacts(cache, &plan).await {
                eprintln!("cargo-bicc: artifact snapshot failed; build succeeded without cache update: {error:#}");
            } else {
                println!("BICC artifact cache: stored build artifacts");
            }
        }
    }
    Ok(status.code().unwrap_or(1))
}

fn cargo_build_args(cargo_args: &[OsString], target_dir: &Path) -> Vec<OsString> {
    let mut args = vec![OsString::from("build")];
    let target_args = [
        OsString::from("--target-dir"),
        target_dir.as_os_str().to_owned(),
    ];
    if let Some(separator) = cargo_args.iter().position(|arg| arg == "--") {
        args.extend_from_slice(&cargo_args[..separator]);
        args.extend(target_args);
        args.extend_from_slice(&cargo_args[separator..]);
    } else {
        args.extend_from_slice(cargo_args);
        args.extend(target_args);
    }
    args
}

fn acquire_build_lock(plan: &CargoBuildPlan) -> Result<File> {
    let lock_path = plan
        .target_dir
        .parent()
        .context("BICC target directory has no namespace parent")?
        .join("cargo-bicc.lock");
    if let Some(parent) = lock_path.parent() {
        fs::create_dir_all(parent).context("Failed to create Cargo build cache namespace")?;
    }
    let lock = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(lock_path)
        .context("Failed to open BICC Cargo build lock")?;
    lock.lock_exclusive()
        .context("Failed to acquire BICC Cargo build lock")?;
    Ok(lock)
}

fn acquire_artifact_store_lock(cache_dir: &Path) -> Result<File> {
    fs::create_dir_all(cache_dir).context("Failed to create BICC cache directory")?;
    let lock = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(cache_dir.join("cargo-bicc-artifact-store.lock"))
        .context("Failed to open BICC artifact-store lock")?;
    lock.lock_exclusive()
        .context("Failed to acquire BICC artifact-store lock")?;
    Ok(lock)
}

fn manifest_cache_key(cache_uri: &str) -> String {
    format!("cargo-artifact-manifest:{cache_uri}")
}

fn file_cache_key(bytes: &[u8]) -> String {
    format!("cargo-artifact-content:{}", blake3::hash(bytes).to_hex())
}

async fn restore_artifacts(cache: &BICC, plan: &CargoBuildPlan) -> Result<bool> {
    if plan.target_dir.exists() && !is_directory_empty(&plan.target_dir)? {
        return Ok(false);
    }
    let manifest_key = manifest_cache_key(&plan.cache_uri);
    let Some(manifest_bytes) = cache.get::<Vec<u8>>(&manifest_key).await? else {
        return Ok(false);
    };
    if manifest_bytes.len() > MAX_ARTIFACT_MANIFEST_BYTES {
        bail!("BICC Cargo artifact manifest exceeds the size limit");
    }
    let manifest: ArtifactManifest =
        serde_json::from_slice(&manifest_bytes).context("Invalid BICC Cargo artifact manifest")?;
    validate_manifest(&manifest)?;

    let target_parent = plan
        .target_dir
        .parent()
        .context("BICC target directory has no parent")?;
    fs::create_dir_all(target_parent).context("Failed to prepare Cargo target parent")?;
    let staging_dir = target_parent.join(format!(".bicc-restore-{}", std::process::id()));
    if staging_dir.exists() {
        fs::remove_dir_all(&staging_dir).context("Failed to clear stale BICC restore staging")?;
    }
    fs::create_dir(&staging_dir).context("Failed to create BICC restore staging directory")?;

    let restored = restore_manifest_files(cache, &manifest, &staging_dir).await;
    if let Err(error) = restored {
        let _ = fs::remove_dir_all(&staging_dir);
        return Err(error);
    }
    if plan.target_dir.exists() {
        fs::remove_dir(&plan.target_dir)
            .context("Failed to replace empty Cargo target directory")?;
    }
    if let Err(error) = fs::rename(&staging_dir, &plan.target_dir) {
        let _ = fs::remove_dir_all(&staging_dir);
        return Err(error).context("Failed to publish restored Cargo target directory");
    }
    Ok(true)
}

async fn restore_manifest_files(
    cache: &BICC,
    manifest: &ArtifactManifest,
    staging_dir: &Path,
) -> Result<()> {
    for entry in &manifest.entries {
        let relative = validate_relative_artifact_path(&entry.path)?;
        let Some(bytes) = cache.get::<Vec<u8>>(&entry.content_key).await? else {
            bail!("BICC artifact content is missing for {}", entry.path);
        };
        if bytes.len() as u64 != entry.size_bytes || file_cache_key(&bytes) != entry.content_key {
            bail!("BICC artifact content validation failed for {}", entry.path);
        }
        let destination = staging_dir.join(relative);
        let parent = destination
            .parent()
            .context("BICC artifact path has no parent directory")?;
        fs::create_dir_all(parent).context("Failed to create restored Cargo artifact directory")?;
        fs::write(&destination, bytes).context("Failed to write restored Cargo artifact")?;
        set_executable(&destination, entry.executable)?;
    }
    Ok(())
}

async fn store_artifacts(cache: &BICC, plan: &CargoBuildPlan) -> Result<()> {
    cache.delete(&manifest_cache_key(&plan.cache_uri)).await?;
    let mut files = Vec::new();
    for entry in WalkDir::new(&plan.target_dir).follow_links(false) {
        let entry = entry.context("Failed to enumerate Cargo target artifacts")?;
        if entry.file_type().is_file() {
            files.push(entry.into_path());
            if files.len() > MAX_ARTIFACT_FILES {
                bail!("Cargo target exceeds the BICC artifact file-count limit");
            }
        } else if !entry.file_type().is_dir() {
            bail!(
                "Unsupported Cargo target entry type at {}",
                entry.path().display()
            );
        }
    }
    files.sort();

    let mut entries = Vec::with_capacity(files.len());
    for path in files {
        let metadata = fs::metadata(&path)
            .with_context(|| format!("Failed to inspect Cargo artifact {}", path.display()))?;
        if metadata.len() > MAX_ARTIFACT_FILE_BYTES {
            bail!(
                "Cargo artifact exceeds the BICC per-file limit: {}",
                path.display()
            );
        }
        let relative = path
            .strip_prefix(&plan.target_dir)
            .context("Cargo artifact escaped its target directory")?;
        let relative = relative
            .components()
            .map(|component| match component {
                Component::Normal(name) => name
                    .to_str()
                    .context("Cargo artifact path is not valid UTF-8")
                    .map(str::to_owned),
                _ => bail!("Cargo artifact path contains an invalid component"),
            })
            .collect::<Result<Vec<_>>>()?
            .join("/");
        let bytes = fs::read(&path)
            .with_context(|| format!("Failed to read Cargo artifact {}", path.display()))?;
        let content_key = file_cache_key(&bytes);
        cache.put(&content_key, &bytes).await?;
        entries.push(ArtifactEntry {
            path: relative,
            content_key,
            size_bytes: bytes.len() as u64,
            executable: is_executable(&metadata),
        });
    }

    let manifest = ArtifactManifest {
        version: ARTIFACT_CACHE_VERSION,
        entries,
    };
    validate_manifest(&manifest)?;
    let manifest_bytes = serde_json::to_vec(&manifest)?;
    if manifest_bytes.len() > MAX_ARTIFACT_MANIFEST_BYTES {
        bail!("BICC Cargo artifact manifest exceeds the size limit");
    }
    cache
        .put(&manifest_cache_key(&plan.cache_uri), &manifest_bytes)
        .await?;
    Ok(())
}

fn validate_manifest(manifest: &ArtifactManifest) -> Result<()> {
    if manifest.version != ARTIFACT_CACHE_VERSION {
        bail!(
            "Unsupported BICC Cargo artifact manifest version {}",
            manifest.version
        );
    }
    if manifest.entries.len() > MAX_ARTIFACT_FILES {
        bail!("BICC Cargo artifact manifest exceeds the file-count limit");
    }
    let mut paths = std::collections::HashSet::with_capacity(manifest.entries.len());
    let mut total_bytes = 0_u64;
    for entry in &manifest.entries {
        validate_relative_artifact_path(&entry.path)?;
        total_bytes = total_bytes
            .checked_add(entry.size_bytes)
            .context("BICC Cargo artifact set size overflowed")?;
        if total_bytes > MAX_ARTIFACT_SET_BYTES {
            bail!("BICC Cargo artifact set exceeds the total size limit");
        }
        if entry.size_bytes > MAX_ARTIFACT_FILE_BYTES
            || entry.content_key != entry.content_key.to_ascii_lowercase()
            || !entry
                .content_key
                .strip_prefix("cargo-artifact-content:")
                .is_some_and(|digest| {
                    digest.len() == 64 && digest.bytes().all(|byte| byte.is_ascii_hexdigit())
                })
        {
            bail!("Invalid BICC Cargo artifact metadata for {}", entry.path);
        }
        if !paths.insert(entry.path.as_str()) {
            bail!(
                "Duplicate path in BICC Cargo artifact manifest: {}",
                entry.path
            );
        }
    }
    Ok(())
}

fn validate_relative_artifact_path(path: &str) -> Result<PathBuf> {
    let relative = Path::new(path);
    if path.is_empty()
        || path.contains('\\')
        || path.contains(':')
        || relative.is_absolute()
        || relative
            .components()
            .any(|component| !matches!(component, Component::Normal(_)))
    {
        bail!("Unsafe relative path in BICC Cargo artifact manifest");
    }
    Ok(relative.to_path_buf())
}

fn is_directory_empty(path: &Path) -> Result<bool> {
    let mut entries = fs::read_dir(path).with_context(|| {
        format!(
            "Failed to inspect Cargo target directory {}",
            path.display()
        )
    })?;
    match entries.next() {
        None => Ok(true),
        Some(Ok(_)) => Ok(false),
        Some(Err(error)) => Err(error.into()),
    }
}

#[cfg(unix)]
fn is_executable(metadata: &fs::Metadata) -> bool {
    use std::os::unix::fs::PermissionsExt;
    metadata.permissions().mode() & 0o111 != 0
}

#[cfg(not(unix))]
fn is_executable(_metadata: &fs::Metadata) -> bool {
    false
}

#[cfg(unix)]
fn set_executable(path: &Path, executable: bool) -> Result<()> {
    use std::os::unix::fs::PermissionsExt;
    let mut permissions = fs::metadata(path)?.permissions();
    let mode = if executable { 0o755 } else { 0o644 };
    permissions.set_mode(mode);
    fs::set_permissions(path, permissions)?;
    Ok(())
}

#[cfg(not(unix))]
fn set_executable(_path: &Path, _executable: bool) -> Result<()> {
    Ok(())
}

fn contains_sensitive_name(name: &str) -> bool {
    let upper = name.to_ascii_uppercase();
    ["KEY", "TOKEN", "SECRET", "PASSWORD", "CREDENTIAL", "AUTH"]
        .iter()
        .any(|part| upper.contains(part))
}

fn hash_path_tree(hash: &mut blake3::Hasher, root: &Path, cache_dir: &Path) -> Result<()> {
    let root = root
        .canonicalize()
        .with_context(|| format!("Failed to resolve Cargo input directory {}", root.display()))?;
    let mut files = WalkDir::new(&root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|entry| {
            !is_ignored(entry.path(), &root) && !entry.path().starts_with(cache_dir)
        })
        .filter_map(|entry| match entry {
            Ok(entry) if entry.file_type().is_file() => Some(Ok(entry.into_path())),
            Ok(_) => None,
            Err(error) => Some(Err(error)),
        })
        .collect::<std::result::Result<Vec<_>, _>>()
        .context("Failed to enumerate Cargo build inputs")?;
    files.sort();

    for path in files {
        let relative = path
            .strip_prefix(&root)
            .context("Cargo input escaped its source directory")?;
        hash.update(b"file\0");
        hash.update(relative.to_string_lossy().replace('\\', "/").as_bytes());
        hash.update(b"\0");
        let bytes = fs::read(&path)
            .with_context(|| format!("Failed to read Cargo build input {}", path.display()))?;
        hash.update(&(bytes.len() as u64).to_le_bytes());
        hash.update(&bytes);
    }
    Ok(())
}

fn resolve_path(path: &Path) -> Result<PathBuf> {
    let current_dir = std::env::current_dir().context("Failed to read current directory")?;
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        current_dir.join(path)
    };
    let mut normalized = PathBuf::new();
    for component in absolute.components() {
        match component {
            Component::Prefix(_) | Component::RootDir | Component::Normal(_) => {
                normalized.push(component.as_os_str())
            }
            Component::CurDir => {}
            Component::ParentDir => {
                normalized.pop();
            }
        }
    }
    if normalized.exists() {
        normalized
            .canonicalize()
            .context("Failed to resolve BICC cache directory")
    } else {
        Ok(normalized)
    }
}

fn is_ignored(path: &Path, root: &Path) -> bool {
    path.strip_prefix(root)
        .unwrap_or(path)
        .components()
        .filter_map(|component| match component {
            Component::Normal(name) => name.to_str(),
            _ => None,
        })
        .any(|name| {
            matches!(
                name,
                ".git"
                    | ".bicc-cache"
                    | ".bicc_cache"
                    | ".bicc_http_cache"
                    | ".local-runtime"
                    | "logs"
                    | "target"
                    | "node_modules"
                    | "dist"
                    | "build"
                    | ".turbo"
                    | ".next"
            ) || name.starts_with(".next-local-")
        })
}

fn is_within(path: &Path, root: &Path) -> bool {
    path.canonicalize()
        .ok()
        .zip(root.canonicalize().ok())
        .is_some_and(|(path, root)| path.starts_with(root))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bicc::BICC;
    use std::fs;
    use tempfile::tempdir;

    fn workspace() -> tempfile::TempDir {
        let dir = tempdir().expect("Failed to create temporary directory for test workspace");
        fs::create_dir_all(dir.path().join("src")).expect("Failed to create test src directory");
        fs::write(
            dir.path().join("Cargo.toml"),
            "[package]\nname='cache-key-fixture'\nversion='0.1.0'\nedition='2021'\n",
        )
        .expect("Failed to write fixture Cargo.toml");
        fs::write(dir.path().join("src/main.rs"), "fn main() {}\n")
            .expect("Failed to write fixture main.rs");
        dir
    }

    #[test]
    fn generates_stable_build_uris_and_target_paths() {
        let workspace = workspace();
        let args = vec![OsString::from("--release")];
        let first = build_plan(workspace.path(), &args, None)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let second = build_plan(workspace.path(), &args, None)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_eq!(first.cache_uri, second.cache_uri);
        assert!(first.cache_uri.starts_with("bicc://"));
        assert_eq!(first.target_dir, second.target_dir);
    }

    #[test]
    fn source_changes_invalidate_the_build_key() {
        let workspace = workspace();
        let args = vec![OsString::from("--release")];
        let before = build_plan(workspace.path(), &args, None)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(
            workspace.path().join("src/main.rs"),
            "fn main() { println!(\"changed\"); }\n",
        )
        .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let after = build_plan(workspace.path(), &args, None)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_ne!(before.cache_uri, after.cache_uri);
        assert_eq!(before.target_dir, after.target_dir);
    }

    #[test]
    fn build_arguments_invalidate_the_build_key() {
        let workspace = workspace();
        let debug = build_plan(workspace.path(), &[], None)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let release = build_plan(workspace.path(), &[OsString::from("--release")], None)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert_ne!(debug.cache_uri, release.cache_uri);
    }

    #[test]
    fn excludes_the_configured_cache_directory_from_build_inputs() {
        let workspace = workspace();
        let cache_dir = workspace.path().join("build-cache");
        let before = build_plan(workspace.path(), &[], Some(&cache_dir))
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::create_dir_all(&cache_dir)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(cache_dir.join("generated-state"), "not a build input")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let after = build_plan(workspace.path(), &[], Some(&cache_dir))
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert_eq!(before.cache_uri, after.cache_uri);
        assert!(build_plan(workspace.path(), &[], Some(workspace.path())).is_err());
    }

    #[test]
    fn round_trips_bicc_cache_uris() {
        let key = [0xabu8; 32];
        let uri = format!("bicc://{}", blake3::Hash::from_bytes(key).to_hex());
        assert_eq!(
            parse_cache_uri(&uri).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            ),
            key
        );
        assert!(parse_cache_uri("https://example.com").is_err());
        assert!(parse_cache_uri("bicc://../outside").is_err());
    }

    #[tokio::test]
    async fn restores_verified_artifacts_from_the_bicc_store() {
        let workspace = workspace();
        let cache_dir = workspace.path().join("cache");
        let plan = build_plan(workspace.path(), &[], Some(&cache_dir))
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::create_dir_all(plan.target_dir.join("debug"))
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::write(plan.target_dir.join("debug/app"), b"compiled artifact")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let cache = BICC::new(cache_dir.join("artifact-store"))
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        store_artifacts(&cache, &plan)
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        fs::remove_dir_all(&plan.target_dir)
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");

        assert!(restore_artifacts(&cache, &plan)
            .await
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production"));
        assert_eq!(
            fs::read(plan.target_dir.join("debug/app")).expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            ),
            b"compiled artifact"
        );
    }

    #[test]
    fn rejects_unsafe_or_duplicate_artifact_manifest_paths() {
        let manifest = ArtifactManifest {
            version: ARTIFACT_CACHE_VERSION,
            entries: vec![ArtifactEntry {
                path: "../outside".to_owned(),
                content_key: format!("cargo-artifact-content:{}", "a".repeat(64)),
                size_bytes: 1,
                executable: false,
            }],
        };
        assert!(validate_manifest(&manifest).is_err());

        let duplicate = ArtifactManifest {
            version: ARTIFACT_CACHE_VERSION,
            entries: vec![
                ArtifactEntry {
                    path: "debug/app".to_owned(),
                    content_key: format!("cargo-artifact-content:{}", "a".repeat(64)),
                    size_bytes: 1,
                    executable: false,
                },
                ArtifactEntry {
                    path: "debug/app".to_owned(),
                    content_key: format!("cargo-artifact-content:{}", "b".repeat(64)),
                    size_bytes: 1,
                    executable: false,
                },
            ],
        };
        assert!(validate_manifest(&duplicate).is_err());
        assert!(validate_relative_artifact_path(r"debug\..\outside").is_err());
        assert!(validate_relative_artifact_path("debug/drive:C").is_err());
    }

    #[test]
    fn keeps_target_directory_argument_before_rustc_arguments() {
        let args = vec![
            OsString::from("--release"),
            OsString::from("--"),
            OsString::from("--cfg"),
            OsString::from("feature=\"fixture\""),
        ];
        let result = cargo_build_args(&args, Path::new("target-cache"));
        let separator = result
            .iter()
            .position(|arg| arg == "--")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        let target_dir = result
            .iter()
            .position(|arg| arg == "--target-dir")
            .expect("Inherent invariant: Direct unwrap() can trigger runtime panic in production");
        assert!(target_dir < separator);
        assert_eq!(
            result.last().expect(
                "Inherent invariant: Direct unwrap() can trigger runtime panic in production"
            ),
            "feature=\"fixture\""
        );
    }
}
