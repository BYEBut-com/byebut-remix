//! Rust AST-lite extraction: public structs, enums, traits, impls, fns,
//! modules and type aliases via anchored regexes over source lines.

use super::{ItemKind, RawItem};
use regex::Regex;
use std::sync::OnceLock;

fn patterns() -> &'static [(Regex, ItemKind)] {
    static P: OnceLock<Vec<(Regex, ItemKind)>> = OnceLock::new();
    P.get_or_init(|| {
        vec![
            (r"(?m)^\s*pub\s+(?:unsafe\s+)?(?:async\s+)?trait\s+([A-Za-z_][A-Za-z0-9_]*)".to_string(), ItemKind::Trait),
            (r"(?m)^\s*pub\s+(?:unsafe\s+)?(?:async\s+)?struct\s+([A-Za-z_][A-Za-z0-9_]*)".to_string(), ItemKind::Struct),
            (r"(?m)^\s*pub\s+enum\s+([A-Za-z_][A-Za-z0-9_]*)".to_string(), ItemKind::Enum),
            (r"(?m)^\s*pub\s+(?:async\s+)?fn\s+([A-Za-z_][A-Za-z0-9_]*)".to_string(), ItemKind::Function),
            (r"(?m)^\s*impl(?:<[^>]*>)?\s+(?:[A-Za-z_][A-Za-z0-9_:<>]*\s+for\s+)?([A-Za-z_][A-Za-z0-9_]*)".to_string(), ItemKind::Impl),
            (r"(?m)^\s*pub\s+mod\s+([A-Za-z_][A-Za-z0-9_]*)".to_string(), ItemKind::Module),
            (r"(?m)^\s*pub\s+type\s+([A-Za-z_][A-Za-z0-9_]*)".to_string(), ItemKind::TypeAlias),
        ]
        .into_iter()
        .map(|(pat, kind)| (Regex::new(&pat).unwrap(), kind))
        .collect()
    })
}

/// Extract public Rust items from source text.
pub fn extract(content: &str) -> Vec<RawItem> {
    let mut out = Vec::new();
    for (re, kind) in patterns() {
        for cap in re.captures_iter(content) {
            let name = cap[1].to_string();
            // Signature = the full line containing the match.
            let line_start = content[..cap.get(0).unwrap().start()]
                .rfind('\n')
                .map_or(0, |i| i + 1);
            let line_end = content[cap.get(0).unwrap().end()..]
                .find('\n')
                .map_or(content.len(), |i| cap.get(0).unwrap().end() + i);
            out.push(RawItem {
                name,
                kind: *kind,
                signature: content[line_start..line_end].trim().to_string(),
            });
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_impls_and_types() {
        let src = "impl Predictor for Engine {}\npub type Id = u64;\npub mod net {}";
        let items = extract(src);
        // `impl Predictor for Engine` captures the implemented Self type.
        assert!(items
            .iter()
            .any(|i| i.name == "Engine" && i.kind == ItemKind::Impl));
        assert!(items.iter().any(|i| i.name == "Id"));
        assert!(items
            .iter()
            .any(|i| i.name == "net" && i.kind == ItemKind::Module));
    }
}
