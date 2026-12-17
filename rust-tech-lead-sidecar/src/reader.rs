//! Reader — convierte un archivo Rust en un "digest" compacto para el
//! prompt del LLM: signatures de items públicos + estructura, truncado
//! a un presupuesto de bytes. No es un parser completo — es una vista
//! orientada a que el modelo entienda QUÉ hay en el archivo sin volcar
//! 400KB de código.

use std::path::Path;

/// Extrae líneas "estructurales" de un archivo Rust:
/// - `pub fn`, `fn`, `pub struct`, `struct`, `pub enum`, `enum`,
///   `pub trait`, `trait`, `impl`, `mod`, `use` (primeras N),
///   `const`/`static` públicos, doc comments `///`.
/// Devuelve el digest truncado a `max_bytes`.
pub fn digest_file(path: &Path, max_bytes: usize) -> Result<String, String> {
    let content = std::fs::read_to_string(path).map_err(|e| format!("read {path:?}: {e}"))?;
    if content.len() > max_bytes * 4 {
        // Archivo muy grande: digest más agresivo (solo signatures).
        return Ok(digest_aggressive(&content, max_bytes));
    }
    Ok(digest_normal(&content, max_bytes))
}

fn is_signature_line(line: &str) -> bool {
    let t = line.trim_start();
    t.starts_with("pub fn")
        || t.starts_with("fn ")
        || t.starts_with("pub struct")
        || t.starts_with("struct ")
        || t.starts_with("pub enum")
        || t.starts_with("enum ")
        || t.starts_with("pub trait")
        || t.starts_with("trait ")
        || t.starts_with("impl ")
        || t.starts_with("impl<")
        || t.starts_with("mod ")
        || t.starts_with("pub mod")
        || t.starts_with("pub const")
        || t.starts_with("const ")
        || t.starts_with("pub static")
        || t.starts_with("static ")
        || t.starts_with("pub type")
        || t.starts_with("type ")
        || t.starts_with("///")
        || t.starts_with("//!")
}

fn digest_normal(content: &str, max_bytes: usize) -> String {
    let mut out = String::with_capacity(max_bytes.min(64 * 1024));
    out.push_str("// === DIGEST (signatures + docs) ===\n");
    for line in content.lines() {
        if is_signature_line(line) {
            out.push_str(line);
            out.push('\n');
        }
        if out.len() >= max_bytes {
            out.push_str("// ... [truncado] ...\n");
            break;
        }
    }
    // Si el digest quedó muy chico, adjuntar head del archivo real para
    // dar contexto de imports y constantes.
    if out.len() < max_bytes / 4 {
        out.push_str("\n// === HEAD ===\n");
        for line in content.lines().take(120) {
            out.push_str(line);
            out.push('\n');
            if out.len() >= max_bytes {
                break;
            }
        }
    }
    truncate(&out, max_bytes)
}

fn digest_aggressive(content: &str, max_bytes: usize) -> String {
    let mut out = String::new();
    out.push_str("// === DIGEST AGRESIVO (archivo grande) ===\n");
    for line in content.lines() {
        let t = line.trim_start();
        if t.starts_with("pub fn")
            || t.starts_with("pub struct")
            || t.starts_with("pub enum")
            || t.starts_with("pub trait")
            || t.starts_with("impl ")
            || t.starts_with("///")
        {
            out.push_str(line);
            out.push('\n');
        }
        if out.len() >= max_bytes {
            break;
        }
    }
    truncate(&out, max_bytes)
}

fn truncate(s: &str, max: usize) -> String {
    if s.len() <= max {
        s.to_string()
    } else {
        // Cortar en boundary de línea.
        let mut end = max;
        while end > 0 && !s.is_char_boundary(end) {
            end -= 1;
        }
        format!("{}\n// ... [truncado en {} bytes] ...", &s[..end], max)
    }
}

/// Devuelve el contenido COMPLETO de una región para el prompt de patch
/// (cuando el LLM pide edits, necesita el texto exacto para `search`).
/// Presupuesto: hasta `budget` bytes centrados en `hint_line` (0 = head).
pub fn excerpt_around(path: &Path, hint_line: usize, budget: usize) -> Result<String, String> {
    let content = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    let lines: Vec<&str> = content.lines().collect();
    if lines.is_empty() {
        return Ok(String::new());
    }
    let center = if hint_line == 0 {
        0
    } else {
        hint_line.min(lines.len())
    };
    // Ventana de ~budget bytes alrededor del centro.
    let mut start = center.saturating_sub(budget / 80); // ~80 chars/línea promedio
    let mut end = start + budget / 40;
    if end > lines.len() {
        end = lines.len();
        start = end.saturating_sub(budget / 40);
    }
    let mut out = String::new();
    for (i, l) in lines[start..end].iter().enumerate() {
        out.push_str(&format!("{:>6}|{}\n", start + i + 1, l));
    }
    Ok(out)
}
