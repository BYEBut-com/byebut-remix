//! Repo Context — snapshot real del repositorio para que los engines
//! dejen de responder con plantillas hardcodeadas y razonen sobre datos
//! medidos del disco.
//!
//! Recolecta (una vez cada `SNAPSHOT_TTL`):
//! - Inventario del workspace Cargo (miembros)
//! - Conteos de archivos y líneas por lenguaje (.rs, .ts/.tsx, .sql, .md)
//! - Tests, TODOs, unwrap()/expect() en Rust
//! - Inventario de módulos `pub mod` de TODO `rust-sidecar/src` (no solo
//!   `modules/mod.rs`): nombres calificados tipo `modules::blockchain::block`
//!   o `byebut_notebook::cell`
//! - Superficies: rutas Express, páginas Next.js, migraciones SQL
//!
//! La detección de huérfanos usa un PARSER RUST REAL (`syn` AST) sobre
//! CADA `.rs` del repo. `SynFileScanner` visita el archivo y recolecta
//! paths de
//! exprs/tipos/patrones/qself, `use` trees exactos (grupos anidados,
//! renames `as`, globs), mods inline estructurales (`mod tests {` →
//! module_path real, sin brace counting), token streams de macros
//! (`mac!()`, `macro_rules!`, `#[attr(...)]` Meta::List) y literales
//! string como evidencia débil. Los paths se resuelven contra el
//! módulo efectivo: `crate::` → raíz del crate (`bin::<stem>` para
//! bins), `self::`/`super::` → relativo al módulo (file_qual + mods
//! inline del AST), `byebut_sidecar::` → el crate desde cualquier
//! otro crate del workspace, aliases de `use` → su path resuelto,
//! paths bare → candidatos crate/self/parent. Un módulo queda "wired"
//! si un path resuelto lo referencia como prefijo, fuera de su propio
//! subárbol. `a::b::{c, d}` y `a::b::*` (globs) se expanden. Tokens
//! sueltos y literales sin resolver quedan como `mentioned_only`.
//! Archivos que `syn` no parsea caen al scanner de líneas
//! (`scan_file_lines`, lexer propio) — misma semántica, cobertura total.
//!
//! Inventario: todos los `mod`/`pub mod` del `src/` de TODOS los
//! crates del workspace (descubiertos vía `<dir>/Cargo.toml` + `src/`).
//! rust-sidecar queda sin prefijo (quals legacy `modules::x`,
//! `bin::<stem>` para `src/bin/**`); el resto se califica con su lib
//! name leído del Cargo.toml (`rust_shared_modules::fusion::x`,
//! `byebut_lab::y`) — así los paths cross-crate por lib name
//! (`use rust_shared_modules::fusion::D`) resuelven directo, tanto
//! desde archivos dentro de un crate como desde fuera (tests de
//! integración, build.rs). Salvo denylist de módulos de test
//! (`tests`, `benches`, `mocks`, sufijos `_test`/`_tests`).
//!
//! Limitaciones que quedan (declaradas, no ocultas):
//! - `use` con scope de función se registra file-level → pueden
//!   sobre-marcar wired (dirección segura).
//! - Aliases encadenados (`use c::x` donde `c` es otro alias) no se
//!   propagan en el fallback de líneas; en el scanner syn el mapa de
//!   aliases se construye incremental por archivo.
//! - Paths construidos dinámicamente (`concat!`, `format!` con `::`)
//!   no resuelven — solo evidencia débil vía literales/tokens.
//! - Resolución bare = 3 candidatos plausibles (crate/self/parent) →
//!   puede sobre-marcar wired en el borde (dirección segura).
//! - `syn` no hace resolución de nombres del compilador: `extern crate`
//!   renames y `#[macro_use]` no se modelan (hoy: 0 usos en el repo,
//!   edition 2021); `pub use` re-exports parcialmente cubiertos por
//!   aliases.
//! - Dos crates con el mismo lib name colisionarían en el namespace —
//!   hoy no ocurre; si ocurre, gana el primero por sort.
//! - `lib.rs` y `main.rs` del mismo crate comparten namespace: un
//!   `mod x` declarado en ambos colapsa a un solo qual (mismo
//!   comportamiento que ya tenía rust-sidecar).

use serde::Serialize;
use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use syn::visit::Visit;
use walkdir::WalkDir;

const SNAPSHOT_TTL: Duration = Duration::from_secs(600);
const MAX_FILE_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
pub struct RepoSnapshot {
    pub root: String,
    pub collected_at: String,
    pub collection_ms: u128,
    pub workspace_members: Vec<String>,
    pub rust_files: usize,
    pub rust_loc: usize,
    pub ts_files: usize,
    pub ts_loc: usize,
    pub test_files: usize,
    pub test_functions: usize,
    pub todo_markers: usize,
    pub unwrap_calls: usize,
    pub api_route_files: usize,
    pub next_pages: usize,
    pub sql_migrations: usize,
    pub markdown_docs: usize,
    pub rust_sidecar_modules_declared: Vec<String>,
    pub rust_sidecar_modules_wired: Vec<String>,
    /// Sin referencia path-cualificada pero con mención débil (token suelto
    /// fuera de comentarios). Zona gris entre wired y huérfano.
    pub rust_sidecar_modules_mentioned_only: Vec<String>,
    pub rust_sidecar_modules_orphan_candidates: Vec<String>,
}

fn repo_root() -> PathBuf {
    if let Ok(custom) = std::env::var("BYEBUT_REPO_ROOT") {
        let p = PathBuf::from(custom);
        if p.exists() {
            return p;
        }
    }
    // rust-prediction-sidecar vive directamente bajo la raíz del repo.
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."))
}

fn skip_dir(name: &str) -> bool {
    matches!(
        name,
        "target"
            | "node_modules"
            | ".git"
            | ".next"
            | "dist"
            | "build"
            | "coverage"
            | ".vercel"
            | ".turbo"
            | "out"
            | "recovery"
            | "__pycache__"
            | ".pytest_cache"
    )
}

fn is_test_file(path: &Path, name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    n.contains("_test.")
        || n.contains(".test.")
        || n.contains(".spec.")
        || n.starts_with("test_")
        || path
            .components()
            .any(|c| c.as_os_str().to_string_lossy() == "tests")
}

fn count_test_functions(content: &str) -> usize {
    content.matches("#[test]").count()
        + content.matches("#[actix_web::test]").count()
        + content.matches("#[tokio::test]").count()
}

/// Parsea `mod <name>` / `pub mod <name>` / `pub(...) mod <name>` de una
/// línea. Devuelve `(nombre, es_pub)`. Solo matchea si la línea empieza
/// con el statement (post-trim) — comentarios `// pub mod x` no matchean.
fn mod_decl(line: &str) -> Option<(String, bool)> {
    let t = line.trim();
    if let Some(rest) = t.strip_prefix("pub") {
        let mut r = rest.trim_start();
        if let Some(inner) = r.strip_prefix('(') {
            let close = inner.find(')')?;
            r = inner[close + 1..].trim_start();
        }
        return parse_mod_tail(r).map(|n| (n, true));
    }
    parse_mod_tail(t).map(|n| (n, false))
}

/// Tail común: `mod <ident>` seguido de `;`, `{` o fin de línea.
fn parse_mod_tail(t: &str) -> Option<String> {
    let after = t.strip_prefix("mod")?;
    let bytes = after.as_bytes();
    // "mod" debe estar seguido de whitespace para no morder "model", etc.
    if bytes.is_empty() || !(bytes[0] as char).is_whitespace() {
        return None;
    }
    let name: String = after
        .trim()
        .trim_end_matches(';')
        .trim_end_matches('{')
        .trim()
        .chars()
        .take_while(|c| c.is_alphanumeric() || *c == '_')
        .collect();
    if name.is_empty() {
        None
    } else {
        Some(name)
    }
}

/// Nombres de `mod` privados que NO entran al inventario (módulos de test
/// inline/files — ruido, no surface de producto). Matchea nombre exacto
/// o sufijos `_test`/`_tests` (ej. `orchestrator_tests`).
const PRIVATE_MOD_DENYLIST: &[&str] = &["tests", "test", "benches", "bench", "mocks"];

fn is_test_module_name(name: &str) -> bool {
    PRIVATE_MOD_DENYLIST.contains(&name) || name.ends_with("_test") || name.ends_with("_tests")
}

/// Declaraciones `mod` de un .rs: `(nombre, es_pub)` filtrando la denylist
/// de módulos de test privados.
fn parse_mod_declarations(content: &str) -> Vec<(String, bool)> {
    content
        .lines()
        .filter_map(mod_decl)
        .filter(|(name, is_pub)| *is_pub || !is_test_module_name(name))
        .collect()
}

/// ¿La línea es una declaración `mod` (pub o privada)? Se usa para
/// excluirla del escaneo de tokens de uso (la declaración no es referencia).
fn is_mod_decl_line(line: &str) -> bool {
    mod_decl(line).is_some()
}

/// Ruta relativa al root del repo en formato posix (`/`).
fn repo_rel_posix(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

/// Un crate Rust del workspace con fuentes inventariables.
struct CrateInfo {
    /// Dir del crate relativo al repo root, posix ("rust-sidecar",
    /// "crates/byebut-chain-node").
    #[allow(dead_code)]
    dir: String,
    /// `"<dir>/src"` — prefijo de paths relativos para module_qual_inner.
    src_prefix: String,
    /// Namespace de quals: `None` para rust-sidecar (quals legacy sin
    /// prefijo, ej. `modules::x`); `Some(lib_name)` para el resto
    /// (ej. `rust_shared_modules::fusion::dpg_engine`). El lib name se
    /// lee del Cargo.toml (`[lib] name` o `[package] name` con `-`→`_`)
    /// — así los paths cross-crate `rust_shared_modules::x` resuelven
    /// directo contra los quals namespaced.
    ns: Option<String>,
}

/// Lee el lib name de un Cargo.toml: `[lib] name` si existe, si no
/// `[package] name` con `-`→`_` (convención de Cargo para lib targets).
fn parse_lib_name(cargo_toml: &str) -> Option<String> {
    let mut section = String::new();
    let mut package_name: Option<String> = None;
    let mut lib_name: Option<String> = None;
    for line in cargo_toml.lines() {
        let t = line.trim();
        if t.starts_with('[') {
            section = t.trim_matches(|c| c == '[' || c == ']').to_string();
            continue;
        }
        let Some((k, v)) = t.split_once('=') else {
            continue;
        };
        let v = v.trim().trim_matches('"');
        match (section.as_str(), k.trim()) {
            ("lib", "name") => lib_name = Some(v.to_string()),
            ("package", "name") => package_name = Some(v.to_string()),
            _ => {}
        }
    }
    lib_name.or_else(|| package_name.map(|n| n.replace('-', "_")))
}

/// Descubre crates del workspace: cualquier `<dir>/Cargo.toml` (a la
/// profundidad que sea) cuyo `<dir>/src/` exista. El Cargo.toml raíz
/// del workspace no tiene src propio → queda excluido solo.
fn discover_crates(root: &Path) -> Vec<CrateInfo> {
    let mut out: Vec<CrateInfo> = Vec::new();
    for entry in WalkDir::new(root)
        .into_iter()
        .filter_entry(|e| !(e.file_type().is_dir() && skip_dir(&e.file_name().to_string_lossy())))
        .into_iter()
        .flatten()
    {
        let p = entry.path();
        if !entry.file_type().is_file()
            || p.file_name().map(|n| n == "Cargo.toml").unwrap_or(false) == false
        {
            continue;
        }
        let Some(dir) = p.parent() else { continue };
        let src = dir.join("src");
        if !src.is_dir() {
            continue;
        }
        let dir_rel = repo_rel_posix(root, dir);
        if dir_rel.is_empty() || dir_rel == "." {
            continue; // Cargo.toml del workspace root
        }
        let Some(content) = read_capped(p) else {
            continue;
        };
        let Some(lib) = parse_lib_name(&content) else {
            continue;
        };
        let ns = if dir_rel == "rust-sidecar" {
            None // monolito: quals legacy sin prefijo
        } else {
            Some(lib)
        };
        out.push(CrateInfo {
            dir: dir_rel.clone(),
            src_prefix: format!("{}/src", dir_rel),
            ns,
        });
    }
    out.sort_by(|a, b| a.src_prefix.cmp(&b.src_prefix));
    out
}

/// Crate dueño de un path relativo (`<dir>/src/...`), si pertenece a
/// algún crate descubierto. Matchea el src_prefix más largo primero.
fn crate_for_rel<'a>(rel: &str, crates: &'a [CrateInfo]) -> Option<&'a CrateInfo> {
    crates
        .iter()
        .filter(|k| rel.starts_with(&format!("{}/", k.src_prefix)))
        .max_by_key(|k| k.src_prefix.len())
}

/// Dado `<crate_dir>/src/a/b/mod.rs` devuelve el path calificado del
/// módulo padre `"a::b"` (SIN namespace — el ns se agrega aparte);
/// `a/b.rs` → `"a::b"`; `lib.rs`/`main.rs` → `""` (raíz del crate).
/// `src/bin/foo.rs` → `"bin::foo"` (los bins son crates aparte pero
/// sus módulos internos también son inventariable).
fn module_qual_inner(rel_posix: &str, src_prefix: &str) -> Option<String> {
    let rest = rel_posix.strip_prefix(src_prefix)?.strip_prefix('/')?;
    if rest == "bin" {
        return None;
    }
    if let Some(b) = rest.strip_prefix("bin/") {
        let no_ext = b.strip_suffix(".rs")?;
        let trimmed = no_ext.strip_suffix("/mod").unwrap_or(no_ext);
        // Stems de bin pueden tener hyphens (`headless-generator.rs`) —
        // los idents Rust no; sanitizar a `_` para que el qual sea usable.
        return Some(format!(
            "bin::{}",
            trimmed.replace('/', "::").replace('-', "_")
        ));
    }
    let no_ext = rest.strip_suffix(".rs")?;
    if no_ext == "lib" || no_ext == "main" {
        return Some(String::new());
    }
    let trimmed = no_ext.strip_suffix("/mod").unwrap_or(no_ext);
    Some(trimmed.replace('/', "::"))
}

struct ModuleDecl {
    /// Nombre calificado: `modules::blockchain::block`,
    /// `byebut_notebook::cell`, `rust_shared_modules::fusion::x`.
    qual: String,
    /// Último segmento — es el token que se busca en el código.
    leaf: String,
    /// Base de archivos propios del módulo SIN namespace:
    /// `"<crate_dir>/src/<qual interno con />"`. El check de "fuera del
    /// subárbol propio" compara paths relativos contra este base.
    own_base: String,
}

/// Recorre el `src/` de TODOS los crates descubiertos y junta todas las
/// declaraciones `mod`/`pub mod`, calificadas por el path del módulo
/// padre (+ namespace del crate cuando no es rust-sidecar).
fn collect_module_decls(root: &Path, crates: &[CrateInfo]) -> Vec<ModuleDecl> {
    let mut decls: Vec<ModuleDecl> = Vec::new();
    for krate in crates {
        let src = root.join(&krate.src_prefix);
        if !src.is_dir() {
            continue;
        }
        for entry in WalkDir::new(&src)
            .into_iter()
            .filter_entry(|e| {
                !(e.file_type().is_dir() && skip_dir(&e.file_name().to_string_lossy()))
            })
            .into_iter()
            .flatten()
        {
            let path = entry.path();
            if !entry.file_type().is_file()
                || path.extension().map(|e| e == "rs").unwrap_or(false) == false
            {
                continue;
            }
            let Some(content) = read_capped(path) else {
                continue;
            };
            let rel = repo_rel_posix(root, path);
            let Some(inner_parent) = module_qual_inner(&rel, &krate.src_prefix) else {
                continue;
            };
            // Qual display: ns ++ inner (ns=None → solo inner, legacy).
            let display_parent = match &krate.ns {
                Some(ns) if inner_parent.is_empty() => ns.clone(),
                Some(ns) => format!("{}::{}", ns, inner_parent),
                None => inner_parent.clone(),
            };
            for (name, _is_pub) in parse_mod_declarations(&content) {
                let qual = if display_parent.is_empty() {
                    name.clone()
                } else {
                    format!("{}::{}", display_parent, name)
                };
                // own_base: path interno del módulo declarado (sin ns).
                let inner_decl = if inner_parent.is_empty() {
                    name.clone()
                } else {
                    format!("{}::{}", inner_parent, name)
                };
                decls.push(ModuleDecl {
                    qual,
                    leaf: name,
                    own_base: format!("{}/{}", krate.src_prefix, inner_decl.replace("::", "/")),
                });
            }
        }
    }
    decls.sort_by(|a, b| a.qual.cmp(&b.qual));
    decls.dedup_by(|a, b| a.qual == b.qual);
    decls
}

/// ¿`path` (relativo al repo, posix) es archivo propio del módulo con
/// base `own_base` (`<crate>/src/<qual/>`)? Cubre `<base>.rs`,
/// `<base>/mod.rs` y todo `<base>/**`.
fn is_own_module_file(path: &str, own_base: &str) -> bool {
    path == format!("{}.rs", own_base)
        || path == format!("{}/mod.rs", own_base)
        || path.starts_with(&format!("{}/", own_base))
}

/// Estado persistente entre líneas para `strip_comments`.
#[derive(Default)]
struct LexState {
    /// Profundidad de `/* */` abiertos.
    block_depth: usize,
    /// `Some(n)` = dentro de raw string `r#".."#` con n `#`; `None` = no.
    raw: Option<usize>,
}

/// Quita comentarios `//` y `/* */` (anidados) de una línea de Rust y
/// BLANQUEA el contenido de strings `"..."`, raw strings `r#"..."#` y
/// chars `'x'` (los delimitadores también se reemplazan por espacios —
/// un `"foo::bar"` en un string no es código). `lits` recibe los
/// contenidos de strings normales que contienen `::` (evidencia débil:
/// paths en literales/macros no son código pero sí mención). Los
/// lifetimes `'a` NO se confunden con chars (se detecta `'x'`/`'\..'`
/// por lookahead). `br".."`/`b".."` usan las reglas de string normal
/// (edge: escapes dentro de byte-raw strings no se respetan).
/// `true` si la línea puede contener un raw string `r#*".."#*` (un `r`
/// precedido de no-ident y seguido de `#*` + `"`).
fn may_have_raw_string(line: &str) -> bool {
    let b = line.as_bytes();
    for i in 0..b.len() {
        if b[i] == b'r' {
            if i > 0 && is_ident_char(b[i - 1]) {
                continue;
            }
            let mut j = i + 1;
            while j < b.len() && b[j] == b'#' {
                j += 1;
            }
            if j < b.len() && b[j] == b'"' {
                return true;
            }
        }
    }
    false
}

/// Devuelve `Cow::Borrowed` sin allocar si la línea no tiene `/`, `"`,
/// `'` ni patrón de raw string.
fn strip_comments<'a>(line: &'a str, st: &mut LexState, lits: &mut Vec<String>) -> Cow<'a, str> {
    if st.block_depth == 0
        && st.raw.is_none()
        && !line.contains('/')
        && !line.contains('"')
        && !line.contains('\'')
        && !may_have_raw_string(line)
    {
        return Cow::Borrowed(line);
    }
    let mut out = String::with_capacity(line.len());
    let mut it = line.chars().peekable();
    let mut in_str = false;
    let mut in_char = false;
    let mut esc = false;
    let mut lit_buf = String::new();
    while let Some(c) = it.next() {
        if let Some(h) = st.raw {
            // Dentro de raw string: blanquear todo hasta `"` + h `#`.
            out.push(' ');
            lit_buf.push(c);
            if c == '"' {
                let mut look = it.clone();
                let mut ok = true;
                for _ in 0..h {
                    if look.next() != Some('#') {
                        ok = false;
                        break;
                    }
                }
                if ok {
                    for _ in 0..h {
                        it.next();
                        out.push(' ');
                        lit_buf.push('#');
                    }
                    st.raw = None;
                    // Sacar el delimitador de cierre `"#*h` del buffer.
                    let keep = lit_buf.len().saturating_sub(h + 1);
                    lit_buf.truncate(keep);
                    if lit_buf.contains("::") && lit_buf.len() <= 512 {
                        lits.push(std::mem::take(&mut lit_buf));
                    } else {
                        lit_buf.clear();
                    }
                }
            }
            continue;
        }
        if st.block_depth > 0 {
            if c == '/' && it.peek() == Some(&'*') {
                it.next();
                st.block_depth += 1;
            } else if c == '*' && it.peek() == Some(&'/') {
                it.next();
                st.block_depth -= 1;
            }
            continue;
        }
        if in_str {
            // Blancar contenido del string (incl. delimitadores de cierre;
            // el de apertura ya se blanqueó al entrar).
            out.push(' ');
            lit_buf.push(c);
            if esc {
                esc = false;
            } else if c == '\\' {
                esc = true;
            } else if c == '"' {
                in_str = false;
                lit_buf.pop(); // delimitador de cierre
                if lit_buf.contains("::") && lit_buf.len() <= 512 {
                    lits.push(std::mem::take(&mut lit_buf));
                } else {
                    lit_buf.clear();
                }
            }
            continue;
        }
        if in_char {
            out.push(' ');
            if esc {
                esc = false;
            } else if c == '\\' {
                esc = true;
            } else if c == '\'' {
                in_char = false;
            }
            continue;
        }
        match c {
            '"' => {
                in_str = true;
                lit_buf.clear();
                out.push(' ');
            }
            'r' => {
                // Raw string `r".."` / `r#".."#` / `r##".."##` — solo si
                // el char previo emitido no es ident (evita `parser".."`
                // y raw idents `r#type`).
                let prev_ident = out
                    .chars()
                    .last()
                    .map(|p| p.is_alphanumeric() || p == '_')
                    .unwrap_or(false);
                let mut look = it.clone();
                let mut h = 0usize;
                while look.peek() == Some(&'#') {
                    look.next();
                    h += 1;
                }
                if !prev_ident && look.peek() == Some(&'"') {
                    for _ in 0..h {
                        it.next();
                        out.push(' ');
                    }
                    it.next(); // '"' de apertura
                    out.push(' ');
                    out.push(' ');
                    lit_buf.clear();
                    st.raw = Some(h);
                } else {
                    out.push(c);
                }
            }
            '\'' => {
                // Char literal solo si el patrón es 'x' o '\..'; si no, es
                // un lifetime ('a, 'static) y se deja pasar normal.
                let mut look = it.clone();
                let is_char_lit = match look.next() {
                    Some('\\') => true,
                    Some(_) => look.next() == Some('\''),
                    None => false,
                };
                if is_char_lit {
                    in_char = true;
                    out.push(' ');
                } else {
                    out.push(c);
                }
            }
            '/' if it.peek() == Some(&'/') => break,
            '/' if it.peek() == Some(&'*') => {
                it.next();
                st.block_depth += 1;
            }
            _ => out.push(c),
        }
    }
    Cow::Owned(out)
}

// ==================== Path-aware module usage scan ====================

fn is_ident_start(b: u8) -> bool {
    b.is_ascii_alphabetic() || b == b'_'
}
fn is_ident_char(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}
fn is_ws(b: u8) -> bool {
    matches!(b, b' ' | b'\t' | b'\r' | 0x0b | 0x0c)
}

struct ExtractedPaths {
    /// Paths crudos `a::b::c` (>=2 segmentos, o 1 si vino de brace item).
    paths: Vec<Vec<String>>,
    /// Bases de glob `a::b::*` (sin el `*`).
    globs: Vec<Vec<String>>,
}

/// Parsea el contenido de un `::{ ... }`: items separados por comas a
/// depth 1. Devuelve los items (substrings) y la posición tras el `}`.
fn parse_brace_items(text: &str, open: usize) -> (Vec<String>, usize) {
    let b = text.as_bytes();
    let mut items = Vec::new();
    let mut depth = 0usize;
    let mut item_start = open + 1;
    let mut i = open;
    while i < b.len() {
        match b[i] {
            b'{' => {
                depth += 1;
                i += 1;
            }
            b'}' => {
                depth -= 1;
                if depth == 0 {
                    items.push(text[item_start..i].to_string());
                    return (items, i + 1);
                }
                i += 1;
            }
            b',' if depth == 1 => {
                items.push(text[item_start..i].to_string());
                item_start = i + 1;
                i += 1;
            }
            _ => i += 1,
        }
    }
    (items, b.len())
}

/// Extrae paths `a::b::c`, brace groups `a::b::{c, d::e}` (expandidos con
/// el base prefijado) y globs `a::b::*` de un fragmento de código.
/// `text` debe venir sin comentarios y con strings blanqueados.
/// Cada ident encontrado que matchee `leaf_set` se anota como weak hit.
fn extract_paths(
    text: &str,
    leaf_set: &HashSet<&str>,
    weak: &mut HashSet<String>,
) -> ExtractedPaths {
    let b = text.as_bytes();
    let mut out = ExtractedPaths {
        paths: Vec::new(),
        globs: Vec::new(),
    };
    let mut i = 0;
    while i < b.len() {
        if !is_ident_start(b[i]) {
            i += 1;
            continue;
        }
        let start = i;
        while i < b.len() && is_ident_char(b[i]) {
            i += 1;
        }
        let first = &text[start..i];
        if leaf_set.contains(first) {
            weak.insert(first.to_string());
        }
        // Intentar extender a chain `::seg`.
        let mut segs: Vec<String> = vec![first.to_string()];
        loop {
            let mut j = i;
            while j < b.len() && is_ws(b[j]) {
                j += 1;
            }
            if j + 1 >= b.len() || b[j] != b':' || b[j + 1] != b':' {
                break;
            }
            let mut k = j + 2;
            while k < b.len() && is_ws(b[k]) {
                k += 1;
            }
            if k >= b.len() {
                break;
            }
            match b[k] {
                // Turbofish `::<...>` → cortar la chain (los genéricos no
                // aportan segmentos de módulo).
                b'<' => break,
                // Glob `a::b::*` — el base también es referencia.
                b'*' => {
                    out.paths.push(segs.clone());
                    out.globs.push(segs.clone());
                    segs.clear();
                    i = k + 1;
                    break;
                }
                // Brace group `a::b::{c, d}` — el base también es referencia.
                b'{' => {
                    let base_segs = segs.clone();
                    out.paths.push(base_segs.clone());
                    segs.clear();
                    let (items, end) = parse_brace_items(text, k);
                    for item in items {
                        let item = item.trim();
                        if item.is_empty() || item == "*" {
                            continue;
                        }
                        // `x as y` → quedarse con x (el alias no se propaga).
                        let item = match item.find(" as ") {
                            Some(p) => item[..p].trim_end(),
                            None => item,
                        };
                        if item.is_empty() {
                            continue;
                        }
                        let sub = extract_paths(item, leaf_set, weak);
                        let mut item_paths = sub.paths;
                        // Item de un solo ident (`::{Foo}`): extract_paths
                        // no emite paths de 1 segmento — lo agregamos acá.
                        if item_paths.is_empty()
                            && !item.is_empty()
                            && item.bytes().all(|b| is_ident_char(b))
                        {
                            item_paths.push(vec![item.to_string()]);
                        }
                        for p in item_paths {
                            let mut full = base_segs.clone();
                            let skip = if p
                                .first()
                                .map(|s| s == "self" || s == "super")
                                .unwrap_or(false)
                            {
                                1
                            } else {
                                0
                            };
                            full.extend(p[skip..].iter().cloned());
                            if full.len() > base_segs.len() {
                                out.paths.push(full);
                            }
                        }
                        for g in sub.globs {
                            let mut full = base_segs.clone();
                            full.extend(g.iter().cloned());
                            out.globs.push(full);
                        }
                    }
                    i = end;
                    break;
                }
                _ if is_ident_start(b[k]) => {
                    let s2 = k;
                    while k < b.len() && is_ident_char(b[k]) {
                        k += 1;
                    }
                    let seg = &text[s2..k];
                    if leaf_set.contains(seg) {
                        weak.insert(seg.to_string());
                    }
                    segs.push(seg.to_string());
                    i = k;
                    continue;
                }
                _ => break,
            }
        }
        if segs.len() > 1 {
            out.paths.push(segs);
        }
    }
    out
}

/// Contexto para resolver paths. `eff_qual` = módulo efectivo = file_qual
/// + mods inline abiertos (`mod tests {`) — se computa por línea.
struct FileCtx<'a> {
    /// true si el archivo vive dentro del `src/` de un crate
    /// inventariado (cualquier crate del workspace, no solo
    /// rust-sidecar).
    in_crate: bool,
    /// Namespaces de crates estrangeiros (`rust_shared_modules`, ...).
    /// En archivos FUERA de todo crate, un path bare cuyo primer
    /// segmento sea un ns resuelve directo (los quals namespaced no
    /// colisionan con los quals sin prefijo de rust-sidecar).
    ns_set: &'a HashSet<String>,
    /// Segmentos del módulo efectivo (file + inline mods).
    eff_qual: &'a [String],
    /// Segmentos del crate root para `crate::` ("" para el lib;
    /// `bin::<stem>` para bins de src/bin/).
    crate_root: &'a [String],
    /// Aliases de imports del archivo (`use a::b as c` y últimos
    /// segmentos de `use a::b::C`) → paths candidatos resueltos.
    aliases: &'a HashMap<String, Vec<Vec<String>>>,
}

fn qual_segs(qual: &str) -> Vec<String> {
    qual.split("::")
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect()
}

fn parent_segs(eff: &[String]) -> &[String] {
    if eff.is_empty() {
        eff
    } else {
        &eff[..eff.len() - 1]
    }
}

/// Dado un path crudo extraído, produce los paths candidatos resueltos
/// (segmentos) según el contexto del archivo.
fn resolve_candidates(chain: &[String], ctx: &FileCtx) -> Vec<Vec<String>> {
    let mut out: Vec<Vec<String>> = Vec::new();
    let first = chain.first().map(|s| s.as_str()).unwrap_or("");
    // `byebut_sidecar::` resuelve desde CUALQUIER crate del workspace
    // (los quals del monolito no llevan prefijo de crate).
    if first == "byebut_sidecar" {
        if chain.len() > 1 {
            out.push(chain[1..].to_vec());
        }
        return out;
    }
    if !ctx.in_crate {
        // Archivos fuera de todo crate (tests/ de integración, build.rs,
        // scripts): `crate::`/`self::`/bare son de SU crate, no del
        // nuestro — no resolver (evita falsos wired). Excepciones:
        // aliases construidos desde `byebut_sidecar::...` y paths bare
        // que empiezan con un namespace de crate extranjero
        // (`rust_shared_modules::x` → qual namespaced, sin colisión).
        if let Some(targets) = ctx.aliases.get(first) {
            for t in targets {
                let mut v = t.clone();
                v.extend(chain[1..].iter().cloned());
                out.push(v);
            }
        }
        if ctx.ns_set.contains(first) {
            out.push(chain.to_vec());
        }
        return out;
    }
    // Alias de import: `Alias::rest` → target + rest.
    if let Some(targets) = ctx.aliases.get(first) {
        for t in targets {
            let mut v = t.clone();
            v.extend(chain[1..].iter().cloned());
            out.push(v);
        }
    }
    match first {
        "crate" => {
            let mut v = ctx.crate_root.to_vec();
            v.extend(chain[1..].iter().cloned());
            out.push(v);
        }
        "self" => {
            let mut v = ctx.eff_qual.to_vec();
            v.extend(chain[1..].iter().cloned());
            out.push(v);
        }
        "super" => {
            if !ctx.eff_qual.is_empty() {
                let mut v = parent_segs(ctx.eff_qual).to_vec();
                v.extend(chain[1..].iter().cloned());
                out.push(v);
            }
        }
        _ => {
            // Bare: probar crate-relative, self-relative (hijo) y
            // parent-relative (hermano) — las tres son plausibles según
            // el scope; solo matchea si existe qual real.
            out.push(chain.to_vec());
            if !ctx.eff_qual.is_empty() {
                let mut v = ctx.eff_qual.to_vec();
                v.extend(chain.iter().cloned());
                out.push(v);
                let mut p = parent_segs(ctx.eff_qual).to_vec();
                p.extend(chain.iter().cloned());
                out.push(p);
            }
        }
    }
    out
}

/// Neto de llaves `{`/`}` en un fragmento (strings ya blanqueados).
fn brace_net(s: &str) -> i64 {
    s.bytes().filter(|&b| b == b'{').count() as i64
        - s.bytes().filter(|&b| b == b'}').count() as i64
}

/// Busca `mod name {` en CUALQUIER posición de la línea (la línea puede
/// tener código antes). Devuelve (nombre, posición del `{`). Solo el
/// primer match — edge de dos mods inline en la misma línea no cubierto.
fn find_midline_mod(text: &str) -> Option<(String, usize)> {
    let b = text.as_bytes();
    let mut i = 0;
    while i + 3 < b.len() {
        if b[i] == b'm'
            && b[i + 1] == b'o'
            && b[i + 2] == b'd'
            && (i == 0 || !is_ident_char(b[i - 1]))
            && is_ws(b[i + 3])
        {
            let mut j = i + 3;
            while j < b.len() && is_ws(b[j]) {
                j += 1;
            }
            if j < b.len() && is_ident_start(b[j]) {
                let s = j;
                while j < b.len() && is_ident_char(b[j]) {
                    j += 1;
                }
                let name = text[s..j].to_string();
                let mut k = j;
                while k < b.len() && is_ws(b[k]) {
                    k += 1;
                }
                if k < b.len() && b[k] == b'{' {
                    return Some((name, k));
                }
            }
        }
        i += 1;
    }
    None
}

/// Separa items por `,` a profundidad de llaves 0 (respeta `{...}`
/// anidados dentro de un item).
fn split_top_commas(s: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let mut depth = 0i64;
    let mut start = 0;
    for (i, c) in s.char_indices() {
        match c {
            '{' => depth += 1,
            '}' => depth -= 1,
            ',' if depth == 0 => {
                out.push(&s[start..i]);
                start = i + 1;
            }
            _ => {}
        }
    }
    out.push(&s[start..]);
    out
}

/// `path as alias` → (path, alias?).
fn split_as(item: &str) -> (&str, Option<&str>) {
    match item.find(" as ") {
        Some(p) => (item[..p].trim(), Some(item[p + 4..].trim())),
        None => (item.trim(), None),
    }
}

fn last_seg(path: &str) -> &str {
    path.rsplit("::").next().unwrap_or(path).trim()
}

/// Resuelve un path de texto (`crate::a::b::C`) a candidatos absolutos.
/// Devuelve vacío si el texto no es un path puro de idents.
fn resolve_path_text(text: &str, ctx: &FileCtx) -> Vec<Vec<String>> {
    if !text
        .chars()
        .all(|c| c.is_alphanumeric() || c == '_' || c == ':' || c.is_whitespace())
    {
        return Vec::new();
    }
    let segs: Vec<String> = text
        .split("::")
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if segs.is_empty() {
        return Vec::new();
    }
    resolve_candidates(&segs, ctx)
}

/// Registra un item de `use` (path simple o item de brace group) en el
/// mapa de aliases: nombre visible → paths candidatos resueltos.
fn register_use_item(
    base: &str,
    item: &str,
    aliases: &mut HashMap<String, Vec<Vec<String>>>,
    ctx: &FileCtx,
) {
    let item = item
        .trim()
        .trim_end_matches(';')
        .trim_end_matches('}')
        .trim();
    if item.is_empty() || item == "*" {
        return;
    }
    let (p, alias) = split_as(item);
    let p = p.trim();
    if p.is_empty() || p == "*" {
        return;
    }
    let (name, full) = if p == "self" {
        // `use a::b::{self}` → importa `b` mismo.
        (last_seg(base).to_string(), base.to_string())
    } else {
        let name = alias
            .filter(|a| !a.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| last_seg(p).to_string());
        let full = if base.is_empty() {
            p.to_string()
        } else {
            format!("{}::{}", base, p)
        };
        (name, full)
    };
    if name.is_empty() {
        return;
    }
    let cands = resolve_path_text(&full, ctx);
    if !cands.is_empty() {
        aliases.insert(name, cands);
    }
}

/// Procesa una línea buscando declaraciones `use` (simples, con `as`,
/// brace groups `use a::b::{...}` en una línea o multilínea) y puebla
/// `aliases`. `pending` lleva el base de un brace group abierto
/// (`(base_path, brace_depth)`). El texto debe venir sin comentarios ni
/// strings. Aproximación de scope: file-level, los usos posteriores a la
/// declaración se benefician; usos anteriores no (los `use` van arriba).
fn collect_use_aliases(
    line: &str,
    aliases: &mut HashMap<String, Vec<Vec<String>>>,
    pending: &mut Option<(String, i64)>,
    in_crate: bool,
    eff_qual: &[String],
    crate_root: &[String],
    ns_set: &HashSet<String>,
) {
    // ¿Estamos dentro de un `use base::{ ...` multilínea?
    if let Some((base, mut depth)) = pending.take() {
        for item in split_top_commas(line) {
            let empty: HashMap<String, Vec<Vec<String>>> = HashMap::new();
            let ctx = FileCtx {
                in_crate,
                eff_qual,
                crate_root,
                aliases: &empty,
                ns_set,
            };
            register_use_item(&base, item, aliases, &ctx);
        }
        depth += brace_net(line);
        if depth > 0 {
            *pending = Some((base, depth));
        }
        return;
    }
    let t = line.trim();
    let path_start = if t.starts_with("use ") {
        Some(4)
    } else if t.starts_with("pub use ") {
        Some(8)
    } else if t.starts_with("pub(crate) use ") {
        Some(17)
    } else {
        None
    };
    let Some(ps) = path_start else { return };
    let rest = t[ps..].trim();
    // El `;` puede estar en otra línea (use multilínea): si no está,
    // procesar igual por si abre un brace group.
    let stmt = match rest.find(';') {
        Some(semi) => rest[..semi].trim(),
        None => rest,
    };
    let empty: HashMap<String, Vec<Vec<String>>> = HashMap::new();
    let ctx = FileCtx {
        in_crate,
        eff_qual,
        crate_root,
        aliases: &empty,
        ns_set,
    };
    if let Some(brace) = stmt.find('{') {
        let base = stmt[..brace].trim().trim_end_matches("::").trim();
        let after = &stmt[brace + 1..];
        // Items en la misma línea (hasta el `}` de cierre si está).
        for item in split_top_commas(after) {
            register_use_item(base, item, aliases, &ctx);
        }
        let depth = 1 + brace_net(after);
        if depth > 0 {
            // Brace group sigue en líneas siguientes.
            *pending = Some((base.to_string(), depth));
        }
    } else {
        register_use_item("", stmt, aliases, &ctx);
    }
}

/// Resultado del escaneo de uso de un archivo .rs.
struct FileScan {
    /// Índices de decls referenciados por paths resueltos (strong).
    used: HashSet<usize>,
    /// Bases de glob `a::b::*` ya resueltas a segmentos absolutos.
    globs: Vec<Vec<String>>,
    /// Leaves con mención débil (tokens sueltos, literales, paths en
    /// macros que no resolvieron a un módulo declarado).
    weak: HashSet<String>,
}

/// Scanner sobre AST real (`syn`): paths en exprs/tipos/patrones, `use`
/// trees exactos (grupos anidados, renames, globs), mods inline
/// estructurales, y token streams de macros. Sin heurísticas de llaves
/// ni strings — el lexer de syn ya resolvió comentarios/literales.
struct SynFileScanner<'a> {
    in_crate: bool,
    ns_set: &'a HashSet<String>,
    crate_root: &'a [String],
    /// Módulo actual = file_qual + mods inline abiertos (structural).
    module_path: Vec<String>,
    /// Aliases de `use` del archivo (nombre → paths candidatos).
    aliases: HashMap<String, Vec<Vec<String>>>,
    qual_index: &'a HashMap<Vec<String>, usize>,
    leaf_set: &'a HashSet<&'a str>,
    scan: FileScan,
}

impl<'a> SynFileScanner<'a> {
    fn new(
        in_crate: bool,
        ns_set: &'a HashSet<String>,
        crate_root: &'a [String],
        base_qual: &[String],
        qual_index: &'a HashMap<Vec<String>, usize>,
        leaf_set: &'a HashSet<&'a str>,
    ) -> Self {
        Self {
            in_crate,
            ns_set,
            crate_root,
            module_path: base_qual.to_vec(),
            aliases: HashMap::new(),
            qual_index,
            leaf_set,
            scan: FileScan {
                used: HashSet::new(),
                globs: Vec::new(),
                weak: HashSet::new(),
            },
        }
    }

    /// Resuelve un path crudo y marca los quals matcheados como usados.
    fn record_path(&mut self, chain: Vec<String>) {
        let ctx = file_ctx(
            self.in_crate,
            &self.module_path,
            self.crate_root,
            &self.aliases,
            self.ns_set,
        );
        for cand in resolve_candidates(&chain, &ctx) {
            for k in 1..=cand.len() {
                if let Some(&did) = self.qual_index.get(&cand[..k]) {
                    self.scan.used.insert(did);
                }
            }
        }
        for seg in &chain {
            if self.leaf_set.contains(seg.as_str()) {
                self.scan.weak.insert(seg.clone());
            }
        }
    }

    /// Import `use base::item` → marca la ruta como usada y registra el
    /// nombre visible (alias o último segmento) → candidatos resueltos.
    fn register_import(&mut self, full: &[String], visible_name: &str) {
        let ctx = file_ctx(
            self.in_crate,
            &self.module_path,
            self.crate_root,
            &self.aliases,
            self.ns_set,
        );
        let cands = resolve_candidates(full, &ctx);
        for cand in &cands {
            for k in 1..=cand.len() {
                if let Some(&did) = self.qual_index.get(&cand[..k]) {
                    self.scan.used.insert(did);
                }
            }
        }
        if !cands.is_empty() && !visible_name.is_empty() {
            self.aliases.insert(visible_name.to_string(), cands);
        }
    }

    /// Recorre un `UseTree` acumulando el path base.
    fn use_tree(&mut self, tree: &syn::UseTree, base: &mut Vec<String>) {
        match tree {
            syn::UseTree::Path(p) => {
                base.push(p.ident.to_string());
                self.use_tree(&p.tree, base);
                base.pop();
            }
            syn::UseTree::Name(n) => {
                let mut full = base.clone();
                full.push(n.ident.to_string());
                let name = n.ident.to_string();
                self.register_import(&full, &name);
            }
            syn::UseTree::Rename(r) => {
                let mut full = base.clone();
                full.push(r.ident.to_string());
                let name = r.rename.to_string();
                self.register_import(&full, &name);
            }
            syn::UseTree::Glob(_) => {
                if !base.is_empty() {
                    self.record_path(base.clone());
                    let ctx = file_ctx(
                        self.in_crate,
                        &self.module_path,
                        self.crate_root,
                        &self.aliases,
                        self.ns_set,
                    );
                    for cand in resolve_candidates(base, &ctx) {
                        self.scan.globs.push(cand);
                    }
                }
            }
            syn::UseTree::Group(g) => {
                for t in &g.items {
                    self.use_tree(t, base);
                }
            }
        }
    }

    /// Escanea un TokenStream de macro buscando chains `a::b` y literales
    /// con `::` (evidencia débil). Los grupos `(...)`/`[...]`/`{...}` se
    /// recorren recursivamente.
    fn scan_macro_tokens(&mut self, tokens: &proc_macro2::TokenStream) {
        let trees: Vec<proc_macro2::TokenTree> = tokens.clone().into_iter().collect();
        let mut segs: Vec<String> = Vec::new();
        let mut expect_seg = false;
        let mut i = 0;
        while i < trees.len() {
            match &trees[i] {
                proc_macro2::TokenTree::Ident(id) => {
                    if expect_seg || segs.is_empty() {
                        segs.push(id.to_string());
                    } else {
                        self.emit_chain(&mut segs);
                        segs.push(id.to_string());
                    }
                    expect_seg = false;
                    i += 1;
                }
                proc_macro2::TokenTree::Punct(p) => {
                    let is_colon2 = p.as_char() == ':'
                        && i + 1 < trees.len()
                        && matches!(&trees[i + 1], proc_macro2::TokenTree::Punct(p2) if p2.as_char() == ':');
                    if is_colon2 {
                        expect_seg = true;
                        i += 2;
                    } else {
                        self.emit_chain(&mut segs);
                        expect_seg = false;
                        i += 1;
                    }
                }
                proc_macro2::TokenTree::Literal(lit) => {
                    let s = lit.to_string();
                    if s.contains("::") {
                        for part in s.split("::") {
                            let p = part.trim_matches(|c| c == '"' || c == '\'');
                            if self.leaf_set.contains(p) {
                                self.scan.weak.insert(p.to_string());
                            }
                        }
                    }
                    self.emit_chain(&mut segs);
                    expect_seg = false;
                    i += 1;
                }
                proc_macro2::TokenTree::Group(g) => {
                    self.scan_macro_tokens(&g.stream());
                    self.emit_chain(&mut segs);
                    expect_seg = false;
                    i += 1;
                }
            }
        }
        self.emit_chain(&mut segs);
    }

    fn emit_chain(&mut self, segs: &mut Vec<String>) {
        if segs.len() >= 2 {
            let chain = std::mem::take(segs);
            self.record_path(chain);
        } else {
            segs.clear();
        }
    }
}

impl<'ast, 'a> Visit<'ast> for SynFileScanner<'a> {
    /// `mod name { ... }` inline → entra al module_path mientras se
    /// visitan sus items (structural, sin brace counting). `mod name;`
    /// es declaración file-level → no es uso, no se desciende.
    fn visit_item_mod(&mut self, node: &'ast syn::ItemMod) {
        if let Some((_, items)) = &node.content {
            self.module_path.push(node.ident.to_string());
            for item in items {
                self.visit_item(item);
            }
            self.module_path.pop();
        }
    }

    /// `use` → aliases + marca de la ruta importada como uso.
    fn visit_item_use(&mut self, node: &'ast syn::ItemUse) {
        let mut base = Vec::new();
        self.use_tree(&node.tree, &mut base);
    }

    /// Todo `syn::Path` (exprs, tipos, patrones, qself, macro paths,
    /// attrs Meta::Path vía visit_meta default).
    fn visit_path(&mut self, path: &'ast syn::Path) {
        let chain: Vec<String> = path.segments.iter().map(|s| s.ident.to_string()).collect();
        if chain.len() >= 2 {
            self.record_path(chain);
        } else if let Some(seg) = chain.first() {
            if self.leaf_set.contains(seg.as_str()) {
                self.scan.weak.insert(seg.clone());
            }
        }
        // Genéricos pueden contener paths: `Vec<crate::x::Y>`.
        for seg in &path.segments {
            if let syn::PathArguments::AngleBracketed(args) = &seg.arguments {
                for arg in &args.args {
                    self.visit_generic_argument(arg);
                }
            }
        }
    }

    /// `mac!()` / `mac::path!()` → path + token stream.
    fn visit_macro(&mut self, mac: &'ast syn::Macro) {
        self.visit_path(&mac.path);
        self.scan_macro_tokens(&mac.tokens);
    }

    /// Atributos con tokens (`#[derive(...)]`, `#[route(...)]`) — los
    /// paths dentro de Meta::List no son AST, se escanean como tokens.
    fn visit_meta(&mut self, meta: &'ast syn::Meta) {
        if let syn::Meta::List(list) = meta {
            self.scan_macro_tokens(&list.tokens);
        }
        syn::visit::visit_meta(self, meta);
    }

    /// Literales string: evidencia débil — un `"rule_engine"` o un
    /// `"a::b::leaf"` en un literal no es código pero sí mención.
    /// Cada segmento separado por `::` (o el literal entero) que matchee
    /// un leaf de módulo declarado → weak.
    fn visit_lit(&mut self, lit: &'ast syn::Lit) {
        if let syn::Lit::Str(s) = lit {
            let v = s.value();
            if v.contains("::") {
                for part in v.split("::") {
                    let p = part.trim();
                    if self.leaf_set.contains(p) {
                        self.scan.weak.insert(p.to_string());
                    }
                }
            } else {
                let p = v.trim();
                if self.leaf_set.contains(p) {
                    self.scan.weak.insert(p.to_string());
                }
            }
        }
    }
}

/// FileCtx armado campo a campo (evita un método `&self` que congelaría
/// todo el scanner mientras se mutan `used`/`aliases`).
fn file_ctx<'x>(
    in_crate: bool,
    eff_qual: &'x [String],
    crate_root: &'x [String],
    aliases: &'x HashMap<String, Vec<Vec<String>>>,
    ns_set: &'x HashSet<String>,
) -> FileCtx<'x> {
    FileCtx {
        in_crate,
        eff_qual,
        crate_root,
        aliases,
        ns_set,
    }
}

/// Escanea un archivo con el parser real. Devuelve FileScan.
fn scan_file_syn(
    ast: &syn::File,
    in_crate: bool,
    ns_set: &HashSet<String>,
    crate_root: &[String],
    base_qual: &[String],
    qual_index: &HashMap<Vec<String>, usize>,
    leaf_set: &HashSet<&str>,
) -> FileScan {
    let mut scanner = SynFileScanner::new(
        in_crate, ns_set, crate_root, base_qual, qual_index, leaf_set,
    );
    scanner.visit_file(ast);
    scanner.scan
}

/// FALLBACK: scanner de líneas (lexer propio) para archivos .rs que
/// `syn::parse_file` no puede parsear. Misma semántica: paths resueltos
/// → used, globs → globs, tokens/literales sueltos → weak.
#[allow(clippy::too_many_arguments)]
fn scan_file_lines(
    c: &str,
    in_crate: bool,
    ns_set: &HashSet<String>,
    base_qual: &[String],
    crate_root: &[String],
    qual_index: &HashMap<Vec<String>, usize>,
    leaf_set: &HashSet<&str>,
    decls: &[ModuleDecl],
) -> FileScan {
    let mut brace_depth = 0i64;
    let mut lex = LexState::default();
    // (nombre, marker): el mod está abierto mientras brace_depth > marker.
    let mut inline_stack: Vec<(String, i64)> = Vec::new();
    let mut inline_names: Vec<String> = Vec::new();
    let mut used: HashSet<usize> = HashSet::new();
    let mut resolved_globs: Vec<Vec<String>> = Vec::new();
    let mut weak_hits: HashSet<String> = HashSet::new();
    // Aliases de `use` del archivo (nombre → paths candidatos resueltos)
    // y brace group multilínea.
    let mut aliases: HashMap<String, Vec<Vec<String>>> = HashMap::new();
    let mut pending_use: Option<(String, i64)> = None;
    // Literales con `::` (paths en strings/macros) — evidencia débil,
    // se procesan al final del archivo.
    let mut lits: Vec<String> = Vec::new();
    for line in c.lines() {
        let cleaned = strip_comments(line, &mut lex, &mut lits);
        let opens = cleaned.bytes().filter(|&b| b == b'{').count() as i64;
        let closes = cleaned.bytes().filter(|&b| b == b'}').count() as i64;
        let net = opens - closes;
        if is_mod_decl_line(line) {
            if let Some((mname, _)) = mod_decl(line) {
                if cleaned.contains('{') {
                    inline_stack.push((mname.clone(), brace_depth));
                    inline_names.push(mname);
                }
            }
            brace_depth += net;
            while inline_stack
                .last()
                .map(|&(_, m)| brace_depth <= m)
                .unwrap_or(false)
            {
                inline_stack.pop();
                inline_names.pop();
            }
            continue;
        }
        // `mod name {` a mitad de línea (hay código antes): el marker es
        // la profundidad justo antes de su `{`.
        if cleaned.contains("mod") {
            if let Some((mname, bpos)) = find_midline_mod(&cleaned) {
                let marker = brace_depth + brace_net(&cleaned[..bpos]);
                inline_stack.push((mname.clone(), marker));
                inline_names.push(mname);
            }
        }
        brace_depth += net;
        while inline_stack
            .last()
            .map(|&(_, m)| brace_depth <= m)
            .unwrap_or(false)
        {
            inline_stack.pop();
            inline_names.pop();
        }
        // Módulo efectivo = file_qual + inline mods.
        let mut eff: Vec<String> = if in_crate {
            base_qual.to_vec()
        } else {
            Vec::new()
        };
        if in_crate {
            for n in &inline_names {
                eff.push(n.clone());
            }
        }
        // Aliases de `use` (simple, `as`, braces — incluso multilínea
        // vía pending_use). Va antes de construir ctx para no mezclar
        // &mut aliases con el &aliases del ctx.
        collect_use_aliases(
            &cleaned,
            &mut aliases,
            &mut pending_use,
            in_crate,
            &eff,
            crate_root,
            ns_set,
        );
        let ctx = FileCtx {
            in_crate,
            eff_qual: &eff,
            crate_root,
            aliases: &aliases,
            ns_set,
        };
        if !cleaned.contains("::") {
            // Sin paths posibles: solo weak scan.
            for tok in cleaned.split(|ch: char| !(ch.is_alphanumeric() || ch == '_')) {
                if leaf_set.contains(tok) {
                    weak_hits.insert(tok.to_string());
                }
            }
            continue;
        }
        let ext = extract_paths(&cleaned, leaf_set, &mut weak_hits);
        for raw in &ext.paths {
            for cand in resolve_candidates(raw, &ctx) {
                for k in 1..=cand.len() {
                    if let Some(&did) = qual_index.get(&cand[..k]) {
                        used.insert(did);
                    }
                }
            }
        }
        for g in &ext.globs {
            for cand in resolve_candidates(g, &ctx) {
                resolved_globs.push(cand);
            }
        }
    }
    // Literales con `::` (strings/macros): evidencia débil — resuelven
    // paths pero solo marcan mentioned_only, nunca wired.
    if !lits.is_empty() {
        let lit_ctx = FileCtx {
            in_crate,
            eff_qual: base_qual,
            crate_root,
            aliases: &aliases,
            ns_set,
        };
        for lit in lits.drain(..) {
            let ext = extract_paths(&lit, leaf_set, &mut weak_hits);
            for raw in &ext.paths {
                for cand in resolve_candidates(raw, &lit_ctx) {
                    for k in 1..=cand.len() {
                        if let Some(&did) = qual_index.get(&cand[..k]) {
                            weak_hits.insert(decls[did].leaf.clone());
                        }
                    }
                }
            }
        }
    }
    FileScan {
        used,
        globs: resolved_globs,
        weak: weak_hits,
    }
}

fn read_capped(path: &Path) -> Option<String> {
    let meta = std::fs::metadata(path).ok()?;
    if meta.len() > MAX_FILE_BYTES {
        return None;
    }
    std::fs::read_to_string(path).ok()
}

pub fn collect() -> RepoSnapshot {
    let started = Instant::now();
    let root = repo_root();

    let mut snap = RepoSnapshot {
        root: root.display().to_string(),
        collected_at: chrono::Utc::now().to_rfc3339(),
        collection_ms: 0,
        workspace_members: Vec::new(),
        rust_files: 0,
        rust_loc: 0,
        ts_files: 0,
        ts_loc: 0,
        test_files: 0,
        test_functions: 0,
        todo_markers: 0,
        unwrap_calls: 0,
        api_route_files: 0,
        next_pages: 0,
        sql_migrations: 0,
        markdown_docs: 0,
        rust_sidecar_modules_declared: Vec::new(),
        rust_sidecar_modules_wired: Vec::new(),
        rust_sidecar_modules_mentioned_only: Vec::new(),
        rust_sidecar_modules_orphan_candidates: Vec::new(),
    };

    // Workspace members desde el Cargo.toml raíz.
    // Formatos soportados: `members = [` multilínea y `members = ["a", "b"]` inline.
    if let Some(toml) = read_capped(&root.join("Cargo.toml")) {
        let mut in_members = false;
        for line in toml.lines() {
            let t = line.trim();
            if t.starts_with('[') && t.ends_with(']') && !t.contains('=') {
                in_members = false;
                continue;
            }
            if !in_members {
                if t.starts_with("members") && t.contains('[') {
                    // Parte inline: members = ["a", "b"] — si el array
                    // cierra en la misma línea no entramos en modo lista.
                    if let Some(bracket) = t.find('[') {
                        let inner = &t[bracket + 1..];
                        for part in inner.split(|c| c == '"' || c == ',' || c == ']') {
                            let m = part.trim().trim_end_matches('/');
                            if !m.is_empty() && !m.contains(' ') {
                                snap.workspace_members.push(m.to_string());
                            }
                        }
                        in_members = !inner.contains(']');
                    }
                }
                continue;
            }
            // Dentro del array multilínea: extraer strings entre comillas.
            let mut chars = t.chars();
            while let Some(c) = chars.next() {
                if c == '"' {
                    let mut name = String::new();
                    for c2 in chars.by_ref() {
                        if c2 == '"' {
                            break;
                        }
                        name.push(c2);
                    }
                    let name = name.trim_end_matches('/');
                    if !name.is_empty() {
                        snap.workspace_members.push(name.to_string());
                    }
                }
            }
            if t.contains(']') {
                in_members = false;
            }
        }
        snap.workspace_members.sort();
        snap.workspace_members.dedup();
    }

    // Inventario de módulos: TODOS los `mod`/`pub mod` del `src/` de
    // TODOS los crates del workspace. rust-sidecar queda sin prefijo
    // (quals legacy `modules::x`); el resto se califica con su lib
    // name (`rust_shared_modules::fusion::x`) — los paths cross-crate
    // por lib name resuelven directo.
    let crates = discover_crates(&root);
    let decls = collect_module_decls(&root, &crates);
    // Namespaces de crates extranjeros — en archivos fuera de todo
    // crate, un path bare que empieza con uno de estos resuelve.
    let ns_set: HashSet<String> = crates.iter().filter_map(|k| k.ns.clone()).collect();
    let leaf_set: HashSet<&str> = decls.iter().map(|d| d.leaf.as_str()).collect();
    // Índice qual-segments → decl idx para resolución de paths.
    let decl_segs: Vec<Vec<String>> = decls.iter().map(|d| qual_segs(&d.qual)).collect();
    let qual_index: HashMap<Vec<String>, usize> = decl_segs
        .iter()
        .enumerate()
        .map(|(i, s)| (s.clone(), i))
        .collect();

    // Evidencia de uso: para cada archivo .rs leído en el walk general,
    // paths resueltos que matchean quals (strong) + leaf idents sueltos
    // (weak/mentioned). Se guarda path índice → permite excluir el
    // subárbol propio al clasificar.
    let mut rs_file_paths: Vec<String> = Vec::new();
    let mut qual_usage: HashMap<usize, HashSet<usize>> = HashMap::new();
    let mut weak_usage: HashMap<String, HashSet<usize>> = HashMap::new();

    // Walk general del repo.
    let mut seen_pages = HashSet::new();
    for entry in WalkDir::new(&root)
        .into_iter()
        .filter_entry(|e| !(e.file_type().is_dir() && skip_dir(&e.file_name().to_string_lossy())))
        .into_iter()
        .flatten()
    {
        let path = entry.path();
        if !entry.file_type().is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        let ext = path
            .extension()
            .map(|e| e.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default();

        match ext.as_str() {
            "rs" => {
                snap.rust_files += 1;
                if let Some(c) = read_capped(path) {
                    snap.rust_loc += c.lines().count();
                    snap.todo_markers += c.matches("TODO").count() + c.matches("FIXME").count();
                    snap.unwrap_calls +=
                        c.matches(".unwrap()").count() + c.matches(".expect(").count();
                    if is_test_file(path, &name) {
                        snap.test_files += 1;
                        snap.test_functions += count_test_functions(&c);
                    }
                    // Paths de uso de módulos declarados (una pasada por
                    // archivo, comentarios/strings removidos, paths
                    // resueltos contra el contexto del archivo).
                    if !leaf_set.is_empty() {
                        let rel = repo_rel_posix(&root, path);
                        let idx = rs_file_paths.len();
                        rs_file_paths.push(rel.clone());
                        let krate = crate_for_rel(&rel, &crates);
                        let in_crate = krate.is_some();
                        let file_inner = krate.and_then(|k| module_qual_inner(&rel, &k.src_prefix));
                        // Qual efectivo = ns del crate ++ qual interno.
                        // (ns=None para rust-sidecar → solo inner, igual
                        // que antes.)
                        let mut base_qual: Vec<String> =
                            krate.and_then(|k| k.ns.clone()).into_iter().collect();
                        if let Some(inner) = &file_inner {
                            base_qual.extend(qual_segs(inner));
                        }
                        // crate:: dentro de un bin resuelve a la RAÍZ del
                        // bin (`[ns::]bin::<stem del .rs directo bajo
                        // bin/>`), no al file_qual profundo del archivo.
                        let crate_root: Vec<String> = {
                            let mut r: Vec<String> =
                                krate.and_then(|k| k.ns.clone()).into_iter().collect();
                            if let Some(k) = krate {
                                if let Some(rest) =
                                    rel.strip_prefix(&format!("{}/bin/", k.src_prefix))
                                {
                                    if let Some(stem) = rest.split('/').next() {
                                        r.push("bin".to_string());
                                        r.push(stem.trim_end_matches(".rs").replace('-', "_"));
                                    }
                                }
                            }
                            r
                        };
                        // Scanner primario: parser AST real (syn) — use
                        // trees exactos, mods inline estructurales, paths
                        // en exprs/tipos/patrones y tokens de macros.
                        // Fallback: scanner de líneas para archivos que
                        // no parsean.
                        let scan = match syn::parse_file(&c) {
                            Ok(ast) => scan_file_syn(
                                &ast,
                                in_crate,
                                &ns_set,
                                &crate_root,
                                &base_qual,
                                &qual_index,
                                &leaf_set,
                            ),
                            Err(_) => scan_file_lines(
                                &c,
                                in_crate,
                                &ns_set,
                                &base_qual,
                                &crate_root,
                                &qual_index,
                                &leaf_set,
                                &decls,
                            ),
                        };
                        let mut used = scan.used;
                        // Globs `use a::b::*` → todos los quals descendientes.
                        for g in &scan.globs {
                            for (didx, dsegs) in decl_segs.iter().enumerate() {
                                if dsegs.len() > g.len() && dsegs.starts_with(g) {
                                    used.insert(didx);
                                }
                            }
                        }
                        for u in used {
                            qual_usage.entry(u).or_insert_with(HashSet::new).insert(idx);
                        }
                        for w in scan.weak {
                            weak_usage.entry(w).or_insert_with(HashSet::new).insert(idx);
                        }
                    }
                }
            }
            "ts" | "tsx" | "js" | "jsx" => {
                let is_ts = ext == "ts" || ext == "tsx";
                if is_ts {
                    snap.ts_files += 1;
                }
                if let Some(c) = read_capped(path) {
                    if is_ts {
                        snap.ts_loc += c.lines().count();
                    }
                    snap.todo_markers += c.matches("TODO").count() + c.matches("FIXME").count();
                    if is_test_file(path, &name)
                        || name.ends_with(".test.ts")
                        || name.ends_with(".spec.ts")
                    {
                        snap.test_files += 1;
                    }
                    // Rutas Express: archivos bajo server/routes.
                    if path
                        .to_string_lossy()
                        .replace('\\', "/")
                        .contains("/server/routes/")
                    {
                        snap.api_route_files += 1;
                    }
                    // Páginas Next.js: page.tsx/page.tsx bajo src/app (dedup por dir).
                    if (name == "page.tsx" || name == "page.ts")
                        && path.to_string_lossy().replace('\\', "/").contains("/app/")
                    {
                        if let Some(parent) = path.parent() {
                            seen_pages.insert(parent.to_path_buf());
                        }
                    }
                }
            }
            "sql" => {
                let s = path.to_string_lossy().replace('\\', "/");
                if s.contains("/migrations/") || s.contains("/migration/") {
                    snap.sql_migrations += 1;
                }
            }
            "md" => snap.markdown_docs += 1,
            _ => {}
        }
    }
    snap.next_pages = seen_pages.len();

    // Clasificación: wired = path resuelto (prefijo de qual) fuera del
    // subárbol propio; mentioned_only = solo leaf ident suelto fuera del
    // subárbol; orphan = ninguna evidencia fuera del subárbol.
    let hits_outside = |map: &HashMap<usize, HashSet<usize>>, didx: usize, own_base: &str| {
        map.get(&didx)
            .map(|set| {
                set.iter()
                    .any(|&i| !is_own_module_file(&rs_file_paths[i], own_base))
            })
            .unwrap_or(false)
    };
    let weak_outside = |leaf: &str, own_base: &str| {
        weak_usage
            .get(leaf)
            .map(|set| {
                set.iter()
                    .any(|&i| !is_own_module_file(&rs_file_paths[i], own_base))
            })
            .unwrap_or(false)
    };
    for (i, d) in decls.iter().enumerate() {
        snap.rust_sidecar_modules_declared.push(d.qual.clone());
        if hits_outside(&qual_usage, i, &d.own_base) {
            snap.rust_sidecar_modules_wired.push(d.qual.clone());
        } else if weak_outside(&d.leaf, &d.own_base) {
            snap.rust_sidecar_modules_mentioned_only
                .push(d.qual.clone());
        } else {
            snap.rust_sidecar_modules_orphan_candidates
                .push(d.qual.clone());
        }
    }
    snap.rust_sidecar_modules_declared.sort();
    snap.rust_sidecar_modules_wired.sort();
    snap.rust_sidecar_modules_mentioned_only.sort();
    snap.rust_sidecar_modules_orphan_candidates.sort();

    snap.collection_ms = started.elapsed().as_millis();
    snap
}

static CACHE: Mutex<Option<(Instant, RepoSnapshot)>> = Mutex::new(None);

/// Snapshot cacheado (TTL 10 min). Bloqueante — en handlers async usar
/// `tokio::task::spawn_blocking`.
pub fn snapshot() -> RepoSnapshot {
    {
        let guard = CACHE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((ts, snap)) = guard.as_ref() {
            if ts.elapsed() < SNAPSHOT_TTL {
                return snap.clone();
            }
        }
    }
    let snap = collect();
    let mut guard = CACHE.lock().unwrap_or_else(|e| e.into_inner());
    *guard = Some((Instant::now(), snap.clone()));
    snap
}

/// Digest compacto del snapshot para prompts LLM (~2-3KB).
pub fn digest(snap: &RepoSnapshot) -> String {
    let mut d = String::new();
    d.push_str(&format!(
        "REPO: {}\nWorkspace members ({}): {}\n",
        snap.root,
        snap.workspace_members.len(),
        snap.workspace_members.join(", ")
    ));
    d.push_str(&format!(
        "Código: {} archivos .rs ({} líneas), {} archivos .ts/.tsx ({} líneas)\n",
        snap.rust_files, snap.rust_loc, snap.ts_files, snap.ts_loc
    ));
    d.push_str(&format!(
        "Tests: {} archivos, {} funciones de test | TODO/FIXME: {} | unwrap/expect en Rust: {}\n",
        snap.test_files, snap.test_functions, snap.todo_markers, snap.unwrap_calls
    ));
    d.push_str(&format!(
        "Superficies: {} rutas Express, {} páginas Next.js, {} migraciones SQL, {} docs .md\n",
        snap.api_route_files, snap.next_pages, snap.sql_migrations, snap.markdown_docs
    ));
    d.push_str(&format!(
        "Módulos Rust del workspace (todos los crates, nombres calificados): {} | con referencia path fuera de su árbol: {} | solo mención débil: {} | sin evidencia externa (huérfanos candidatos): {}\n",
        snap.rust_sidecar_modules_declared.len(),
        snap.rust_sidecar_modules_wired.len(),
        snap.rust_sidecar_modules_mentioned_only.len(),
        snap.rust_sidecar_modules_orphan_candidates.len()
    ));
    if !snap.rust_sidecar_modules_orphan_candidates.is_empty() {
        let list: Vec<&str> = snap
            .rust_sidecar_modules_orphan_candidates
            .iter()
            .take(40)
            .map(|s| s.as_str())
            .collect();
        d.push_str(&format!("Sin evidencia externa: {}\n", list.join(", ")));
    }
    if snap.rust_loc + snap.ts_loc > 0 {
        let test_ratio = if snap.rust_files + snap.ts_files > 0 {
            snap.test_files as f64 / (snap.rust_files + snap.ts_files) as f64
        } else {
            0.0
        };
        d.push_str(&format!(
            "Ratio archivos de test / código: {:.3}\n",
            test_ratio
        ));
    }
    d
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snapshot_covers_all_src_trees_with_qualified_names() {
        let snap = collect();
        assert!(!snap.rust_sidecar_modules_declared.is_empty());
        // Nombres calificados: todo entry tiene el formato árbol::mod o es
        // top-level del crate (lib.rs). Debe haber árboles fuera de modules/.
        assert!(
            snap.rust_sidecar_modules_declared
                .iter()
                .any(|m| m.starts_with("modules::")),
            "debería incluir módulos de modules/ calificados"
        );
        assert!(
            snap.rust_sidecar_modules_declared
                .iter()
                .any(|m| !m.starts_with("modules::") && m.contains("::")),
            "debería incluir submódulos de otros árboles (byebut_notebook::, api::, swarm::, ...)"
        );
        // Partición completa: wired + mentioned_only + orphan == declared.
        assert_eq!(
            snap.rust_sidecar_modules_wired.len()
                + snap.rust_sidecar_modules_mentioned_only.len()
                + snap.rust_sidecar_modules_orphan_candidates.len(),
            snap.rust_sidecar_modules_declared.len()
        );
    }

    #[test]
    fn internal_cross_module_usage_counts_as_wired() {
        // Regresión del falso huérfano: sentient_architect.rs hace
        // `use crate::modules::context_analyzer::ContextAnalyzer` — antes
        // el corpus era solo main/lib/api y quedaban como huérfanos.
        let snap = collect();
        for m in ["modules::context_analyzer", "modules::typescript_analyzer"] {
            assert!(
                snap.rust_sidecar_modules_wired.iter().any(|w| w == m),
                "{m} debería estar wired (uso interno verificado en sentient_architect)"
            );
            assert!(
                !snap
                    .rust_sidecar_modules_orphan_candidates
                    .iter()
                    .any(|o| o == m),
                "{m} no debería ser huérfano candidato"
            );
        }
    }

    #[test]
    fn mod_decl_parser_handles_pub_and_private() {
        assert_eq!(mod_decl("pub mod foo;"), Some(("foo".to_string(), true)));
        assert_eq!(mod_decl("pub mod foo {"), Some(("foo".to_string(), true)));
        assert_eq!(
            mod_decl("pub(crate) mod bar;"),
            Some(("bar".to_string(), true))
        );
        assert_eq!(
            mod_decl("  pub  mod   baz ;"),
            Some(("baz".to_string(), true))
        );
        assert_eq!(
            mod_decl("mod private;"),
            Some(("private".to_string(), false))
        );
        assert_eq!(mod_decl("pub use foo::bar;"), None);
        assert_eq!(mod_decl("// pub mod commented;"), None);
        assert_eq!(mod_decl("pub model thing;"), None);
        assert_eq!(mod_decl("let mode = 1;"), None);
    }

    #[test]
    fn strip_comments_handles_line_block_strings_lifetimes() {
        let mut lex = LexState::default();
        let mut lits = Vec::new();
        // // y /* */ fuera de strings
        assert_eq!(
            strip_comments("let x = 1; // foo::bar comment", &mut lex, &mut lits),
            "let x = 1; "
        );
        assert_eq!(
            strip_comments("a /* foo::bar */ + b", &mut lex, &mut lits),
            "a  + b"
        );
        // // dentro de string no corta, y el string se blanquea
        // ("http://x" = 11 chars → 11 espacios)
        let cleaned_str = strip_comments(r#"let u = "http://x"; // tail"#, &mut lex, &mut lits);
        assert!(!cleaned_str.contains("http"));
        assert!(cleaned_str.contains("let u ="));
        assert!(cleaned_str.trim_end().ends_with(';'));
        // lifetimes no son char literals
        assert_eq!(
            strip_comments("fn f<'a>(x: &'a str) -> &'a str", &mut lex, &mut lits),
            "fn f<'a>(x: &'a str) -> &'a str"
        );
        // char literal se blanquea ('/': 3 chars → 3 espacios)
        assert_eq!(
            strip_comments("let c = '/'; // gone", &mut lex, &mut lits),
            "let c =    ; "
        );
        // bloque multilínea
        let mut lex2 = LexState::default();
        assert_eq!(
            strip_comments("code /* start", &mut lex2, &mut lits),
            "code "
        );
        assert_eq!(
            strip_comments("foo::bar inside block", &mut lex2, &mut lits),
            ""
        );
        assert_eq!(strip_comments("end */ more", &mut lex2, &mut lits), " more");
        assert_eq!(lex2.block_depth, 0);
    }

    #[test]
    fn strip_comments_blanks_raw_strings_and_collects_literals() {
        let mut lex = LexState::default();
        let mut lits = Vec::new();
        // Raw string con :: → blanqueado, contenido va a lits (evidencia débil).
        let c = strip_comments(
            r##"let s = r#"crate::modules::foo"#; use real::path;"##,
            &mut lex,
            &mut lits,
        );
        assert!(!c.contains("crate::modules"));
        assert!(c.contains("use real::path"));
        assert!(lits.iter().any(|l| l.contains("crate::modules::foo")));
        // Raw string multilínea: la línea del medio no tiene comillas.
        let mut lex2 = LexState::default();
        let mut lits2 = Vec::new();
        strip_comments("let s = r#\"first", &mut lex2, &mut lits2);
        let mid = strip_comments("sin comillas aca foo::bar", &mut lex2, &mut lits2);
        assert_eq!(mid.trim(), "");
        strip_comments("last\"#;", &mut lex2, &mut lits2);
        assert!(lex2.raw.is_none());
        // String normal con :: → a lits; sin :: → no.
        let mut lex3 = LexState::default();
        let mut lits3 = Vec::new();
        strip_comments(r#"let a = "x::y"; let b = "plain";"#, &mut lex3, &mut lits3);
        assert_eq!(lits3, vec!["x::y".to_string()]);
        // `parser` no es raw string (la 'r' va precedida de ident).
        let mut lex4 = LexState::default();
        let mut lits4 = Vec::new();
        let c4 = strip_comments(r#"let p = parser"x";"#, &mut lex4, &mut lits4);
        assert!(c4.contains("parser"));
    }

    #[test]
    fn use_aliases_resolve_and_midline_mod_tracks() {
        // Aliases: `use a::b as c` + `use a::d::E` → c::x y E::y resuelven.
        let eff = qual_segs("modules::foo");
        let root: Vec<String> = Vec::new();
        let ns_set: HashSet<String> = HashSet::new();
        let mut aliases: HashMap<String, Vec<Vec<String>>> = HashMap::new();
        let empty: HashMap<String, Vec<Vec<String>>> = HashMap::new();
        collect_use_aliases(
            "use crate::modules::blockchain as bc;",
            &mut aliases,
            &mut None,
            true,
            &eff,
            &root,
            &ns_set,
        );
        collect_use_aliases(
            "use crate::api::v1::State;",
            &mut aliases,
            &mut None,
            true,
            &eff,
            &root,
            &ns_set,
        );
        // Brace group multilínea.
        let mut pending: Option<(String, i64)> = None;
        collect_use_aliases(
            "use crate::modules::blockchain::{",
            &mut aliases,
            &mut pending,
            true,
            &eff,
            &root,
            &ns_set,
        );
        assert!(pending.is_some());
        collect_use_aliases(
            "    Block as BLK,",
            &mut aliases,
            &mut pending,
            true,
            &eff,
            &root,
            &ns_set,
        );
        assert!(pending.is_some());
        collect_use_aliases("};", &mut aliases, &mut pending, true, &eff, &root, &ns_set);
        assert!(pending.is_none());
        let _ = &empty;
        // bc::block → modules::blockchain::block
        let ctx2 = FileCtx {
            in_crate: true,
            eff_qual: &eff,
            crate_root: &root,
            aliases: &aliases,
            ns_set: &ns_set,
        };
        let chain = vec!["bc".to_string(), "block".to_string()];
        let cands = resolve_candidates(&chain, &ctx2);
        assert!(cands.contains(&vec![
            "modules".to_string(),
            "blockchain".to_string(),
            "block".to_string()
        ]));
        // State::new → api::v1::State::new (prefijo api::v1)
        let chain2 = vec!["State".to_string(), "new".to_string()];
        let cands2 = resolve_candidates(&chain2, &ctx2);
        assert!(cands2
            .iter()
            .any(|c| c.starts_with(&["api".to_string(), "v1".to_string()])));
        let chain3 = vec!["BLK".to_string(), "x".to_string()];
        let cands3 = resolve_candidates(&chain3, &ctx2);
        assert!(cands3.iter().any(|c| c
            == &vec![
                "modules".to_string(),
                "blockchain".to_string(),
                "Block".to_string(),
                "x".to_string()
            ]));
        // find_midline_mod: "foo(); mod tests {" → '{' en posición 17.
        assert_eq!(
            find_midline_mod("foo(); mod tests {"),
            Some(("tests".to_string(), 17))
        );
        assert_eq!(find_midline_mod("let mode = 1;"), None);
        assert_eq!(find_midline_mod("x.modify();"), None);
    }

    #[test]
    fn extract_paths_finds_chains_braces_globs() {
        let leaves: HashSet<&str> = HashSet::new();
        let mut weak = HashSet::new();

        let ext = extract_paths(
            "use crate::modules::context_analyzer::{ContextAnalyzer, self};",
            &leaves,
            &mut weak,
        );
        assert!(ext.paths.contains(&vec![
            "crate".to_string(),
            "modules".to_string(),
            "context_analyzer".to_string(),
        ]));
        assert!(ext.paths.contains(&vec![
            "crate".to_string(),
            "modules".to_string(),
            "context_analyzer".to_string(),
            "ContextAnalyzer".to_string(),
        ]));

        let ext2 = extract_paths("use a::b::*;", &leaves, &mut weak);
        assert!(ext2.globs.contains(&vec!["a".to_string(), "b".to_string()]));
        assert!(ext2.paths.contains(&vec!["a".to_string(), "b".to_string()]));

        // Strings ya blanqueados no producen paths.
        let mut lex = LexState::default();
        let mut lits = Vec::new();
        let cleaned = strip_comments(r#"let s = "foo::bar";"#, &mut lex, &mut lits);
        let ext3 = extract_paths(&cleaned, &leaves, &mut weak);
        assert!(ext3.paths.is_empty());
        // ...pero el literal se coleccionó como evidencia débil.
        assert_eq!(lits, vec!["foo::bar".to_string()]);
    }

    #[test]
    fn resolve_candidates_handles_crate_self_super_and_foreign() {
        let eff = qual_segs("modules::blockchain::foo");
        let root: Vec<String> = Vec::new();
        let aliases: HashMap<String, Vec<Vec<String>>> = HashMap::new();
        let ns_set: HashSet<String> = HashSet::new();
        let ctx = FileCtx {
            in_crate: true,
            eff_qual: &eff,
            crate_root: &root,
            aliases: &aliases,
            ns_set: &ns_set,
        };
        // crate:: → raíz del crate
        let c = vec!["crate".to_string(), "modules".to_string(), "x".to_string()];
        assert_eq!(
            resolve_candidates(&c, &ctx),
            vec![vec!["modules".to_string(), "x".to_string()]]
        );
        // super:: → padre del módulo efectivo (modules::blockchain)
        let s = vec!["super".to_string(), "block".to_string()];
        assert_eq!(
            resolve_candidates(&s, &ctx),
            vec![vec![
                "modules".to_string(),
                "blockchain".to_string(),
                "block".to_string()
            ]]
        );
        // bare → crate-rel + self-rel + parent-rel
        let b = vec!["block".to_string(), "Block".to_string()];
        let cands = resolve_candidates(&b, &ctx);
        assert!(cands.contains(&vec!["block".to_string(), "Block".to_string()]));
        assert!(cands.contains(&vec![
            "modules".to_string(),
            "blockchain".to_string(),
            "block".to_string(),
            "Block".to_string()
        ]));
        // foreign: solo byebut_sidecar:: y namespaces de crates
        // extranjeros resuelven
        let eff_empty: Vec<String> = Vec::new();
        let foreign = FileCtx {
            in_crate: false,
            eff_qual: &eff_empty,
            crate_root: &root,
            aliases: &aliases,
            ns_set: &ns_set,
        };
        assert!(resolve_candidates(&c, &foreign).is_empty());
        let ext = vec![
            "byebut_sidecar".to_string(),
            "modules".to_string(),
            "foo".to_string(),
        ];
        assert_eq!(
            resolve_candidates(&ext, &foreign),
            vec![vec!["modules".to_string(), "foo".to_string()]]
        );
        // Namespace de crate extranjero: bare `rust_shared_modules::x`
        // resuelve tal cual (los quals namespaced no colisionan).
        let mut ns_set2: HashSet<String> = HashSet::new();
        ns_set2.insert("rust_shared_modules".to_string());
        let foreign2 = FileCtx {
            in_crate: false,
            eff_qual: &eff_empty,
            crate_root: &root,
            aliases: &aliases,
            ns_set: &ns_set2,
        };
        let ns_chain = vec![
            "rust_shared_modules".to_string(),
            "fusion".to_string(),
            "dpg".to_string(),
        ];
        assert_eq!(
            resolve_candidates(&ns_chain, &foreign2),
            vec![ns_chain.clone()]
        );
        // ...pero un bare sin ns sigue sin resolver.
        let other = vec!["serde".to_string(), "x".to_string()];
        assert!(resolve_candidates(&other, &foreign2).is_empty());
    }

    #[test]
    fn inline_mod_tracking_keeps_super_scoped() {
        // Simula el tracking: file modules::foo con `mod tests {` abierto.
        // super:: dentro de tests → parent(eff)=modules::foo (no modules).
        let base = qual_segs("modules::foo");
        let inline = vec!["tests".to_string()];
        let mut eff = base.clone();
        eff.extend(inline.iter().cloned());
        let root: Vec<String> = Vec::new();
        let aliases: HashMap<String, Vec<Vec<String>>> = HashMap::new();
        let ns_set: HashSet<String> = HashSet::new();
        let ctx = FileCtx {
            in_crate: true,
            eff_qual: &eff,
            crate_root: &root,
            aliases: &aliases,
            ns_set: &ns_set,
        };
        let sup = vec!["super".to_string()];
        // `use super::*` → glob base = modules::foo (correcto, no modules)
        let resolved = resolve_candidates(&sup, &ctx);
        assert_eq!(
            resolved,
            vec![vec!["modules".to_string(), "foo".to_string()]]
        );
    }
}
