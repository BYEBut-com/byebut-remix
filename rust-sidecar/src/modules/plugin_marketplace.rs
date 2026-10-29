//! Local, inert catalog for source packages.
//!
//! Packages are stored as text files under the user's `ByeBut/plugins/staging`
//! data directory. This module deliberately does not download, load, compile,
//! or execute package contents.

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::error::Error;
use std::fmt;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

pub const MAX_PACKAGE_BYTES: usize = 2 * 1024 * 1024;
pub const MAX_FILE_BYTES: usize = 512 * 1024;
pub const MAX_FILES: usize = 50;

const CATALOG_FILENAME: &str = "catalog.sqlite";
const STAGING_DIRNAME: &str = "staging";
const STAGED_STATUS: &str = "staged_not_executable";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct InstallLocalRequest {
    pub manifest: PluginManifest,
    pub files: std::collections::BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CatalogEntry {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub status: String,
    pub executable: bool,
    pub checksum_sha256: String,
    pub installed_at: String,
}

#[derive(Debug)]
pub enum PluginMarketplaceError {
    InvalidPackage(String),
    DuplicateId,
    Io(String),
    Database(String),
    Serialization(String),
    Clock,
}

impl PluginMarketplaceError {
    pub fn is_invalid_package(&self) -> bool {
        matches!(self, Self::InvalidPackage(_))
    }

    pub fn is_duplicate_id(&self) -> bool {
        matches!(self, Self::DuplicateId)
    }
}

impl fmt::Display for PluginMarketplaceError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidPackage(reason) => write!(formatter, "invalid package: {reason}"),
            Self::DuplicateId => formatter.write_str("package id already exists"),
            Self::Io(reason) => write!(formatter, "plugin storage I/O failed: {reason}"),
            Self::Database(reason) => write!(formatter, "plugin catalog database failed: {reason}"),
            Self::Serialization(reason) => {
                write!(formatter, "plugin package serialization failed: {reason}")
            }
            Self::Clock => formatter.write_str("system clock is before the Unix epoch"),
        }
    }
}

impl Error for PluginMarketplaceError {}

#[derive(Debug, Clone)]
pub struct PluginMarketplace {
    staging_root: PathBuf,
    database_path: PathBuf,
}

#[derive(Serialize)]
struct PackageBundle<'a> {
    manifest: &'a PluginManifest,
    files: &'a std::collections::BTreeMap<String, String>,
}

impl PluginMarketplace {
    /// Initializes the platform's per-user `ByeBut/plugins` data directory.
    ///
    /// Call during application startup and propagate failures; storage is never
    /// silently substituted with an in-memory catalog.
    pub fn initialize_sidecar_default() -> Result<Self, PluginMarketplaceError> {
        let root = user_plugins_directory()?;
        Self::initialize_at(root)
    }

    /// Initializes a local catalog at `root`. Useful for isolated deployments
    /// and integration tests.
    pub fn initialize_at(root: impl AsRef<Path>) -> Result<Self, PluginMarketplaceError> {
        fs::create_dir_all(root.as_ref())
            .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
        let root = fs::canonicalize(root.as_ref())
            .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;

        let staging_root = root.join(STAGING_DIRNAME);
        ensure_directory_without_symlink(&staging_root)?;
        let staging_root = fs::canonicalize(&staging_root)
            .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
        if !staging_root.starts_with(&root) {
            return Err(PluginMarketplaceError::InvalidPackage(
                "staging directory escapes the configured storage root".to_owned(),
            ));
        }

        let database_path = root.join(CATALOG_FILENAME);
        reject_symlink_if_present(&database_path)?;
        let store = Self {
            staging_root,
            database_path,
        };
        store.initialize_schema()?;
        Ok(store)
    }

    pub fn list_catalog(&self) -> Result<Vec<CatalogEntry>, PluginMarketplaceError> {
        let connection = self.open_database()?;
        let mut statement = connection
            .prepare(
                "SELECT id, name, version, description, status, executable,
                        checksum_sha256, installed_at
                 FROM plugin_catalog
                 ORDER BY installed_at DESC, id ASC",
            )
            .map_err(database_error)?;
        let rows = statement
            .query_map([], |row| {
                Ok(CatalogEntry {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    version: row.get(2)?,
                    description: row.get(3)?,
                    status: row.get(4)?,
                    executable: row.get::<_, i64>(5)? != 0,
                    checksum_sha256: row.get(6)?,
                    installed_at: row.get(7)?,
                })
            })
            .map_err(database_error)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(database_error)
    }

    pub fn install_local(
        &self,
        manifest: PluginManifest,
        files: std::collections::BTreeMap<String, String>,
    ) -> Result<CatalogEntry, PluginMarketplaceError> {
        validate_package(&manifest, &files)?;

        let bundle = serde_json::to_vec(&PackageBundle {
            manifest: &manifest,
            files: &files,
        })
        .map_err(|error| PluginMarketplaceError::Serialization(error.to_string()))?;
        if bundle.len() > MAX_PACKAGE_BYTES {
            return Err(PluginMarketplaceError::InvalidPackage(format!(
                "serialized package exceeds the {MAX_PACKAGE_BYTES}-byte total limit"
            )));
        }
        let checksum_sha256 = format!("{:x}", Sha256::digest(&bundle));
        let installed_at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| PluginMarketplaceError::Clock)?
            .as_secs()
            .to_string();

        let connection = self.open_database()?;
        let existing = connection
            .query_row(
                "SELECT 1 FROM plugin_catalog WHERE id = ?1 COLLATE NOCASE",
                params![manifest.id],
                |_| Ok(()),
            )
            .optional()
            .map_err(database_error)?;
        if existing.is_some() {
            return Err(PluginMarketplaceError::DuplicateId);
        }

        ensure_directory_without_symlink(&self.staging_root)?;
        let current_staging_root = fs::canonicalize(&self.staging_root)
            .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
        if current_staging_root != self.staging_root {
            return Err(PluginMarketplaceError::InvalidPackage(
                "staging directory no longer resolves to its initialized location".to_owned(),
            ));
        }
        let install_directory = self.staging_root.join(Uuid::new_v4().to_string());
        fs::create_dir(&install_directory)
            .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;

        let write_result = self.write_package_files(&install_directory, &manifest, &files, &bundle);
        if let Err(error) = write_result {
            return Err(cleanup_after_failure(&install_directory, error));
        }

        let catalog_entry = CatalogEntry {
            id: manifest.id.clone(),
            name: manifest.name.clone(),
            version: manifest.version.clone(),
            description: manifest.description.clone(),
            status: STAGED_STATUS.to_owned(),
            executable: false,
            checksum_sha256,
            installed_at,
        };

        let transaction_result = (|| {
            let mut connection = connection;
            let transaction = connection.transaction().map_err(database_error)?;
            transaction
                .execute(
                    "INSERT INTO plugin_catalog
                     (id, name, version, description, status, executable,
                      checksum_sha256, installed_at, staging_directory)
                     VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7, ?8)",
                    params![
                        catalog_entry.id,
                        catalog_entry.name,
                        catalog_entry.version,
                        catalog_entry.description,
                        catalog_entry.status,
                        catalog_entry.checksum_sha256,
                        catalog_entry.installed_at,
                        install_directory
                            .file_name()
                            .and_then(|name| name.to_str())
                            .ok_or_else(|| {
                                PluginMarketplaceError::InvalidPackage(
                                    "invalid generated staging directory".to_owned(),
                                )
                            })?,
                    ],
                )
                .map_err(|error| {
                    if is_unique_constraint(&error) {
                        PluginMarketplaceError::DuplicateId
                    } else {
                        database_error(error)
                    }
                })?;
            transaction.commit().map_err(database_error)
        })();

        if let Err(error) = transaction_result {
            return Err(cleanup_after_failure(&install_directory, error));
        }

        Ok(catalog_entry)
    }

    fn initialize_schema(&self) -> Result<(), PluginMarketplaceError> {
        let mut connection = self.open_database()?;
        let transaction = connection.transaction().map_err(database_error)?;
        transaction
            .execute_batch(
                "CREATE TABLE IF NOT EXISTS plugin_catalog (
                    id TEXT PRIMARY KEY NOT NULL,
                    name TEXT NOT NULL,
                    version TEXT NOT NULL,
                    description TEXT NOT NULL,
                    status TEXT NOT NULL CHECK (status = 'staged_not_executable'),
                    executable INTEGER NOT NULL CHECK (executable = 0),
                    checksum_sha256 TEXT NOT NULL,
                    installed_at TEXT NOT NULL,
                    staging_directory TEXT NOT NULL UNIQUE
                );
                CREATE INDEX IF NOT EXISTS idx_plugin_catalog_installed_at
                    ON plugin_catalog(installed_at);
                CREATE UNIQUE INDEX IF NOT EXISTS idx_plugin_catalog_id_nocase
                    ON plugin_catalog(id COLLATE NOCASE);",
            )
            .map_err(database_error)?;
        transaction.commit().map_err(database_error)
    }

    fn open_database(&self) -> Result<Connection, PluginMarketplaceError> {
        reject_symlink_if_present(&self.database_path)?;
        Connection::open(&self.database_path).map_err(database_error)
    }

    fn write_package_files(
        &self,
        install_directory: &Path,
        manifest: &PluginManifest,
        files: &std::collections::BTreeMap<String, String>,
        bundle: &[u8],
    ) -> Result<(), PluginMarketplaceError> {
        ensure_directory_without_symlink(install_directory)?;
        let canonical_install_directory = fs::canonicalize(install_directory)
            .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
        if !canonical_install_directory.starts_with(&self.staging_root) {
            return Err(PluginMarketplaceError::InvalidPackage(
                "package staging directory escapes storage root".to_owned(),
            ));
        }

        let manifest_bytes = serde_json::to_vec_pretty(manifest)
            .map_err(|error| PluginMarketplaceError::Serialization(error.to_string()))?;
        write_new_file(
            &canonical_install_directory.join("manifest.json"),
            &manifest_bytes,
        )?;
        write_new_file(&canonical_install_directory.join("package.json"), bundle)?;

        let source_root = canonical_install_directory.join("files");
        ensure_directory_without_symlink(&source_root)?;
        for (relative_path, contents) in files {
            let destination =
                create_safe_destination(&canonical_install_directory, &source_root, relative_path)?;
            write_new_file(&destination, contents.as_bytes())?;
        }
        Ok(())
    }
}

#[cfg(windows)]
fn user_plugins_directory() -> Result<PathBuf, PluginMarketplaceError> {
    let local_app_data = std::env::var_os("LOCALAPPDATA").ok_or_else(|| {
        PluginMarketplaceError::Io(
            "LOCALAPPDATA is required to initialize the plugin catalog".to_owned(),
        )
    })?;
    let base = PathBuf::from(local_app_data);
    if !base.is_absolute() {
        return Err(PluginMarketplaceError::Io(
            "LOCALAPPDATA must be an absolute path".to_owned(),
        ));
    }
    Ok(base.join("ByeBut").join("plugins"))
}

#[cfg(not(windows))]
fn user_plugins_directory() -> Result<PathBuf, PluginMarketplaceError> {
    let xdg_data_home = std::env::var_os("XDG_DATA_HOME");
    let base = match xdg_data_home {
        Some(path) if !path.is_empty() => PathBuf::from(path),
        _ => {
            let home = std::env::var_os("HOME").ok_or_else(|| {
                PluginMarketplaceError::Io(
                    "HOME or XDG_DATA_HOME is required to initialize the plugin catalog".to_owned(),
                )
            })?;
            if home.is_empty() {
                return Err(PluginMarketplaceError::Io(
                    "HOME cannot be empty when initializing the plugin catalog".to_owned(),
                ));
            }
            PathBuf::from(home).join(".local").join("share")
        }
    };
    if !base.is_absolute() {
        return Err(PluginMarketplaceError::Io(
            "XDG_DATA_HOME or HOME must resolve to an absolute path".to_owned(),
        ));
    }
    Ok(base.join("byebut").join("plugins"))
}

pub fn validate_package(
    manifest: &PluginManifest,
    files: &std::collections::BTreeMap<String, String>,
) -> Result<(), PluginMarketplaceError> {
    validate_manifest(manifest)?;
    if files.is_empty() {
        return Err(PluginMarketplaceError::InvalidPackage(
            "package must contain at least one text file".to_owned(),
        ));
    }
    if files.len() > MAX_FILES {
        return Err(PluginMarketplaceError::InvalidPackage(format!(
            "package cannot contain more than {MAX_FILES} files"
        )));
    }

    let manifest_size = serde_json::to_vec(manifest)
        .map_err(|error| PluginMarketplaceError::Serialization(error.to_string()))?
        .len();
    let mut total_size = manifest_size;
    for (path, contents) in files {
        validate_relative_file_path(path)?;
        let file_size = contents.len();
        if file_size > MAX_FILE_BYTES {
            return Err(PluginMarketplaceError::InvalidPackage(format!(
                "file exceeds the {MAX_FILE_BYTES}-byte limit"
            )));
        }
        total_size = total_size
            .checked_add(path.len())
            .and_then(|size| size.checked_add(file_size))
            .ok_or_else(|| {
                PluginMarketplaceError::InvalidPackage("package size overflow".to_owned())
            })?;
        if total_size > MAX_PACKAGE_BYTES {
            return Err(PluginMarketplaceError::InvalidPackage(format!(
                "package exceeds the {MAX_PACKAGE_BYTES}-byte total limit"
            )));
        }
    }
    Ok(())
}

fn validate_manifest(manifest: &PluginManifest) -> Result<(), PluginMarketplaceError> {
    if manifest.id.is_empty()
        || manifest.id.len() > 64
        || !manifest
            .id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
        || manifest.id == "."
        || manifest.id == ".."
    {
        return Err(PluginMarketplaceError::InvalidPackage(
            "manifest id must be a 1-64 character package identifier".to_owned(),
        ));
    }
    for (field, value, max_len) in [
        ("name", manifest.name.as_str(), 128),
        ("version", manifest.version.as_str(), 64),
        ("description", manifest.description.as_str(), 1024),
    ] {
        if value.len() > max_len || (field != "description" && value.trim().is_empty()) {
            return Err(PluginMarketplaceError::InvalidPackage(format!(
                "manifest {field} is empty or exceeds {max_len} bytes"
            )));
        }
    }
    Ok(())
}

fn validate_relative_file_path(path: &str) -> Result<(), PluginMarketplaceError> {
    if path.is_empty()
        || path.starts_with('/')
        || path.contains('\\')
        || path.contains('\0')
        || path.contains(':')
        || path
            .chars()
            .any(|character| character.is_control() || "<>|?*".contains(character))
    {
        return invalid_path();
    }

    let components: Vec<&str> = path.split('/').collect();
    if components.iter().any(|component| {
        component.is_empty()
            || *component == "."
            || *component == ".."
            || component.ends_with('.')
            || component.ends_with(' ')
    }) {
        return invalid_path();
    }

    for component in &components {
        let lower = component.to_ascii_lowercase();
        let stem = lower.split('.').next().unwrap_or_default();
        if matches!(stem, "con" | "prn" | "aux" | "nul")
            || stem
                .strip_prefix("com")
                .or_else(|| stem.strip_prefix("lpt"))
                .is_some_and(|suffix| {
                    suffix.len() == 1
                        && suffix
                            .as_bytes()
                            .first()
                            .is_some_and(|digit| matches!(*digit, b'1'..=b'9'))
                })
        {
            return invalid_path();
        }
        if lower.starts_with(".env")
            || lower.contains("secret")
            || lower.contains("credential")
            || lower.contains("private_key")
            || lower == ".ssh"
            || ["id_rsa", "id_ed25519", "authorized_keys", "known_hosts"]
                .iter()
                .any(|credential| lower.starts_with(credential))
            || lower
                .split(|character: char| !character.is_ascii_alphanumeric())
                .any(|token| {
                    matches!(
                        token,
                        "key" | "keys" | "cert" | "certs" | "certificate" | "certificates"
                    )
                })
        {
            return Err(PluginMarketplaceError::InvalidPackage(
                "package contains a sensitive filename".to_owned(),
            ));
        }
    }

    let lower_components: Vec<String> = components
        .iter()
        .map(|component| component.to_ascii_lowercase())
        .collect();
    if lower_components
        .windows(2)
        .any(|pair| pair[0] == "supabase" && pair[1] == "migrations")
    {
        return Err(PluginMarketplaceError::InvalidPackage(
            "Supabase migrations are not accepted".to_owned(),
        ));
    }

    let blocked_directories = [
        ".git",
        ".next",
        ".cache",
        "build",
        "dist",
        "node_modules",
        "obj",
        "out",
        "target",
        "vendor",
    ];
    if lower_components
        .iter()
        .any(|component| blocked_directories.contains(&component.as_str()))
    {
        return Err(PluginMarketplaceError::InvalidPackage(
            "build artifacts and dependency directories are not accepted".to_owned(),
        ));
    }

    let lower_path = path.to_ascii_lowercase();
    let blocked_files = [
        "build.rs", ".exe", ".dll", ".ps1", ".sh", ".py", ".js", ".mjs", ".cjs", ".bat", ".cmd",
        ".com", ".scr", ".msi", ".vbs", ".psm1", ".psd1", ".bash", ".zsh", ".fish", ".rb", ".pl",
        ".php", ".lua", ".so", ".dylib", ".wasm", ".o", ".obj", ".a", ".lib", ".class", ".jar",
        ".pyc", ".pem", ".key", ".crt", ".cer", ".p12", ".pfx", ".der",
    ];
    if blocked_files
        .iter()
        .any(|extension| lower_path.ends_with(extension))
    {
        return Err(PluginMarketplaceError::InvalidPackage(
            "executable, script, build, or credential files are not accepted".to_owned(),
        ));
    }

    Ok(())
}

fn create_safe_destination(
    install_root: &Path,
    source_root: &Path,
    relative_path: &str,
) -> Result<PathBuf, PluginMarketplaceError> {
    ensure_directory_without_symlink(install_root)?;
    ensure_directory_without_symlink(source_root)?;
    let canonical_install_root = fs::canonicalize(install_root)
        .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
    let canonical_source_root = fs::canonicalize(source_root)
        .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
    if canonical_install_root.as_path() != install_root
        || !canonical_source_root.starts_with(&canonical_install_root)
    {
        return Err(PluginMarketplaceError::InvalidPackage(
            "source path escapes package staging directory".to_owned(),
        ));
    }

    let mut parent = source_root.to_path_buf();
    let mut components = relative_path.split('/');
    let file_name = components.next_back().ok_or_else(|| {
        PluginMarketplaceError::InvalidPackage(
            "package contains an invalid or non-relative file path".to_owned(),
        )
    })?;
    for component in components {
        parent.push(component);
        ensure_directory_without_symlink(&parent)?;
        let canonical_parent = fs::canonicalize(&parent)
            .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
        if !canonical_parent.starts_with(install_root) {
            return Err(PluginMarketplaceError::InvalidPackage(
                "source path escapes package staging directory".to_owned(),
            ));
        }
    }
    Ok(parent.join(file_name))
}

fn ensure_directory_without_symlink(path: &Path) -> Result<(), PluginMarketplaceError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.file_type().is_symlink() || !metadata.is_dir() => {
            Err(PluginMarketplaceError::InvalidPackage(
                "storage path contains a symlink or non-directory component".to_owned(),
            ))
        }
        Ok(_) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            fs::create_dir(path).map_err(|error| PluginMarketplaceError::Io(error.to_string()))
        }
        Err(error) => Err(PluginMarketplaceError::Io(error.to_string())),
    }
}

fn reject_symlink_if_present(path: &Path) -> Result<(), PluginMarketplaceError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.file_type().is_symlink() => {
            Err(PluginMarketplaceError::InvalidPackage(
                "storage database cannot be a symlink".to_owned(),
            ))
        }
        Ok(metadata) if !metadata.is_file() => Err(PluginMarketplaceError::InvalidPackage(
            "storage database path is not a regular file".to_owned(),
        )),
        Ok(_) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(PluginMarketplaceError::Io(error.to_string())),
    }
}

fn write_new_file(path: &Path, contents: &[u8]) -> Result<(), PluginMarketplaceError> {
    reject_symlink_if_present(path)?;
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
    file.write_all(contents)
        .map_err(|error| PluginMarketplaceError::Io(error.to_string()))?;
    file.sync_all()
        .map_err(|error| PluginMarketplaceError::Io(error.to_string()))
}

fn cleanup_after_failure(
    install_directory: &Path,
    primary_error: PluginMarketplaceError,
) -> PluginMarketplaceError {
    match fs::remove_dir_all(install_directory) {
        Ok(()) => primary_error,
        Err(cleanup_error) => PluginMarketplaceError::Io(format!(
            "{primary_error}; staging cleanup also failed: {cleanup_error}"
        )),
    }
}

fn invalid_path<T>() -> Result<T, PluginMarketplaceError> {
    Err(PluginMarketplaceError::InvalidPackage(
        "package contains an invalid or non-relative file path".to_owned(),
    ))
}

fn database_error(error: rusqlite::Error) -> PluginMarketplaceError {
    PluginMarketplaceError::Database(error.to_string())
}

fn is_unique_constraint(error: &rusqlite::Error) -> bool {
    matches!(
        error,
        rusqlite::Error::SqliteFailure(code, _)
            if code.code == rusqlite::ErrorCode::ConstraintViolation
    )
}
