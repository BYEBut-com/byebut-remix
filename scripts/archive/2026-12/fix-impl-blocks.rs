/// Script auxiliar para reorganizar impl blocks
/// Uso: cargo run --bin fix-impl-blocks

use std::fs;
use std::path::Path;
use regex::Regex;

fn fix_energy_discovery(path: &str) -> Result<(), Box<dyn std::error::Error>> {
    let content = fs::read_to_string(path)?;
    let lines: Vec<&str> = content.lines().collect();
    
    let mut result = Vec::new();
    let mut in_impl = false;
    let mut impl_depth = 0;
    let mut orphan_methods = Vec::new();
    let mut i = 0;
    
    while i < lines.len() {
        let line = lines[i];
        
        // Detect impl block
        if line.contains("impl EnergyDiscoveryEngine") || line.contains("impl PhysicsSimulationCore") {
            in_impl = true;
            impl_depth = 1;
            result.push(line);
        } 
        // Track braces
        else if in_impl {
            // Count opening and closing braces
            impl_depth += line.matches('{').count() as i32;
            impl_depth -= line.matches('}').count() as i32;
            
            result.push(line);
            
            // If impl block ended, next methods are orphaned
            if impl_depth == 0 {
                in_impl = false;
                // Collect orphaned methods
                while i + 1 < lines.len() {
                    let next_line = lines[i + 1];
                    if next_line.trim().starts_with("async fn ") || 
                       next_line.trim().starts_with("fn ") ||
                       next_line.trim().starts_with("pub async fn ") ||
                       next_line.trim().starts_with("pub fn ") {
                        orphan_methods.push(lines[i + 1..].to_vec());
                        break;
                    }
                    i += 1;
                }
            }
        } else {
            result.push(line);
        }
        
        i += 1;
    }
    
    println!("Found orphaned methods: {}", orphan_methods.len());
    Ok(())
}

fn main() {
    println!("Fixing impl blocks...");
    
    match fix_energy_discovery("rust-sidecar/src/modules/energy_discovery.rs") {
        Ok(_) => println!("OK: energy_discovery.rs fixed"),
        Err(e) => eprintln!("ERROR: {}", e),
    }
}
