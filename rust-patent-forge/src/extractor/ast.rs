//! Tree-sitter AST extraction — real parsing instead of regex heuristics.
//!
//! For supported languages (Rust, TypeScript/TSX, Go, Python) this module
//! produces [`RawItem`]s from actual syntax nodes: precise names, kinds and
//! signatures, including items inside impls/classes that regex missed.
//! Falls back to the regex extractors when parsing yields nothing.

use super::{ItemKind, RawItem};
use crate::ingest::Language;

fn tree_sitter_language(lang: Language, rel_path: &str) -> Option<tree_sitter::Language> {
    let ext = rel_path.rsplit('.').next().unwrap_or("");
    match lang {
        Language::Rust => Some(tree_sitter_rust::LANGUAGE.into()),
        Language::TypeScript => {
            if matches!(ext, "tsx" | "jsx" | "mts" | "cts") {
                Some(tree_sitter_typescript::LANGUAGE_TSX.into())
            } else {
                Some(tree_sitter_typescript::LANGUAGE_TYPESCRIPT.into())
            }
        }
        Language::Go => Some(tree_sitter_go::LANGUAGE.into()),
        Language::Python => Some(tree_sitter_python::LANGUAGE.into()),
        Language::Java => {
            // `.kt`/`.kts` are Kotlin — no grammar yet, keep regex fallback.
            if matches!(ext, "java") {
                Some(tree_sitter_java::LANGUAGE.into())
            } else {
                None
            }
        }
        Language::Cpp => {
            if matches!(ext, "c" | "h") {
                // `.h` is ambiguous; the C++ grammar parses C headers fine.
                if ext == "c" {
                    Some(tree_sitter_c::LANGUAGE.into())
                } else {
                    Some(tree_sitter_cpp::LANGUAGE.into())
                }
            } else {
                Some(tree_sitter_cpp::LANGUAGE.into())
            }
        }
        Language::C => Some(tree_sitter_c::LANGUAGE.into()),
        Language::Solidity => Some(tree_sitter_solidity::LANGUAGE.into()),
        Language::Kotlin | Language::CSharp | Language::Php | Language::Other => None,
    }
}

/// Extract the first `field` child text of a node, if present.
fn field_text<'a>(node: tree_sitter::Node, field: &str, src: &'a str) -> Option<&'a str> {
    node.child_by_field_name(field)
        .and_then(|c| c.utf8_text(src.as_bytes()).ok())
}

/// First named child that is a `type_identifier`/`identifier`/`field_identifier`/`property_identifier`.
fn name_child<'a>(node: tree_sitter::Node, src: &'a str) -> Option<&'a str> {
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        if child.is_named()
            && matches!(
                child.kind(),
                "type_identifier" | "identifier" | "field_identifier" | "property_identifier"
            )
        {
            return child.utf8_text(src.as_bytes()).ok();
        }
    }
    None
}

/// Signature = first line of the node's text.
fn signature_of<'a>(node: tree_sitter::Node, src: &'a str) -> String {
    let text = node.utf8_text(src.as_bytes()).unwrap_or("");
    text.lines().next().unwrap_or("").trim().chars().take(200).collect()
}

/// True when a Rust item has a `pub` visibility modifier.
fn is_pub_rust(node: tree_sitter::Node) -> bool {
    let mut cursor = node.walk();
    let found = node
        .children(&mut cursor)
        .any(|c| c.kind() == "visibility_modifier");
    found
}

fn collect_rust(
    node: tree_sitter::Node,
    src: &str,
    out: &mut Vec<RawItem>,
    depth: usize,
) {
    if depth > 64 {
        return;
    }
    match node.kind() {
        "struct_item" | "enum_item" | "union_item" | "trait_item" | "type_item" | "mod_item"
        | "macro_definition" => {
            if !is_pub_rust(node) {
                // still recurse — nested pub items may exist inside
            } else if let Some(name) = field_text(node, "name", src).or_else(|| name_child(node, src)) {
                let kind = match node.kind() {
                    "struct_item" | "union_item" => ItemKind::Struct,
                    "enum_item" => ItemKind::Enum,
                    "trait_item" => ItemKind::Trait,
                    "type_item" => ItemKind::TypeAlias,
                    "mod_item" => ItemKind::Module,
                    _ => ItemKind::Other,
                };
                out.push(RawItem {
                    name: name.to_string(),
                    kind,
                    signature: signature_of(node, src),
                });
            }
        }
        "function_item" | "function_signature_item" => {
            // Methods inside `impl`/`trait` blocks aren't marked `pub` but are
            // part of the type's technical surface — extract them as Method.
            let in_type_block = node
                .parent()
                .filter(|p| p.kind() == "declaration_list")
                .and_then(|p| p.parent())
                .map(|g| matches!(g.kind(), "impl_item" | "trait_item"))
                .unwrap_or(false);
            if is_pub_rust(node) || in_type_block {
                if let Some(name) = field_text(node, "name", src) {
                    out.push(RawItem {
                        name: name.to_string(),
                        kind: if in_type_block {
                            ItemKind::Method
                        } else {
                            ItemKind::Function
                        },
                        signature: signature_of(node, src),
                    });
                }
            }
        }
        "impl_item" => {
            // Prefer the trait name (`impl Trait for Type`), else the Self type.
            let name = field_text(node, "trait", src)
                .or_else(|| field_text(node, "type", src))
                .or_else(|| name_child(node, src));
            if let Some(name) = name {
                out.push(RawItem {
 name: name.to_string(),
                    kind: ItemKind::Impl,
                    signature: signature_of(node, src),
                });
            }
        }
        _ => {}
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_rust(child, src, out, depth + 1);
    }
}

fn is_exported_ts(node: tree_sitter::Node) -> bool {
    // Walk ancestors: exported if any ancestor is `export_statement`.
    let mut cur = node.parent();
    while let Some(n) = cur {
        if n.kind() == "export_statement" {
            return true;
        }
        cur = n.parent();
    }
    false
}

fn collect_ts(
    node: tree_sitter::Node,
    src: &str,
    out: &mut Vec<RawItem>,
    depth: usize,
) {
    if depth > 64 {
        return;
    }
    let kind = match node.kind() {
        "interface_declaration" => Some(ItemKind::Interface),
        "class_declaration" | "abstract_class_declaration" => Some(ItemKind::Class),
        "function_declaration" | "generator_function_declaration" | "function_signature" => {
            Some(ItemKind::Function)
        }
        "enum_declaration" => Some(ItemKind::Enum),
        "type_alias_declaration" => Some(ItemKind::TypeAlias),
        "method_definition" => Some(ItemKind::Method),
        "internal_module" => Some(ItemKind::Module),
        _ => None,
    };
    if let Some(k) = kind {
        if is_exported_ts(node) || node.parent().map(|p| p.kind()) == Some("export_statement") {
            if let Some(name) = field_text(node, "name", src).or_else(|| name_child(node, src)) {
                out.push(RawItem {
                    name: name.to_string(),
                    kind: k,
                    signature: signature_of(node, src),
                });
            }
        }
    }
    // `export const x = ...` / `const x = () =>` live under lexical_declaration.
    if node.kind() == "lexical_declaration" || node.kind() == "variable_declaration" {
        let mut cursor = node.walk();
        for child in node.children(&mut cursor) {
            if child.kind() == "variable_declarator" {
                if let Some(name_node) = child.child_by_field_name("name") {
                    let name = name_node.utf8_text(src.as_bytes()).unwrap_or("");
                    if !name.is_empty() && is_exported_ts(node) {
                        out.push(RawItem {
                            name: name.to_string(),
                            kind: ItemKind::Function,
                            signature: signature_of(child, src),
                        });
                    }
                }
            }
        }
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_ts(child, src, out, depth + 1);
    }
}

fn collect_go(node: tree_sitter::Node, src: &str, out: &mut Vec<RawItem>, depth: usize) {
    if depth > 64 {
        return;
    }
    match node.kind() {
        "function_declaration" | "method_declaration" => {
            if let Some(name) = field_text(node, "name", src) {
                out.push(RawItem {
                    name: name.to_string(),
                    kind: if node.kind() == "method_declaration" {
                        ItemKind::Method
                    } else {
                        ItemKind::Function
                    },
                    signature: signature_of(node, src),
                });
            }
        }
        "type_declaration" => {
            let mut cursor = node.walk();
            for spec in node.children(&mut cursor) {
                if spec.kind() != "type_spec" {
                    continue;
                }
                if let Some(name) = field_text(spec, "name", src) {
                    // Peek at the type node kind for struct/interface.
                    let kind = {
                        let mut c2 = spec.walk();
                        let found = spec
                            .children(&mut c2)
                            .find(|c| {
                                matches!(c.kind(), "struct_type" | "interface_type" | "type_identifier")
                            });
                        found
                            .map(|c| match c.kind() {
                                "struct_type" => ItemKind::Struct,
                                "interface_type" => ItemKind::Interface,
                                _ => ItemKind::TypeAlias,
                            })
                            .unwrap_or(ItemKind::TypeAlias)
                    };
                    out.push(RawItem {
                        name: name.to_string(),
                        kind,
                        signature: signature_of(spec, src),
                    });
                }
            }
        }
        _ => {}
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_go(child, src, out, depth + 1);
    }
}

fn collect_py(node: tree_sitter::Node, src: &str, out: &mut Vec<RawItem>, depth: usize) {
    if depth > 64 {
        return;
    }
    let kind = match node.kind() {
        "class_definition" => Some(ItemKind::Class),
        "function_definition" => Some(ItemKind::Function),
        _ => None,
    };
    if let Some(k) = kind {
        if let Some(name) = field_text(node, "name", src).or_else(|| name_child(node, src)) {
            out.push(RawItem {
                name: name.to_string(),
                kind: k,
                signature: signature_of(node, src),
            });
        }
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_py(child, src, out, depth + 1);
    }
}

/// Java: type declarations and methods, all with a `name` field.
fn collect_java(node: tree_sitter::Node, src: &str, out: &mut Vec<RawItem>, depth: usize) {
    if depth > 64 {
        return;
    }
    let kind = match node.kind() {
        "class_declaration" => Some(ItemKind::Class),
        "interface_declaration" => Some(ItemKind::Interface),
        "enum_declaration" => Some(ItemKind::Enum),
        "record_declaration" => Some(ItemKind::Class),
        "annotation_type_declaration" => Some(ItemKind::Interface),
        "method_declaration" | "constructor_declaration" => Some(ItemKind::Method),
        _ => None,
    };
    if let Some(k) = kind {
        if let Some(name) = field_text(node, "name", src).or_else(|| name_child(node, src)) {
            out.push(RawItem {
                name: name.to_string(),
                kind: k,
                signature: signature_of(node, src),
            });
        }
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_java(child, src, out, depth + 1);
    }
}

/// Declarator-aware name extraction for C/C++.
///
/// Descends through `function_declarator`/`pointer_declarator`/
/// `qualified_identifier`/`template_function` wrappers following the
/// `declarator` field, never wandering into parameter lists — so
/// `int free_function(int a, int b)` yields `free_function`, not `b`.
fn declarator_name(node: tree_sitter::Node, src: &str, depth: usize) -> Option<String> {
    if depth > 16 {
        return None;
    }
    match node.kind() {
        "identifier" | "field_identifier" | "type_identifier" | "destructor_name"
        | "operator_name" => node
            .utf8_text(src.as_bytes())
            .ok()
            .map(|t| t.trim_start_matches('~').to_string()),
        "qualified_identifier" => {
            // Rightmost segment is the declared name.
            let mut cursor = node.walk();
            let last = node.children(&mut cursor).last();
            last.and_then(|c| declarator_name(c, src, depth + 1))
        }
        "template_function" | "function_declarator" | "parenthesized_declarator"
        | "pointer_declarator" | "reference_declarator" | "array_declarator"
        | "attributed_declarator" | "init_declarator" => node
            .child_by_field_name("declarator")
            .and_then(|d| declarator_name(d, src, depth + 1))
            .or_else(|| {
                // Wrappers without a `declarator` field: descend into the
                // first named child that isn't a parameter/argument list.
                let mut cursor = node.walk();
                let child = node.children(&mut cursor).find(|c| {
                    c.is_named()
                        && !matches!(
                            c.kind(),
                            "parameter_list" | "argument_list" | "template_argument_list"
                        )
                });
                child.and_then(|c| declarator_name(c, src, depth + 1))
            }),
        _ => {
            // Fallback: first identifier descendant, pruning parameter lists.
            fn first_ident(n: tree_sitter::Node, src: &str) -> Option<String> {
                if matches!(
                    n.kind(),
                    "identifier" | "field_identifier" | "destructor_name" | "operator_name"
                ) {
                    return n
                        .utf8_text(src.as_bytes())
                        .ok()
                        .map(|t| t.trim_start_matches('~').to_string());
                }
                if matches!(n.kind(), "parameter_list" | "argument_list" | "template_argument_list") {
                    return None;
                }
                let mut cursor = n.walk();
                for child in n.children(&mut cursor) {
                    if let Some(r) = first_ident(child, src) {
                        return Some(r);
                    }
                }
                None
            }
            first_ident(node, src)
        }
    }
}

/// C/C++: type specifiers + function definitions/declarations.
fn collect_cfamily(node: tree_sitter::Node, src: &str, out: &mut Vec<RawItem>, depth: usize) {
    if depth > 64 {
        return;
    }
    match node.kind() {
        "class_specifier" | "struct_specifier" => {
            if let Some(name) = field_text(node, "name", src).or_else(|| name_child(node, src)) {
                out.push(RawItem {
                    name: name.to_string(),
                    kind: if node.kind() == "class_specifier" {
                        ItemKind::Class
                    } else {
                        ItemKind::Struct
                    },
                    signature: signature_of(node, src),
                });
            }
        }
        "enum_specifier" => {
            if let Some(name) = field_text(node, "name", src).or_else(|| name_child(node, src)) {
                out.push(RawItem {
                    name: name.to_string(),
                    kind: ItemKind::Enum,
                    signature: signature_of(node, src),
                });
            }
        }
        "function_definition" | "declaration" => {
            // Only treat `declaration` as a function if its declarator is a
            // function_declarator (prototypes like `int foo(int);`).
            let declarator = node.child_by_field_name("declarator");
            let is_fn = node.kind() == "function_definition"
                || declarator
                    .map(|d| {
                        let mut c = d.walk();
                        d.children(&mut c).any(|ch| ch.kind() == "function_declarator")
                            || d.kind() == "function_declarator"
                    })
                    .unwrap_or(false);
            if is_fn {
                if let Some(name) = declarator.and_then(|d| declarator_name(d, src, 0)) {
                    out.push(RawItem {
                        name,
                        kind: ItemKind::Function,
                        signature: signature_of(node, src),
                    });
                }
            }
        }
        _ => {}
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_cfamily(child, src, out, depth + 1);
    }
}

/// Solidity: contracts, libraries, functions, modifiers, events, structs.
fn collect_solidity(node: tree_sitter::Node, src: &str, out: &mut Vec<RawItem>, depth: usize) {
    if depth > 64 {
        return;
    }
    let kind = match node.kind() {
        "contract_declaration" | "contract_definition" | "library_declaration"
        | "library_definition" | "interface_declaration" | "interface_definition" => {
            Some(ItemKind::Class)
        }
        "function_definition" | "function_declaration" => Some(ItemKind::Function),
        "modifier_definition" | "modifier_declaration" => Some(ItemKind::Function),
        "event_definition" | "event_declaration" => Some(ItemKind::Other),
        "struct_definition" | "struct_declaration" => Some(ItemKind::Struct),
        "enum_definition" | "enum_declaration" => Some(ItemKind::Enum),
        _ => None,
    };
    if let Some(k) = kind {
        if let Some(name) = field_text(node, "name", src).or_else(|| name_child(node, src)) {
            out.push(RawItem {
                name: name.to_string(),
                kind: k,
                signature: signature_of(node, src),
            });
        }
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        collect_solidity(child, src, out, depth + 1);
    }
}

/// Parse `content` with tree-sitter and extract named items.
///
/// Returns `None` when the language has no grammar or parsing fails; an
/// empty `Vec` means the file parsed but had no matching declarations.
pub fn parse_items(content: &str, lang: Language, rel_path: &str) -> Option<Vec<RawItem>> {
    let ts_lang = tree_sitter_language(lang, rel_path)?;
    let mut parser = tree_sitter::Parser::new();
    parser.set_language(&ts_lang).ok()?;
    let tree = parser.parse(content, None)?;
    let root = tree.root_node();
    let src = content;
    let mut out = Vec::new();

    match lang {
        Language::Rust => collect_rust(root, src, &mut out, 0),
        Language::TypeScript => collect_ts(root, src, &mut out, 0),
        Language::Go => collect_go(root, src, &mut out, 0),
        Language::Python => collect_py(root, src, &mut out, 0),
        Language::Java => collect_java(root, src, &mut out, 0),
        Language::Cpp | Language::C => collect_cfamily(root, src, &mut out, 0),
        Language::Solidity => collect_solidity(root, src, &mut out, 0),
        Language::Kotlin | Language::CSharp | Language::Php | Language::Other => {
            return None
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_rust_ast() {
        let src = r#"
pub mod inner { pub struct Hidden; }
pub struct Engine { x: u32 }
pub trait Predictor { fn predict(&self); }
impl Predictor for Engine { fn predict(&self) {} }
fn private_helper() {}
pub async fn run_pipeline() {}
"#;
        let items = parse_items(src, Language::Rust, "lib.rs").unwrap();
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Engine"));
        assert!(names.contains(&"Predictor")); // trait + impl
        assert!(names.contains(&"run_pipeline"));
        assert!(!names.contains(&"private_helper"));
        assert!(names.contains(&"inner")); // pub mod
    }

    #[test]
    fn parses_ts_ast() {
        let src = r#"
export interface Config { a: number }
export class Runner { run() {} }
export function helper() {}
const internal = () => {};
"#;
        let items = parse_items(src, Language::TypeScript, "a.ts").unwrap();
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Config"));
        assert!(names.contains(&"Runner"));
        assert!(names.contains(&"helper"));
        assert!(!names.contains(&"internal"));
    }

    #[test]
    fn parses_java_ast() {
        let src = r#"
public class Engine implements Predictor {
    public double predict(double[] input) { return 0; }
}
interface Predictor { double predict(double[] in); }
enum State { IDLE, RUNNING }
"#;
        let items = parse_items(src, Language::Java, "Engine.java").unwrap();
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Engine"));
        assert!(names.contains(&"Predictor"));
        assert!(names.contains(&"State"));
        assert!(names.contains(&"predict"));
    }

    #[test]
    fn parses_cpp_ast() {
        let src = r#"
#include <vector>
namespace ns {
struct Config { int x; };
class Engine : public Predictor {
public:
    double predict(const std::vector<double>& in);
};
}
double Engine::predict(const std::vector<double>& in) { return in[0]; }
int free_function(int a, int b) { return a + b; }
"#;
        let items = parse_items(src, Language::Cpp, "engine.cpp").unwrap();
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Config"));
        assert!(names.contains(&"Engine"));
        assert!(names.contains(&"free_function"));
        assert!(names.iter().any(|n| n.contains("predict")));
    }

    #[test]
    fn parses_solidity_ast() {
        let src = r#"
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;
contract TokenEngine {
    mapping(address => uint256) public balances;
    function mint(address to, uint256 amount) external { balances[to] += amount; }
    event Transfer(address indexed from, address indexed to, uint256 value);
    modifier onlyOwner() { _; }
}
"#;
        let items = parse_items(src, Language::Solidity, "Token.sol").unwrap();
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"TokenEngine"));
        assert!(names.contains(&"mint"));
        assert!(names.contains(&"Transfer"));
        assert!(names.contains(&"onlyOwner"));
    }

    #[test]
    fn parses_go_ast() {
        let src = "package main\n\ntype Server struct{}\ntype Handler interface { Serve() }\n\nfunc (s *Server) Start() {}\nfunc main() {}\n";
        let items = parse_items(src, Language::Go, "main.go").unwrap();
        let names: Vec<&str> = items.iter().map(|i| i.name.as_str()).collect();
        assert!(names.contains(&"Server"));
        assert!(names.contains(&"Handler"));
        assert!(names.contains(&"Start"));
        assert!(names.contains(&"main"));
    }
}
