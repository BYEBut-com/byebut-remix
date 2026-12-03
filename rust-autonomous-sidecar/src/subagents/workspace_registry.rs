//! WorkspaceRegistry — roots de escritura permitidos para agentes multi-repo.
//!
//! Los agentes de escritura (PatchAgent, WorkspaceWriterAgent,
//! CodeGenerationAgent) históricamente estaban clavados a UN solo
//! `project_root` (la raíz del monorepo ByeBut). El patrón "producto-sonda"
//! necesita que el mismo swarm escriba en repos hermanos (AbisaliS,
//! ConsenShield, etc.) sin abrir la puerta a paths arbitrarios.
//!
//! Contrato:
//! - `BYEBUT_WORKSPACE_ROOTS` (env): entradas `nombre=path` separadas por `;`.
//!   Ej: `abisalis=C:\Users\byebu\Desktop\AbisaliS;consen=C:\Users\byebu\Desktop\dEEp FakE`
//!   Los paths no pueden contener `;` (separador) — en la práctica ningún
//!   path de proyecto lo usa.
//! - El root PRIMARIO siempre está registrado como `"byebut"` y apunta a
//!   `CARGO_MANIFEST_DIR/..` (misma resolución que `subagents/mod.rs`).
//! - `BYEBUT_WORKSPACE_ROOT` (env existente, usado por otros agentes) se
//!   honra como root primario si está seteada y es válida; si no, cae al
//!   default del manifest.
//! - `workspace` en `Task.parameters` es un NOMBRE que se busca en el
//!   registry — nunca un path arbitrario. Un root inválido en env se
//!   descarta con warn (nunca crash del sidecar).
//!
//! Sin `BYEBUT_WORKSPACE_ROOTS` el registry tiene un solo root —
//! comportamiento 100% idéntico al anterior.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

/// Nombre del root primario (monorepo ByeBut Remix).
pub const PRIMARY_WORKSPACE: &str = "byebut";

const MAX_NAME_LEN: usize = 32;

/// Registro inmutable de roots autorizados. Barato de clonar (se construye
/// una vez al registrar agentes y se comparte por `Arc`/clone).
#[derive(Debug, Clone)]
pub struct WorkspaceRegistry {
    roots: HashMap<String, PathBuf>,
}

impl WorkspaceRegistry {
    /// Construye el registry desde el entorno del proceso.
    pub fn from_env() -> Self {
        Self::from_env_with(|key| std::env::var(key).ok())
    }

    /// Constructor testeable: `get_env` inyectable.
    pub fn from_env_with(get_env: impl Fn(&str) -> Option<String>) -> Self {
        let mut roots = HashMap::new();

        // Root primario: BYEBUT_WORKSPACE_ROOT si es válido, si no el
        // default histórico (CARGO_MANIFEST_DIR/..).
        let primary_path = get_env("BYEBUT_WORKSPACE_ROOT")
            .map(PathBuf::from)
            .filter(|p| p.is_dir())
            .or_else(|| {
                Path::new(env!("CARGO_MANIFEST_DIR"))
                    .parent()
                    .map(|p| p.to_path_buf())
            })
            .unwrap_or_else(|| PathBuf::from("."));
        insert_root(&mut roots, PRIMARY_WORKSPACE, primary_path);

        // Roots extra declarados en BYEBUT_WORKSPACE_ROOTS.
        if let Some(spec) = get_env("BYEBUT_WORKSPACE_ROOTS") {
            for entry in spec.split(';') {
                let entry = entry.trim();
                if entry.is_empty() {
                    continue;
                }
                let Some((name, path)) = entry.split_once('=') else {
                    tracing::warn!(
                        "workspace_registry: entrada inválida (falta '='): '{}'",
                        entry
                    );
                    continue;
                };
                let name = name.trim();
                let path = path.trim();
                if !valid_name(name) {
                    tracing::warn!(
                        "workspace_registry: nombre inválido '{}' (permitido: [a-z0-9_-]{{1,{}}})",
                        name,
                        MAX_NAME_LEN
                    );
                    continue;
                }
                if name == PRIMARY_WORKSPACE {
                    tracing::warn!(
                        "workspace_registry: '{}' está reservado para el root primario",
                        name
                    );
                    continue;
                }
                let path = PathBuf::from(path);
                if !path.is_dir() {
                    tracing::warn!(
                        "workspace_registry: root '{}' no existe o no es directorio: {}",
                        name,
                        path.display()
                    );
                    continue;
                }
                if roots.contains_key(name) {
                    tracing::warn!("workspace_registry: root '{}' duplicado, se ignora", name);
                    continue;
                }
                insert_root(&mut roots, name, path);
            }
        }

        Self { roots }
    }

    /// Registry de un solo root (tests y usos que no necesitan multi-root).
    pub fn single(root: impl AsRef<Path>) -> Self {
        let mut roots = HashMap::new();
        insert_root(&mut roots, PRIMARY_WORKSPACE, root.as_ref().to_path_buf());
        Self { roots }
    }

    /// Resuelve el nombre de workspace pedido. `None`/vacío → primario.
    /// Nombre desconocido → error con la lista de válidos.
    pub fn resolve(&self, name: Option<&str>) -> Result<PathBuf, String> {
        match name.map(str::trim).filter(|n| !n.is_empty()) {
            None => Ok(self
                .roots
                .get(PRIMARY_WORKSPACE)
                .cloned()
                .unwrap_or_else(|| PathBuf::from("."))),
            Some(name) => self.roots.get(name).cloned().ok_or_else(|| {
                let mut names: Vec<&str> = self.roots.keys().map(String::as_str).collect();
                names.sort_unstable();
                format!(
                    "target_workspace desconocido '{}': válidos = [{}]",
                    name,
                    names.join(", ")
                )
            }),
        }
    }

    /// Root primario (para backups centrales y defaults).
    pub fn primary(&self) -> PathBuf {
        self.resolve(None).unwrap_or_else(|_| PathBuf::from("."))
    }

    /// Lista de nombres registrados (diagnóstico/API).
    pub fn names(&self) -> Vec<String> {
        let mut names: Vec<String> = self.roots.keys().cloned().collect();
        names.sort_unstable();
        names
    }

    /// ¿`path` está contenido en alguno de los roots registrados?
    /// `None` si la respuesta no se puede determinar de forma segura.
    pub fn roots_containing(&self, path: &Path) -> Option<bool> {
        if self.roots.is_empty() {
            return None;
        }
        Some(self.roots.values().any(|root| path.starts_with(root)))
    }

    /// Cantidad de roots registrados.
    pub fn len(&self) -> usize {
        self.roots.len()
    }

    /// Agrega un root extra programáticamente (tests, wiring custom).
    /// Misma validación de nombre que el parse de env; nombre inválido
    /// o primario → false, no inserta.
    pub fn add_root(&mut self, name: &str, path: impl AsRef<Path>) -> bool {
        if !valid_name(name) || name == PRIMARY_WORKSPACE || self.roots.contains_key(name) {
            return false;
        }
        insert_root(&mut self.roots, name, path.as_ref().to_path_buf());
        true
    }

    /// Registry compartido del proceso (OnceLock — se parsea una vez).
    pub fn shared() -> &'static WorkspaceRegistry {
        static SHARED: OnceLock<WorkspaceRegistry> = OnceLock::new();
        SHARED.get_or_init(WorkspaceRegistry::from_env)
    }
}

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= MAX_NAME_LEN
        && name
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
}

fn insert_root(roots: &mut HashMap<String, PathBuf>, name: &str, path: PathBuf) {
    let canonical = path.canonicalize().unwrap_or(path);
    roots.insert(name.to_string(), canonical);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env(pairs: &[(&str, &str)]) -> impl Fn(&str) -> Option<String> {
        let map: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        move |key| map.get(key).cloned()
    }

    #[test]
    fn single_root_default() {
        let reg = WorkspaceRegistry::from_env_with(|_| None);
        assert_eq!(reg.len(), 1);
        assert_eq!(reg.names(), vec![PRIMARY_WORKSPACE.to_string()]);
        assert!(reg.resolve(None).is_ok());
        assert!(reg.resolve(Some("byebut")).is_ok());
    }

    #[test]
    fn parses_extra_roots() {
        let dir = std::env::temp_dir().join(format!("wsreg-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let spec = format!("extra={}", dir.display());
        let reg = WorkspaceRegistry::from_env_with(env(&[(
            "BYEBUT_WORKSPACE_ROOTS",
            spec.as_str(),
        )]));
        assert_eq!(reg.len(), 2);
        let resolved = reg.resolve(Some("extra")).unwrap();
        assert_eq!(resolved, dir.canonicalize().unwrap());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn unknown_name_lists_valid() {
        let reg = WorkspaceRegistry::single(".");
        let err = reg.resolve(Some("nope")).unwrap_err();
        assert!(err.contains("nope"));
        assert!(err.contains(PRIMARY_WORKSPACE));
    }

    #[test]
    fn rejects_bad_names_and_missing_dirs() {
        let reg = WorkspaceRegistry::from_env_with(env(&[(
            "BYEBUT_WORKSPACE_ROOTS",
            "Bad Name=C:/nope;ok=also-missing;byebut=C:/tmp",
        )]));
        // Ningún extra entró: nombres inválidos o dirs inexistentes.
        assert_eq!(reg.len(), 1);
    }

    #[test]
    fn primary_name_is_reserved() {
        let dir = std::env::temp_dir();
        let spec = format!("byebut={}", dir.display());
        let reg = WorkspaceRegistry::from_env_with(env(&[(
            "BYEBUT_WORKSPACE_ROOTS",
            spec.as_str(),
        )]));
        assert_eq!(reg.len(), 1);
    }
}
