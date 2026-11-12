//! TypeScript/JavaScript extraction: exported interfaces, classes, functions,
//! consts, types and enums.

use super::{ItemKind, RawItem};
use regex::Regex;
use std::sync::OnceLock;

fn patterns() -> &'static [(Regex, ItemKind)] {
    static P: OnceLock<Vec<(Regex, ItemKind)>> = OnceLock::new();
    P.get_or_init(|| {
        vec![
            (r"(?m)^\s*export\s+(?:default\s+)?(?:abstract\s+)?interface\s+([A-Za-z_$][A-Za-z0-9_$]*)".to_string(), ItemKind::Interface),
            (r"(?m)^\s*export\s+(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)".to_string(), ItemKind::Class),
            (r"(?m)^\s*export\s+(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)".to_string(), ItemKind::Function),
            (r"(?m)^\s*export\s+(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)".to_string(), ItemKind::Function),
            (r"(?m)^\s*export\s+type\s+([A-Za-z_$][A-Za-z0-9_$]*)".to_string(), ItemKind::TypeAlias),
            (r"(?m)^\s*export\s+enum\s+([A-Za-z_$][A-Za-z0-9_$]*)".to_string(), ItemKind::Enum),
        ]
        .into_iter()
        .map(|(pat, kind)| (Regex::new(&pat).unwrap(), kind))
        .collect()
    })
}

/// Extract exported TypeScript/JavaScript items from source text.
pub fn extract(content: &str) -> Vec<RawItem> {
    let mut out = Vec::new();
    for (re, kind) in patterns() {
        for cap in re.captures_iter(content) {
            let name = cap[1].to_string();
            let start = cap.get(0).unwrap().start();
            let line_start = content[..start].rfind('\n').map_or(0, |i| i + 1);
            let line_end = content[start..]
                .find('\n')
                .map_or(content.len(), |i| start + i);
            out.push(RawItem {
                name,
                kind: *kind,
                signature: content[line_start..line_end].trim().to_string(),
            });
        }
    }
    out
}
