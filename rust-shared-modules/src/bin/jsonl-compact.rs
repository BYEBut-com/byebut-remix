//! jsonl-compact — CLI del compactador JSONL del learning battery.
//!
//! Uso:
//!   jsonl-compact <file.jsonl> [--dry-run] [--in-place]
//!                   [--older-than <days>] [--output <path>]
//!
//! ⚠️ Operación OFFLINE: correr con los writers (sidecars) pausados.
//! Ver `rust_shared_modules::learning::jsonl_compactor` para la semántica
//! de dedup (réplica de battery.rs: repo + query normalizada O
//! metadata.dedup_key, last-wins).

use rust_shared_modules::learning::jsonl_compactor::{compact, CompactOptions};
use std::path::PathBuf;
use std::process::ExitCode;

fn usage() -> ! {
    eprintln!(
        "Uso: jsonl-compact <file.jsonl> [--dry-run] [--in-place] [--older-than <days>] [--output <path>]"
    );
    std::process::exit(2);
}

fn main() -> ExitCode {
    let mut args = std::env::args().skip(1);
    let mut file: Option<PathBuf> = None;
    let mut opts = CompactOptions::default();

    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--dry-run" => opts.dry_run = true,
            "--in-place" => opts.in_place = true,
            "--older-than" => {
                let v = args.next().unwrap_or_else(|| usage());
                opts.older_than_days = v.parse::<i64>().ok();
                if opts.older_than_days.is_none() {
                    eprintln!("--older-than espera un entero de días, recibido: {v}");
                    usage();
                }
            }
            "--output" => {
                let v = args.next().unwrap_or_else(|| usage());
                opts.output = Some(PathBuf::from(v));
            }
            "-h" | "--help" => usage(),
            _ => {
                if file.is_none() && !arg.starts_with('-') {
                    file = Some(PathBuf::from(arg));
                } else {
                    eprintln!("argumento inesperado: {arg}");
                    usage();
                }
            }
        }
    }

    let Some(path) = file else {
        usage();
    };

    match compact(&path, &opts) {
        Ok(r) => {
            println!("archivo:        {}", path.display());
            println!("líneas leídas:  {}", r.lines_read);
            println!("inválidas:      {} (preservadas)", r.invalid_lines);
            println!("duplicados:     {}", r.duplicates_removed);
            println!("archivados:     {}", r.archived_lines);
            println!(
                "líneas kept:    {} (principal) + {} (archive)",
                r.lines_kept, r.archived_lines
            );
            println!(
                "bytes:          {} → {} ({:.1}% reducción, archive: {} bytes)",
                r.bytes_before, r.bytes_after, r.reduction_pct, r.archive_bytes
            );
            for f in &r.written_files {
                println!("escrito:        {}", f.display());
            }
            if opts.dry_run {
                println!("(dry-run: no se escribió nada)");
            }
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("error compactando {}: {e}", path.display());
            ExitCode::FAILURE
        }
    }
}
