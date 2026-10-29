//! Validate Dataset - Script para validar y limpiar byebut_code_dataset.jsonl
//!
//! Este script:
//! - Parsea cada línea JSON del dataset
//! - Verifica campos: instruction, input, output
//! - Remueve entradas duplicadas
//! - Verifica longitud (input < 10k chars, output < 5k chars)
//! - Guarda dataset validado: byebut_code_dataset_clean.jsonl

use std::fs::{File, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;

#[derive(Debug, serde::Deserialize, serde::Serialize)]
struct DatasetEntry {
    instruction: String,
    input: String,
    output: String,
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("🔍 Validando dataset: byebut_code_dataset.jsonl");

    let dataset_path = "byebut_code_dataset.jsonl";
    let output_path = "byebut_code_dataset_clean.jsonl";

    if !Path::new(dataset_path).exists() {
        return Err(format!("Dataset no encontrado: {}", dataset_path).into());
    }

    let file = File::open(dataset_path)?;
    let reader = BufReader::new(file);

    let mut valid_entries: Vec<DatasetEntry> = Vec::new();
    let mut seen_hashes: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut invalid_count = 0;
    let mut duplicate_count = 0;
    let mut too_long_count = 0;

    for (line_num, line) in reader.lines().enumerate() {
        let line = line?;
        let line_num = line_num + 1;

        // Skip líneas vacías
        if line.trim().is_empty() {
            println!("⚠️  Línea {} vacía, skipping", line_num);
            invalid_count += 1;
            continue;
        }

        // Parsear JSON
        let entry: DatasetEntry = match serde_json::from_str(&line) {
            Ok(e) => e,
            Err(e) => {
                println!("❌ Línea {} inválida: {}", line_num, e);
                invalid_count += 1;
                continue;
            }
        };

        // Verificar campos no vacíos
        if entry.instruction.trim().is_empty() || entry.output.trim().is_empty() {
            println!("⚠️  Línea {} tiene campos vacíos, skipping", line_num);
            invalid_count += 1;
            continue;
        }

        // Verificar longitud
        if entry.input.len() > 10_000 {
            println!(
                "⚠️  Línea {} input muy largo ({} chars), skipping",
                line_num,
                entry.input.len()
            );
            too_long_count += 1;
            continue;
        }

        if entry.output.len() > 5_000 {
            println!(
                "⚠️  Línea {} output muy largo ({} chars), skipping",
                line_num,
                entry.output.len()
            );
            too_long_count += 1;
            continue;
        }

        // Verificar duplicados (hash de instruction + input)
        let hash = format!("{}:{}", entry.instruction, entry.input);
        if seen_hashes.contains(&hash) {
            println!("⚠️  Línea {} duplicada, skipping", line_num);
            duplicate_count += 1;
            continue;
        }
        seen_hashes.insert(hash);

        valid_entries.push(entry);
    }

    println!("\n📊 Estadísticas de validación:");
    println!("   Entradas válidas: {}", valid_entries.len());
    println!("   Inválidas: {}", invalid_count);
    println!("   Duplicadas: {}", duplicate_count);
    println!("   Muy largas: {}", too_long_count);

    // Guardar dataset limpio
    let mut output_file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(output_path)?;

    for entry in &valid_entries {
        let json_line = serde_json::to_string(entry)?;
        writeln!(output_file, "{}", json_line)?;
    }

    println!("\n✅ Dataset validado guardado en: {}", output_path);
    println!("   Total entradas: {}", valid_entries.len());

    Ok(())
}
