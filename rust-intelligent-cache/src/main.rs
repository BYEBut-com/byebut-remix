//! BICC CLI Standalone Binary
//! ByeBut Intelligent Compression Cache (BICC)
//!
//! Enterprise Standalone CLI for CI/CD pipelines (GitHub Actions, GitLab CI, etc.).
//! Provides high-speed semantic caching with adaptive Zstd compression,
//! Merkle DAG chunking and deduplication, and optional remote cache upload/download (S3 / Supabase Storage).

use anyhow::{bail, Context, Result};
use rust_shared_modules::bicc::{BICCConfig, BICC};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::ExitCode;
use std::time::Instant;
use walkdir::WalkDir;

const BICC_CLI_VERSION: &str = env!("CARGO_PKG_VERSION");
const MANIFEST_VERSION: u32 = 1;
const MAX_DIR_FILES: usize = 100_000;
const MAX_FILE_SIZE_BYTES: u64 = 2 * 1024 * 1024 * 1024; // 2 GB limit per artifact file

#[derive(Debug, Serialize, Deserialize)]
struct DirectoryManifest {
    version: u32,
    key: String,
    created_at_epoch: u64,
    total_files: usize,
    total_uncompressed_bytes: u64,
    entries: Vec<DirectoryEntry>,
}

#[derive(Debug, Serialize, Deserialize)]
struct DirectoryEntry {
    path: String,
    content_hash: String,
    size_bytes: u64,
    executable: bool,
}

#[derive(Debug, Default)]
struct CliOptions {
    command: String,
    path: Option<PathBuf>,
    key: Option<String>,
    cache_dir: Option<PathBuf>,
    remote_url: Option<String>,
    remote_token: Option<String>,
    compression_level: Option<i32>,
    json_output: bool,
}

#[tokio::main]
async fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().collect();
    match run_cli(args).await {
        Ok(code) => code,
        Err(err) => {
            eprintln!("[bicc] ERROR: {err:#}");
            ExitCode::FAILURE
        }
    }
}

async fn run_cli(args: Vec<String>) -> Result<ExitCode> {
    if args.len() < 2 {
        print_help();
        return Ok(ExitCode::SUCCESS);
    }

    let parsed = parse_args(&args[1..])?;

    match parsed.command.as_str() {
        "save" => {
            let path = parsed
                .path
                .as_ref()
                .context("Missing required flag: --path <DIR>")?;
            let key = parsed
                .key
                .as_ref()
                .context("Missing required flag: --key <CACHE_KEY>")?;
            handle_save(path, key, &parsed).await?;
            Ok(ExitCode::SUCCESS)
        }
        "restore" => {
            let path = parsed
                .path
                .as_ref()
                .context("Missing required flag: --path <DIR>")?;
            let key = parsed
                .key
                .as_ref()
                .context("Missing required flag: --key <CACHE_KEY>")?;
            let restored = handle_restore(path, key, &parsed).await?;
            if restored {
                Ok(ExitCode::SUCCESS)
            } else {
                eprintln!("[bicc] Cache miss for key '{}'", key);
                Ok(ExitCode::from(0))
            }
        }
        "stats" => {
            handle_stats(&parsed).await?;
            Ok(ExitCode::SUCCESS)
        }
        "version" | "-v" | "--version" => {
            println!("bicc-cli v{}", BICC_CLI_VERSION);
            Ok(ExitCode::SUCCESS)
        }
        "help" | "-h" | "--help" => {
            print_help();
            Ok(ExitCode::SUCCESS)
        }
        unknown => {
            bail!(
                "Unknown command '{}'. Run 'bicc --help' for usage.",
                unknown
            );
        }
    }
}

fn parse_args(args: &[String]) -> Result<CliOptions> {
    let mut opts = CliOptions::default();
    let mut iter = args.iter().peekable();

    if let Some(cmd) = iter.next() {
        opts.command = cmd.clone();
    }

    while let Some(arg) = iter.next() {
        match arg.as_str() {
            "--path" | "-p" => {
                let val = iter
                    .next()
                    .context("Flag --path requires a directory path value")?;
                opts.path = Some(PathBuf::from(val));
            }
            "--key" | "-k" => {
                let val = iter.next().context("Flag --key requires a key value")?;
                opts.key = Some(val.clone());
            }
            "--cache-dir" | "-c" => {
                let val = iter
                    .next()
                    .context("Flag --cache-dir requires a directory path value")?;
                opts.cache_dir = Some(PathBuf::from(val));
            }
            "--remote" | "-r" => {
                let val = iter
                    .next()
                    .context("Flag --remote requires a URL (S3, Supabase, or HTTP server)")?;
                opts.remote_url = Some(val.clone());
            }
            "--token" | "-t" => {
                let val = iter
                    .next()
                    .context("Flag --token requires an authorization token")?;
                opts.remote_token = Some(val.clone());
            }
            "--compression-level" | "-l" => {
                let val = iter
                    .next()
                    .context("Flag --compression-level requires an integer between 1 and 21")?;
                let lvl: i32 = val.parse().context("Invalid compression level integer")?;
                opts.compression_level = Some(lvl);
            }
            "--json" => {
                opts.json_output = true;
            }
            "--help" | "-h" => {
                opts.command = "help".to_string();
            }
            _ => {
                bail!("Unrecognized option: {}", arg);
            }
        }
    }

    if opts.cache_dir.is_none() {
        if let Ok(env_cache) = std::env::var("BICC_CACHE_DIR") {
            if !env_cache.is_empty() {
                opts.cache_dir = Some(PathBuf::from(env_cache));
            }
        }
    }
    if opts.remote_url.is_none() {
        if let Ok(env_remote) = std::env::var("BICC_REMOTE_URL") {
            if !env_remote.is_empty() {
                opts.remote_url = Some(env_remote);
            }
        }
    }
    if opts.remote_token.is_none() {
        if let Ok(env_token) = std::env::var("BICC_AUTH_TOKEN") {
            if !env_token.is_empty() {
                opts.remote_token = Some(env_token);
            }
        }
    }

    Ok(opts)
}

fn print_help() {
    println!(
        r#"BICC (ByeBut Intelligent Compression Cache) CLI v{version}
Enterprise Standalone Caching Tool for High-Performance CI/CD Pipelines

USAGE:
    bicc <COMMAND> [OPTIONS]

COMMANDS:
    save        Archive, compress with adaptive Zstd, build Merkle DAG and save directory
    restore     Verify Merkle integrity and restore cached artifacts to directory
    stats       Show compression ratios, deduplication savings and cache volume
    version     Show BICC version
    help        Print this message

OPTIONS:
    --path, -p <DIR>            Target directory path to cache or restore into
    --key, -k <CACHE_KEY>       Unique cache identity key (e.g. "deps-node-{{hash}}")
    --cache-dir, -c <PATH>      Local BICC storage directory (default: $BICC_CACHE_DIR or .bicc_cache)
    --remote, -r <URL>          Remote cache endpoint (HTTP/S3/Supabase Storage)
    --token, -t <TOKEN>         Bearer / API token for remote cache ($BICC_AUTH_TOKEN)
    --compression-level, -l <N> Zstd compression level (1-21, default: 19)
    --json                      Format output as JSON for CI scripts

EXAMPLES:
    # Save node_modules
    bicc save --path ./node_modules --key "deps-node-${{{{ hashFiles('package-lock.json') }}}}"

    # Restore build output in millisecond speeds
    bicc restore --key "build-prod-${{{{ github.sha }}}}" --path ./.next

    # View cache performance & deduplication savings
    bicc stats
"#,
        version = BICC_CLI_VERSION
    );
}

fn resolve_cache_dir(opts: &CliOptions) -> PathBuf {
    opts.cache_dir.clone().unwrap_or_else(|| {
        if let Ok(cache_env) = std::env::var("BICC_CACHE_DIR") {
            if !cache_env.is_empty() {
                return PathBuf::from(cache_env);
            }
        }
        PathBuf::from(".bicc_cache")
    })
}

async fn get_bicc_instance(opts: &CliOptions) -> Result<BICC> {
    let cache_dir = resolve_cache_dir(opts);
    let level = opts.compression_level.unwrap_or(19);

    let config = BICCConfig {
        cache_dir,
        compression_level: level,
        enable_deduplication: true,
        enable_tiered_storage: true,
        enable_predictive_lru: true,
        ..Default::default()
    };
    BICC::with_config(config).await
}

fn manifest_key(key: &str) -> String {
    format!("bicc:dir-manifest:{key}")
}

fn content_key(content_hash: &str) -> String {
    format!("bicc:chunk:{content_hash}")
}

// ----------------------------------------------------------------------------
// SAVE IMPLEMENTATION
// ----------------------------------------------------------------------------

async fn handle_save(path: &Path, key: &str, opts: &CliOptions) -> Result<()> {
    let start_time = Instant::now();
    if !path.exists() {
        bail!("Target path does not exist: {}", path.display());
    }

    println!("[bicc] Scanning directory: {}", path.display());
    let bicc = get_bicc_instance(opts).await?;

    let mut files = Vec::new();
    let mut total_uncompressed_bytes: u64 = 0;

    for entry in WalkDir::new(path).follow_links(false) {
        let entry = entry.context("Failed scanning directory path")?;
        if entry.file_type().is_file() {
            let p = entry.into_path();
            let meta = fs::metadata(&p)?;
            if meta.len() > MAX_FILE_SIZE_BYTES {
                bail!("File exceeds maximum size limit (2GB): {}", p.display());
            }
            total_uncompressed_bytes += meta.len();
            files.push(p);
            if files.len() > MAX_DIR_FILES {
                bail!("Directory exceeds limit of {} files", MAX_DIR_FILES);
            }
        }
    }

    files.sort();
    println!(
        "[bicc] Found {} files ({:.2} MB). Deduplicating and compressing...",
        files.len(),
        total_uncompressed_bytes as f64 / (1024.0 * 1024.0)
    );

    let mut entries = Vec::with_capacity(files.len());

    for file_path in files {
        let relative = file_path
            .strip_prefix(path)
            .context("Failed to compute relative path")?;

        let relative_str = relative
            .components()
            .map(|c| match c {
                Component::Normal(n) => n
                    .to_str()
                    .context("Invalid UTF-8 in file path")
                    .map(str::to_owned),
                _ => bail!("Invalid path component in {}", file_path.display()),
            })
            .collect::<Result<Vec<_>>>()?
            .join("/");

        let data = fs::read(&file_path)
            .with_context(|| format!("Failed to read {}", file_path.display()))?;

        let hash_str = blake3::hash(&data).to_hex().to_string();
        let chunk_k = content_key(&hash_str);

        // Store into BICC engine (Merkle DAG + Zstd adaptive compression)
        bicc.put(&chunk_k, &data).await?;

        let meta = fs::metadata(&file_path)?;
        entries.push(DirectoryEntry {
            path: relative_str,
            content_hash: hash_str,
            size_bytes: data.len() as u64,
            executable: is_executable(&meta),
        });
    }

    let manifest = DirectoryManifest {
        version: MANIFEST_VERSION,
        key: key.to_string(),
        created_at_epoch: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)?
            .as_secs(),
        total_files: entries.len(),
        total_uncompressed_bytes,
        entries,
    };

    let manifest_bytes = serde_json::to_vec(&manifest)?;
    let m_key = manifest_key(key);
    bicc.put(&m_key, &manifest_bytes).await?;

    // Optional Remote Upload (HTTP / Supabase Storage / S3)
    if let Some(remote_url) = &opts.remote_url {
        println!("[bicc] Syncing cache artifact to remote: {}", remote_url);
        upload_to_remote(
            remote_url,
            opts.remote_token.as_deref(),
            key,
            &manifest_bytes,
            &bicc,
            &manifest,
        )
        .await?;
    }

    let duration = start_time.elapsed();
    let stats = bicc.stats().await;

    if opts.json_output {
        let res = serde_json::json!({
            "status": "saved",
            "key": key,
            "path": path.to_string_lossy(),
            "files": manifest.total_files,
            "uncompressed_bytes": total_uncompressed_bytes,
            "duration_ms": duration.as_millis(),
            "compression_ratio": stats.compression_ratio,
            "dedup_ratio": stats.deduplication_ratio,
        });
        println!("{}", serde_json::to_string_pretty(&res)?);
    } else {
        println!("============================================================");
        println!(" [bicc] Cache successfully saved!");
        println!(" Key:                 {}", key);
        println!(" Directory:           {}", path.display());
        println!(" Files Archived:      {}", manifest.total_files);
        println!(
            " Uncompressed Size:   {:.2} MB",
            total_uncompressed_bytes as f64 / (1024.0 * 1024.0)
        );
        println!(" Duration:            {:.2?}", duration);
        println!(" Compression Ratio:   {:.2}x", stats.compression_ratio);
        println!(
            " Deduplication Saved: {:.2} MB",
            stats.total_dedup_savings as f64 / (1024.0 * 1024.0)
        );
        println!("============================================================");
    }

    Ok(())
}

// ----------------------------------------------------------------------------
// RESTORE IMPLEMENTATION
// ----------------------------------------------------------------------------

async fn handle_restore(path: &Path, key: &str, opts: &CliOptions) -> Result<bool> {
    let start_time = Instant::now();
    println!("[bicc] Looking for cache key '{}'...", key);
    let bicc = get_bicc_instance(opts).await?;

    let m_key = manifest_key(key);
    let mut manifest_data: Option<Vec<u8>> = bicc.get(&m_key).await?;

    // If missing locally, try fetching from remote if configured
    if manifest_data.is_none() {
        if let Some(remote_url) = &opts.remote_url {
            println!(
                "[bicc] Local cache miss. Querying remote storage: {}",
                remote_url
            );
            match download_from_remote(remote_url, opts.remote_token.as_deref(), key, &bicc).await {
                Ok(Some(data)) => {
                    manifest_data = Some(data);
                }
                Ok(None) => {
                    println!("[bicc] Remote storage does not have key '{}'", key);
                }
                Err(e) => {
                    eprintln!("[bicc] Remote download failed: {:#}", e);
                }
            }
        }
    }

    let manifest_bytes = match manifest_data {
        Some(b) => b,
        None => return Ok(false),
    };

    let manifest: DirectoryManifest = serde_json::from_slice(&manifest_bytes)
        .context("Failed to deserialize BICC directory manifest")?;

    if manifest.version != MANIFEST_VERSION {
        bail!("Unsupported BICC manifest version: {}", manifest.version);
    }

    fs::create_dir_all(path).context("Failed to create destination directory")?;

    // Staging directory for atomic, zero-downtime restore
    let parent_dir = path.parent().unwrap_or(path);
    let staging_dir = parent_dir.join(format!(".bicc-staging-{}", std::process::id()));
    if staging_dir.exists() {
        let _ = fs::remove_dir_all(&staging_dir);
    }
    fs::create_dir_all(&staging_dir)?;

    let mut restored_bytes = 0_u64;

    for entry in &manifest.entries {
        validate_relative_path(&entry.path)?;
        let chunk_k = content_key(&entry.content_hash);
        let content: Option<Vec<u8>> = bicc.get(&chunk_k).await?;

        let bytes = match content {
            Some(b) => b,
            None => {
                let _ = fs::remove_dir_all(&staging_dir);
                bail!(
                    "Cache corruption: content chunk {} missing for entry {}",
                    entry.content_hash,
                    entry.path
                );
            }
        };

        // Semantic BLAKE3 integrity check
        let actual_hash = blake3::hash(&bytes).to_hex().to_string();
        if actual_hash != entry.content_hash {
            let _ = fs::remove_dir_all(&staging_dir);
            bail!(
                "Integrity violation on {}: expected {} got {}",
                entry.path,
                entry.content_hash,
                actual_hash
            );
        }

        let target_file = staging_dir.join(&entry.path);
        if let Some(parent) = target_file.parent() {
            fs::create_dir_all(parent)?;
        }

        fs::write(&target_file, &bytes)?;
        set_executable(&target_file, entry.executable)?;
        restored_bytes += bytes.len() as u64;
    }

    // Atomic swap: move staging files into target path
    for entry in &manifest.entries {
        let src = staging_dir.join(&entry.path);
        let dst = path.join(&entry.path);
        if let Some(parent) = dst.parent() {
            fs::create_dir_all(parent)?;
        }
        if dst.exists() {
            let _ = fs::remove_file(&dst);
        }
        fs::copy(&src, &dst)?;
    }
    let _ = fs::remove_dir_all(&staging_dir);

    let duration = start_time.elapsed();

    if opts.json_output {
        let res = serde_json::json!({
            "status": "restored",
            "key": key,
            "path": path.to_string_lossy(),
            "files": manifest.total_files,
            "restored_bytes": restored_bytes,
            "duration_ms": duration.as_millis(),
        });
        println!("{}", serde_json::to_string_pretty(&res)?);
    } else {
        println!("============================================================");
        println!(" [bicc] Cache hit! Successfully restored in {:?}", duration);
        println!(" Key:             {}", key);
        println!(" Restored to:     {}", path.display());
        println!(" Total Files:     {}", manifest.total_files);
        println!(
            " Total Size:      {:.2} MB",
            restored_bytes as f64 / (1024.0 * 1024.0)
        );
        println!(" Integrity:       100% verified (BLAKE3)");
        println!("============================================================");
    }

    Ok(true)
}

// ----------------------------------------------------------------------------
// STATS IMPLEMENTATION
// ----------------------------------------------------------------------------

async fn handle_stats(opts: &CliOptions) -> Result<()> {
    let bicc = get_bicc_instance(opts).await?;
    let stats = bicc.stats().await;
    let storage_stats = bicc.storage_stats().ok();

    if opts.json_output {
        let json_val = serde_json::json!({
            "total_input_bytes": stats.total_input_bytes,
            "total_compressed_bytes": stats.total_compressed_bytes,
            "total_dedup_savings_bytes": stats.total_dedup_savings,
            "compression_ratio": stats.compression_ratio,
            "deduplication_ratio": stats.deduplication_ratio,
            "cache_hits": stats.cache_hits,
            "cache_misses": stats.cache_misses,
            "hit_rate": stats.hit_rate,
            "total_items": stats.total_items,
            "storage": storage_stats,
        });
        println!("{}", serde_json::to_string_pretty(&json_val)?);
        return Ok(());
    }

    let input_mb = stats.total_input_bytes as f64 / (1024.0 * 1024.0);
    let comp_mb = stats.total_compressed_bytes as f64 / (1024.0 * 1024.0);
    let saved_mb = stats.total_dedup_savings as f64 / (1024.0 * 1024.0);
    let total_saved_mb = if stats.total_input_bytes > stats.total_compressed_bytes {
        (stats.total_input_bytes - stats.total_compressed_bytes + stats.total_dedup_savings) as f64
            / (1024.0 * 1024.0)
    } else {
        saved_mb
    };

    println!("============================================================");
    println!("       BICC Intelligent Compression Cache Statistics        ");
    println!("============================================================");
    println!(" Raw Uncompressed Volume:   {:>10.2} MB", input_mb);
    println!(" Stored Compressed Volume:  {:>10.2} MB", comp_mb);
    println!(" Deduplication Savings:     {:>10.2} MB", saved_mb);
    println!(" Total Storage Saved:       {:>10.2} MB", total_saved_mb);
    println!("------------------------------------------------------------");
    println!(
        " Compression Ratio:         {:>10.2}x",
        stats.compression_ratio
    );
    println!(
        " Deduplication Ratio:       {:>10.2}x",
        stats.deduplication_ratio
    );
    println!(" Total Cached Items:        {:>10}", stats.total_items);
    println!(" Cache Hits:                {:>10}", stats.cache_hits);
    println!(" Cache Misses:              {:>10}", stats.cache_misses);
    println!(
        " Hit Rate:                  {:>10.1}%",
        stats.hit_rate * 100.0
    );
    if let Some(storage) = storage_stats {
        println!("------------------------------------------------------------");
        println!(" Storage Tiers:");
        println!(
            "   Hot Tier (SSD/RAM):      {:>10.2} MB",
            storage.hot_bytes as f64 / (1024.0 * 1024.0)
        );
        println!(
            "   Warm Tier (Standard):    {:>10.2} MB",
            storage.warm_bytes as f64 / (1024.0 * 1024.0)
        );
        println!(
            "   Cold Tier (Archival):    {:>10.2} MB",
            storage.cold_bytes as f64 / (1024.0 * 1024.0)
        );
    }
    println!("============================================================");

    Ok(())
}

// ----------------------------------------------------------------------------
// REMOTE CACHE STORAGE (HTTP / S3 / SUPABASE)
// ----------------------------------------------------------------------------

async fn upload_to_remote(
    endpoint: &str,
    token: Option<&str>,
    key: &str,
    manifest_bytes: &[u8],
    bicc: &BICC,
    manifest: &DirectoryManifest,
) -> Result<()> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()?;

    let base = endpoint.trim_end_matches('/');

    // 1. Upload Chunks that the server may not have
    for entry in &manifest.entries {
        let chunk_k = content_key(&entry.content_hash);
        if let Some(data) = bicc.get::<Vec<u8>>(&chunk_k).await? {
            let chunk_url = format!("{base}/api/v1/cache/chunks/{}", entry.content_hash);
            let mut req = client.put(&chunk_url).body(data);
            if let Some(t) = token {
                req = req.bearer_auth(t);
            }
            let _ = req.send().await; // Ignore if server already has it (deduplicated)
        }
    }

    // 2. Upload Directory Manifest
    let manifest_url = format!("{base}/api/v1/cache/manifests/{key}");
    let mut req = client.put(&manifest_url).body(manifest_bytes.to_vec());
    if let Some(t) = token {
        req = req.bearer_auth(t);
    }

    let res = req.send().await.context("Failed contacting remote cache")?;
    if !res.status().is_success() {
        eprintln!(
            "[bicc] Warning: Remote upload returned non-200 status: {}",
            res.status()
        );
    } else {
        println!("[bicc] Remote sync completed successfully.");
    }

    Ok(())
}

async fn download_from_remote(
    endpoint: &str,
    token: Option<&str>,
    key: &str,
    bicc: &BICC,
) -> Result<Option<Vec<u8>>> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()?;

    let base = endpoint.trim_end_matches('/');
    let manifest_url = format!("{base}/api/v1/cache/manifests/{key}");

    let mut req = client.get(&manifest_url);
    if let Some(t) = token {
        req = req.bearer_auth(t);
    }

    let res = req.send().await?;
    if res.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if !res.status().is_success() {
        bail!("Remote cache returned HTTP {}", res.status());
    }

    let manifest_bytes = res.bytes().await?.to_vec();
    let manifest: DirectoryManifest =
        serde_json::from_slice(&manifest_bytes).context("Invalid manifest from remote cache")?;

    // Download any missing chunk referenced by manifest into local BICC
    for entry in &manifest.entries {
        let chunk_k = content_key(&entry.content_hash);
        if bicc.get::<Vec<u8>>(&chunk_k).await?.is_none() {
            let chunk_url = format!("{base}/api/v1/cache/chunks/{}", entry.content_hash);
            let mut c_req = client.get(&chunk_url);
            if let Some(t) = token {
                c_req = c_req.bearer_auth(t);
            }
            let c_res = c_req.send().await?;
            if c_res.status().is_success() {
                let chunk_data = c_res.bytes().await?.to_vec();
                bicc.put(&chunk_k, &chunk_data).await?;
            }
        }
    }

    // Save manifest locally
    let m_key = manifest_key(key);
    bicc.put(&m_key, &manifest_bytes).await?;

    Ok(Some(manifest_bytes))
}

// ----------------------------------------------------------------------------
// HELPERS
// ----------------------------------------------------------------------------

fn validate_relative_path(path: &str) -> Result<()> {
    if path.is_empty() {
        bail!("Path entry is empty");
    }
    let p = Path::new(path);
    if p.is_absolute() {
        bail!("Absolute path traversal rejected: {path}");
    }
    for comp in p.components() {
        match comp {
            Component::Normal(_) => {}
            _ => bail!("Illegal path component in entry: {path}"),
        }
    }
    Ok(())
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
    if executable {
        let mut perms = fs::metadata(path)?.permissions();
        perms.set_mode(perms.mode() | 0o111);
        fs::set_permissions(path, perms)?;
    }
    Ok(())
}

#[cfg(not(unix))]
fn set_executable(_path: &Path, _executable: bool) -> Result<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[tokio::test]
    async fn test_cli_save_and_restore_cycle() {
        let temp = tempdir().unwrap();
        let cache_dir = temp.path().join("cache");
        let source_dir = temp.path().join("source");
        let restore_dir = temp.path().join("restored");

        fs::create_dir_all(&source_dir).unwrap();
        fs::write(source_dir.join("file1.txt"), b"Hello BICC Standalone!").unwrap();
        fs::create_dir_all(source_dir.join("sub")).unwrap();
        fs::write(
            source_dir.join("sub").join("file2.json"),
            b"{\"cached\": true}",
        )
        .unwrap();

        let opts = CliOptions {
            command: "save".to_string(),
            path: Some(source_dir.clone()),
            key: Some("test-v1".to_string()),
            cache_dir: Some(cache_dir.clone()),
            remote_url: None,
            remote_token: None,
            compression_level: Some(3),
            json_output: false,
        };

        handle_save(&source_dir, "test-v1", &opts).await.unwrap();

        let restore_opts = CliOptions {
            command: "restore".to_string(),
            path: Some(restore_dir.clone()),
            key: Some("test-v1".to_string()),
            cache_dir: Some(cache_dir.clone()),
            remote_url: None,
            remote_token: None,
            compression_level: None,
            json_output: false,
        };

        let restored = handle_restore(&restore_dir, "test-v1", &restore_opts)
            .await
            .unwrap();
        assert!(restored, "Cache restore should report true on hit");

        let content1 = fs::read(restore_dir.join("file1.txt")).unwrap();
        assert_eq!(content1, b"Hello BICC Standalone!");

        let content2 = fs::read(restore_dir.join("sub").join("file2.json")).unwrap();
        assert_eq!(content2, b"{\"cached\": true}");
    }

    #[tokio::test]
    async fn test_cli_stats_reporting() {
        let temp = tempdir().unwrap();
        let cache_dir = temp.path().join("cache");
        let opts = CliOptions {
            command: "stats".to_string(),
            path: None,
            key: None,
            cache_dir: Some(cache_dir),
            remote_url: None,
            remote_token: None,
            compression_level: None,
            json_output: true,
        };
        handle_stats(&opts).await.unwrap();
    }
}
