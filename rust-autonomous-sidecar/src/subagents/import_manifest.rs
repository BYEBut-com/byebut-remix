//! Import Manifest (BEC P0-1): ground truth de imports reales del repo.
//!
//! El oráculo escritor/parcheador alucinaba imports de paquetes que no
//! existen o rutas que no resuelven → el verifier rechazaba y el repair
//! loop reintentaba lo mismo (0/11 patches aprobados por esto). Este
//! módulo construye, por archivo objetivo, un bloque compacto con las
//! dependencias declaradas y los aliases reales del paquete más cercano,
//! para inyectarlo en el prompt del oráculo. Fail-open: cualquier fallo
//! de IO devuelve `None` y el oráculo trabaja como antes.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use crate::subagents::workspace_registry::WorkspaceRegistry;

const MAX_DEPS_LISTED: usize = 140;
const MAX_BLOCK_CHARS: usize = 3_500;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ImportKind {
    Js,
    Rust,
}

impl ImportKind {
    fn for_path(path: &str) -> Option<Self> {
        let ext = Path::new(path)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        match ext.as_str() {
            "ts" | "tsx" | "js" | "jsx" | "mjs" | "cjs" => Some(Self::Js),
            "rs" => Some(Self::Rust),
            _ => None,
        }
    }
}

/// Construye el bloque de manifiesto para `file_path`. `workspace` es el
/// root preferido del step (multi-repo); `None` resuelve el default del
/// registry o el monorepo. Devuelve `None` si el archivo no es JS/Rust o
/// no se pudo resolver ninguna raíz.
pub fn manifest_for_file(file_path: &str, workspace: Option<&str>) -> Option<String> {
    let kind = ImportKind::for_path(file_path)?;
    let abs = resolve_file_abs(file_path, workspace)?;
    let block = match kind {
        ImportKind::Js => js_manifest(&abs),
        ImportKind::Rust => rust_manifest(&abs),
    }?;
    if block.trim().is_empty() {
        return None;
    }
    Some(truncate_chars(&block, MAX_BLOCK_CHARS))
}

fn resolve_file_abs(file_path: &str, workspace: Option<&str>) -> Option<PathBuf> {
    let p = Path::new(file_path);
    if p.is_absolute() {
        return Some(p.to_path_buf());
    }
    let root = resolve_root(workspace)?;
    Some(root.join(p))
}

fn resolve_root(workspace: Option<&str>) -> Option<PathBuf> {
    let registry = WorkspaceRegistry::shared();
    if let Ok(root) = registry.resolve(workspace) {
        return Some(root);
    }
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
    root.is_dir().then_some(root)
}

fn truncate_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    s.chars().take(max).collect()
}

/// Directorio del archivo (aunque aún no exista en disco) — la caminata
/// hacia arriba usa componentes de path, no metadata del archivo.
fn file_dir(abs: &Path) -> PathBuf {
    abs.parent().map(Path::to_path_buf).unwrap_or_default()
}

/// Sube desde `dir` buscando el primer `manifest_name`. Devuelve el dir
/// que lo contiene. Acotado a 12 niveles para no escapar del repo.
fn nearest_manifest_dir(dir: &Path, manifest_name: &str) -> Option<PathBuf> {
    for (i, anc) in dir.ancestors().enumerate() {
        if i > 12 {
            break;
        }
        if anc.join(manifest_name).is_file() {
            return Some(anc.to_path_buf());
        }
    }
    None
}

fn js_manifest(abs_file: &Path) -> Option<String> {
    let pkg_dir = nearest_manifest_dir(&file_dir(abs_file), "package.json")?;
    let pkg_path = pkg_dir.join("package.json");
    let raw = std::fs::read_to_string(&pkg_path).ok()?;
    let pkg: serde_json::Value = serde_json::from_str(&raw).ok()?;

    let mut deps: BTreeSet<String> = BTreeSet::new();
    for section in [
        "dependencies",
        "devDependencies",
        "peerDependencies",
        "optionalDependencies",
    ] {
        if let Some(obj) = pkg.get(section).and_then(|v| v.as_object()) {
            deps.extend(obj.keys().cloned());
        }
    }

    // Aliases de tsconfig (compilerOptions.paths): "@/*" → ["./src/*"].
    let mut aliases: BTreeSet<String> = BTreeSet::new();
    let tsconfig_path = pkg_dir.join("tsconfig.json");
    if let Ok(raw_ts) = std::fs::read_to_string(&tsconfig_path) {
        if let Ok(ts) = serde_json::from_str::<serde_json::Value>(&raw_ts) {
            if let Some(paths) = ts
                .get("compilerOptions")
                .and_then(|c| c.get("paths"))
                .and_then(|p| p.as_object())
            {
                aliases.extend(paths.keys().cloned());
            }
        }
    }

    let pkg_name = pkg
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("(sin nombre)");
    let pkg_rel = pkg_dir
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();

    let mut out = String::with_capacity(2048);
    out.push_str("IMPORT MANIFEST (ground truth del repo — solo podés importar lo que está acá):\n");
    out.push_str(&format!("- Paquete: {pkg_name} ({pkg_rel}/package.json)\n"));
    if !aliases.is_empty() {
        let list: Vec<&String> = aliases.iter().take(20).collect();
        out.push_str(&format!("- Aliases tsconfig: {}\n", list.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")));
    }
    if deps.is_empty() {
        out.push_str("- Dependencias npm declaradas: (ninguna — solo imports relativos)\n");
    } else {
        let total = deps.len();
        let shown: Vec<&String> = deps.iter().take(MAX_DEPS_LISTED).collect();
        out.push_str(&format!(
            "- Dependencias npm permitidas (bare specifiers): {}\n",
            shown.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")
        ));
        if total > MAX_DEPS_LISTED {
            out.push_str(&format!("  … y {total} más (usá solo nombres plausibles del ecosistema)\n"));
        }
    }
    out.push_str(
        "- Imports relativos (./ ../): deben resolver a un archivo real del repo — copiá la ruta exacta.\n\
         - PROHIBIDO inventar paquetes npm, subpaths de deps que no existan, o rutas que no estén en el repo.\n",
    );
    Some(out)
}

fn rust_manifest(abs_file: &Path) -> Option<String> {
    let manifest_dir = nearest_manifest_dir(&file_dir(abs_file), "Cargo.toml")?;
    let raw = std::fs::read_to_string(manifest_dir.join("Cargo.toml")).ok()?;

    // Secciones que declaran crates externos: [dependencies],
    // [dev-dependencies], [build-dependencies], [target.*.dependencies],
    // [workspace.dependencies].
    let mut deps: BTreeSet<String> = BTreeSet::new();
    let mut in_dep_section = false;
    for line in raw.lines() {
        let line = line.trim();
        if line.starts_with('[') {
            in_dep_section = line.contains("dependencies");
            continue;
        }
        if !in_dep_section || line.is_empty() || line.starts_with('#') {
            continue;
        }
        // `name = "..."` o `"name-with-dash" = { ... }`
        let key = line
            .split('=')
            .next()
            .unwrap_or("")
            .trim()
            .trim_matches('"')
            .trim_matches('\'');
        if !key.is_empty()
            && key
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            deps.insert(key.replace('-', "_"));
        }
    }

    let mut out = String::with_capacity(2048);
    out.push_str("IMPORT MANIFEST (ground truth del repo — solo podés usar crates declarados):\n");
    if deps.is_empty() {
        out.push_str("- Dependencias Cargo declaradas: (ninguna — solo std/core/alloc y crate::)\n");
    } else {
        let total = deps.len();
        let shown: Vec<&String> = deps.iter().take(MAX_DEPS_LISTED).collect();
        out.push_str(&format!(
            "- Crates permitidos (externos): {}\n",
            shown.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ")
        ));
        if total > MAX_DEPS_LISTED {
            out.push_str(&format!("  … y {total} más\n"));
        }
    }
    out.push_str(
        "- Permitidos siempre: std, core, alloc, crate::, self::, super::, y crates del workspace.\n\
         - PROHIBIDO usar crates que no estén declarados en el Cargo.toml del paquete.\n",
    );
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn js_manifest_lists_deps_and_aliases() {
        let dir = std::env::temp_dir().join(format!("im-test-{}", std::process::id()));
        let pkg = dir.join("pkg");
        std::fs::create_dir_all(pkg.join("src")).unwrap();
        std::fs::write(
            pkg.join("package.json"),
            r#"{"name":"demo","dependencies":{"react":"^19","zod":"^3"},"devDependencies":{"vitest":"^2"}}"#,
        )
        .unwrap();
        std::fs::write(
            pkg.join("tsconfig.json"),
            r#"{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}"#,
        )
        .unwrap();
        let file = pkg.join("src").join("app.ts");
        let block = js_manifest(&file).unwrap();
        assert!(block.contains("react"));
        assert!(block.contains("vitest"));
        assert!(block.contains("@/*"));
        assert!(block.contains("IMPORT MANIFEST"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rust_manifest_lists_deps_normalized() {
        let dir = std::env::temp_dir().join(format!("im-rust-{}", std::process::id()));
        let pkg = dir.join("crate-x");
        std::fs::create_dir_all(pkg.join("src")).unwrap();
        std::fs::write(
            pkg.join("Cargo.toml"),
            "[package]\nname=\"crate-x\"\n[dependencies]\nserde-json=\"1\"\ntokio={version=\"1\"}\n[dev-dependencies]\npretty_assertions=\"1\"\n",
        )
        .unwrap();
        let file = pkg.join("src").join("lib.rs");
        let block = rust_manifest(&file).unwrap();
        assert!(block.contains("serde_json"));
        assert!(block.contains("tokio"));
        assert!(block.contains("pretty_assertions"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn unsupported_extension_returns_none() {
        assert!(ImportKind::for_path("docs/readme.md").is_none());
        assert_eq!(ImportKind::for_path("a/b.tsx"), Some(ImportKind::Js));
        assert_eq!(ImportKind::for_path("a/b.rs"), Some(ImportKind::Rust));
    }
}
